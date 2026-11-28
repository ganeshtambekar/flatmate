from itertools import combinations
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..matching.engine import compute_compatibility
from ..models import GroupMember, PropertyListing, RoommateGroup, User
from ..schemas import GroupCreateRequest, GroupShortlistRequest
from ..security import get_current_user
from .auth import serialize_user_summary

router = APIRouter(prefix="/api/groups", tags=["groups"])


def _serialize_group(group: RoommateGroup, viewer: User, db: Session) -> dict:
    member_rows = db.query(GroupMember).filter(GroupMember.group_id == group.id).all()
    user_ids = [m.user_id for m in member_rows]
    members = db.query(User).filter(User.id.in_(user_ids)).all() if user_ids else []

    # Group synergy = average pairwise compatibility inside the squad
    pair_scores = []
    for u1, u2 in combinations(members, 2):
        pair_scores.append(compute_compatibility(u1, u2)["score"])
    synergy_score = round(sum(pair_scores) / len(pair_scores), 1) if pair_scores else 95.0

    # Compatibility of the logged-in viewer with this squad
    viewer_scores = [compute_compatibility(viewer, m)["score"] for m in members if m.id != viewer.id]
    viewer_match = round(sum(viewer_scores) / len(viewer_scores), 1) if viewer_scores else synergy_score

    pooled_budget_min = sum((m.profile.budget_min if m.profile else 9000) for m in members)
    pooled_budget_max = sum((m.profile.budget_max if m.profile else 14000) for m in members)

    shortlist_ids = group.shortlisted_listing_ids or []
    shortlisted = db.query(PropertyListing).filter(PropertyListing.id.in_(shortlist_ids)).all() if shortlist_ids else []

    return {
        "id": group.id,
        "name": group.name,
        "creator_id": group.creator_id,
        "city": group.city,
        "target_localities": group.target_localities or [],
        "target_bhk": group.target_bhk,
        "max_members": group.max_members,
        "member_count": len(members),
        "is_member": viewer.id in user_ids,
        "move_in_date": group.move_in_date,
        "description": group.description,
        "synergy_score": synergy_score,
        "viewer_compatibility": viewer_match,
        "pooled_budget_min": pooled_budget_min,
        "pooled_budget_max": pooled_budget_max,
        "members": [serialize_user_summary(m, include_private=False) for m in members],
        "shortlisted_listings": [
            {
                "id": l.id,
                "title": l.title,
                "locality": l.locality,
                "rent_monthly": l.rent_monthly,
                "bhk_type": l.bhk_type,
            }
            for l in shortlisted
        ],
    }


@router.get("")
def list_groups(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    groups = db.query(RoommateGroup).order_by(RoommateGroup.created_at.desc()).all()
    return {"groups": [_serialize_group(g, current_user, db) for g in groups]}


@router.post("")
def create_group(
    payload: GroupCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = RoommateGroup(
        name=payload.name,
        creator_id=current_user.id,
        target_localities=payload.target_localities,
        target_bhk=payload.target_bhk,
        max_members=payload.max_members,
        move_in_date=payload.move_in_date,
        description=payload.description,
    )
    db.add(group)
    db.flush()
    db.add(GroupMember(group_id=group.id, user_id=current_user.id, role="leader"))
    db.commit()
    db.refresh(group)
    return _serialize_group(group, current_user, db)


@router.post("/{group_id}/join")
def join_group(group_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    group = db.query(RoommateGroup).filter(RoommateGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    existing = db.query(GroupMember).filter(GroupMember.group_id == group_id, GroupMember.user_id == current_user.id).first()
    if existing:
        return _serialize_group(group, current_user, db)
    current_count = db.query(GroupMember).filter(GroupMember.group_id == group_id).count()
    if current_count >= group.max_members:
        raise HTTPException(status_code=400, detail="This roommate squad is already full")
    db.add(GroupMember(group_id=group_id, user_id=current_user.id, role="member"))
    db.commit()
    return _serialize_group(group, current_user, db)


@router.post("/{group_id}/leave")
def leave_group(group_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    group = db.query(RoommateGroup).filter(RoommateGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    db.query(GroupMember).filter(GroupMember.group_id == group_id, GroupMember.user_id == current_user.id).delete()
    db.commit()
    return {"status": "left", "group_id": group_id}


@router.post("/{group_id}/shortlist")
def shortlist_listing(
    group_id: int,
    payload: GroupShortlistRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = db.query(RoommateGroup).filter(RoommateGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    member = db.query(GroupMember).filter(GroupMember.group_id == group_id, GroupMember.user_id == current_user.id).first()
    if not member:
        raise HTTPException(status_code=403, detail="Join the squad before shortlisting flats")
    ids = list(group.shortlisted_listing_ids or [])
    if payload.listing_id not in ids:
        ids.append(payload.listing_id)
        group.shortlisted_listing_ids = ids
        db.commit()
    return _serialize_group(group, current_user, db)
