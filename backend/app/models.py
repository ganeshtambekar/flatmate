from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


def current_partition_month() -> str:
    return datetime.now(timezone.utc).strftime("%Y_%m")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    phone = Column(String(30), unique=True, nullable=True)  # Never exposed publicly
    password_hash = Column(String(255), nullable=False)
    is_admin = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    profile = relationship("UserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    preferences = relationship("LifestylePreference", back_populates="user", uselist=False, cascade="all, delete-orphan")
    verification = relationship("Verification", back_populates="user", uselist=False, cascade="all, delete-orphan")
    listings = relationship("PropertyListing", back_populates="owner", cascade="all, delete-orphan")
    oauth_accounts = relationship("OAuthAccount", back_populates="user", cascade="all, delete-orphan")


class OAuthAccount(Base):
    __tablename__ = "oauth_accounts"
    __table_args__ = (UniqueConstraint("provider", "provider_user_id", name="uq_oauth_provider_uid"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    provider = Column(String(40), nullable=False)  # google, github
    provider_user_id = Column(String(180), nullable=False)
    provider_email = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="oauth_accounts")


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    jti = Column(String(64), unique=True, index=True, nullable=False)
    token_hash = Column(String(128), nullable=False)
    revoked = Column(Boolean, default=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class UserProfile(Base):
    __tablename__ = "user_profiles"
    __table_args__ = (Index("ix_profile_city_journey", "city", "journey_type"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    name = Column(String(120), nullable=False)
    age = Column(Integer, nullable=False, default=23)
    gender = Column(String(40), default="Prefer not to say")
    avatar_url = Column(String(500), default="")
    occupation_type = Column(String(60), default="Working Professional")
    organization = Column(String(150), default="")
    journey_type = Column(String(40), default="looking_for_room")
    city = Column(String(80), default="Pune", index=True)
    shard_key = Column(String(40), default="shard-west-01", index=True)
    preferred_localities = Column(JSON, default=list)
    target_hub_id = Column(String(80), default="hinjawadi-it")
    budget_min = Column(Integer, default=8000)
    budget_max = Column(Integer, default=15000)
    deposit_max = Column(Integer, default=35000)
    move_in_date = Column(String(40), default="2026-12-01")
    bio = Column(Text, default="")
    hobbies = Column(JSON, default=list)
    communities = Column(JSON, default=list)
    privacy_hide_org = Column(Boolean, default=False)
    onboarding_completed = Column(Boolean, default=False)

    user = relationship("User", back_populates="profile")


class LifestylePreference(Base):
    __tablename__ = "lifestyle_preferences"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)

    sleep_schedule = Column(String(40), nullable=True)
    cleanliness = Column(String(40), nullable=True)
    food_preference = Column(String(40), nullable=True)
    work_routine = Column(String(40), nullable=True)
    social_lifestyle = Column(String(40), nullable=True)
    guest_policy = Column(String(40), nullable=True)
    smoking = Column(String(40), nullable=True)
    pets = Column(String(40), nullable=True)
    noise_tolerance = Column(String(40), nullable=True)
    expense_style = Column(String(40), nullable=True)

    strict_non_smoker = Column(Boolean, default=False)
    strict_veg_only = Column(Boolean, default=False)
    strict_budget_cap = Column(Boolean, default=False)

    user = relationship("User", back_populates="preferences")


class Verification(Base):
    __tablename__ = "verifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    phone_verified = Column(Boolean, default=False)
    email_verified = Column(Boolean, default=False)
    org_verified = Column(Boolean, default=False)
    org_domain = Column(String(120), nullable=True)
    id_verified = Column(Boolean, default=False)
    trust_score = Column(Integer, default=20)

    user = relationship("User", back_populates="verification")


class PropertyListing(Base):
    __tablename__ = "property_listings"
    __table_args__ = (
        Index("ix_listing_city_locality_active", "city", "locality", "is_active"),
        Index("ix_listing_rent_active", "is_active", "rent_monthly"),
    )

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(160), nullable=False)
    property_type = Column(String(40), nullable=False)
    bhk_type = Column(String(30), default="2BHK")
    city = Column(String(80), default="Pune", index=True)
    shard_key = Column(String(40), default="shard-west-01", index=True)
    locality = Column(String(100), nullable=False, index=True)
    approx_landmark = Column(String(150), default="")
    rent_monthly = Column(Integer, nullable=False)
    deposit_amount = Column(Integer, nullable=False)
    brokerage_amount = Column(Integer, default=0)
    electricity_est = Column(Integer, default=800)
    wifi_est = Column(Integer, default=300)
    maintenance_est = Column(Integer, default=500)
    maid_est = Column(Integer, default=600)
    setup_cost_est = Column(Integer, default=0)
    lock_in_months = Column(Integer, default=3)
    notice_days = Column(Integer, default=30)
    rera_or_society_noc = Column(Boolean, default=True)
    available_from = Column(String(40), default="2026-12-01")
    furnishing = Column(String(40), default="Semi-Furnished")
    amenities = Column(JSON, default=list)
    total_beds = Column(Integer, default=2)
    occupied_beds = Column(Integer, default=1)
    resident_user_ids = Column(JSON, default=list)
    roommate_gender_pref = Column(String(40), default="Any")
    description = Column(Text, default="")
    photos = Column(JSON, default=list)
    listing_verified = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    owner = relationship("User", back_populates="listings")


class SwipeAction(Base):
    __tablename__ = "swipe_actions"
    __table_args__ = (
        UniqueConstraint("actor_id", "target_id", name="uq_actor_target"),
        Index("ix_swipe_partition_month", "partition_month", "actor_id"),
    )

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    target_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    action = Column(String(20), nullable=False)
    partition_month = Column(String(10), default=current_partition_month, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Match(Base):
    __tablename__ = "matches"
    __table_args__ = (UniqueConstraint("user_a_id", "user_b_id", name="uq_match_pair"),)

    id = Column(Integer, primary_key=True, index=True)
    user_a_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    user_b_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    compatibility_score = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(Integer, ForeignKey("matches.id", ondelete="CASCADE"), unique=True, nullable=True)
    user_a_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    user_b_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        Index("ix_msg_conv_created", "conversation_id", "created_at"),
        Index("ix_msg_partition_month", "partition_month"),
    )

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False)
    sender_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    content = Column(Text, nullable=False)
    shared_listing_id = Column(Integer, ForeignKey("property_listings.id", ondelete="SET NULL"), nullable=True)
    partition_month = Column(String(10), default=current_partition_month, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class VisitRequest(Base):
    __tablename__ = "visit_requests"

    id = Column(Integer, primary_key=True, index=True)
    listing_id = Column(Integer, ForeignKey("property_listings.id", ondelete="CASCADE"), nullable=False)
    requester_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    visit_date = Column(String(40), nullable=False)
    time_slot = Column(String(40), nullable=False)
    note = Column(Text, default="")
    status = Column(String(30), default="pending")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class RoommateGroup(Base):
    __tablename__ = "roommate_groups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    creator_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    city = Column(String(80), default="Pune", index=True)
    target_localities = Column(JSON, default=list)
    target_bhk = Column(String(30), default="3BHK")
    max_members = Column(Integer, default=3)
    move_in_date = Column(String(40), default="2026-12-01")
    description = Column(Text, default="")
    shortlisted_listing_ids = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class GroupMember(Base):
    __tablename__ = "group_members"
    __table_args__ = (UniqueConstraint("group_id", "user_id", name="uq_group_member"),)

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("roommate_groups.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role = Column(String(30), default="member")
    joined_at = Column(DateTime(timezone=True), default=utcnow)


class LivingPact(Base):
    __tablename__ = "living_pacts"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(140), nullable=False)
    partner_name = Column(String(120), default="Flatmate Squad")
    quiet_hours = Column(String(60), default="11:30 PM – 7:00 AM")
    guest_policy = Column(String(140), default="Inform flatmates 24 hrs ahead; max 2 overnight guests/week")
    cleaning_schedule = Column(String(140), default="Maid daily for common areas; Sunday deep-clean rotation")
    expense_split_rule = Column(String(140), default="Rent by room size; utilities & maid split equally")
    grocery_rule = Column(String(140), default="Staples shared via Split Ledger; personal snacks separate")
    notice_period_days = Column(Integer, default=30)
    custom_rules = Column(JSON, default=list)
    updated_at = Column(DateTime(timezone=True), default=utcnow)


class SharedExpense(Base):
    __tablename__ = "shared_expenses"

    id = Column(Integer, primary_key=True, index=True)
    creator_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(140), nullable=False)
    category = Column(String(50), default="Utilities")
    amount = Column(Integer, nullable=False)
    split_among = Column(Integer, default=2)
    paid_by = Column(String(80), default="You")
    settled = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    reporter_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    target_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    target_listing_id = Column(Integer, ForeignKey("property_listings.id", ondelete="SET NULL"), nullable=True)
    reason = Column(String(100), nullable=False)
    details = Column(Text, default="")
    status = Column(String(30), default="open")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Block(Base):
    __tablename__ = "blocks"
    __table_args__ = (UniqueConstraint("blocker_id", "blocked_id", name="uq_block_pair"),)

    id = Column(Integer, primary_key=True, index=True)
    blocker_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    blocked_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class EventOutbox(Base):
    """Transactional Outbox table for reliable async workers (notifications, indexing, analytics)."""
    __tablename__ = "event_outbox"
    __table_args__ = (Index("ix_outbox_status_created", "status", "created_at"),)

    id = Column(Integer, primary_key=True, index=True)
    event_type = Column(String(80), nullable=False)
    aggregate_id = Column(String(64), nullable=False)
    partition_key = Column(String(40), default="shard-west-01")
    payload = Column(JSON, default=dict)
    status = Column(String(20), default="processed")  # pending, processed
    created_at = Column(DateTime(timezone=True), default=utcnow)


class IdempotencyRecord(Base):
    """Stores idempotent mutation responses for safe client retries."""
    __tablename__ = "idempotency_records"

    id = Column(Integer, primary_key=True, index=True)
    idempotency_key = Column(String(128), unique=True, index=True, nullable=False)
    method = Column(String(16), nullable=False)
    path = Column(String(255), nullable=False)
    response_json = Column(JSON, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)
