"use client";

import React, { useEffect, useState } from "react";
import {
  Sparkles,
  Home,
  Users,
  Search,
  Check,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  SkipForward,
  Lock,
  KeyRound,
  X,
} from "lucide-react";
import { apiFetch, setToken } from "@/lib/api";
import { UserSummary } from "@/lib/types";
import Avatar from "./Avatar";

interface DemoAccount {
  id: number;
  email: string;
  name: string;
  role: string;
  organization: string;
  journey_type: string;
  localities: string[];
  avatar_url: string;
}

const LOCALITIES = [
  "Hinjawadi",
  "Wakad",
  "Baner",
  "Balewadi",
  "Kothrud",
  "Viman Nagar",
  "Kharadi",
  "Magarpatta",
];

const HOBBIES = [
  "Gaming",
  "Gym",
  "Reading",
  "Travelling",
  "Cooking",
  "Badminton",
  "Coding",
  "Photography",
  "Music",
  "Coffee",
];

const JOURNEYS = [
  {
    id: "looking_for_room",
    title: "Need a Room / PG",
    desc: "Moving to Pune & need a private/shared room with compatible flatmates.",
    icon: Search,
  },
  {
    id: "looking_for_flatmate",
    title: "Have a Flat, Need Flatmate",
    desc: "Already have a 2BHK/3BHK and looking for someone to share it with.",
    icon: Home,
  },
  {
    id: "create_group",
    title: "Form a Squad Together",
    desc: "Team up with 2–3 compatible people first, then hunt a 3BHK together.",
    icon: Users,
  },
];

