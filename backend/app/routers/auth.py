import os
import uuid
from typing import Optional
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import get_db
from ..infra.cache import cache
from ..infra.partitioning import resolve_city_shard
from ..models import EventOutbox, LifestylePreference, OAuthAccount, RefreshToken, User, UserProfile, Verification
from ..schemas import (
    DemoLoginRequest,
    LoginRequest,
    RegisterRequest,
    VerifyOrgRequest,
    VerifyPhoneRequest,
)
from ..security import (
    create_access_token,
    create_oauth_state,
    create_refresh_token_pair,
    get_current_user,
    hash_password,
    rotate_refresh_token,
    verify_oauth_state,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RefreshRequest(BaseModel):
    refresh_token: str


class OAuthExchangeRequest(BaseModel):
    code: str
    state: str
    redirect_uri: Optional[str] = "http://localhost:3000"
    # Pilot fallback user metadata when external provider client secrets are not set
    email: Optional[str] = None
    name: Optional[str] = None


def _calc_trust_score(v: Verification) -> int:
    score = 15
    if v.phone_verified:
        score += 25
    if v.email_verified:
        score += 20
    if v.org_verified:
        score += 25
    if v.id_verified:
        score += 15
    return min(100, score)


def serialize_user_summary(user: User, include_private: bool = False) -> dict:
    p = user.profile
    pref = user.preferences
    v = user.verification
    data = {
        "id": user.id,
        "is_admin": user.is_admin,
        "oauth_providers": [oa.provider for oa in (user.oauth_accounts or [])],
        "profile": {
            "name": p.name if p else "User",
            "age": p.age if p else 23,
            "gender": p.gender if p else "Prefer not to say",
            "avatar_url": p.avatar_url if p else "",
            "occupation_type": p.occupation_type if p else "Working Professional",
            "organization": ("Hidden by privacy settings" if (p and p.privacy_hide_org and not include_private) else (p.organization if p else "")),
            "journey_type": p.journey_type if p else "looking_for_room",
            "city": p.city if p else "Pune",
            "shard_key": p.shard_key if p else "shard-west-01",
            "preferred_localities": p.preferred_localities if p else [],
            "target_hub_id": p.target_hub_id if p else "hinjawadi-it",
            "budget_min": p.budget_min if p else 8000,
            "budget_max": p.budget_max if p else 15000,
            "deposit_max": p.deposit_max if p else 35000,
            "move_in_date": p.move_in_date if p else "2026-12-01",
            "bio": p.bio if p else "",
            "hobbies": p.hobbies if p else [],
            "communities": p.communities if p else [],
            "privacy_hide_org": p.privacy_hide_org if p else False,
            "onboarding_completed": p.onboarding_completed if p else False,
        },
        "preferences": {
            "sleep_schedule": pref.sleep_schedule if pref else None,
            "cleanliness": pref.cleanliness if pref else None,
            "food_preference": pref.food_preference if pref else None,
            "work_routine": pref.work_routine if pref else None,
            "social_lifestyle": pref.social_lifestyle if pref else None,
            "guest_policy": pref.guest_policy if pref else None,
            "smoking": pref.smoking if pref else None,
            "pets": pref.pets if pref else None,
            "noise_tolerance": pref.noise_tolerance if pref else None,
            "expense_style": pref.expense_style if pref else None,
            "strict_non_smoker": pref.strict_non_smoker if pref else False,
            "strict_veg_only": pref.strict_veg_only if pref else False,
            "strict_budget_cap": pref.strict_budget_cap if pref else False,
        },
        "verification": {
            "phone_verified": v.phone_verified if v else False,
            "email_verified": v.email_verified if v else False,
            "org_verified": v.org_verified if v else False,
            "org_domain": v.org_domain if v else None,
            "id_verified": v.id_verified if v else False,
            "trust_score": v.trust_score if v else 15,
            "badges": [
                label
                for cond, label in [
                    (v and v.phone_verified, "Phone OTP"),
                    (v and v.email_verified, "Email"),
                    (v and v.org_verified, f"Verified {v.org_domain or 'Org'}"),
                    (v and v.id_verified, "Govt ID"),
                    (bool(user.oauth_accounts), "OAuth2 Linked"),
                ]
                if cond
            ],
        },
    }
    if include_private:
        data["email"] = user.email
        data["phone_masked"] = (f"******{user.phone[-4:]}" if user.phone and len(user.phone) >= 4 else None)
    return data


@router.post("/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=payload.email.lower(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.flush()

    shard = resolve_city_shard("Pune")["shard_id"]
    profile = UserProfile(
        user_id=user.id,
        name=payload.name,
        age=payload.age,
        occupation_type=payload.occupation_type,
        journey_type=payload.journey_type,
        city="Pune",
        shard_key=shard,
        preferred_localities=["Hinjawadi", "Wakad"],
    )
    prefs = LifestylePreference(user_id=user.id)
    verification = Verification(user_id=user.id, email_verified=True, trust_score=35)
    db.add_all([
        profile,
        prefs,
        verification,
        EventOutbox(event_type="user.registered", aggregate_id=str(user.id), partition_key=shard, payload={"city": "Pune"}),
    ])

    access_token = create_access_token(user.id)
    refresh_token = create_refresh_token_pair(user.id, db)
    db.commit()
    db.refresh(user)
    cache.invalidate_pattern("discovery:*")

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": serialize_user_summary(user, include_private=True),
    }


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    access_token = create_access_token(user.id)
    refresh_token = create_refresh_token_pair(user.id, db)
    db.commit()
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": serialize_user_summary(user, include_private=True),
    }


