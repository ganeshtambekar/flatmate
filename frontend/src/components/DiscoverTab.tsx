"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Heart,
  X,
  Star,
  MapPin,
  Briefcase,
  ShieldCheck,
  Sparkles,
  RotateCcw,
  SlidersHorizontal,
  MessageCircle,
  Home,
  Info,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { CandidateCard } from "@/lib/types";
import CompatibilityModal from "./CompatibilityModal";
import Avatar from "./Avatar";

const LOCALITIES = [
  "",
  "Hinjawadi",
  "Wakad",
  "Baner",
  "Balewadi",
  "Kothrud",
  "Viman Nagar",
  "Kharadi",
  "Magarpatta",
];

const JOURNEY_LABELS: Record<string, string> = {
  looking_for_room: "Needs a Room",
  looking_for_flatmate: "Has a Flat / Room",
  create_group: "Forming a Squad",
};

export default function DiscoverTab({
  onOpenChat,
}: {
  onOpenChat: (conversationId?: number) => void;
}) {
  const [candidates, setCandidates] = useState<CandidateCard[]>([]);
  const [matches, setMatches] = useState<
    { match_id: number; conversation_id: number | null; user: CandidateCard; compatibility: CandidateCard["compatibility"] }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [locality, setLocality] = useState("");
  const [journeyFilter, setJourneyFilter] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [selectedForDetail, setSelectedForDetail] = useState<CandidateCard | null>(null);
  const [mutualPopup, setMutualPopup] = useState<{
    name: string;
    avatar: string;
    score: number;
    conversationId: number | null;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (locality) params.set("locality", locality);
      if (journeyFilter) params.set("journey_type", journeyFilter);
      if (verifiedOnly) params.set("verified_only", "true");
      const [candRes, matchRes] = await Promise.all([
        apiFetch<{ candidates: CandidateCard[] }>(`/api/discovery/candidates?${params.toString()}`),
        apiFetch<{
          matches: {
            match_id: number;
            conversation_id: number | null;
            user: CandidateCard;
            compatibility: CandidateCard["compatibility"];
          }[];
        }>("/api/discovery/matches"),
      ]);
      setCandidates(candRes.candidates);
      setMatches(matchRes.matches);
    } finally {
      setLoading(false);
    }
  }, [locality, journeyFilter, verifiedOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSwipe = useCallback(async (candidate: CandidateCard, action: "pass" | "like" | "super_like") => {
    setCandidates((prev) => prev.filter((c) => c.id !== candidate.id));
    try {
      const res = await apiFetch<{
        is_mutual_match: boolean;
        conversation_id: number | null;
      }>("/api/discovery/swipe", {
        method: "POST",
        headers: {
          "Idempotency-Key": `swipe-${candidate.id}-${action}-${Date.now()}`,
        },
        body: JSON.stringify({ target_user_id: candidate.id, action }),
      });
      if (res.is_mutual_match) {
        setMutualPopup({
          name: candidate.profile.name,
          avatar: candidate.profile.avatar_url,
          score: candidate.compatibility.score,
          conversationId: res.conversation_id,
        });
        loadData();
      }
    } catch {
      loadData();
    }
  }, [loadData]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (selectedForDetail || mutualPopup || candidates.length === 0) return;
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSwipe(candidates[0], "pass");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSwipe(candidates[0], "like");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [candidates, selectedForDetail, mutualPopup, handleSwipe]);

  const handleResetPasses = async () => {
    await apiFetch("/api/discovery/reset-passes", { method: "POST" });
    loadData();
  };

  const topCard = candidates[0] || null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Main Swipe Deck */}
      <div className="lg:col-span-8 space-y-4">
        {/* Filter Bar */}
        <div className="bg-white rounded-2xl border border-stone-200 p-3.5 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-500">
            <SlidersHorizontal className="w-4 h-4" /> Filters:
          </div>
          <select
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
            className="text-xs font-semibold rounded-xl border border-stone-200 px-3 py-1.5 bg-stone-50"
          >
            <option value="">All Pune Localities</option>
            {LOCALITIES.filter(Boolean).map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select
            value={journeyFilter}
            onChange={(e) => setJourneyFilter(e.target.value)}
            className="text-xs font-semibold rounded-xl border border-stone-200 px-3 py-1.5 bg-stone-50"
          >
            <option value="">All Journeys</option>
            <option value="looking_for_flatmate">Has Flat / Room</option>
            <option value="looking_for_room">Needs Room</option>
            <option value="create_group">Forming a Squad</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
            />
            Verified Org / ID Only
          </label>
        </div>

        {/* Active Card */}
        {loading ? (
          <div className="bg-white rounded-3xl border border-stone-200 p-12 text-center text-sm text-zinc-500">
            Calculating Pune flatmate compatibility...
          </div>
        ) : topCard ? (
          <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="p-6 sm:p-7">
              {/* Top Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Avatar
                    src={topCard.profile.avatar_url}
                    name={topCard.profile.name}
                    className="w-20 h-20 rounded-2xl border border-stone-200 text-xl"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-2xl font-extrabold text-zinc-900">
                        {topCard.profile.name}, {topCard.profile.age}
                      </h2>
                      {topCard.verification.org_verified && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {topCard.verification.org_domain || "Verified"}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-600 flex items-center gap-1.5 mt-1">
                      <Briefcase className="w-3.5 h-3.5 text-zinc-400" />
                      {topCard.profile.occupation_type} · {topCard.profile.organization}
                    </p>
                    <p className="text-xs text-zinc-500 flex items-center gap-1.5 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-[#E85D3F]" />
                      {topCard.profile.preferred_localities.join(", ")} · Budget ₹
                      {topCard.profile.budget_min.toLocaleString()}–₹
                      {topCard.profile.budget_max.toLocaleString()}/mo
                    </p>
                  </div>
                </div>

                {/* Compatibility Score Pill */}
                <button
                  onClick={() => setSelectedForDetail(topCard)}
                  className="shrink-0 p-4 rounded-2xl bg-gradient-to-br from-[#FFF4F0] to-[#FCECE7] border border-[#F8D0C5] text-left hover:shadow-md transition group"
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#C74427] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> Compatibility
                  </div>
                  <div className="text-3xl font-black text-zinc-900 mt-0.5">
                    {Math.round(topCard.compatibility.score)}%
                  </div>
                  <div className="text-[11px] font-semibold text-zinc-600 flex items-center gap-1 mt-0.5 group-hover:text-[#E85D3F]">
                    <Info className="w-3 h-3" /> View {topCard.compatibility.confidence}% confidence breakdown
                  </div>
                </button>
              </div>

              {/* Badges & Journey */}
              <div className="flex flex-wrap gap-2 mt-5">
                <span className="px-3 py-1 rounded-full bg-zinc-900 text-white text-xs font-semibold">
                  {JOURNEY_LABELS[topCard.profile.journey_type] || topCard.profile.journey_type}
                </span>
                {topCard.preferences.sleep_schedule && (
                  <span className="px-3 py-1 rounded-full bg-stone-100 text-zinc-700 text-xs font-medium capitalize">
                    {topCard.preferences.sleep_schedule.replace("_", " ")}
                  </span>
                )}
                {topCard.preferences.cleanliness && (
                  <span className="px-3 py-1 rounded-full bg-stone-100 text-zinc-700 text-xs font-medium capitalize">
                    {topCard.preferences.cleanliness.replace("_", " ")}
                  </span>
                )}
                {topCard.preferences.smoking && (
                  <span className="px-3 py-1 rounded-full bg-stone-100 text-zinc-700 text-xs font-medium capitalize">
                    {topCard.preferences.smoking.replace("_", " ")}
                  </span>
                )}
                {topCard.preferences.food_preference && (
                  <span className="px-3 py-1 rounded-full bg-stone-100 text-zinc-700 text-xs font-medium capitalize">
                    {topCard.preferences.food_preference.replace("_", " ")}
                  </span>
                )}
                {topCard.profile.hobbies.slice(0, 4).map((h) => (
                  <span
                    key={h}
                    className="px-3 py-1 rounded-full bg-[#FFF7F5] text-[#C74427] border border-[#FADAD0] text-xs font-medium"
                  >
                    {h}
                  </span>
                ))}
              </div>

              {/* Bio */}
              <p className="mt-4 text-sm text-zinc-700 leading-relaxed bg-stone-50 rounded-2xl p-4 border border-stone-100">
                {topCard.profile.bio || "Looking for a compatible flatmate in Pune."}
              </p>

              {/* Has Room Callout */}
              {topCard.has_listing && (
                <div className="mt-4 p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-sm text-sky-950">
                    <Home className="w-4 h-4 text-sky-600 shrink-0" />
                    <div>
                      <span className="font-bold">Has an available room:</span> {topCard.has_listing.title} (
                      {topCard.has_listing.locality} · ₹{topCard.has_listing.rent_monthly.toLocaleString()}/mo)
                    </div>
                  </div>
                </div>
              )}

              {/* Compatibility Explanations */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100">
                  <div className="text-[11px] font-bold uppercase text-emerald-800 mb-1.5">
                    Top Similarities
                  </div>
                  {topCard.compatibility.similarities.slice(0, 2).map((s, idx) => (
                    <div key={idx} className="text-xs text-emerald-950 flex items-start gap-1.5 mt-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </div>
                  ))}
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-100">
                  <div className="text-[11px] font-bold uppercase text-amber-800 mb-1.5">
                    Heads Up / Discuss Early
                  </div>
                  {topCard.compatibility.friction_points.length > 0 ? (
                    topCard.compatibility.friction_points.slice(0, 2).map((f, idx) => (
                      <div key={idx} className="text-xs text-amber-950 flex items-start gap-1.5 mt-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-amber-900">No major lifestyle conflicts detected!</div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-6 flex items-center justify-center gap-4 pt-4 border-t border-stone-100">
                <button
                  onClick={() => handleSwipe(topCard, "pass")}
                  className="flex items-center gap-2 px-6 py-3 rounded-2xl border border-stone-200 bg-white text-zinc-700 font-bold text-sm hover:bg-stone-50 transition"
                >
                  <X className="w-5 h-5 text-zinc-500" /> Pass
                </button>
                <button
                  onClick={() => handleSwipe(topCard, "super_like")}
                  className="flex items-center gap-2 px-5 py-3 rounded-2xl border border-amber-300 bg-amber-50 text-amber-800 font-bold text-sm hover:bg-amber-100 transition"
                >
                  <Star className="w-5 h-5 text-amber-500 fill-amber-400" /> Super Match
                </button>
                <button
                  onClick={() => handleSwipe(topCard, "like")}
                  className="flex items-center gap-2 px-7 py-3 rounded-2xl bg-[#E85D3F] text-white font-bold text-sm hover:bg-[#d24e31] shadow-md shadow-[#E85D3F]/20 transition"
                >
                  <Heart className="w-5 h-5 fill-white" /> Like & Connect
                </button>
              </div>
            </div>
            <div className="px-6 py-2.5 bg-stone-50 border-t border-stone-100 text-[11px] text-zinc-400 flex justify-between">
              <span>{candidates.length} compatible profile(s) in queue</span>
              <span>Mutual match required before messaging</span>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-stone-200 p-12 text-center">
            <Sparkles className="w-10 h-10 text-[#E85D3F] mx-auto mb-3" />
            <h3 className="text-lg font-bold text-zinc-900">You&apos;ve seen all matching profiles</h3>
            <p className="text-sm text-zinc-500 mt-1">
              Relax your filters or revisit profiles you previously passed on.
            </p>
            <button
              onClick={handleResetPasses}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-900 text-white text-sm font-semibold hover:bg-zinc-800"
            >
              <RotateCcw className="w-4 h-4" /> Bring Back Passed Profiles
            </button>
          </div>
        )}
      </div>

      {/* Right Column: Mutual Matches */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white rounded-3xl border border-stone-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-extrabold text-zinc-900">Mutual Matches</h3>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FFF4F0] text-[#E85D3F] text-xs font-bold">
              {matches.length}
            </span>
          </div>
          {matches.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Like profiles on the left — when they like you back, chat unlocks here!
            </p>
          ) : (
            <div className="space-y-3">
              {matches.map((m) => (
                <div
                  key={m.match_id}
                  className="p-3 rounded-2xl border border-stone-100 bg-stone-50/70 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={m.user.profile.avatar_url}
                      name={m.user.profile.name}
                      className="w-11 h-11 rounded-xl border border-stone-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-zinc-900 truncate">
                        {m.user.profile.name}
                      </div>
                      <div className="text-[11px] font-semibold text-emerald-700">
                        {Math.round(m.compatibility.score)}% match · {m.user.profile.preferred_localities[0]}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenChat(m.conversation_id || undefined)}
                    className="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 flex items-center gap-1 shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Chat
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <CompatibilityModal candidate={selectedForDetail} onClose={() => setSelectedForDetail(null)} />

      {mutualPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-7 text-center shadow-2xl border border-stone-200">
            <div className="w-16 h-16 rounded-full bg-[#FFF4F0] flex items-center justify-center mx-auto mb-3">
              <Heart className="w-8 h-8 text-[#E85D3F] fill-[#E85D3F]" />
            </div>
            <h3 className="text-xl font-black text-zinc-900">It&apos;s a Flatmate Match!</h3>
            <p className="text-sm text-zinc-600 mt-1">
              You and <span className="font-bold">{mutualPopup.name}</span> are a{" "}
              <span className="font-bold text-[#E85D3F]">{Math.round(mutualPopup.score)}%</span> lifestyle match.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setMutualPopup(null)}
                className="flex-1 py-2.5 rounded-xl border border-stone-200 text-sm font-semibold text-zinc-700"
              >
                Keep Swiping
              </button>
              <button
                onClick={() => {
                  const cid = mutualPopup.conversationId;
                  setMutualPopup(null);
                  onOpenChat(cid || undefined);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#E85D3F] text-white text-sm font-bold"
              >
                Say Hello
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
