/**
 * Pharmacy Billing & Payment Completion Panel (`BillingLedgerPanel`).
 *
 * No partial/due system — patients pay in full at the Pharmacy counter.
 * Pharmacy staff choose payment mode (UPI / Cash / Card / Insurance),
 * flip the Apple iOS "Payment Completed" switch ON, send the bill via WhatsApp,
 * or print the combined Bill + Prescription sheet.
 */
'use client';

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  IndianRupee,
  MessageCircle,
  Receipt,
  Search,
} from "lucide-react";
import type {
  PaymentMethod,
  StoredAppointment,
} from "../../lib/appointmentsStore";
import { calculateCaseBill } from "../../lib/billingSummary";
import { sortCases, type CaseSortOrder } from "../../lib/sortCases";
import { IosSelect } from "../ui/IosSelect";
import { IosSwitch, IosTabTransition } from "../ui/IosMotion";

const SORT_OPTIONS = [
  { value: "schedule-asc", label: "Date & Time (Earliest)" },
  { value: "schedule-desc", label: "Date & Time (Latest)" },
  { value: "created-desc", label: "Newest Booked" },
  { value: "patient-id", label: "Patient ID (PT-0001 →)" },
];

interface BillingLedgerPanelProps {
  appointments: StoredAppointment[];
  onAppointmentUpdated: (updated: StoredAppointment) => void;
}

