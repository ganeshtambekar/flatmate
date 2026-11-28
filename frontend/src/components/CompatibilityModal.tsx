"use client";

import React from "react";
import { X, CheckCircle2, AlertTriangle, Sparkles, ShieldCheck } from "lucide-react";
import { CandidateCard } from "@/lib/types";
import Avatar from "./Avatar";

const FACTOR_LABELS: Record<string, { label: string; weight: string }> = {
  budget: { label: "Budget Overlap", weight: "20%" },
  routine: { label: "Sleep & Daily Routine", weight: "20%" },
  cleanliness: { label: "Cleanliness", weight: "15%" },
  food: { label: "Food & Kitchen", weight: "10%" },
  work_style: { label: "Work / Study Routine", weight: "10%" },
  social_lifestyle: { label: "Social & Guests", weight: "10%" },
  smoking_pets: { label: "Smoking & Pets", weight: "10%" },
  hobbies: { label: "Hobbies & Interests", weight: "5%" },
};

export default function CompatibilityModal({
  candidate,
  onClose,
}: {
  candidate: CandidateCard | null;
  onClose: () => void;
}) {
  if (!candidate) return null;
  const { compatibility, profile, verification } = candidate;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200 p-6">
        <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-4">
          <div className="flex items-center gap-3">
            <Avatar
              src={profile.avatar_url}
              name={profile.name}
              className="w-14 h-14 rounded-2xl border border-stone-200 text-base"
            />
            <div>
              <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                {profile.name}, {profile.age}
                {verification.org_verified && <ShieldCheck className="w-4 h-4 text-emerald-600" />}
              </h3>
              <p className="text-sm text-zinc-500">
                {profile.occupation_type} · {profile.organization}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-stone-100 text-zinc-500 transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Score Header */}
        <div className="mt-5 p-4 rounded-2xl bg-gradient-to-br from-[#FFF4F0] to-[#FEF9F7] border border-[#FADAD0] flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#C74427] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> Weighted Compatibility
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 mt-0.5">
              {Math.round(compatibility.score)}% Match
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-zinc-500">Quiz Confidence</div>
            <div className="text-base font-bold text-zinc-800">{compatibility.confidence}%</div>
            <div className="text-[11px] text-zinc-400">Skipped questions don&apos;t penalize</div>
          </div>
        </div>

        {/* Factor Bars */}
        <div className="mt-5 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Factor-by-Factor Breakdown
          </h4>
          {Object.entries(FACTOR_LABELS).map(([key, meta]) => {
            const val = compatibility.factor_scores[key];
            return (
              <div key={key} className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-zinc-700">
                    {meta.label} <span className="text-zinc-400">({meta.weight})</span>
                  </span>
                  <span className="font-bold text-zinc-900">
                    {val === null || val === undefined ? "Skipped" : `${Math.round(val)}%`}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      val === null || val === undefined
                        ? "bg-stone-300 w-1/4 opacity-40"
                        : val >= 80
                        ? "bg-emerald-500"
                        : val >= 55
                        ? "bg-amber-500"
                        : "bg-rose-500"
                    }`}
                    style={{ width: `${val ?? 25}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Explanations */}
        <div className="mt-6 space-y-3">
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <h5 className="text-xs font-bold text-emerald-800 uppercase tracking-wider mb-2">
              Why You Click
            </h5>
            <ul className="space-y-1.5">
              {compatibility.similarities.map((s, idx) => (
                <li key={idx} className="text-sm text-emerald-950 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>

          {compatibility.friction_points.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-100">
              <h5 className="text-xs font-bold text-amber-800 uppercase tracking-wider mb-2">
                Worth Discussing Before Moving In
              </h5>
              <ul className="space-y-1.5">
                {compatibility.friction_points.map((f, idx) => (
                  <li key={idx} className="text-sm text-amber-950 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