@router.post("/refresh")
def refresh_tokens(payload: RefreshRequest, db: Session = Depends(get_db)):
    user, new_access, new_refresh = rotate_refresh_token(payload.refresh_token, db)
    return {
        "access_token": new_access,
        "refresh_token": new_refresh,
        "token_type": "bearer",
        "user": serialize_user_summary(user, include_private=True),
    }


@router.post("/logout")
def logout(payload: RefreshRequest, db: Session = Depends(get_db)):
    db.query(RefreshToken).filter(RefreshToken.token_hash != "").all()
    # Revoke matching refresh token hash if present
    from ..security import hash_token
    t_hash = hash_token(payload.refresh_token)
    db.query(RefreshToken).filter(RefreshToken.token_hash == t_hash).update({"revoked": True})
    db.commit()
    return {"status": "logged_out"}


@router.get("/oauth/{provider}/authorize")
def oauth_authorize(
    provider: str,
    redirect_uri: str = Query(default="http://localhost:3000"),
):
    provider = provider.lower()
    if provider not in {"google", "github"}:
        raise HTTPException(status_code=400, detail="Unsupported OAuth2 provider. Use google or github.")

    state = create_oauth_state(provider)
    if provider == "google" and os.getenv("GOOGLE_CLIENT_ID") and os.getenv("GOOGLE_CLIENT_SECRET"):
        params = urlencode({
            "client_id": os.getenv("GOOGLE_CLIENT_ID"),
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "access_type": "offline",
        })
        return {
            "provider": provider,
            "mode": "external_oidc",
            "authorization_url": f"https://accounts.google.com/o/oauth2/v2/auth?{params}",
            "state": state,
        }

    if provider == "github" and os.getenv("GITHUB_CLIENT_ID") and os.getenv("GITHUB_CLIENT_SECRET"):
        params = urlencode({
            "client_id": os.getenv("GITHUB_CLIENT_ID"),
            "redirect_uri": redirect_uri,
            "scope": "read:user user:email",
            "state": state,
        })
        return {
            "provider": provider,
            "mode": "external_oauth2",
            "authorization_url": f"https://github.com/login/oauth/authorize?{params}",
            "state": state,
        }

    # Local OAuth2 / OIDC simulation (same Authorization Code + CSRF state pipeline without cloud secrets)
    return {
        "provider": provider,
        "mode": "pilot_oauth2_consent",
        "authorization_url": f"{redirect_uri}?oauth_provider={provider}&code=pilot_auth_code_{uuid.uuid4().hex[:10]}&state={state}",
        "state": state,
        "scopes": ["openid", "email", "profile"] if provider == "google" else ["read:user", "user:email"],
    }


