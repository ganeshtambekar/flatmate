from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from ..database import get_db, get_read_db
from ..infra.cache import cache, make_etag
from ..infra.partitioning import resolve_city_shard
from ..matching.engine import compute_household_compatibility, get_commute_estimate
from ..models import EventOutbox, PropertyListing, User, VisitRequest
from ..schemas import ListingCreateRequest, VisitRequestCreate
from ..security import get_current_user, get_optional_user
from .auth import serialize_user_summary

router = APIRouter(prefix="/api/listings", tags=["listings"])


def _serialize_listing(listing: PropertyListing, viewer: Optional[User], db: Session) -> dict:
    total_monthly = (
        listing.rent_monthly
        + listing.electricity_est
        + listing.wifi_est
        + listing.maintenance_est
        + listing.maid_est
    )
    move_in_total = listing.deposit_amount + listing.brokerage_amount + listing.setup_cost_est + listing.rent_monthly

    resident_ids = listing.resident_user_ids or [listing.owner_id]
    residents = db.query(User).filter(User.id.in_(resident_ids)).all() if resident_ids else []
    household_compat = (
        compute_household_compatibility(viewer, residents)
        if viewer
        else {"score": None, "resident_count": len(residents), "summary": "Sign in to see household match score."}
    )
    commute = (
        get_commute_estimate(listing.locality, viewer.profile.target_hub_id)
        if (viewer and viewer.profile)
        else None
    )

    return {
        "id": listing.id,
        "owner_id": listing.owner_id,
        "owner_name": listing.owner.profile.name if (listing.owner and listing.owner.profile) else "Host",
        "owner_verified": bool(listing.owner and listing.owner.verification and listing.owner.verification.org_verified),
        "title": listing.title,
        "property_type": listing.property_type,
        "bhk_type": listing.bhk_type,
        "city": listing.city,
        "shard_key": listing.shard_key,
        "locality": listing.locality,
        "approx_landmark": listing.approx_landmark,
        "rent_monthly": listing.rent_monthly,
        "deposit_amount": listing.deposit_amount,
        "brokerage_amount": listing.brokerage_amount,
        "cost_breakdown": {
            "rent": listing.rent_monthly,
            "electricity": listing.electricity_est,
            "wifi": listing.wifi_est,
            "maintenance": listing.maintenance_est,
            "maid": listing.maid_est,
            "total_monthly": total_monthly,
            "setup_cost": listing.setup_cost_est,
            "move_in_one_time": move_in_total,
        },
        "lock_in_months": listing.lock_in_months,
        "notice_days": listing.notice_days,
        "rera_or_society_noc": listing.rera_or_society_noc,
        "available_from": listing.available_from,
        "furnishing": listing.furnishing,
        "amenities": listing.amenities or [],
        "total_beds": listing.total_beds,
        "occupied_beds": listing.occupied_beds,
        "beds_available": max(0, listing.total_beds - listing.occupied_beds),
        "roommate_gender_pref": listing.roommate_gender_pref,
        "description": listing.description,
        "photos": listing.photos or [],
        "listing_verified": listing.listing_verified,
        "household_compatibility": household_compat,
        "commute_estimate": commute,
        "residents": [serialize_user_summary(r, include_private=False) for r in residents],
        "created_at": listing.created_at.isoformat() if listing.created_at else None,
    }


@router.get("")
def list_listings(
    response: Response,
    locality: Optional[str] = Query(default=None),
    property_type: Optional[str] = Query(default=None),
    max_rent: Optional[int] = Query(default=None),
    verified_only: bool = Query(default=False),
    no_brokerage: bool = Query(default=False),
    cursor: Optional[int] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    viewer: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_read_db),
):
    viewer_key = viewer.id if viewer else "anon"
    cache_key = f"listings:{viewer_key}:{locality or 'all'}:{property_type or 'all'}:{max_rent or 'any'}:{verified_only}:{no_brokerage}:{cursor or 0}:{limit}"
    cached = cache.get(cache_key)
    if cached is not None:
        response.headers["X-Cache"] = "HIT"
        response.headers["ETag"] = make_etag(cached)
        return cached

    q = db.query(PropertyListing).filter(PropertyListing.is_active == True)
    if locality:
        q = q.filter(PropertyListing.locality == locality)
    if property_type:
        q = q.filter(PropertyListing.property_type == property_type)
    if max_rent is not None:
        q = q.filter(PropertyListing.rent_monthly <= max_rent)
    if verified_only:
        q = q.filter(PropertyListing.listing_verified == True)
    if no_brokerage:
        q = q.filter(PropertyListing.brokerage_amount == 0)
    if cursor is not None:
        q = q.filter(PropertyListing.id < cursor)

    listings = q.order_by(PropertyListing.id.desc()).limit(limit + 1).all()
    has_more = len(listings) > limit
    page_rows = listings[:limit]
    next_cursor = page_rows[-1].id if (has_more and page_rows) else None

    items = [_serialize_listing(item, viewer, db) for item in page_rows]
    if viewer and cursor is None:
        items.sort(key=lambda x: (x["household_compatibility"]["score"] or 0), reverse=True)

    payload = {
        "listings": items,
        "total": len(items),
        "next_cursor": next_cursor,
        "has_more": has_more,
    }
    cache.set(cache_key, payload, ttl_seconds=60)
    response.headers["X-Cache"] = "MISS"
    response.headers["ETag"] = make_etag(payload)
    return payload


