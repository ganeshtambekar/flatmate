from typing import Any, Dict, List, Optional, Tuple
from ..config import COMMUTE_MINUTES

WEIGHTS = {
    "budget": 0.20,
    "routine": 0.20,
    "cleanliness": 0.15,
    "food": 0.10,
    "work_style": 0.10,
    "social_lifestyle": 0.10,
    "smoking_pets": 0.10,
    "hobbies": 0.05,
}

ORDINAL_MAP = {
    "sleep_schedule": {"early_bird": 0, "flexible": 1, "night_owl": 2},
    "cleanliness": {"very_tidy": 2, "moderate": 1, "relaxed": 0},
    "work_routine": {"wfo": 0, "student_campus": 0.5, "hybrid": 1, "wfh": 2},
    "social_lifestyle": {"introvert": 0, "balanced": 1, "extrovert": 2},
    "guest_policy": {"no_overnight": 0, "occasional": 1, "frequent": 2},
    "noise_tolerance": {"quiet": 0, "moderate": 1, "lively": 2},
}


def _ordinal_score(val_a: Optional[str], val_b: Optional[str], mapping: Dict[str, float]) -> Optional[float]:
    if not val_a or not val_b:
        return None
    if val_a not in mapping or val_b not in mapping:
        return 75.0 if val_a == val_b else 50.0
    diff = abs(mapping[val_a] - mapping[val_b])
    if diff == 0:
        return 100.0
    if diff <= 1:
        return 72.0
    return 30.0


def _budget_score(prof_a: Any, prof_b: Any) -> float:
    a_min, a_max = prof_a.budget_min, prof_a.budget_max
    b_min, b_max = prof_b.budget_min, prof_b.budget_max
    overlap_start = max(a_min, b_min)
    overlap_end = min(a_max, b_max)
    if overlap_end >= overlap_start:
        union_span = max(a_max, b_max) - min(a_min, b_min)
        if union_span <= 0:
            return 100.0
        overlap_ratio = (overlap_end - overlap_start) / union_span
        return round(min(100.0, 75.0 + 25.0 * overlap_ratio), 1)
    gap = overlap_start - overlap_end
    if gap <= 2500:
        return 58.0
    if gap <= 5000:
        return 35.0
    return 15.0


def _food_score(food_a: Optional[str], food_b: Optional[str]) -> Optional[float]:
    if not food_a or not food_b:
        return None
    if food_a == food_b:
        return 100.0
    if "flexible" in (food_a, food_b):
        return 85.0
    veg_group = {"vegetarian", "vegan"}
    if food_a in veg_group and food_b in veg_group:
        return 92.0
    if ("eggetarian" in (food_a, food_b)) and (food_a in veg_group or food_b in veg_group):
        return 70.0
    return 40.0


def _smoking_pets_score(pref_a: Any, pref_b: Any) -> Optional[float]:
    parts = []
    if pref_a.smoking and pref_b.smoking:
        if pref_a.smoking == pref_b.smoking:
            parts.append(100.0)
        elif "non_smoker" in (pref_a.smoking, pref_b.smoking) and "smoker" in (pref_a.smoking, pref_b.smoking):
            parts.append(20.0)
        else:
            parts.append(65.0)
    if pref_a.pets and pref_b.pets:
        if pref_a.pets == pref_b.pets:
            parts.append(100.0)
        elif "no_pets" in (pref_a.pets, pref_b.pets) and "has_pets" in (pref_a.pets, pref_b.pets):
            parts.append(25.0)
        else:
            parts.append(75.0)
    if not parts:
        return None
    return round(sum(parts) / len(parts), 1)


def _hobbies_score(hobbies_a: List[str], hobbies_b: List[str]) -> Optional[float]:
    set_a = {h.strip().lower() for h in (hobbies_a or []) if h.strip()}
    set_b = {h.strip().lower() for h in (hobbies_b or []) if h.strip()}
    if not set_a or not set_b:
        return None
    shared = len(set_a & set_b)
    union = len(set_a | set_b)
    if union == 0:
        return 50.0
    return round(min(100.0, 40.0 + (shared / max(1, min(len(set_a), len(set_b)))) * 60.0), 1)