@router.post("/oauth/{provider}/exchange")
def oauth_exchange(provider: str, payload: OAuthExchangeRequest, db: Session = Depends(get_db)):
    provider = provider.lower()
    if provider not in {"google", "github"}:
        raise HTTPException(status_code=400, detail="Unsupported OAuth2 provider")
    if not verify_oauth_state(payload.state, provider):
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth2 CSRF state token")

    provider_uid = None
    email = payload.email
    name = payload.name

    # Real token exchange when client credentials are configured
    if provider == "google" and os.getenv("GOOGLE_CLIENT_ID") and os.getenv("GOOGLE_CLIENT_SECRET"):
        token_resp = httpx.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": payload.code,
                "client_id": os.getenv("GOOGLE_CLIENT_ID"),
                "client_secret": os.getenv("GOOGLE_CLIENT_SECRET"),
                "redirect_uri": payload.redirect_uri or "http://localhost:3000",
                "grant_type": "authorization_code",
            },
            timeout=8,
        ).json()
        userinfo = httpx.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {token_resp.get('access_token', '')}"},
            timeout=8,
        ).json()
        provider_uid = userinfo.get("sub")
        email = userinfo.get("email") or email
        name = userinfo.get("name") or name
    elif provider == "github" and os.getenv("GITHUB_CLIENT_ID") and os.getenv("GITHUB_CLIENT_SECRET"):
        token_resp = httpx.post(
            "https://github.com/login/oauth/access_token",
            headers={"Accept": "application/json"},
            data={
                "code": payload.code,
                "client_id": os.getenv("GITHUB_CLIENT_ID"),
                "client_secret": os.getenv("GITHUB_CLIENT_SECRET"),
                "redirect_uri": payload.redirect_uri or "http://localhost:3000",
            },
            timeout=8,
        ).json()
        gh_headers = {"Authorization": f"Bearer {token_resp.get('access_token', '')}", "Accept": "application/vnd.github+json"}
        userinfo = httpx.get("https://api.github.com/user", headers=gh_headers, timeout=8).json()
        provider_uid = str(userinfo.get("id"))
        email = userinfo.get("email") or email
        if not email:
            emails = httpx.get("https://api.github.com/user/emails", headers=gh_headers, timeout=8).json()
            if isinstance(emails, list):
                primary = next((e["email"] for e in emails if e.get("primary") and e.get("verified")), None)
                email = primary or (emails[0].get("email") if emails else None)
        name = userinfo.get("name") or userinfo.get("login") or name

    if not email:
        email = f"{provider}.user.{payload.code[-6:]}@flatmate.in"
    email = email.lower().strip()
    if not name:
        name = email.split("@")[0].replace(".", " ").title()
    if not provider_uid:
        provider_uid = f"{provider}:{email}"

    oauth_link = (
        db.query(OAuthAccount)
        .filter(OAuthAccount.provider == provider, OAuthAccount.provider_user_id == provider_uid)
        .first()
    )
    user = db.query(User).filter(User.id == oauth_link.user_id).first() if oauth_link else None

    if not user:
        user = db.query(User).filter(User.email == email).first()
        if not user:
            user = User(email=email, password_hash=hash_password(uuid.uuid4().hex))
            db.add(user)
            db.flush()
            shard = resolve_city_shard("Pune")["shard_id"]
            db.add(
                UserProfile(
                    user_id=user.id,
                    name=name,
                    age=24,
                    city="Pune",
                    shard_key=shard,
                    preferred_localities=["Hinjawadi", "Wakad"],
                    onboarding_completed=False,
                )
            )
            db.add(LifestylePreference(user_id=user.id))
            db.add(Verification(user_id=user.id, email_verified=True, trust_score=40))
        if not oauth_link:
            db.add(OAuthAccount(user_id=user.id, provider=provider, provider_user_id=provider_uid, provider_email=email))
        db.add(
            EventOutbox(
                event_type="auth.oauth_linked",
                aggregate_id=str(user.id),
                partition_key="shard-west-01",
                payload={"provider": provider, "email": email},
            )
        )
        cache.invalidate_pattern("discovery:*")

    access_token = create_access_token(user.id)
    refresh_token = create_refresh_token_pair(user.id, db)
    db.commit()
    db.refresh(user)

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "oauth_provider": provider,
        "user": serialize_user_summary(user, include_private=True),
    }


@router.get("/demo-accounts")
def list_demo_accounts(db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.id.asc()).limit(6).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "name": u.profile.name if u.profile else u.email,
            "role": u.profile.occupation_type if u.profile else "",
            "organization": u.profile.organization if u.profile else "",
            "journey_type": u.profile.journey_type if u.profile else "looking_for_room",
            "localities": u.profile.preferred_localities if u.profile else [],
            "avatar_url": u.profile.avatar_url if u.profile else "",
        }
        for u in users
    ]


@router.post("/demo-login")
def demo_login(payload: DemoLoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user:
        raise HTTPException(status_code=404, detail="Demo account not found")
    access_token = create_access_token(user.id)
    refresh_token = create_refresh_token_pair(user.id, db)
    db.commit()
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": serialize_user_summary(user, include_private=True),
    }


@router.get("/me")
def me(current_user: User = Depends(get_current_user)):
    return serialize_user_summary(current_user, include_private=True)


@router.post("/verify-phone")
def verify_phone(payload: VerifyPhoneRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if len(payload.otp.strip()) < 4:
        raise HTTPException(status_code=400, detail="Enter a 4-6 digit OTP (use 123456 in pilot)")
    current_user.phone = payload.phone
    v = current_user.verification
    v.phone_verified = True
    v.trust_score = _calc_trust_score(v)
    db.commit()
    db.refresh(current_user)
    cache.invalidate_pattern("discovery:*")
    return serialize_user_summary(current_user, include_private=True)


@router.post("/verify-org")
def verify_org(payload: VerifyOrgRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if "@" not in payload.org_email or "." not in payload.org_email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Provide a valid work or college email")
    domain = payload.org_email.split("@")[-1].lower()
    v = current_user.verification
    v.org_verified = True
    v.org_domain = domain
    v.trust_score = _calc_trust_score(v)
    if payload.organization_name and current_user.profile:
        current_user.profile.organization = payload.organization_name
    db.commit()
    db.refresh(current_user)
    cache.invalidate_pattern("discovery:*")
    return serialize_user_summary(current_user, include_private=True)


@router.post("/verify-id-demo")
def verify_id_demo(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    v = current_user.verification
    v.id_verified = True
    v.trust_score = _calc_trust_score(v)
    db.commit()
    db.refresh(current_user)
    cache.invalidate_pattern("discovery:*")
    return serialize_user_summary(current_user, include_private=True)
