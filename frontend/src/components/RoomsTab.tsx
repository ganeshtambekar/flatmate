"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  MapPin,
  ShieldCheck,
  Calendar,
  Plus,
  Train,
  Calculator,
  Users,
  AlertOctagon,
  Check,
  X,
  Search,
  Clock,
  ShieldAlert,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { PropertyListing } from "@/lib/types";

interface ScheduledVisit {
  id: number;
  listing_id: number;
  listing_title: string;
  locality: string;
  visit_date: string;
  time_slot: string;
  status: string;
  note: string;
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

export default function RoomsTab() {
  const [listings, setListings] = useState<PropertyListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [locality, setLocality] = useState("");
  const [propType, setPropType] = useState("");
  const [maxRent, setMaxRent] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [noBrokerage, setNoBrokerage] = useState(false);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [visits, setVisits] = useState<ScheduledVisit[]>([]);
  const [showVisits, setShowVisits] = useState(false);
  const [selectedCostListing, setSelectedCostListing] = useState<PropertyListing | null>(null);
  const [visitListing, setVisitListing] = useState<PropertyListing | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [toast, setToast] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Visit state
  const [visitDate, setVisitDate] = useState("2026-12-03");
  const [timeSlot, setTimeSlot] = useState("11:00 AM – 12:00 PM");
  const [visitNote, setVisitNote] = useState("");

  // Create listing form state
  const [form, setForm] = useState({
    title: "",
    property_type: "Flat",
    bhk_type: "2BHK",
    locality: "Hinjawadi",
    approx_landmark: "",
    rent_monthly: 12000,
    deposit_amount: 24000,
    brokerage_amount: 0,
    electricity_est: 800,
    wifi_est: 300,
    maintenance_est: 500,
    maid_est: 600,
    furnishing: "Semi-Furnished",
    total_beds: 2,
    occupied_beds: 1,
    description: "",
  });

  const loadListings = useCallback(async (cursor?: number) => {
    if (!cursor) setLoading(true);
    setErrorMsg("");
    try {
      const params = new URLSearchParams();
      if (locality) params.set("locality", locality);
      if (propType) params.set("property_type", propType);
      if (maxRent) params.set("max_rent", maxRent);
      if (noBrokerage) params.set("no_brokerage", "true");
      params.set("limit", "6");
      if (cursor) params.set("cursor", String(cursor));
      const res = await apiFetch<{
        listings: PropertyListing[];
        next_cursor: number | null;
        has_more: boolean;
      }>(`/api/listings?${params.toString()}`);
      setListings((prev) => (cursor ? [...prev, ...res.listings] : res.listings));
      setNextCursor(res.next_cursor);
      setHasMore(res.has_more);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load listings");
    } finally {
      setLoading(false);
    }
  }, [locality, propType, maxRent, noBrokerage]);

  const loadVisits = useCallback(async () => {
    try {
      const res = await apiFetch<{ visits: ScheduledVisit[] }>("/api/listings/visits/me");
      setVisits(res.visits);
    } catch {
      // optional when logged out
    }
  }, []);

  useEffect(() => {
    loadListings();
    loadVisits();
  }, [loadListings, loadVisits]);

  const handleRequestVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitListing) return;
    setErrorMsg("");
    try {
      const res = await apiFetch<{ safety_tip: string }>(`/api/listings/${visitListing.id}/visit`, {
        method: "POST",
        body: JSON.stringify({ visit_date: visitDate, time_slot: timeSlot, note: visitNote }),
      });
      setVisitListing(null);
      setVisitNote("");
      setToast(`Visit requested! ${res.safety_tip}`);
      loadVisits();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to schedule visit");
    }
  };

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      await apiFetch("/api/listings", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          amenities: ["Wi-Fi", "Washing Machine", "Security"],
        }),
      });
      setShowCreate(false);
      setToast("Your room listing is live in the Pune Marketplace!");
      loadListings();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to publish listing");
    }
  };

  const handleReportListing = async (item: PropertyListing) => {
    try {
      await apiFetch("/api/safety/report", {
        method: "POST",
        body: JSON.stringify({
          target_listing_id: item.id,
          reason: "Suspicious or outdated property listing",
          details: `Flagged from Pune Marketplace (${item.title})`,
        }),
      });
      setToast(`Flagged "${item.title}" for safety verification review.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not submit report");
    }
  };

  const filteredListings = listings.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.locality.toLowerCase().includes(q) ||
      item.approx_landmark.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Safety Banner */}
      <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-3 text-xs text-amber-950">
        <AlertOctagon className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Anti-Scam Protection:</span> Never transfer advance token money or share Aadhaar copies before visiting the flat in person and verifying owner/tenant credentials.
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between text-xs font-semibold text-rose-800">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg("")}>Dismiss</button>
        </div>
      )}

      {toast && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between text-xs font-semibold text-emerald-900">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" /> {toast}
          </span>
          <button onClick={() => setToast("")} className="text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter + Create Toolbar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search society, landmark..."
              className="text-xs rounded-xl border border-stone-200 pl-8 pr-3 py-2 bg-stone-50 w-48"
            />
          </div>
          <select
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
            className="text-xs font-semibold rounded-xl border border-stone-200 px-3 py-2 bg-stone-50"
          >
            <option value="">All Pune Localities</option>
            {LOCALITIES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select
            value={propType}
            onChange={(e) => setPropType(e.target.value)}
            className="text-xs font-semibold rounded-xl border border-stone-200 px-3 py-2 bg-stone-50"
          >
            <option value="">All Types (Flat, PG, Room)</option>
            <option value="Flat">Shared Flat</option>
            <option value="PG">Co-Living PG</option>
            <option value="Private Room">Private Room</option>
          </select>
          <select
            value={maxRent}
            onChange={(e) => setMaxRent(e.target.value)}
            className="text-xs font-semibold rounded-xl border border-stone-200 px-3 py-2 bg-stone-50"
          >
            <option value="">Any Budget</option>
            <option value="10000">≤ ₹10,000/mo</option>
            <option value="13000">≤ ₹13,000/mo</option>
            <option value="15000">≤ ₹15,000/mo</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 px-2 cursor-pointer">
            <input
              type="checkbox"
              checked={noBrokerage}
              onChange={(e) => setNoBrokerage(e.target.checked)}
            />
            Zero Brokerage
          </label>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowVisits(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-zinc-800 text-xs font-bold hover:bg-stone-50 transition"
          >
            <Clock className="w-3.5 h-3.5 text-[#E85D3F]" /> My Visits ({visits.length})
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E85D3F] text-white text-xs font-bold hover:bg-[#d24e31] transition"
          >
            <Plus className="w-4 h-4" /> Post Room / PG
          </button>
        </div>
      </div>

      {/* Listings Grid */}
      {loading ? (
        <div className="bg-white rounded-3xl border border-stone-200 p-10 text-center text-sm text-zinc-500">
          Loading Pune listings & calculating true monthly costs...
        </div>
      ) : filteredListings.length === 0 ? (
        <div className="bg-white rounded-3xl border border-stone-200 p-10 text-center space-y-3">
          <div className="text-sm font-bold text-zinc-800">No Pune flats or PGs match these filters</div>
          <p className="text-xs text-zinc-500">Try clearing your locality, budget, or search filter.</p>
          <button
            onClick={() => {
              setLocality("");
              setPropType("");
              setMaxRent("");
              setSearchQuery("");
              setNoBrokerage(false);
            }}
            className="px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredListings.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-3xl border border-stone-200 overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition"
            >
              <div>
                <div className="relative h-44 bg-gradient-to-br from-stone-200 to-stone-300">
                  <img
                    src={item.photos[0] || "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80"}
                    alt={item.title}
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3 flex gap-1.5">
                    <span className="px-2.5 py-1 rounded-full bg-zinc-900/85 text-white text-[11px] font-bold">
                      {item.property_type} · {item.bhk_type}
                    </span>
                    {item.brokerage_amount === 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                        Zero Brokerage
                      </span>
                    )}
                  </div>
                  {item.listing_verified && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/95 text-emerald-700 text-[11px] font-bold flex items-center gap-1 shadow-xs">
                      <ShieldCheck className="w-3.5 h-3.5" /> Verified
                    </span>
                  )}
                </div>

                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-extrabold text-zinc-900 leading-snug">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-xs text-zinc-500 flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-[#E85D3F]" />
                    {item.locality} · {item.approx_landmark}
                  </p>

                  {/* Household Compatibility & Commute */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.household_compatibility.score !== null && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF4F0] text-[#C74427] text-[11px] font-bold">
                        <Users className="w-3 h-3" />
                        {Math.round(item.household_compatibility.score)}% Household Match
                      </span>
                    )}
                    {item.commute_estimate && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 text-[11px] font-semibold">
                        <Train className="w-3 h-3" />
                        ~{item.commute_estimate.minutes} min to hub
                      </span>
                    )}
                  </div>

                  {/* Rent + True Monthly Cost Box */}
                  <div className="mt-4 p-3 rounded-2xl bg-stone-50 border border-stone-100 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-zinc-500">Base Rent</div>
                      <div className="text-lg font-black text-zinc-900">
                        ₹{item.rent_monthly.toLocaleString()}
                        <span className="text-xs font-medium text-zinc-500">/mo</span>
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedCostListing(item)}
                      className="text-right group"
                    >
                      <div className="text-[11px] text-[#E85D3F] font-bold flex items-center justify-end gap-1">
                        <Calculator className="w-3 h-3" /> True Monthly
                      </div>
                      <div className="text-sm font-extrabold text-zinc-900 group-hover:underline">
                        ₹{item.cost_breakdown.total_monthly.toLocaleString()}/mo
                      </div>
                    </button>
                  </div>

                  <p className="mt-3 text-xs text-zinc-600 line-clamp-2">{item.description}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.amenities.slice(0, 3).map((a) => (
                      <span
                        key={a}
                        className="px-2 py-0.5 rounded-md bg-stone-100 text-zinc-600 text-[11px]"
                      >
                        {a}
                      </span>
                    ))}
                    <span className="px-2 py-0.5 rounded-md bg-stone-100 text-zinc-600 text-[11px]">
                      {item.lock_in_months ?? 3}m lock-in · {item.notice_days ?? 30}d notice
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-2 border-t border-stone-100">
                <div className="text-[11px] text-zinc-500">
                  Deposit: <span className="font-bold text-zinc-800">₹{item.deposit_amount.toLocaleString("en-IN")}</span> ·{" "}
                  {item.beds_available} bed left
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleReportListing(item)}
                    title="Report suspicious listing"
                    className="p-2 rounded-xl border border-stone-200 text-zinc-500 hover:text-amber-700 hover:bg-amber-50"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setVisitListing(item)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800 transition"
                  >
                    <Calendar className="w-3.5 h-3.5" /> Request Visit
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {hasMore && nextCursor && (
        <div className="flex justify-center">
          <button
            onClick={() => loadListings(nextCursor)}
            className="px-5 py-2.5 rounded-xl bg-white border border-stone-200 text-xs font-bold text-zinc-800 hover:border-zinc-400"
          >
            Load More Pune Listings
          </button>
        </div>
      )}

      {showVisits && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <h3 className="text-base font-extrabold text-zinc-900">My Scheduled Property Visits</h3>
              <button onClick={() => setShowVisits(false)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            {visits.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                No visits requested yet. Click &quot;Request Visit&quot; on any flat to schedule safely.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {visits.map((v) => (
                  <div key={v.id} className="p-3 rounded-2xl border border-stone-200 bg-stone-50 text-xs">
                    <div className="flex justify-between font-bold text-zinc-900">
                      <span>{v.listing_title}</span>
                      <span className="capitalize text-amber-700">{v.status}</span>
                    </div>
                    <div className="text-zinc-500 mt-0.5">
                      {v.locality} · {v.visit_date} ({v.time_slot})
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Total Cost Calculator Modal */}
      {selectedCostListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="text-base font-extrabold text-zinc-900 flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#E85D3F]" /> True Monthly Cost Breakdown
              </h3>
              <button onClick={() => setSelectedCostListing(null)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <p className="text-xs text-zinc-500 mt-2">{selectedCostListing.title}</p>
            <div className="mt-4 space-y-2 text-sm">
              {[
                ["Monthly Rent", selectedCostListing.cost_breakdown.rent],
                ["Electricity (est.)", selectedCostListing.cost_breakdown.electricity],
                ["High-Speed Wi-Fi", selectedCostListing.cost_breakdown.wifi],
                ["Society Maintenance", selectedCostListing.cost_breakdown.maintenance],
                ["Maid / Housekeeping", selectedCostListing.cost_breakdown.maid],
              ].map(([label, amt]) => (
                <div key={String(label)} className="flex justify-between py-1 border-b border-stone-50">
                  <span className="text-zinc-600">{label}</span>
                  <span className="font-semibold text-zinc-900">₹{Number(amt).toLocaleString()}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 text-base font-black text-zinc-900">
                <span>Estimated Total / Month</span>
                <span className="text-[#E85D3F]">
                  ₹{selectedCostListing.cost_breakdown.total_monthly.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="mt-5 p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-1.5 text-xs">
              <div className="font-bold text-zinc-800">One-Time Move-In Estimate</div>
              <div className="flex justify-between text-zinc-600">
                <span>Refundable Security Deposit</span>
                <span>₹{selectedCostListing.deposit_amount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Brokerage</span>
                <span>₹{selectedCostListing.brokerage_amount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>One-Time Setup / Onboarding</span>
                <span>₹{selectedCostListing.cost_breakdown.setup_cost.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>First Month Rent</span>
                <span>₹{selectedCostListing.cost_breakdown.rent.toLocaleString()}</span>
              </div>
              <div className="flex justify-between font-bold text-zinc-900 pt-1 border-t border-stone-200">
                <span>Total Upfront (incl. Month 1 Rent)</span>
                <span>₹{selectedCostListing.cost_breakdown.move_in_one_time.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Visit Request Modal */}
      {visitListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleRequestVisit}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-zinc-900">Schedule Safe Property Visit</h3>
              <button type="button" onClick={() => setVisitListing(null)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <p className="text-xs text-zinc-500">{visitListing.title} · {visitListing.locality}</p>
            <div>
              <label className="text-xs font-bold text-zinc-600">Preferred Date</label>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Time Slot</label>
              <select
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
              >
                <option>10:00 AM – 11:00 AM</option>
                <option>11:00 AM – 12:00 PM</option>
                <option>4:00 PM – 5:30 PM</option>
                <option>6:00 PM – 7:30 PM</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Intro Note for Host</label>
              <textarea
                rows={2}
                value={visitNote}
                onChange={(e) => setVisitNote(e.target.value)}
                placeholder="Hi! Moving to Pune next week, would love to inspect the room..."
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-zinc-900 text-white text-sm font-bold hover:bg-zinc-800"
            >
              Confirm Visit Request
            </button>
          </form>
        </div>
      )}

      {/* Create Listing Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateListing}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-stone-200 space-y-3.5"
          >
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <h3 className="text-base font-extrabold text-zinc-900">Post a Room, Flat or PG in Pune</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Listing Title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Furnished Room in Wakad 2BHK"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs font-bold text-zinc-600">Type</label>
                <select
                  value={form.property_type}
                  onChange={(e) => setForm({ ...form, property_type: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs bg-white"
                >
                  <option>Flat</option>
                  <option>PG</option>
                  <option>Private Room</option>
                  <option>Hostel</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-600">Config</label>
                <select
                  value={form.bhk_type}
                  onChange={(e) => setForm({ ...form, bhk_type: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs bg-white"
                >
                  <option>1BHK</option>
                  <option>2BHK</option>
                  <option>3BHK</option>
                  <option>Shared PG</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-600">Locality</label>
                <select
                  value={form.locality}
                  onChange={(e) => setForm({ ...form, locality: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs bg-white"
                >
                  {LOCALITIES.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs font-bold text-zinc-600">Rent / mo (₹)</label>
                <input
                  type="number"
                  value={form.rent_monthly}
                  onChange={(e) => setForm({ ...form, rent_monthly: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-600">Deposit (₹)</label>
                <input
                  type="number"
                  value={form.deposit_amount}
                  onChange={(e) => setForm({ ...form, deposit_amount: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-600">Brokerage (₹)</label>
                <input
                  type="number"
                  value={form.brokerage_amount}
                  onChange={(e) => setForm({ ...form, brokerage_amount: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Landmark</label>
              <input
                value={form.approx_landmark}
                onChange={(e) => setForm({ ...form, approx_landmark: e.target.value })}
                placeholder="e.g. 5 mins from Megapolis Circle"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#E85D3F] text-white text-sm font-bold hover:bg-[#d24e31]"
            >
              Publish Listing
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