def check_hard_filters(user_a: Any, user_b: Any) -> Tuple[bool, List[str]]:
    reasons: List[str] = []
    prof_a, pref_a = user_a.profile, user_a.preferences
    prof_b, pref_b = user_b.profile, user_b.preferences
    if not prof_a or not prof_b:
        return False, ["Incomplete profile"]

    if prof_a.city.lower() != prof_b.city.lower():
        reasons.append("Different target city")

    if pref_a and pref_b:
        if pref_a.strict_non_smoker and pref_b.smoking == "smoker":
            reasons.append("Non-smoking hard filter")
        if pref_b.strict_non_smoker and pref_a.smoking == "smoker":
            reasons.append("Candidate requires non-smoker")
        if pref_a.strict_veg_only and pref_b.food_preference == "non_veg":
            reasons.append("Vegetarian-only hard filter")
        if pref_b.strict_veg_only and pref_a.food_preference == "non_veg":
            reasons.append("Candidate requires vegetarian household")
        if pref_a.strict_budget_cap and prof_b.budget_min > prof_a.budget_max:
            reasons.append("Above strict budget cap")

    return len(reasons) == 0, reasons


def compute_compatibility(user_a: Any, user_b: Any) -> Dict[str, Any]:
    """
    Rule-based weighted compatibility engine with:
    - Hard-filter awareness
    - Skipped-question tolerance (normalizes over answered factors and reports confidence%)
    - Human-readable similarities & friction warnings
    """
    prof_a, pref_a = user_a.profile, user_a.preferences
    prof_b, pref_b = user_b.profile, user_b.preferences

    raw_factors: Dict[str, Optional[float]] = {
        "budget": _budget_score(prof_a, prof_b) if (prof_a and prof_b) else None,
        "routine": _ordinal_score(
            pref_a.sleep_schedule if pref_a else None,
            pref_b.sleep_schedule if pref_b else None,
            ORDINAL_MAP["sleep_schedule"],
        ),
        "cleanliness": _ordinal_score(
            pref_a.cleanliness if pref_a else None,
            pref_b.cleanliness if pref_b else None,
            ORDINAL_MAP["cleanliness"],
        ),
        "food": _food_score(
            pref_a.food_preference if pref_a else None,
            pref_b.food_preference if pref_b else None,
        ),
        "work_style": _ordinal_score(
            pref_a.work_routine if pref_a else None,
            pref_b.work_routine if pref_b else None,
            ORDINAL_MAP["work_routine"],
        ),
        "social_lifestyle": None,
        "smoking_pets": _smoking_pets_score(pref_a, pref_b) if (pref_a and pref_b) else None,
        "hobbies": _hobbies_score(prof_a.hobbies if prof_a else [], prof_b.hobbies if prof_b else []),
    }

    # Combine social, guest policy, and noise tolerance into social_lifestyle
    social_parts = [
        _ordinal_score(pref_a.social_lifestyle if pref_a else None, pref_b.social_lifestyle if pref_b else None, ORDINAL_MAP["social_lifestyle"]),
        _ordinal_score(pref_a.guest_policy if pref_a else None, pref_b.guest_policy if pref_b else None, ORDINAL_MAP["guest_policy"]),
        _ordinal_score(pref_a.noise_tolerance if pref_a else None, pref_b.noise_tolerance if pref_b else None, ORDINAL_MAP["noise_tolerance"]),
    ]
    valid_social = [s for s in social_parts if s is not None]
    if valid_social:
        raw_factors["social_lifestyle"] = round(sum(valid_social) / len(valid_social), 1)

    answered_weight = 0.0
    weighted_sum = 0.0
    factor_scores: Dict[str, Optional[float]] = {}

    for factor, weight in WEIGHTS.items():
        val = raw_factors.get(factor)
        factor_scores[factor] = round(val, 1) if val is not None else None
        if val is not None:
            answered_weight += weight
            weighted_sum += val * weight

    total_score = round(weighted_sum / answered_weight, 1) if answered_weight > 0 else 50.0
    confidence = round(answered_weight * 100)

    # Locality overlap bonus insight
    locs_a = set(prof_a.preferred_localities or [])
    locs_b = set(prof_b.preferred_localities or [])
    shared_localities = sorted(locs_a & locs_b)

    similarities: List[str] = []
    friction_points: List[str] = []

    if factor_scores["budget"] is not None and factor_scores["budget"] >= 75:
        similarities.append("Your monthly rental budgets overlap comfortably.")
    elif factor_scores["budget"] is not None and factor_scores["budget"] < 50:
        friction_points.append("Monthly budget expectations differ slightly — check room split options.")

    if factor_scores["cleanliness"] is not None and factor_scores["cleanliness"] >= 85:
        similarities.append("You both share similar cleanliness standards.")
    elif factor_scores["cleanliness"] is not None and factor_scores["cleanliness"] < 60:
        friction_points.append("Different tidiness habits — agree on a maid/cleaning schedule early.")

    if factor_scores["routine"] is not None and factor_scores["routine"] >= 85:
        similarities.append("You have aligned sleep schedules.")
    elif factor_scores["routine"] is not None and factor_scores["routine"] < 55:
        friction_points.append("Early bird vs night owl sleep schedules — discuss quiet hours.")

    if factor_scores["smoking_pets"] is not None and factor_scores["smoking_pets"] >= 85:
        similarities.append("Aligned on smoking and pet preferences.")
    elif factor_scores["smoking_pets"] is not None and factor_scores["smoking_pets"] < 60:
        friction_points.append("Check smoking or pet boundaries before finalizing.")

    if factor_scores["food"] is not None and factor_scores["food"] >= 85:
        similarities.append("Compatible kitchen & food preferences.")

    if factor_scores["social_lifestyle"] is not None and factor_scores["social_lifestyle"] < 60:
        friction_points.append("Different guest or social energy preferences — talk through visitor rules.")
    elif factor_scores["social_lifestyle"] is not None and factor_scores["social_lifestyle"] >= 80:
        similarities.append("Similar social energy and visitor comfort.")

    if shared_localities:
        similarities.append(f"Both targeting {', '.join(shared_localities[:2])}.")

    if not similarities:
        similarities.append("Partial preference match — complete more quiz items for deeper insights.")

    hard_ok, hard_reasons = check_hard_filters(user_a, user_b)

    return {
        "score": total_score,
        "confidence": confidence,
        "hard_filter_pass": hard_ok,
        "hard_filter_reasons": hard_reasons,
        "factor_scores": factor_scores,
        "similarities": similarities,
        "friction_points": friction_points,
        "shared_localities": shared_localities,
    }