function formatPaidTimestamp(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function BillingLedgerPanel({
  appointments,
  onAppointmentUpdated,
}: BillingLedgerPanelProps) {
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<CaseSortOrder>("schedule-asc");
  const [selectedModes, setSelectedModes] = useState<Record<string, PaymentMethod>>({});
  const [optimisticPaid, setOptimisticPaid] = useState<Record<string, boolean>>({});
  const [busyCaseId, setBusyCaseId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [billNotice, setBillNotice] = useState<{
    caseId: string;
    ok: boolean;
    text: string;
    fallbackUrl?: string;
  } | null>(null);

  const activeCases = useMemo(
    () => appointments.filter((a) => a.status !== "cancelled"),
    [appointments]
  );

  const stats = useMemo(() => {
    let totalCollected = 0;
    let paidCount = 0;
    let pendingCount = 0;

    for (const appt of activeCases) {
      const grandTotal = calculateCaseBill(appt).grandTotal;
      if (appt.paymentStatus === "paid") {
        paidCount += 1;
        totalCollected += appt.amountPaid ?? grandTotal;
      } else {
        pendingCount += 1;
      }
    }

    return { totalCollected, paidCount, pendingCount };
  }, [activeCases]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = activeCases.filter((a) => {
      if (!q) return true;
      return (
        (a.patientId || "").toLowerCase().includes(q) ||
        a.fullName.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        a.referenceId.toLowerCase().includes(q)
      );
    });
    return sortCases(matched, sortOrder);
  }, [activeCases, sortOrder, search]);

  async function handleTogglePaid(appt: StoredAppointment, nextPaid: boolean) {
    setOptimisticPaid((prev) => ({ ...prev, [appt.id]: nextPaid }));
    setBusyCaseId(appt.id);
    setError(null);
    setBillNotice(null);
    try {
      const method = selectedModes[appt.id] ?? appt.paymentMethod ?? "upi";
      const res = await fetch(`/api/clinic/payments/${encodeURIComponent(appt.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paid: nextPaid, method }),
      });
      const data = (await res.json()) as {
        error?: string;
        appointment?: StoredAppointment;
        whatsappAutoSend?: {
          ok?: boolean;
          to?: string;
          error?: string;
          fallbackWaUrl?: string;
        } | null;
      };
      if (!res.ok || !data.appointment) {
        setError(data.error || "Could not update payment status.");
        return;
      }
      onAppointmentUpdated(data.appointment);

      if (nextPaid && data.whatsappAutoSend) {
        if (data.whatsappAutoSend.ok) {
          setBillNotice({
            caseId: appt.id,
            ok: true,
            text: `Payment completed · Bill + Prescription auto-sent via WhatsApp to +${data.whatsappAutoSend.to}`,
          });
        } else {
          setBillNotice({
            caseId: appt.id,
            ok: false,
            text: `Payment completed · ${data.whatsappAutoSend.error || "Automatic WhatsApp bill could not be sent. You can share it manually."}`,
            fallbackUrl: data.whatsappAutoSend.fallbackWaUrl,
          });
        }
      }
    } catch {
      setError("Network error while updating payment status.");
    } finally {
      setOptimisticPaid((prev) => {
        const next = { ...prev };
        delete next[appt.id];
        return next;
      });
      setBusyCaseId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs font-medium text-ink-soft">Total Collected</p>
          <p className="mt-1.5 flex items-center text-2xl font-semibold text-emerald-700">
            <IndianRupee className="h-5 w-5" />
            {stats.totalCollected.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs font-medium text-ink-soft">Payments Completed</p>
          <p className="mt-1.5 text-2xl font-semibold text-ink">{stats.paidCount}</p>
        </div>
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs font-medium text-ink-soft">Awaiting Payment</p>
          <p className="mt-1.5 text-2xl font-semibold text-amber-700">{stats.pendingCount}</p>
        </div>
      </div>

      {/* Search & Date/Time Sort (no Paid/Unpaid sorting) */}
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

        <IosSelect
          variant="pill"
          align="right"
          prefix="Sort:"
          ariaLabel="Sort billing cases by date and time"
          value={sortOrder}
          onChange={(v) => setSortOrder(v as CaseSortOrder)}
          options={SORT_OPTIONS}
          className="w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto"
          menuClassName="min-w-[230px]"
        />
      </div>

      {error && (
        <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {/* Case Billing Cards */}
      {filtered.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
          No patient billing records match your filter.
        </div>
      ) : (
        <IosTabTransition tabKey={sortOrder}>
        <div className="space-y-3.5">
          {filtered.map((appt) => {
            const bill = calculateCaseBill(appt);
            const treatmentCost = bill.treatmentFee;
            const sales = appt.pharmacySales ?? [];
            const medTotal = bill.totalMedicinesCost;
            const grandTotal = bill.grandTotal;
            const isPaid =
              appt.id in optimisticPaid
                ? optimisticPaid[appt.id]
                : appt.paymentStatus === "paid";
            const latestTx = appt.payments?.[appt.payments.length - 1];
            const currentMode = selectedModes[appt.id] ?? appt.paymentMethod ?? "upi";
            const isBusy = busyCaseId === appt.id;

            return (
              <article key={appt.id} className="liquid-glass rounded-3xl p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {appt.patientId}
                      </span>
                      <span className="font-mono text-xs text-ink-soft">
                        {appt.referenceId}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isPaid
                            ? "bg-emerald-100/90 text-emerald-900"
                            : "bg-amber-100/90 text-amber-900"
                        }`}
                      >
                        {isPaid ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {isPaid ? "Payment Completed" : "Pending Payment"}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          appt.billSentStatus === "sent"
                            ? "bg-sky-100/90 text-sky-900"
                            : appt.billSentStatus === "failed"
                              ? "bg-red-100/80 text-red-800"
                              : "bg-black/[0.05] text-ink-soft"
                        }`}
                      >
                        {appt.billSentStatus === "sent"
                          ? `✓ Bill Sent to Patient${appt.billSentAt ? ` · ${formatPaidTimestamp(appt.billSentAt)}` : ""}`
                          : appt.billSentStatus === "failed"
                            ? "✕ Bill Send Failed"
                            : "Bill Not Sent"}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-ink">
                      {appt.fullName}{" "}
                      <span className="text-xs font-normal text-ink-soft">· {appt.phone}</span>
                    </h3>

                    <p className="text-xs text-ink-soft">
                      Treatment: <strong className="text-ink">₹{treatmentCost.toLocaleString("en-IN")}</strong>
                      {bill.prescribedMedTotal > 0 && (
                        <>
                          {" "}· Prescribed Meds:{" "}
                          <strong className="text-ink">
                            ₹{bill.prescribedMedTotal.toLocaleString("en-IN")}
                          </strong>
                        </>
                      )}
                      {bill.counterMedTotal > 0 && (
                        <>
                          {" "}· Counter Meds:{" "}
                          <strong className="text-ink">
                            ₹{bill.counterMedTotal.toLocaleString("en-IN")}
                          </strong>
                        </>
                      )}
                      {medTotal === 0 && bill.prescribedItems.length > 0 && (
                        <>
                          {" "}·{" "}
                          <span className="font-medium text-amber-700">
                            Rx prices pending in Counter
                          </span>
                        </>
                      )}{" "}
                      · Total Bill:{" "}
                      <strong className="text-sm text-ink">
                        ₹{grandTotal.toLocaleString("en-IN")}
                      </strong>
                    </p>

                    {(bill.prescribedItems.length > 0 || sales.length > 0) && (
                      <div className="mt-2 rounded-xl bg-white/80 px-3 py-2 text-[11px] ring-1 ring-black/[0.05]">
                        <p className="font-semibold text-ink-soft">Itemized Medicines:</p>
                        <ul className="mt-1 space-y-0.5 text-ink">
                          {bill.prescribedItems.map((rx) => (
                            <li key={rx.id} className="flex items-center justify-between gap-2">
                              <span>
                                <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-semibold text-purple-900">
                                  {rx.medicineType}
                                </span>{" "}
                                {rx.medicine} {rx.dosage} (Qty: {rx.quantity})
                              </span>
                              <span className="font-semibold">
                                {rx.isPriced
                                  ? `₹${rx.totalPrice.toLocaleString("en-IN")}`
                                  : "Price pending"}
                              </span>
                            </li>
                          ))}
                          {sales.map((s) => (
                            <li key={s.id} className="flex items-center justify-between gap-2">
                              <span>
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                                  Counter
                                </span>{" "}
                                {s.medicineName} (Qty: {s.quantity})
                              </span>
                              <span className="font-semibold">
                                ₹{s.total.toLocaleString("en-IN")}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {isPaid && latestTx && (
                      <p className="text-[11px] font-medium text-emerald-700">
                        ✓ Paid ₹{latestTx.amount.toLocaleString("en-IN")} via{" "}
                        {latestTx.method.toUpperCase()} on{" "}
                        {formatPaidTimestamp(latestTx.recordedAt)}
                      </p>
                    )}
                  </div>

                  {/* Pharmacy Payment Completed Toggle & Bill Actions */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="w-28">
                      <IosSelect
                        variant="pill"
                        ariaLabel={`Payment mode for ${appt.fullName}`}
                        disabled={isBusy}
                        value={currentMode}
                        onChange={(v) =>
                          setSelectedModes((prev) => ({
                            ...prev,
                            [appt.id]: v as PaymentMethod,
                          }))
                        }
                        options={[
                          { value: "upi", label: "UPI" },
                          { value: "cash", label: "Cash" },
                          { value: "card", label: "Card" },
                          { value: "insurance", label: "Insurance" },
                        ]}
                        className="w-full [&>button]:w-full"
                        menuClassName="min-w-[130px]"
                      />
                    </div>

                    <div className="flex items-center gap-2 rounded-full bg-white/85 px-3.5 py-1.5 ring-1 ring-black/[0.07]">
                      <span className="text-xs font-semibold text-ink">
                        {isPaid ? "Paid" : "Mark Paid"}
                      </span>
                      <IosSwitch
                        checked={isPaid}
                        disabled={isBusy}
                        onChange={(next) => handleTogglePaid(appt, next)}
                        ariaLabel={`Toggle payment completed for ${appt.fullName}`}
                      />
                    </div>

                    <Link
                      href={`/reception/print/${encodeURIComponent(appt.id)}?type=invoice`}
                      target="_blank"
                      title="Optional printout"
                      className="liquid-pill inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs font-medium text-ink transition active:scale-[0.97]"
                    >
                      <Receipt className="h-3.5 w-3.5 text-ink-soft" />
                      Print Bill (Optional)
                    </Link>
                  </div>
                </div>

                {billNotice && billNotice.caseId === appt.id && (
                  <div
                    className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                      billNotice.ok
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-amber-50 text-amber-900"
                    }`}
                  >
                    <span>
                      {billNotice.ok ? "✓ " : "! "}
                      {billNotice.text}
                    </span>
                    {!billNotice.ok && billNotice.fallbackUrl && (
                      <a
                        href={billNotice.fallbackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Send via WhatsApp Web
                      </a>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
        </IosTabTransition>
      )}
    </div>
  );
}
