from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..infra.cache import cache
from ..infra.partitioning import resolve_city_shard
from ..models import User
from ..schemas import PreferenceUpdateRequest, ProfileUpdateRequest
from ..security import get_current_user
from .auth import serialize_user_summary

router = APIRouter(prefix="/api/profiles", tags=["profiles"])


@router.put("/me")
def update_my_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = current_user.profile
    updates = payload.model_dump(exclude_unset=True)
    for key, value in updates.items():
        setattr(profile, key, value)
    if "city" in updates:
        profile.shard_key = resolve_city_shard(profile.city)["shard_id"]
    db.commit()
    db.refresh(current_user)
    cache.invalidate_pattern("discovery:*")
    cache.invalidate_pattern("listings:*")
    return serialize_user_summary(current_user, include_private=True)


@router.put("/me/preferences")
def update_my_preferences(
    payload: PreferenceUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prefs = current_user.preferences
    updates = payload.model_dump(exclude_unset=True)
    for key, value in updates.items():
        setattr(prefs, key, value)
    if current_user.profile:
        current_user.profile.onboarding_completed = True
    db.commit()
    db.refresh(current_user)
    cache.invalidate_pattern("discovery:*")
    cache.invalidate_pattern("listings:*")
    return serialize_user_summary(current_user, include_private=True)