def compute_household_compatibility(viewer: Any, residents: List[Any]) -> Dict[str, Any]:
    """Calculates compatibility against all existing residents in a flat/PG, not just the poster."""
    if not residents:
        return {"score": None, "resident_count": 0, "summary": "No existing resident profiles linked yet."}
    results = [compute_compatibility(viewer, r) for r in residents if r.id != viewer.id]
    if not results:
        return {"score": 100.0, "resident_count": len(residents), "summary": "You are currently a resident of this flat."}
    avg_score = round(sum(r["score"] for r in results) / len(results), 1)
    top_sim = results[0]["similarities"][0] if results[0]["similarities"] else ""
    all_frictions = []
    for r in results:
        all_frictions.extend(r["friction_points"])
    return {
        "score": avg_score,
        "resident_count": len(residents),
        "summary": f"{avg_score}% match with {len(results)} existing resident(s). {top_sim}",
        "friction_notes": list(dict.fromkeys(all_frictions))[:2],
    }


def get_commute_estimate(locality: str, hub_id: Optional[str]) -> Optional[Dict[str, Any]]:
    if not hub_id:
        return None
    mins = COMMUTE_MINUTES.get((locality, hub_id))
    if mins is None:
        return {"hub_id": hub_id, "minutes": 35, "band": "Moderate (30–45 min)"}
    band = "Quick (<20 min)" if mins <= 20 else ("Moderate (20–35 min)" if mins <= 35 else "Long (35+ min)")
    return {"hub_id": hub_id, "minutes": mins, "band": band}
