/**
 * Per-Patient Billing & Payment Ledger (`BillingLedgerPanel`).
 *
 * Groups all cases by permanent `patientId` (`PT-XXXX`) so clinic reception
 * can track total billed, installment payments (UPI / Cash / Card / Insurance),
 * pending balances, record new payments, void entries, and print GST bills.
 */
'use client';

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import {
  IndianRupee,
  Plus,
  Receipt,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  PaymentMethod,
  StoredAppointment,
} from "../../lib/appointmentsStore";
import { IosSelect } from "../ui/IosSelect";
import { IosSegmentedControl } from "../ui/IosSegmentedControl";

type BillingFilter = "all" | "due" | "settled";

interface PatientBillingGroup {
  patientId: string;
  fullName: string;
  phone: string;
  cases: StoredAppointment[];
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
}

interface BillingLedgerPanelProps {
  appointments: StoredAppointment[];
  onAppointmentUpdated: (updated: StoredAppointment) => void;
}

const inputCls =
  "ios-input w-full rounded-xl px-3 py-2 text-xs text-ink outline-none";

export function BillingLedgerPanel({
  appointments,
  onAppointmentUpdated,
}: BillingLedgerPanelProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<BillingFilter>("all");
  const [recordingForCaseId, setRecordingForCaseId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [busyCaseId, setBusyCaseId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const groups = useMemo<PatientBillingGroup[]>(() => {
    const map = new Map<string, PatientBillingGroup>();

    for (const appt of appointments) {
      if (appt.status === "cancelled") continue;
      const key = appt.patientId || appt.phone;
      const medTotal = (appt.pharmacySales ?? []).reduce((s, m) => s + m.total, 0);
      const fee = (appt.treatmentFee ?? appt.basePrice) + medTotal;
      const paid =
        appt.payments && appt.payments.length > 0
          ? appt.payments.reduce((s, p) => s + p.amount, 0)
          : appt.amountPaid !== undefined
            ? appt.amountPaid
            : appt.paymentStatus === "paid"
              ? fee
              : 0;
      const due = Math.max(0, fee - paid);

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          patientId: appt.patientId || "PT-NEW",
          fullName: appt.fullName,
          phone: appt.phone,
          cases: [appt],
          totalBilled: fee,
          totalPaid: paid,
          balanceDue: due,
        });
      } else {
        existing.cases.push(appt);
        existing.totalBilled += fee;
        existing.totalPaid += paid;
        existing.balanceDue += due;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.balanceDue - a.balanceDue);
  }, [appointments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      if (filter === "due" && g.balanceDue <= 0) return false;
      if (filter === "settled" && g.balanceDue > 0) return false;
      if (!q) return true;
      return (
        g.patientId.toLowerCase().includes(q) ||
        g.fullName.toLowerCase().includes(q) ||
        g.phone.toLowerCase().includes(q)
      );
    });
  }, [groups, filter, search]);

  const totals = useMemo(() => {
    return groups.reduce(
      (acc, g) => ({
        billed: acc.billed + g.totalBilled,
        paid: acc.paid + g.totalPaid,
        due: acc.due + g.balanceDue,
      }),
      { billed: 0, paid: 0, due: 0 }
    );
  }, [groups]);

  async function handleRecordPayment(caseId: string, e: FormEvent) {
    e.preventDefault();
    setBusyCaseId(caseId);
    setError(null);
    try {
      const res = await fetch(`/api/clinic/payments/${encodeURIComponent(caseId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          method,
          reference,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not record payment.");
        return;
      }
      onAppointmentUpdated(data.appointment);
      setAmount("");
      setReference("");
      setNote("");
      setRecordingForCaseId(null);
    } finally {
      setBusyCaseId(null);
    }
  }

  async function handleVoidPayment(caseId: string, paymentId: string) {
    setBusyCaseId(caseId);
    setError(null);
    try {
      const res = await fetch(
        `/api/clinic/payments/${encodeURIComponent(caseId)}?paymentId=${encodeURIComponent(paymentId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not void payment.");
        return;
      }
      onAppointmentUpdated(data.appointment);
    } finally {
      setBusyCaseId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Ledger Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs font-medium text-ink-soft">Total Billed</p>
          <p className="mt-1.5 flex items-center text-2xl font-semibold text-ink">
            <IndianRupee className="h-5 w-5" />
            {totals.billed.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs font-medium text-ink-soft">Total Collected</p>
          <p className="mt-1.5 flex items-center text-2xl font-semibold text-emerald-700">
            <IndianRupee className="h-5 w-5" />
            {totals.paid.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs font-medium text-ink-soft">Outstanding Balance</p>
          <p className="mt-1.5 flex items-center text-2xl font-semibold text-amber-700">
            <IndianRupee className="h-5 w-5" />
            {totals.due.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Patient ID (PT-0001), name, or phone..."
            className="ios-input w-full rounded-full py-2.5 pr-4 pl-10 text-xs text-ink outline-none"
          />
        </div>

        <IosSegmentedControl
          layoutId="billing-filter-tabs"
          value={filter}
          onChange={setFilter}
          items={[
            { id: "all", label: `All (${groups.length})` },
            {
              id: "due",
              label: `Balance Due (${groups.filter((g) => g.balanceDue > 0).length})`,
            },
            {
              id: "settled",
              label: `Settled (${groups.filter((g) => g.balanceDue === 0).length})`,
            },
          ]}
        />
      </div>

      {error && (
        <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {/* Per-Patient Billing Cards */}
      {filtered.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
          No patient billing records match your filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((group) => (
            <section key={group.patientId} className="liquid-glass rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {group.patientId}
                  </span>
                  <h3 className="text-base font-semibold text-ink">{group.fullName}</h3>
                  <span className="text-xs text-ink-soft">{group.phone}</span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="text-ink-soft">
                    Billed:{" "}
                    <strong className="text-ink">
                      ₹{group.totalBilled.toLocaleString("en-IN")}
                    </strong>
                  </span>
                  <span className="text-ink-soft">
                    Paid:{" "}
                    <strong className="text-emerald-700">
                      ₹{group.totalPaid.toLocaleString("en-IN")}
                    </strong>
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 font-semibold ${
                      group.balanceDue > 0
                        ? "bg-amber-100/90 text-amber-900"
                        : "bg-emerald-100/90 text-emerald-900"
                    }`}
                  >
                    {group.balanceDue > 0
                      ? `Due: ₹${group.balanceDue.toLocaleString("en-IN")}`
                      : "Fully Paid"}
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {group.cases.map((appt) => {
                  const medTotal = (appt.pharmacySales ?? []).reduce((s, m) => s + m.total, 0);
                  const fee = (appt.treatmentFee ?? appt.basePrice) + medTotal;
                  const txs = appt.payments ?? [];
                  const paid =
                    txs.length > 0
                      ? txs.reduce((s, p) => s + p.amount, 0)
                      : appt.amountPaid !== undefined
                        ? appt.amountPaid
                        : appt.paymentStatus === "paid"
                          ? fee
                          : 0;
                  const due = Math.max(0, fee - paid);
                  const isRecording = recordingForCaseId === appt.id;
                  const isBusy = busyCaseId === appt.id;

                  return (
                    <div
                      key={appt.id}
                      className="rounded-2xl bg-white/75 p-4 ring-1 ring-black/[0.06]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-ink">
                            {appt.customIssue || appt.serviceTitle}{" "}
                            <span className="font-mono text-xs font-normal text-ink-soft">
                              ({appt.referenceId})
                            </span>
                          </p>
                          <p className="text-xs text-ink-soft">
                            Fee: ₹{fee.toLocaleString("en-IN")} · Paid: ₹
                            {paid.toLocaleString("en-IN")} · Balance: ₹
                            {due.toLocaleString("en-IN")}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setError(null);
                              setAmount(due > 0 ? String(due) : "");
                              setRecordingForCaseId(isRecording ? null : appt.id);
                            }}
                            className="liquid-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium text-white"
                          >
                            {isRecording ? (
                              <X className="h-3.5 w-3.5" />
                            ) : (
                              <Plus className="h-3.5 w-3.5" />
                            )}
                            {isRecording ? "Cancel" : "Record Payment"}
                          </button>

                          <Link
                            href={`/reception/print/${encodeURIComponent(appt.id)}?type=invoice`}
                            target="_blank"
                            className="liquid-pill inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium text-ink"
                          >
                            <Receipt className="h-3.5 w-3.5 text-emerald-700" />
                            Print Bill
                          </Link>
                        </div>
                      </div>

                      {/* Itemized Payment Transactions */}
                      {txs.length > 0 && (
                        <ul className="mt-3 space-y-1.5 border-t border-black/[0.06] pt-3">
                          {txs.map((tx) => (
                            <li
                              key={tx.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/[0.03] px-3 py-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-emerald-800">
                                  ₹{tx.amount.toLocaleString("en-IN")}
                                </span>
                                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-ink ring-1 ring-black/[0.06]">
                                  {tx.method}
                                </span>
                                <span className="text-ink-soft">{tx.date}</span>
                                {tx.reference && (
                                  <span className="font-mono text-[11px] text-ink-soft">
                                    Ref: {tx.reference}
                                  </span>
                                )}
                                {tx.note && (
                                  <span className="text-ink-soft">· {tx.note}</span>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleVoidPayment(appt.id, tx.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 hover:underline disabled:opacity-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                Void
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Inline Record Payment Form */}
                      {isRecording && (
                        <form
                          onSubmit={(e) => handleRecordPayment(appt.id, e)}
                          className="mt-3 grid gap-2.5 rounded-2xl bg-zinc-50/90 p-3.5 ring-1 ring-black/[0.07] sm:grid-cols-4"
                        >
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                              Amount (₹) *
                            </span>
                            <input
                              required
                              type="number"
                              min={1}
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              placeholder="1500"
                              className={inputCls}
                            />
                          </label>

                          <div className="block">
                            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                              Payment Mode
                            </span>
                            <IosSelect
                              value={method}
                              onChange={(v) => setMethod(v as PaymentMethod)}
                              options={[
                                { value: "upi", label: "UPI" },
                                { value: "cash", label: "Cash" },
                                { value: "card", label: "Card" },
                                { value: "insurance", label: "Insurance" },
                              ]}
                            />
                          </div>

                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                              UPI / Receipt Ref
                            </span>
                            <input
                              value={reference}
                              onChange={(e) => setReference(e.target.value)}
                              placeholder="e.g., UTR482910"
                              className={inputCls}
                            />
                          </label>

                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                              Note
                            </span>
                            <input
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                              placeholder="1st installment, advance..."
                              className={inputCls}
                            />
                          </label>

                          <div className="sm:col-span-4">
                            <button
                              type="submit"
                              disabled={isBusy}
                              className="liquid-btn rounded-full px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                            >
                              {isBusy ? "Saving..." : "Save Payment"}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