@router.post("")
def create_listing(
    payload: ListingCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    photos = payload.photos or [
        "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80"
    ]
    shard = resolve_city_shard(payload.city)["shard_id"]
    listing = PropertyListing(
        owner_id=current_user.id,
        title=payload.title,
        property_type=payload.property_type,
        bhk_type=payload.bhk_type,
        city=payload.city,
        shard_key=shard,
        locality=payload.locality,
        approx_landmark=payload.approx_landmark,
        rent_monthly=payload.rent_monthly,
        deposit_amount=payload.deposit_amount,
        brokerage_amount=payload.brokerage_amount,
        electricity_est=payload.electricity_est,
        wifi_est=payload.wifi_est,
        maintenance_est=payload.maintenance_est,
        maid_est=payload.maid_est,
        setup_cost_est=payload.setup_cost_est,
        available_from=payload.available_from,
        furnishing=payload.furnishing,
        amenities=payload.amenities,
        total_beds=payload.total_beds,
        occupied_beds=payload.occupied_beds,
        resident_user_ids=[current_user.id],
        roommate_gender_pref=payload.roommate_gender_pref,
        description=payload.description,
        photos=photos,
        listing_verified=bool(current_user.verification and current_user.verification.org_verified),
    )
    db.add(listing)
    db.flush()
    db.add(
        EventOutbox(
            event_type="listing.created",
            aggregate_id=str(listing.id),
            partition_key=shard,
            payload={"city": listing.city, "locality": listing.locality, "rent": listing.rent_monthly},
        )
    )
    db.commit()
    db.refresh(listing)
    cache.invalidate_pattern("listings:*")
    cache.invalidate_pattern("communities:*")
    return _serialize_listing(listing, current_user, db)


@router.post("/{listing_id}/visit")
def request_visit(
    listing_id: int,
    payload: VisitRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    listing = db.query(PropertyListing).filter(PropertyListing.id == listing_id).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    vr = VisitRequest(
        listing_id=listing_id,
        requester_id=current_user.id,
        visit_date=payload.visit_date,
        time_slot=payload.time_slot,
        note=payload.note,
    )
    db.add(vr)
    db.flush()
    db.add(
        EventOutbox(
            event_type="visit.requested",
            aggregate_id=str(vr.id),
            partition_key=listing.shard_key,
            payload={"listing_id": listing_id, "requester_id": current_user.id},
        )
    )
    db.commit()
    db.refresh(vr)
    return {
        "id": vr.id,
        "listing_id": vr.listing_id,
        "visit_date": vr.visit_date,
        "time_slot": vr.time_slot,
        "status": vr.status,
        "safety_tip": "Never pay booking tokens or advance deposits before inspecting the flat in person and verifying owner documents.",
    }


@router.get("/visits/me")
def my_visits(current_user: User = Depends(get_current_user), db: Session = Depends(get_read_db)):
    visits = db.query(VisitRequest).filter(VisitRequest.requester_id == current_user.id).order_by(VisitRequest.created_at.desc()).all()
    out = []
    for v in visits:
        listing = db.query(PropertyListing).filter(PropertyListing.id == v.listing_id).first()
        out.append(
            {
                "id": v.id,
                "listing_id": v.listing_id,
                "listing_title": listing.title if listing else "Listing",
                "locality": listing.locality if listing else "",
                "visit_date": v.visit_date,
                "time_slot": v.time_slot,
                "status": v.status,
                "note": v.note,
            }
        )
    return {"visits": out}
