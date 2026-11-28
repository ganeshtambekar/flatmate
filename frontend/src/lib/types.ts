export interface UserProfile {
  name: string;
  age: number;
  gender: string;
  avatar_url: string;
  occupation_type: string;
  organization: string;
  journey_type: "looking_for_flatmate" | "looking_for_room" | "create_group" | string;
  city: string;
  preferred_localities: string[];
  target_hub_id: string;
  budget_min: number;
  budget_max: number;
  deposit_max: number;
  move_in_date: string;
  bio: string;
  hobbies: string[];
  communities: string[];
  privacy_hide_org: boolean;
  onboarding_completed: boolean;
}

export interface LifestylePreferences {
  sleep_schedule: string | null;
  cleanliness: string | null;
  food_preference: string | null;
  work_routine: string | null;
  social_lifestyle: string | null;
  guest_policy: string | null;
  smoking: string | null;
  pets: string | null;
  noise_tolerance: string | null;
  expense_style: string | null;
  strict_non_smoker: boolean;
  strict_veg_only: boolean;
  strict_budget_cap: boolean;
}

export interface VerificationInfo {
  phone_verified: boolean;
  email_verified: boolean;
  org_verified: boolean;
  org_domain: string | null;
  id_verified: boolean;
  trust_score: number;
  badges: string[];
}

export interface UserSummary {
  id: number;
  is_admin: boolean;
  email?: string;
  phone_masked?: string | null;
  profile: UserProfile;
  preferences: LifestylePreferences;
  verification: VerificationInfo;
}

export interface CompatibilityResult {
  score: number;
  confidence: number;
  hard_filter_pass: boolean;
  hard_filter_reasons: string[];
  factor_scores: Record<string, number | null>;
  similarities: string[];
  friction_points: string[];
  shared_localities: string[];
}

export interface CandidateCard extends UserSummary {
  compatibility: CompatibilityResult;
  my_swipe: string | null;
  has_listing: {
    id: number;
    title: string;
    locality: string;
    rent_monthly: number;
    bhk_type: string;
  } | null;
}

export interface PropertyListing {
  id: number;
  owner_id: number;
  owner_name: string;
  owner_verified: boolean;
  title: string;
  property_type: string;
  bhk_type: string;
  city: string;
  shard_key?: string;
  locality: string;
  approx_landmark: string;
  rent_monthly: number;
  deposit_amount: number;
  brokerage_amount: number;
  lock_in_months?: number;
  notice_days?: number;
  rera_or_society_noc?: boolean;
  cost_breakdown: {
    rent: number;
    electricity: number;
    wifi: number;
    maintenance: number;
    maid: number;
    total_monthly: number;
    setup_cost: number;
    move_in_one_time: number;
  };
  available_from: string;
  furnishing: string;
  amenities: string[];
  total_beds: number;
  occupied_beds: number;
  beds_available: number;
  roommate_gender_pref: string;
  description: string;
  photos: string[];
  listing_verified: boolean;
  household_compatibility: {
    score: number | null;
    resident_count: number;
    summary: string;
    friction_notes?: string[];
  };
  commute_estimate: {
    hub_id: string;
    minutes: number;
    band: string;
  } | null;
  residents: UserSummary[];
}

export interface ConversationItem {
  id: number;
  match_id: number | null;
  other_user: UserSummary | null;
  last_message: {
    content: string;
    sender_id: number;
    created_at: string | null;
  } | null;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  sender_id: number;
  content: string;
  shared_listing: {
    id: number;
    title: string;
    locality: string;
    rent_monthly: number;
    bhk_type: string;
  } | null;
  created_at: string | null;
}

export interface RoommateGroup {
  id: number;
  name: string;
  creator_id: number;
  city: string;
  target_localities: string[];
  target_bhk: string;
  max_members: number;
  member_count: number;
  is_member: boolean;
  move_in_date: string;
  description: string;
  synergy_score: number;
  viewer_compatibility: number;
  pooled_budget_min: number;
  pooled_budget_max: number;
  members: UserSummary[];
  shortlisted_listings: {
    id: number;
    title: string;
    locality: string;
    rent_monthly: number;
    bhk_type: string;
  }[];
}

export interface LivingPact {
  id: number;
  title: string;
  partner_name: string;
  quiet_hours: string;
  guest_policy: string;
  cleaning_schedule: string;
  expense_split_rule: string;
  grocery_rule: string;
  notice_period_days: number;
  custom_rules: string[];
}

export interface SharedExpense {
  id: number;
  title: string;
  category: string;
  amount: number;
  split_among: number;
  per_person: number;
  paid_by: string;
  settled: boolean;
}

export interface CommunityItem {
  slug: string;
  name: string;
  category: string;
  city: string;
  locality: string;
  domain_hint: string;
  description: string;
  member_count: number;
  listing_count: number;
  sample_members: UserSummary[];
}