export default function AuthOnboardingModal({
  mode,
  currentUser,
  initialError = "",
  onAuthenticated,
  onClose,
}: {
  mode: "auth" | "quiz";
  currentUser: UserSummary | null;
  initialError?: string;
  onAuthenticated: (user: UserSummary) => void;
  onClose?: () => void;
}) {
  const [tab, setTab] = useState<"demo" | "register" | "login">("demo");
  const [demos, setDemos] = useState<DemoAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);

  // OAuth2 pilot consent modal state
  const [oauthConsent, setOauthConsent] = useState<{
    provider: "google" | "github";
    state: string;
    code: string;
    scopes: string[];
  } | null>(null);
  const [oauthEmail, setOauthEmail] = useState("neha.patil@gmail.com");
  const [oauthName, setOauthName] = useState("Neha Patil");

  // Auth form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [age, setAge] = useState(24);
  const [occupation, setOccupation] = useState("Working Professional");
  const [journey, setJourney] = useState("looking_for_room");

  // Quiz state
  const [step, setStep] = useState(1);
  const [selectedLocalities, setSelectedLocalities] = useState<string[]>(
    currentUser?.profile.preferred_localities || ["Hinjawadi", "Wakad"]
  );
  const [budgetMin, setBudgetMin] = useState(currentUser?.profile.budget_min || 9000);
  const [budgetMax, setBudgetMax] = useState(currentUser?.profile.budget_max || 15000);
  const [organization, setOrganization] = useState(currentUser?.profile.organization || "");
  const [bio, setBio] = useState(currentUser?.profile.bio || "");
  const [hobbies, setHobbies] = useState<string[]>(currentUser?.profile.hobbies || ["Gym", "Coffee"]);
  const [journeyQuiz, setJourneyQuiz] = useState(currentUser?.profile.journey_type || "looking_for_room");

  const [prefs, setPrefs] = useState({
    sleep_schedule: currentUser?.preferences.sleep_schedule || ("flexible" as string | null),
    cleanliness: currentUser?.preferences.cleanliness || ("very_tidy" as string | null),
    work_routine: currentUser?.preferences.work_routine || ("hybrid" as string | null),
    food_preference: currentUser?.preferences.food_preference || ("flexible" as string | null),
    social_lifestyle: currentUser?.preferences.social_lifestyle || ("balanced" as string | null),
    guest_policy: currentUser?.preferences.guest_policy || ("occasional" as string | null),
    smoking: currentUser?.preferences.smoking || ("non_smoker" as string | null),
    pets: currentUser?.preferences.pets || ("likes_pets" as string | null),
    noise_tolerance: currentUser?.preferences.noise_tolerance || ("moderate" as string | null),
    strict_non_smoker: currentUser?.preferences.strict_non_smoker || false,
    strict_veg_only: currentUser?.preferences.strict_veg_only || false,
  });

  useEffect(() => {
    if (mode === "auth") {
      apiFetch<DemoAccount[]>("/api/auth/demo-accounts")
        .then(setDemos)
        .catch(() => {});
    }
  }, [mode]);

  const handleStartOAuth = async (provider: "google" | "github") => {
    setLoading(true);
    setError("");
    try {
      const redirectUri = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
      const res = await apiFetch<{
        provider: "google" | "github";
        mode: string;
        authorization_url: string;
        state: string;
        scopes?: string[];
      }>(`/api/auth/oauth/${provider}/authorize?redirect_uri=${encodeURIComponent(redirectUri)}`);

      if (res.mode === "external_oidc" || res.mode === "external_oauth2") {
        if (typeof window !== "undefined") {
          sessionStorage.setItem("flatmate_oauth_provider", provider);
          window.location.href = res.authorization_url;
        }
        return;
      }

      const urlObj = new URL(res.authorization_url);
      setOauthConsent({
        provider,
        state: res.state,
        code: urlObj.searchParams.get("code") || "pilot_auth_code",
        scopes: res.scopes || ["openid", "email", "profile"],
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "OAuth2 initialization failed");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmOAuthExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oauthConsent) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ access_token: string; refresh_token: string; user: UserSummary }>(
        `/api/auth/oauth/${oauthConsent.provider}/exchange`,
        {
          method: "POST",
          body: JSON.stringify({
            code: oauthConsent.code,
            state: oauthConsent.state,
            email: oauthEmail,
            name: oauthName,
          }),
        }
      );
      setToken(res.access_token, res.refresh_token);
      setOauthConsent(null);
      onAuthenticated(res.user);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "OAuth2 exchange failed");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ access_token: string; refresh_token: string; user: UserSummary }>("/api/auth/demo-login", {
        method: "POST",
        body: JSON.stringify({ email: demoEmail }),
      });
      setToken(res.access_token, res.refresh_token);
      onAuthenticated(res.user);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Demo login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (tab === "login") {
        const res = await apiFetch<{ access_token: string; refresh_token: string; user: UserSummary }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        setToken(res.access_token, res.refresh_token);
        onAuthenticated(res.user);
      } else {
        const res = await apiFetch<{ access_token: string; refresh_token: string; user: UserSummary }>("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            name,
            age,
            journey_type: journey,
            occupation_type: occupation,
          }),
        });
        setToken(res.access_token, res.refresh_token);
        onAuthenticated(res.user);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveQuiz = async () => {
    setLoading(true);
    setError("");
    try {
      await apiFetch<UserSummary>("/api/profiles/me", {
        method: "PUT",
        body: JSON.stringify({
          journey_type: journeyQuiz,
          preferred_localities: selectedLocalities,
          budget_min: budgetMin,
          budget_max: budgetMax,
          organization,
          bio,
          hobbies,
        }),
      });
      const updated = await apiFetch<UserSummary>("/api/profiles/me/preferences", {
        method: "PUT",
        body: JSON.stringify(prefs),
      });
      onAuthenticated(updated);
      onClose?.();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save quiz");
    } finally {
      setLoading(false);
    }
  };

  const toggleItem = (list: string[], item: string, setter: (v: string[]) => void) => {
    setter(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  if (mode === "quiz") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
        <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-stone-200 p-6 sm:p-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#E85D3F]">
                Lifestyle Quiz · Step {step} of 3
              </span>
              <h2 className="text-xl font-bold text-zinc-900 mt-0.5">
                {step === 1 && "Where & how are you moving in Pune?"}
                {step === 2 && "Daily Rhythm & Living Habits"}
                {step === 3 && "Food, Guests, Dealbreakers & Hobbies"}
              </h2>
            </div>
            {onClose && (
              <button onClick={onClose} className="text-xs font-semibold text-zinc-500 hover:text-zinc-800">
                Close
              </button>
            )}
          </div>

          <div className="h-1.5 w-full bg-stone-100 rounded-full mb-6 overflow-hidden">
            <div className="h-full bg-[#E85D3F] transition-all" style={{ width: `${(step / 3) * 100}%` }} />
          </div>

          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className="text-xs font-bold uppercase text-zinc-500">Your Journey</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-2">
                  {JOURNEYS.map((j) => {
                    const Icon = j.icon;
                    const active = journeyQuiz === j.id;
                    return (
                      <button
                        key={j.id}
                        type="button"
                        onClick={() => setJourneyQuiz(j.id)}
                        className={`p-3.5 rounded-2xl border text-left transition ${
                          active
                            ? "border-[#E85D3F] bg-[#FFF4F0] ring-1 ring-[#E85D3F]"
                            : "border-stone-200 hover:border-stone-300"
                        }`}
                      >
                        <Icon className={`w-5 h-5 mb-2 ${active ? "text-[#E85D3F]" : "text-zinc-500"}`} />
                        <div className="text-sm font-bold text-zinc-900">{j.title}</div>
                        <div className="text-xs text-zinc-500 mt-1">{j.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase text-zinc-500">
                  Target Pune Neighbourhoods
                </label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {LOCALITIES.map((loc) => {
                    const active = selectedLocalities.includes(loc);
                    return (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => toggleItem(selectedLocalities, loc, setSelectedLocalities)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                          active
                            ? "bg-zinc-900 text-white border-zinc-900"
                            : "bg-white text-zinc-700 border-stone-200 hover:border-stone-400"
                        }`}
                      >
                        {loc}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold uppercase text-zinc-500">
                    Min Monthly Rent (₹)
                  </label>
                  <input
                    type="number"
                    value={budgetMin}
                    onChange={(e) => setBudgetMin(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-zinc-500">
                    Max Monthly Rent (₹)
                  </label>
                  <input
                    type="number"
                    value={budgetMax}
                    onChange={(e) => setBudgetMax(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase text-zinc-500">
                  College or Workplace (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Infosys Phase 2, COEP, PICT"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <QuizChoiceRow
                label="Sleep Schedule"
                value={prefs.sleep_schedule}
                onChange={(v) => setPrefs({ ...prefs, sleep_schedule: v })}
                options={[
                  { id: "early_bird", label: "Early Bird (before 11 PM)" },
                  { id: "flexible", label: "Flexible" },
                  { id: "night_owl", label: "Night Owl (after midnight)" },
                ]}
              />
              <QuizChoiceRow
                label="Cleanliness Standard"
                value={prefs.cleanliness}
                onChange={(v) => setPrefs({ ...prefs, cleanliness: v })}
                options={[
                  { id: "very_tidy", label: "Very Tidy" },
                  { id: "moderate", label: "Moderate" },
                  { id: "relaxed", label: "Relaxed" },
                ]}
              />
              <QuizChoiceRow
                label="Work / Study Routine"
                value={prefs.work_routine}
                onChange={(v) => setPrefs({ ...prefs, work_routine: v })}
                options={[
                  { id: "wfo", label: "Work From Office" },
                  { id: "hybrid", label: "Hybrid" },
                  { id: "wfh", label: "Work From Home" },
                  { id: "student_campus", label: "College Campus" },
                ]}
              />
              <QuizChoiceRow
                label="Noise Tolerance"
                value={prefs.noise_tolerance}
                onChange={(v) => setPrefs({ ...prefs, noise_tolerance: v })}
                options={[
                  { id: "quiet", label: "Quiet & Calm" },
                  { id: "moderate", label: "Moderate" },
                  { id: "lively", label: "Lively / Music Friendly" },
                ]}
              />
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <QuizChoiceRow
                label="Food & Kitchen"
                value={prefs.food_preference}
                onChange={(v) => setPrefs({ ...prefs, food_preference: v })}
                options={[
                  { id: "vegetarian", label: "Vegetarian" },
                  { id: "vegan", label: "Vegan" },
                  { id: "eggetarian", label: "Eggetarian" },
                  { id: "non_veg", label: "Non-Veg" },
                  { id: "flexible", label: "Flexible" },
                ]}
              />
              <QuizChoiceRow
                label="Overnight Guests & Visitors"
                value={prefs.guest_policy}
                onChange={(v) => setPrefs({ ...prefs, guest_policy: v })}
                options={[
                  { id: "no_overnight", label: "Rare / No Overnight" },
                  { id: "occasional", label: "Occasional (with heads-up)" },
                  { id: "frequent", label: "Friends Welcome Often" },
                ]}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <QuizChoiceRow
                  label="Smoking"
                  value={prefs.smoking}
                  onChange={(v) => setPrefs({ ...prefs, smoking: v })}
                  options={[
                    { id: "non_smoker", label: "Non-Smoker" },
                    { id: "outside_only", label: "Balcony / Outside" },
                    { id: "smoker", label: "Smoker" },
                  ]}
                />
                <QuizChoiceRow
                  label="Pets"
                  value={prefs.pets}
                  onChange={(v) => setPrefs({ ...prefs, pets: v })}
                  options={[
                    { id: "no_pets", label: "No Pets" },
                    { id: "likes_pets", label: "Likes Pets" },
                    { id: "has_pets", label: "Has a Pet" },
                  ]}
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
                <div className="text-xs font-bold uppercase text-zinc-500">Hard Dealbreakers</div>
                <label className="flex items-center gap-2 text-sm text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.strict_non_smoker}
                    onChange={(e) => setPrefs({ ...prefs, strict_non_smoker: e.target.checked })}
                  />
                  Must be strictly non-smoking flatmate
                </label>
                <label className="flex items-center gap-2 text-sm text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.strict_veg_only}
                    onChange={(e) => setPrefs({ ...prefs, strict_veg_only: e.target.checked })}
                  />
                  Strictly vegetarian kitchen only
                </label>
              </div>

              <div>
                <label className="text-xs font-bold uppercase text-zinc-500">Hobbies & Vibe</label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {HOBBIES.map((h) => {
                    const active = hobbies.includes(h);
                    return (
                      <button
                        key={h}
                        type="button"
                        onClick={() => toggleItem(hobbies, h, setHobbies)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border ${
                          active ? "bg-[#E85D3F] text-white border-[#E85D3F]" : "bg-white text-zinc-600 border-stone-200"
                        }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase text-zinc-500">Short Bio</label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share your vibe, work routine, and what kind of flatmate you'd enjoy living with..."
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {error && <p className="mt-4 text-sm text-rose-600 font-medium">{error}</p>}

          <div className="mt-6 flex items-center justify-between pt-4 border-t border-stone-100">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="flex items-center gap-1.5 text-sm font-semibold text-zinc-600 hover:text-zinc-900"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
            ) : (
              <div />
            )}
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep(step + 1)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-900 text-white text-sm font-semibold hover:bg-zinc-800 transition"
              >
                Next <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={handleSaveQuiz}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#E85D3F] text-white text-sm font-semibold hover:bg-[#d24e31] transition disabled:opacity-50"
              >
                <Check className="w-4 h-4" /> {loading ? "Saving..." : "Save & Compute Matches"}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#FAF6F2] via-[#F8F7F4] to-[#F3ECE6]">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-5 bg-white rounded-3xl shadow-xl border border-stone-200/80 overflow-hidden">
        {/* Left Hero */}
        <div className="lg:col-span-2 bg-zinc-900 text-white p-7 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-[#FF9C85]">
              <Sparkles className="w-3.5 h-3.5" /> Pune Pilot · System-Hardened
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight mt-4">FlatMate</h1>
            <p className="text-zinc-300 text-sm mt-2 leading-relaxed">
              Don&apos;t just find a room. Find people you can actually live with.
            </p>
            <div className="mt-6 space-y-3 text-xs text-zinc-300">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>OAuth 2.0 / OIDC + Rotating Refresh Tokens + DPDP Privacy</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Users className="w-4 h-4 text-[#FF9C85] shrink-0 mt-0.5" />
                <span>Roommate Squads + 8-Factor Weighted Compatibility Engine</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Home className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span>Cache-Aside, Read-Replica Split & City/Month DB Partitioning</span>
              </div>
            </div>
          </div>
          <div className="pt-6 border-t border-white/10 text-[11px] text-zinc-400">
            Active shard: shard-west-01 (Pune) · Standby: Bengaluru, Mumbai, Hyderabad, Delhi NCR
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="lg:col-span-3 p-6 sm:p-8">
          {/* OAuth 2.0 Buttons */}
          <div className="grid grid-cols-2 gap-2.5 mb-5">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleStartOAuth("google")}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-zinc-800 transition"
            >
              <Lock className="w-3.5 h-3.5 text-[#E85D3F]" /> Continue with Google (OAuth2)
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleStartOAuth("github")}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-zinc-800 transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-zinc-700" /> Continue with GitHub (OAuth2)
            </button>
          </div>

          <div className="flex gap-2 bg-stone-100 p-1 rounded-xl mb-5">
            {[
              { id: "demo", label: "Quick Demo Personas" },
              { id: "register", label: "Create Account" },
              { id: "login", label: "Sign In" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as "demo" | "register" | "login")}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition ${
                  tab === t.id ? "bg-white text-zinc-900 shadow-xs" : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "demo" && (
            <div>
              <p className="text-xs text-zinc-500 mb-3">
                Jump straight into the Pune Pilot as any seeded user to test compatibility scores, OAuth/refresh sessions, cache HIT/MISS, squads, and partitions:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {demos.map((d) => (
                  <button
                    key={d.id}
                    disabled={loading}
                    onClick={() => handleDemoLogin(d.email)}
                    className="flex items-center gap-3 p-3 rounded-2xl border border-stone-200 hover:border-[#E85D3F] hover:bg-[#FFF9F7] text-left transition group"
                  >
                    <Avatar src={d.avatar_url} name={d.name} className="w-11 h-11 rounded-xl shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-zinc-900 truncate group-hover:text-[#E85D3F]">
                        {d.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate">{d.organization}</div>
                      <div className="text-[10px] font-semibold text-zinc-400 mt-0.5">
                        {d.localities.slice(0, 2).join(", ")}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab !== "demo" && (
            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {tab === "register" && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="text-xs font-bold text-zinc-600">Full Name</label>
                      <input
                        required
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Neha Patil"
                        className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-600">Age</label>
                      <input
                        required
                        type="number"
                        min={18}
                        max={75}
                        value={age}
                        onChange={(e) => setAge(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-zinc-600">I am a</label>
                      <select
                        value={occupation}
                        onChange={(e) => setOccupation(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
                      >
                        <option>Working Professional</option>
                        <option>Student</option>
                        <option>Freelancer</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-zinc-600">Goal</label>
                      <select
                        value={journey}
                        onChange={(e) => setJourney(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
                      >
                        <option value="looking_for_room">Looking for a Room</option>
                        <option value="looking_for_flatmate">Have Room, Need Flatmate</option>
                        <option value="create_group">Create a Squad</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="text-xs font-bold text-zinc-600">Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-600">Password</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 4 characters"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-[#E85D3F] text-white font-bold text-sm hover:bg-[#d24e31] transition disabled:opacity-50"
              >
                {loading ? "Please wait..." : tab === "login" ? "Sign In" : "Create Account & Start Quiz"}
              </button>
            </form>
          )}

          {error && <p className="mt-4 text-xs font-semibold text-rose-600">{error}</p>}
        </div>
      </div>

      {/* OAuth 2.0 Consent Screen Simulation (runs real CSRF state + auth-code exchange) */}
      {oauthConsent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleConfirmOAuthExchange}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#E85D3F]" />
                <h3 className="text-base font-extrabold text-zinc-900 capitalize">
                  {oauthConsent.provider} OAuth 2.0 Consent
                </h3>
              </div>
              <button type="button" onClick={() => setOauthConsent(null)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200 text-xs space-y-1">
              <div className="font-bold text-zinc-800">Authorization Code Flow + CSRF State Verified</div>
              <div className="text-zinc-500">
                Scopes requested: <span className="font-mono text-zinc-700">{oauthConsent.scopes.join(", ")}</span>
              </div>
              <div className="text-zinc-500 truncate">
                Code: <span className="font-mono text-zinc-700">{oauthConsent.code}</span>
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">OAuth Account Email</label>
              <input
                type="email"
                required
                value={oauthEmail}
                onChange={(e) => setOauthEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Display Name</label>
              <input
                type="text"
                required
                value={oauthName}
                onChange={(e) => setOauthName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-zinc-900 text-white text-sm font-bold hover:bg-zinc-800"
            >
              {loading ? "Exchanging Code..." : "Approve & Exchange Token"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function QuizChoiceRow({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string | null;
  onChange: (val: string | null) => void;
  options: { id: string; label: string }[];
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold uppercase text-zinc-500">{label}</label>
        <button
          type="button"
          onClick={() => onChange(null)}
          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
            value === null ? "text-[#E85D3F]" : "text-zinc-400 hover:text-zinc-600"
          }`}
        >
          <SkipForward className="w-3 h-3" /> {value === null ? "Skipped" : "Skip"}
        </button>
      </div>
      <div className="flex flex-wrap gap-2 mt-1.5">
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                active
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white text-zinc-700 border-stone-200 hover:border-stone-400"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
