from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from ..config import COMMUNITIES, PUNE_HUBS, PUNE_LOCALITIES
from ..database import get_db, get_read_db
from ..infra.cache import cache, make_etag
from ..models import PropertyListing, User
from ..security import get_current_user
from .auth import serialize_user_summary

router = APIRouter(prefix="/api/communities", tags=["communities"])


@router.get("/meta")
def get_pune_metadata(response: Response):
    cache_key = "communities:meta:pune"
    cached = cache.get(cache_key)
    if cached is not None:
        response.headers["X-Cache"] = "HIT"
        response.headers["ETag"] = make_etag(cached)
        return cached
    payload = {
        "city": "Pune",
        "localities": PUNE_LOCALITIES,
        "hubs": PUNE_HUBS,
        "communities": COMMUNITIES,
    }
    cache.set(cache_key, payload, ttl_seconds=300)
    response.headers["X-Cache"] = "MISS"
    response.headers["ETag"] = make_etag(payload)
    return payload


@router.get("")
def list_communities(response: Response, db: Session = Depends(get_read_db)):
    cache_key = "communities:list:pune"
    cached = cache.get(cache_key)
    if cached is not None:
        response.headers["X-Cache"] = "HIT"
        response.headers["ETag"] = make_etag(cached)
        return cached

    users = db.query(User).filter(User.is_active == True).all()
    listings = db.query(PropertyListing).filter(PropertyListing.is_active == True).all()

    enriched = []
    for c in COMMUNITIES:
        members = [u for u in users if u.profile and c["slug"] in (u.profile.communities or [])]
        nearby_listings = [l for l in listings if l.locality == c["locality"]]
        enriched.append(
            {
                **c,
                "member_count": len(members),
                "listing_count": len(nearby_listings),
                "sample_members": [serialize_user_summary(m, include_private=False) for m in members[:3]],
            }
        )
    payload = {"communities": enriched}
    cache.set(cache_key, payload, ttl_seconds=90)
    response.headers["X-Cache"] = "MISS"
    response.headers["ETag"] = make_etag(payload)
    return payload


@router.post("/{slug}/join")
def join_community(slug: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    valid = {c["slug"] for c in COMMUNITIES}
    if slug not in valid:
        raise HTTPException(status_code=404, detail="Community not found")
    profile = current_user.profile
    current = list(profile.communities or [])
    if slug in current:
        current.remove(slug)
        joined = False
    else:
        current.append(slug)
        joined = True
    profile.communities = current
    db.commit()
    cache.invalidate_pattern("communities:*")
    return {"slug": slug, "joined": joined, "communities": profile.communities}
