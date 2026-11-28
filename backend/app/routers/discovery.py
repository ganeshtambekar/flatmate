from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from sqlalchemy.orm import Session

from ..database import get_db, get_read_db
from ..infra.cache import cache, make_etag
from ..matching.engine import compute_compatibility
from ..models import (
    Block,
    Conversation,
    EventOutbox,
    IdempotencyRecord,
    Match,
    PropertyListing,
    SwipeAction,
    User,
    current_partition_month,
)
from ..schemas import SwipeRequest
from ..security import get_current_user
from .auth import serialize_user_summary

router = APIRouter(prefix="/api/discovery", tags=["discovery"])


@router.get("/candidates")
def get_candidates(
    response: Response,
    locality: Optional[str] = Query(default=None),
    journey_type: Optional[str] = Query(default=None),
    verified_only: bool = Query(default=False),
    min_score: float = Query(default=0.0),
    include_swiped: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_read_db),
):
    cache_key = f"discovery:{current_user.id}:{locality or 'all'}:{journey_type or 'all'}:{verified_only}:{min_score}:{include_swiped}"
    cached = cache.get(cache_key)
    if cached is not None:
        response.headers["X-Cache"] = "HIT"
        response.headers["ETag"] = make_etag(cached)
        return cached

    blocked_ids = {
        b.blocked_id for b in db.query(Block).filter(Block.blocker_id == current_user.id).all()
    } | {
        b.blocker_id for b in db.query(Block).filter(Block.blocked_id == current_user.id).all()
    }

    swiped_map = {
        s.target_id: s.action
        for s in db.query(SwipeAction).filter(SwipeAction.actor_id == current_user.id).all()
    }

    candidates = db.query(User).filter(User.id != current_user.id, User.is_active == True).all()
    results = []

    for candidate in candidates:
        if candidate.id in blocked_ids or not candidate.profile:
            continue
        if not include_swiped and candidate.id in swiped_map:
            continue
        if locality and locality not in (candidate.profile.preferred_localities or []):
            continue
        if journey_type and candidate.profile.journey_type != journey_type:
            continue
        if verified_only and not (candidate.verification and (candidate.verification.org_verified or candidate.verification.id_verified)):
            continue

        compat = compute_compatibility(current_user, candidate)
        if not compat["hard_filter_pass"]:
            continue
        if compat["score"] < min_score:
            continue

        own_listing = (
            db.query(PropertyListing)
            .filter(PropertyListing.owner_id == candidate.id, PropertyListing.is_active == True)
            .first()
        )

        card = serialize_user_summary(candidate, include_private=False)
        card["compatibility"] = compat
        card["my_swipe"] = swiped_map.get(candidate.id)
        card["has_listing"] = (
            {
                "id": own_listing.id,
                "title": own_listing.title,
                "locality": own_listing.locality,
                "rent_monthly": own_listing.rent_monthly,
                "bhk_type": own_listing.bhk_type,
            }
            if own_listing
            else None
        )
        results.append(card)

    results.sort(key=lambda item: item["compatibility"]["score"], reverse=True)
    payload = {"candidates": results, "total": len(results)}
    cache.set(cache_key, payload, ttl_seconds=45)
    response.headers["X-Cache"] = "MISS"
    response.headers["ETag"] = make_etag(payload)
    return payload


