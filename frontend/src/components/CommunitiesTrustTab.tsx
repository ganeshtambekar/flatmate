"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  ShieldCheck,
  Map,
  CheckCircle2,
  Smartphone,
  Mail,
  BadgeCheck,
  ShieldAlert,
  Lock,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { CommunityItem, UserSummary } from "@/lib/types";

interface LocalityMeta {
  name: string;
  zone: string;
  avg_room_rent: number;
  avg_2bhk: number;
  avg_3bhk: number;
}

export default function CommunitiesTrustTab({
  currentUser,
  onUserUpdated,
}: {
  currentUser: UserSummary;
  onUserUpdated: (user: UserSummary) => void;
}) {
  const [communities, setCommunities] = useState<CommunityItem[]>([]);
  const [localities, setLocalities] = useState<LocalityMeta[]>([]);
  const [reports, setReports] = useState<
    { id: number; reason: string; details: string; status: string; target_user_name: string | null; target_listing_title: string | null }[]
  >([]);
  const [phoneInput, setPhoneInput] = useState("9820099111");
  const [otpInput, setOtpInput] = useState("123456");
  const [orgEmail, setOrgEmail] = useState("");
  const [orgName, setOrgName] = useState(currentUser.profile.organization || "");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const [cRes, mRes, rRes] = await Promise.all([
      apiFetch<{ communities: CommunityItem[] }>("/api/communities"),
      apiFetch<{ localities: LocalityMeta[] }>("/api/communities/meta"),
      apiFetch<{
        reports: {
          id: number;
          reason: string;
          details: string;
          status: string;
          target_user_name: string | null;
          target_listing_title: string | null;
        }[];
      }>("/api/safety/moderation"),
    ]);
    setCommunities(cRes.communities);
    setLocalities(mRes.localities);
    setReports(rRes.reports);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggleCommunity = async (slug: string) => {
    const res = await apiFetch<{ communities: string[] }>(`/api/communities/${slug}/join`, { method: "POST" });
    onUserUpdated({
      ...currentUser,
      profile: { ...currentUser.profile, communities: res.communities },
    });
    load();
  };

  const handleVerifyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await apiFetch<UserSummary>("/api/auth/verify-phone", {
      method: "POST",
      body: JSON.stringify({ phone: phoneInput, otp: otpInput }),
    });
    onUserUpdated(updated);
    setMsg("Phone OTP verified! Trust score updated.");
  };

  const handleVerifyOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await apiFetch<UserSummary>("/api/auth/verify-org", {
      method: "POST",
      body: JSON.stringify({ org_email: orgEmail, organization_name: orgName }),
    });
    onUserUpdated(updated);
    setMsg("Work / College domain verified!");
  };

  const handleVerifyIdDemo = async () => {
    const updated = await apiFetch<UserSummary>("/api/auth/verify-id-demo", { method: "POST" });
    onUserUpdated(updated);
    setMsg("Government ID verification badge granted (Aadhaar number never stored/shown publicly).");
  };

  const handleTogglePrivacy = async () => {
    const updated = await apiFetch<UserSummary>("/api/profiles/me", {
      method: "PUT",
      body: JSON.stringify({ privacy_hide_org: !currentUser.profile.privacy_hide_org }),
    });
    onUserUpdated(updated);
  };

  const handleResolveReport = async (id: number) => {
    await apiFetch(`/api/safety/moderation/${id}/resolve`, { method: "POST" });
    load();
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          {msg}
        </div>
      )}

      {/* Top Grid: Verification & Trust Score + Pune Rent Benchmarks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-3xl border border-stone-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-zinc-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" /> Progressive Trust & Privacy
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Granular verification — badges show exactly what was verified. DPDP-friendly privacy controls.
              </p>
            </div>
            <div className="px-3.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-right">
              <div className="text-[10px] font-bold uppercase text-emerald-700">Trust Score</div>
              <div className="text-xl font-black text-emerald-900">
                {currentUser.verification.trust_score}/100
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {currentUser.verification.badges.map((b) => (
              <span
                key={b}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> {b}
              </span>
            ))}
          </div>

          {/* Phone OTP */}
          {!currentUser.verification.phone_verified && (
            <form onSubmit={handleVerifyPhone} className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
              <div className="text-xs font-bold text-zinc-700 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" /> Verify Mobile OTP (+25 Trust)
              </div>
              <div className="flex gap-2">
                <input
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="10-digit mobile"
                  className="flex-1 rounded-xl border border-stone-200 px-3 py-1.5 text-xs"
                />
                <input
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="OTP (123456)"
                  className="w-24 rounded-xl border border-stone-200 px-3 py-1.5 text-xs"
                />
                <button type="submit" className="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-bold">
                  Verify
                </button>
              </div>
            </form>
          )}

          {/* Work/College Email */}
          <form onSubmit={handleVerifyOrg} className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
            <div className="text-xs font-bold text-zinc-700 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" /> Verify College or Work Email (+25 Trust)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Company / College"
                className="rounded-xl border border-stone-200 px-3 py-1.5 text-xs"
              />
              <input
                type="email"
                required
                value={orgEmail}
                onChange={(e) => setOrgEmail(e.target.value)}
                placeholder="name@infosys.com / .edu"
                className="rounded-xl border border-stone-200 px-3 py-1.5 text-xs"
              />
              <button type="submit" className="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-bold">
                Verify Domain
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {!currentUser.verification.id_verified && (
              <button
                onClick={handleVerifyIdDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold"
              >
                <BadgeCheck className="w-4 h-4" /> Complete DigiLocker / ID Check (Demo)
              </button>
            )}
            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700 cursor-pointer">
              <Lock className="w-3.5 h-3.5 text-zinc-500" />
              <input
                type="checkbox"
                checked={currentUser.profile.privacy_hide_org}
                onChange={handleTogglePrivacy}
              />
              Hide my workplace/college name from public cards
            </label>
          </div>
        </div>

        {/* Pune Neighbourhood Rent & Commute Radar */}
        <div className="lg:col-span-6 bg-white rounded-3xl border border-stone-200 p-6">
          <h2 className="text-lg font-extrabold text-zinc-900 flex items-center gap-2">
            <Map className="w-5 h-5 text-[#E85D3F]" /> Pune Locality Rent Benchmarks
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5 mb-4">
            Illustrative shared-living benchmarks across our 8 pilot Pune neighbourhoods.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-stone-200 text-zinc-400 uppercase text-[10px]">
                  <th className="py-2">Locality</th>
                  <th className="py-2">Corridor</th>
                  <th className="py-2 text-right">Shared Room</th>
                  <th className="py-2 text-right">2BHK</th>
                  <th className="py-2 text-right">3BHK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {localities.map((loc) => (
                  <tr key={loc.name}>
                    <td className="py-2.5 font-bold text-zinc-900">{loc.name}</td>
                    <td className="py-2.5 text-zinc-500">{loc.zone}</td>
                    <td className="py-2.5 text-right font-semibold text-[#E85D3F]">
                      ₹{loc.avg_room_rent.toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right text-zinc-700">₹{loc.avg_2bhk.toLocaleString()}</td>
                    <td className="py-2.5 text-right text-zinc-700">₹{loc.avg_3bhk.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Campus & Tech-Park Communities */}
      <div className="bg-white rounded-3xl border border-stone-200 p-6">
        <h2 className="text-lg font-extrabold text-zinc-900 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-[#E85D3F]" /> Pune Campus & Tech-Park Communities
        </h2>
        <p className="text-xs text-zinc-500 mt-0.5 mb-4">
          Connect with peers from your college or IT corridor. Open to all users — institutional email optional.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {communities.map((c) => {
            const joined = currentUser.profile.communities.includes(c.slug);
            return (
              <div key={c.slug} className="p-4 rounded-2xl border border-stone-200 bg-stone-50/50 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-full bg-zinc-900 text-white text-[10px] font-bold">
                      {c.category} · {c.locality}
                    </span>
                    <span className="text-[11px] font-semibold text-zinc-500">
                      {c.member_count} members · {c.listing_count} flats
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-zinc-900 mt-2">{c.name}</h3>
                  <p className="text-xs text-zinc-600 mt-1">{c.description}</p>
                </div>
                <button
                  onClick={() => handleToggleCommunity(c.slug)}
                  className={`mt-4 w-full py-2 rounded-xl text-xs font-bold transition ${
                    joined
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-white border border-stone-300 text-zinc-800 hover:border-zinc-900"
                  }`}
                >
                  {joined ? "Joined ✓" : "Join Community"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Moderation Queue Preview */}
      <div className="bg-white rounded-3xl border border-stone-200 p-6">
        <h2 className="text-base font-extrabold text-zinc-900 flex items-center gap-2 mb-3">
          <ShieldAlert className="w-5 h-5 text-amber-600" /> Safety & Moderation Queue ({reports.length})
        </h2>
        {reports.length === 0 ? (
          <p className="text-xs text-zinc-500">No open safety reports. Community is healthy!</p>
        ) : (
          <div className="space-y-2">
            {reports.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-2xl border border-stone-100 bg-stone-50 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-bold text-zinc-900">{r.reason}</span>
                  {r.target_user_name && <span className="text-zinc-500"> · User: {r.target_user_name}</span>}
                  {r.target_listing_title && <span className="text-zinc-500"> · Listing: {r.target_listing_title}</span>}
                  {r.details && <div className="text-zinc-500 mt-0.5">{r.details}</div>}
                </div>
                {r.status === "open" ? (
                  <button
                    onClick={() => handleResolveReport(r.id)}
                    className="px-3 py-1.5 rounded-xl bg-zinc-900 text-white font-bold shrink-0"
                  >
                    Mark Reviewed
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold shrink-0">
                    Reviewed
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
