from datetime import datetime
from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=4)
    phone: Optional[str] = None
    name: str
    age: int = Field(ge=18, le=80, default=23)
    journey_type: str = "looking_for_room"
    occupation_type: str = "Working Professional"


class LoginRequest(BaseModel):
    email: str
    password: str


class DemoLoginRequest(BaseModel):
    email: str


class VerifyOrgRequest(BaseModel):
    org_email: str
    organization_name: Optional[str] = None


class VerifyPhoneRequest(BaseModel):
    phone: str
    otp: str = "123456"


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    age: Optional[int] = Field(default=None, ge=18, le=80)
    gender: Optional[str] = None
    avatar_url: Optional[str] = None
    occupation_type: Optional[str] = None
    organization: Optional[str] = None
    journey_type: Optional[str] = None
    city: Optional[str] = None
    preferred_localities: Optional[List[str]] = None
    target_hub_id: Optional[str] = None
    budget_min: Optional[int] = None
    budget_max: Optional[int] = None
    deposit_max: Optional[int] = None
    move_in_date: Optional[str] = None
    bio: Optional[str] = None
    hobbies: Optional[List[str]] = None
    communities: Optional[List[str]] = None
    privacy_hide_org: Optional[bool] = None
    onboarding_completed: Optional[bool] = None


class PreferenceUpdateRequest(BaseModel):
    sleep_schedule: Optional[str] = None
    cleanliness: Optional[str] = None
    food_preference: Optional[str] = None
    work_routine: Optional[str] = None
    social_lifestyle: Optional[str] = None
    guest_policy: Optional[str] = None
    smoking: Optional[str] = None
    pets: Optional[str] = None
    noise_tolerance: Optional[str] = None
    expense_style: Optional[str] = None
    strict_non_smoker: Optional[bool] = None
    strict_veg_only: Optional[bool] = None
    strict_budget_cap: Optional[bool] = None


class SwipeRequest(BaseModel):
    target_user_id: int
    action: str  # like, pass, super_like


class ListingCreateRequest(BaseModel):
    title: str
    property_type: str = "Flat"
    bhk_type: str = "2BHK"
    city: str = "Pune"
    locality: str
    approx_landmark: str = ""
    rent_monthly: int = Field(gt=0)
    deposit_amount: int = Field(ge=0)
    brokerage_amount: int = Field(ge=0, default=0)
    electricity_est: int = Field(ge=0, default=800)
    wifi_est: int = Field(ge=0, default=300)
    maintenance_est: int = Field(ge=0, default=500)
    maid_est: int = Field(ge=0, default=600)
    setup_cost_est: int = Field(ge=0, default=0)
    available_from: str = "2026-12-01"
    furnishing: str = "Semi-Furnished"
    amenities: List[str] = []
    total_beds: int = Field(ge=1, default=2)
    occupied_beds: int = Field(ge=0, default=1)
    roommate_gender_pref: str = "Any"
    description: str = ""
    photos: List[str] = []


class VisitRequestCreate(BaseModel):
    visit_date: str
    time_slot: str
    note: str = ""


class MessageCreateRequest(BaseModel):
    content: str
    shared_listing_id: Optional[int] = None


class GroupCreateRequest(BaseModel):
    name: str
    target_localities: List[str]
    target_bhk: str = "3BHK"
    max_members: int = Field(ge=2, le=4, default=3)
    move_in_date: str = "2026-12-01"
    description: str = ""


class GroupShortlistRequest(BaseModel):
    listing_id: int


class LivingPactRequest(BaseModel):
    title: str
    partner_name: str = "Flatmate Squad"
    quiet_hours: str = "11:30 PM – 7:00 AM"
    guest_policy: str = "Inform flatmates 24 hrs ahead; max 2 overnight guests/week"
    cleaning_schedule: str = "Maid daily for common areas; Sunday deep-clean rotation"
    expense_split_rule: str = "Rent by room size; utilities & maid split equally"
    grocery_rule: str = "Staples shared via Split Ledger; personal snacks separate"
    notice_period_days: int = 30
    custom_rules: List[str] = []


class ExpenseCreateRequest(BaseModel):
    title: str
    category: str = "Utilities"
    amount: int = Field(gt=0)
    split_among: int = Field(ge=1, le=10, default=2)
    paid_by: str = "You"


class ReportCreateRequest(BaseModel):
    target_user_id: Optional[int] = None
    target_listing_id: Optional[int] = None
    reason: str
    details: str = ""


class BlockCreateRequest(BaseModel):
    target_user_id: int
