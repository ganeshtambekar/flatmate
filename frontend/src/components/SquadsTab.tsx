"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Users, Sparkles, MapPin, Plus, LogOut, UserPlus, Home, Wallet, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { PropertyListing, RoommateGroup } from "@/lib/types";
import Avatar from "./Avatar";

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

export default function SquadsTab() {
  const [groups, setGroups] = useState<RoommateGroup[]>([]);
  const [listings, setListings] = useState<PropertyListing[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [targetBhk, setTargetBhk] = useState("3BHK");
  const [maxMembers, setMaxMembers] = useState(3);
  const [selectedLocs, setSelectedLocs] = useState<string[]>(["Wakad", "Baner"]);
  const [desc, setDesc] = useState("");
  const [shortlistGroupId, setShortlistGroupId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const load = useCallback(async () => {
    try {
      const [gRes, lRes] = await Promise.all([
        apiFetch<{ groups: RoommateGroup[] }>("/api/groups"),
        apiFetch<{ listings: PropertyListing[] }>("/api/listings"),
      ]);
      setGroups(gRes.groups);
      setListings(lRes.listings);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load squads");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      await apiFetch("/api/groups", {
        method: "POST",
        body: JSON.stringify({
          name,
          target_localities: selectedLocs,
          target_bhk: targetBhk,
          max_members: maxMembers,
          description: desc,
        }),
      });
      setShowCreate(false);
      setName("");
      setDesc("");
      load();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create squad");
    }
  };

  const handleJoin = async (id: number) => {
    setErrorMsg("");
    try {
      await apiFetch(`/api/groups/${id}/join`, { method: "POST" });
      load();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not join squad");
    }
  };

  const handleLeave = async (id: number) => {
    setErrorMsg("");
    try {
      await apiFetch(`/api/groups/${id}/leave`, { method: "POST" });
      load();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not leave squad");
    }
  };

  const handleShortlist = async (groupId: number, listingId: number) => {
    setErrorMsg("");
    try {
      await apiFetch(`/api/groups/${groupId}/shortlist`, {
        method: "POST",
        body: JSON.stringify({ listing_id: listingId }),
      });
      setShortlistGroupId(null);
      load();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not shortlist flat");
    }
  };

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between text-xs font-semibold text-rose-800">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg("")}>Dismiss</button>
        </div>
      )}
      <div className="bg-gradient-to-r from-zinc-900 to-zinc-800 text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[#FF9C85] text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" /> Journey C Differentiator
          </span>
          <h2 className="text-xl font-extrabold mt-2">Roommate Squad Builder</h2>
          <p className="text-xs text-zinc-300 mt-1 max-w-xl">
            Don&apos;t hunt an empty 3BHK alone. Team up with 2–4 compatible people first, pool your monthly rental budget, and shortlist apartments together.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E85D3F] text-white text-xs font-bold hover:bg-[#d24e31] shrink-0"
        >
          <Plus className="w-4 h-4" /> Form New Squad
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {groups.map((g) => (
          <div key={g.id} className="bg-white rounded-3xl border border-stone-200 p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#E85D3F]">
                    {g.target_bhk} Hunt · {g.member_count}/{g.max_members} Members
                  </span>
                  <h3 className="text-lg font-extrabold text-zinc-900 mt-0.5">{g.name}</h3>
                </div>
                <div className="text-right px-3 py-1.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Squad Synergy</div>
                  <div className="text-base font-black text-emerald-900">{Math.round(g.synergy_score)}%</div>
                </div>
              </div>

              <p className="text-xs text-zinc-500 flex items-center gap-1.5 mt-2">
                <MapPin className="w-3.5 h-3.5 text-[#E85D3F]" />
                Targeting: {g.target_localities.join(", ")} · Move-in {g.move_in_date}
              </p>

              <p className="text-xs text-zinc-600 mt-3 leading-relaxed">{g.description}</p>

              {/* Pooled Budget Power */}
              <div className="mt-4 p-3 rounded-2xl bg-stone-50 border border-stone-100 flex items-center justify-between text-xs">
                <span className="text-zinc-600 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-zinc-500" /> Pooled Flat Budget
                </span>
                <span className="font-extrabold text-zinc-900">
                  ₹{g.pooled_budget_min.toLocaleString()} – ₹{g.pooled_budget_max.toLocaleString()}/mo
                </span>
              </div>

              {/* Members */}
              <div className="mt-4">
                <div className="text-[11px] font-bold uppercase text-zinc-400 mb-2">
                  Current Squad ({Math.round(g.viewer_compatibility)}% match with you)
                </div>
                <div className="flex flex-wrap gap-2">
                  {g.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200"
                    >
                      <Avatar src={m.profile.avatar_url} name={m.profile.name} className="w-6 h-6 rounded-lg text-[10px]" />
                      <span className="text-xs font-semibold text-zinc-800">{m.profile.name}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shortlisted Flats */}
              <div className="mt-4">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase text-zinc-400">
                    Group Shortlisted Flats ({g.shortlisted_listings.length})
                  </span>
                  {g.is_member && (
                    <button
                      onClick={() => setShortlistGroupId(g.id)}
                      className="text-[11px] font-bold text-[#E85D3F] hover:underline"
                    >
                      + Shortlist Flat
                    </button>
                  )}
                </div>
                {g.shortlisted_listings.length > 0 ? (
                  <div className="space-y-1.5">
                    {g.shortlisted_listings.map((sl) => (
                      <div
                        key={sl.id}
                        className="text-xs px-3 py-2 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-between text-sky-950"
                      >
                        <span className="font-semibold flex items-center gap-1.5 truncate">
                          <Home className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          {sl.title}
                        </span>
                        <span className="font-bold shrink-0 ml-2">₹{sl.rent_monthly.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-400">No flats shortlisted yet.</p>
                )}
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-stone-100 flex justify-end">
              {g.is_member ? (
                <button
                  onClick={() => handleLeave(g.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-zinc-700 hover:bg-stone-50"
                >
                  <LogOut className="w-3.5 h-3.5" /> Leave Squad
                </button>
              ) : (
                <button
                  disabled={g.member_count >= g.max_members}
                  onClick={() => handleJoin(g.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800 disabled:opacity-40"
                >
                  <UserPlus className="w-3.5 h-3.5" />{" "}
                  {g.member_count >= g.max_members ? "Squad Full" : "Join Squad"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Create Group Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-zinc-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#E85D3F]" /> Start a Roommate Squad
              </h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Squad Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Baner Techies 3BHK Hunt"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-zinc-600">Target Flat</label>
                <select
                  value={targetBhk}
                  onChange={(e) => setTargetBhk(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
                >
                  <option>2BHK</option>
                  <option>3BHK</option>
                  <option>4BHK</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-600">Squad Size</label>
                <select
                  value={maxMembers}
                  onChange={(e) => setMaxMembers(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
                >
                  <option value={2}>2 People</option>
                  <option value={3}>3 People</option>
                  <option value={4}>4 People</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Target Pune Localities</label>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {LOCALITIES.map((l) => {
                  const active = selectedLocs.includes(l);
                  return (
                    <button
                      type="button"
                      key={l}
                      onClick={() =>
                        setSelectedLocs(active ? selectedLocs.filter((x) => x !== l) : [...selectedLocs, l])
                      }
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                        active ? "bg-zinc-900 text-white border-zinc-900" : "bg-white text-zinc-600 border-stone-200"
                      }`}
                    >
                      {l}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Squad Vibe & Requirements</label>
              <textarea
                rows={2}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Clean, non-smoking professionals looking for gated society near metro/IT park..."
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#E85D3F] text-white text-sm font-bold hover:bg-[#d24e31]"
            >
              Create Squad
            </button>
          </form>
        </div>
      )}

      {/* Shortlist Flat Picker */}
      {shortlistGroupId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <h3 className="text-base font-extrabold text-zinc-900">Shortlist a Pune Flat for Squad</h3>
              <button onClick={() => setShortlistGroupId(null)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {listings.map((lst) => (
                <button
                  key={lst.id}
                  onClick={() => handleShortlist(shortlistGroupId, lst.id)}
                  className="w-full p-3 rounded-2xl border border-stone-200 hover:border-[#E85D3F] text-left flex justify-between items-center"
                >
                  <div>
                    <div className="text-sm font-bold text-zinc-900">{lst.title}</div>
                    <div className="text-xs text-zinc-500">
                      {lst.locality} · {lst.bhk_type}
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-[#E85D3F]">
                    ₹{lst.rent_monthly.toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