@router.post("/swipe")
def swipe_candidate(
    payload: SwipeRequest,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if idempotency_key:
        scoped_key = f"swipe:{current_user.id}:{idempotency_key}"
        existing_idem = db.query(IdempotencyRecord).filter(IdempotencyRecord.idempotency_key == scoped_key).first()
        if existing_idem:
            return existing_idem.response_json

    if payload.action not in {"like", "pass", "super_like"}:
        raise HTTPException(status_code=400, detail="Action must be like, pass, or super_like")
    if payload.target_user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot swipe on yourself")

    target = db.query(User).filter(User.id == payload.target_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Target user not found")

    existing = (
        db.query(SwipeAction)
        .filter(SwipeAction.actor_id == current_user.id, SwipeAction.target_id == target.id)
        .first()
    )
    if existing:
        existing.action = payload.action
    else:
        db.add(
            SwipeAction(
                actor_id=current_user.id,
                target_id=target.id,
                action=payload.action,
                partition_month=current_partition_month(),
            )
        )
    db.flush()

    is_mutual = False
    match_obj = None
    conversation_id = None

    if payload.action in {"like", "super_like"}:
        reciprocal = (
            db.query(SwipeAction)
            .filter(
                SwipeAction.actor_id == target.id,
                SwipeAction.target_id == current_user.id,
                SwipeAction.action.in_(["like", "super_like"]),
            )
            .first()
        )
        if reciprocal:
            is_mutual = True
            u_a, u_b = min(current_user.id, target.id), max(current_user.id, target.id)
            match_obj = (
                db.query(Match).filter(Match.user_a_id == u_a, Match.user_b_id == u_b).first()
            )
            compat = compute_compatibility(current_user, target)
            if not match_obj:
                match_obj = Match(user_a_id=u_a, user_b_id=u_b, compatibility_score=compat["score"])
                db.add(match_obj)
                db.flush()
            conv = db.query(Conversation).filter(Conversation.match_id == match_obj.id).first()
            if not conv:
                conv = Conversation(match_id=match_obj.id, user_a_id=u_a, user_b_id=u_b)
                db.add(conv)
                db.flush()
            conversation_id = conv.id
            db.add(
                EventOutbox(
                    event_type="match.created",
                    aggregate_id=str(match_obj.id),
                    partition_key=current_user.profile.shard_key if current_user.profile else "shard-west-01",
                    payload={"user_a": u_a, "user_b": u_b, "score": compat["score"]},
                )
            )

    result = {
        "status": "recorded",
        "action": payload.action,
        "is_mutual_match": is_mutual,
        "match_id": match_obj.id if match_obj else None,
        "conversation_id": conversation_id,
    }
    if idempotency_key:
        db.add(
            IdempotencyRecord(
                idempotency_key=f"swipe:{current_user.id}:{idempotency_key}",
                method="POST",
                path="/api/discovery/swipe",
                response_json=result,
            )
        )
    db.commit()
    cache.invalidate_pattern(f"discovery:{current_user.id}:*")
    cache.invalidate_pattern(f"discovery:{target.id}:*")
    return result


@router.post("/reset-passes")
def reset_passes(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    deleted = (
        db.query(SwipeAction)
        .filter(SwipeAction.actor_id == current_user.id, SwipeAction.action == "pass")
        .delete()
    )
    db.commit()
    cache.invalidate_pattern(f"discovery:{current_user.id}:*")
    return {"cleared_passes": deleted}


@router.get("/matches")
def list_matches(current_user: User = Depends(get_current_user), db: Session = Depends(get_read_db)):
    blocked_ids = {
        b.blocked_id for b in db.query(Block).filter(Block.blocker_id == current_user.id).all()
    } | {
        b.blocker_id for b in db.query(Block).filter(Block.blocked_id == current_user.id).all()
    }

    matches = (
        db.query(Match)
        .filter((Match.user_a_id == current_user.id) | (Match.user_b_id == current_user.id))
        .order_by(Match.created_at.desc())
        .all()
    )
    output = []
    for m in matches:
        other_id = m.user_b_id if m.user_a_id == current_user.id else m.user_a_id
        if other_id in blocked_ids:
            continue
        other = db.query(User).filter(User.id == other_id).first()
        if not other:
            continue
        conv = db.query(Conversation).filter(Conversation.match_id == m.id).first()
        compat = compute_compatibility(current_user, other)
        output.append(
            {
                "match_id": m.id,
                "conversation_id": conv.id if conv else None,
                "compatibility": compat,
                "user": serialize_user_summary(other, include_private=False),
                "matched_at": m.created_at.isoformat() if m.created_at else None,
            }
        )
    return {"matches": output}
