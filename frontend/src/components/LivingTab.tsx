"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileCheck2, Receipt, Plus, CheckCircle2, Clock, Sparkles, Copy, Check } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { LivingPact, SharedExpense } from "@/lib/types";

export default function LivingTab() {
  const [pacts, setPacts] = useState<LivingPact[]>([]);
  const [expenses, setExpenses] = useState<SharedExpense[]>([]);
  const [pendingPerPerson, setPendingPerPerson] = useState(0);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  // Pact form
  const [pactForm, setPactForm] = useState({
    title: "Our Shared Flat Agreement",
    partner_name: "",
    quiet_hours: "11:30 PM – 7:30 AM",
    guest_policy: "Inform 12 hrs ahead; max 2 overnight guests/week",
    cleaning_schedule: "Maid daily for common areas; Sunday tidy check",
    expense_split_rule: "Rent by room size; Wi-Fi, maid & electricity split equally",
    grocery_rule: "Shared staples logged in Split Ledger",
    notice_period_days: 30,
  });

  // Expense form
  const [expForm, setExpForm] = useState({
    title: "",
    category: "Utilities",
    amount: 1000,
    split_among: 2,
    paid_by: "You",
  });

  const load = useCallback(async () => {
    const [pRes, eRes] = await Promise.all([
      apiFetch<{ pacts: LivingPact[] }>("/api/living/pacts"),
      apiFetch<{ expenses: SharedExpense[]; summary: { total_logged: number; pending_per_person: number } }>(
        "/api/living/expenses"
      ),
    ]);
    setPacts(pRes.pacts);
    setExpenses(eRes.expenses);
    setPendingPerPerson(eRes.summary.pending_per_person);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreatePact = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/living/pacts", {
      method: "POST",
      body: JSON.stringify({
        ...pactForm,
        custom_rules: ["Respect WFH call hours", "Clear kitchen sink before sleeping"],
      }),
    });
    load();
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.title.trim()) return;
    await apiFetch("/api/living/expenses", {
      method: "POST",
      body: JSON.stringify(expForm),
    });
    setExpForm({ ...expForm, title: "" });
    load();
  };

  const handleToggleSettled = async (id: number) => {
    try {
      await apiFetch(`/api/living/expenses/${id}/toggle-settled`, { method: "POST" });
      load();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update expense");
    }
  };

  const handleCopyPact = async (p: LivingPact) => {
    const summary = `*${p.title}* (${p.partner_name})\n• Quiet Hours: ${p.quiet_hours}\n• Guest Policy: ${p.guest_policy}\n• Cleaning: ${p.cleaning_schedule}\n• Split Rule: ${p.expense_split_rule}\n• Notice Period: ${p.notice_period_days} days`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedId(p.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setErrorMsg("Could not access clipboard in this browser.");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Shared Living Pact Generator */}
      <div className="lg:col-span-6 space-y-5">
        <div className="bg-white rounded-3xl border border-stone-200 p-6">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E85D3F]">
            <Sparkles className="w-3.5 h-3.5" /> Post-Match Retention Feature
          </div>
          <h2 className="text-xl font-extrabold text-zinc-900 mt-1 flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-zinc-700" /> Shared Living Pact Generator
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            Align on quiet hours, guests, maid schedule, and notice period before move-in day to prevent 90% of roommate disputes.
          </p>

          <form onSubmit={handleCreatePact} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-zinc-600">Agreement Title</label>
                <input
                  required
                  value={pactForm.title}
                  onChange={(e) => setPactForm({ ...pactForm, title: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-600">Flatmate(s)</label>
                <input
                  value={pactForm.partner_name}
                  onChange={(e) => setPactForm({ ...pactForm, partner_name: e.target.value })}
                  placeholder="e.g. Rahul & Siddharth"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-zinc-600">Quiet Hours</label>
                <input
                  value={pactForm.quiet_hours}
                  onChange={(e) => setPactForm({ ...pactForm, quiet_hours: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-600">Move-out Notice (days)</label>
                <input
                  type="number"
                  value={pactForm.notice_period_days}
                  onChange={(e) => setPactForm({ ...pactForm, notice_period_days: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Guest Policy</label>
              <input
                value={pactForm.guest_policy}
                onChange={(e) => setPactForm({ ...pactForm, guest_policy: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Cleaning & Maid Schedule</label>
              <input
                value={pactForm.cleaning_schedule}
                onChange={(e) => setPactForm({ ...pactForm, cleaning_schedule: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800"
            >
              Generate & Save Living Pact
            </button>
          </form>
        </div>

        {/* Saved Pacts */}
        <div className="space-y-3">
          {pacts.map((p) => (
            <div key={p.id} className="bg-white rounded-3xl border border-stone-200 p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-zinc-900">{p.title}</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyPact(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-100 hover:bg-stone-200 text-zinc-700 text-[11px] font-bold"
                  >
                    {copiedId === p.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {copiedId === p.id ? "Copied" : "Copy Pact"}
                  </button>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                    {p.notice_period_days}d notice
                  </span>
                </div>
              </div>
              {errorMsg && <p className="text-xs text-rose-600 font-semibold">{errorMsg}</p>}
              <div className="text-xs text-zinc-500">With: {p.partner_name || "Flatmates"}</div>
              <div className="grid grid-cols-1 gap-1.5 text-xs bg-stone-50 rounded-2xl p-3.5 border border-stone-100">
                <div><span className="font-bold text-zinc-800">Quiet Hours:</span> {p.quiet_hours}</div>
                <div><span className="font-bold text-zinc-800">Guests:</span> {p.guest_policy}</div>
                <div><span className="font-bold text-zinc-800">Cleaning:</span> {p.cleaning_schedule}</div>
                <div><span className="font-bold text-zinc-800">Split Rule:</span> {p.expense_split_rule}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Split-Rent & Shared Expense Ledger */}
      <div className="lg:col-span-6 space-y-5">
        <div className="bg-white rounded-3xl border border-stone-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-zinc-900 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#E85D3F]" /> Shared Expense Ledger
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Track Wi-Fi, maid, electricity & shared groceries effortlessly.
              </p>
            </div>
            <div className="text-right px-3.5 py-2 rounded-2xl bg-[#FFF4F0] border border-[#F8D0C5]">
              <div className="text-[10px] font-bold uppercase text-[#C74427]">Unsettled / Person</div>
              <div className="text-lg font-black text-zinc-900">₹{pendingPerPerson.toLocaleString()}</div>
            </div>
          </div>

          <form onSubmit={handleAddExpense} className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              required
              value={expForm.title}
              onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
              placeholder="Expense (e.g. Cook Salary)"
              className="sm:col-span-5 rounded-xl border border-stone-200 px-3 py-2 text-xs"
            />
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="sm:col-span-3 rounded-xl border border-stone-200 px-2.5 py-2 text-xs bg-white"
            >
              <option>Utilities</option>
              <option>Wi-Fi</option>
              <option>Maid</option>
              <option>Electricity</option>
              <option>Groceries</option>
              <option>Rent</option>
            </select>
            <input
              type="number"
              value={expForm.amount}
              onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })}
              className="sm:col-span-2 rounded-xl border border-stone-200 px-2.5 py-2 text-xs"
            />
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-[#E85D3F] text-white text-xs font-bold py-2 flex items-center justify-center gap-1 hover:bg-[#d24e31]"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>

          <div className="mt-5 space-y-2.5">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="p-3.5 rounded-2xl border border-stone-100 bg-stone-50/60 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-zinc-900">{exp.title}</div>
                  <div className="text-[11px] text-zinc-500">
                    {exp.category} · Total ₹{exp.amount.toLocaleString()} ÷ {exp.split_among} ={" "}
                    <span className="font-bold text-zinc-800">₹{exp.per_person.toLocaleString()}/person</span> · Paid by{" "}
                    {exp.paid_by}
                  </div>
                </div>
                <button
                  onClick={() => handleToggleSettled(exp.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0 ${
                    exp.settled
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                  }`}
                >
                  {exp.settled ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Settled
                    </>
                  ) : (
                    <>
                      <Clock className="w-3.5 h-3.5" /> Mark Settled
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
