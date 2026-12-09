/**
 * Revenue & Complete Payments History Panel (`RevenueAnalytics.tsx`).
 * Used in both `/pharmacy` and `/doctor` so doctors and pharmacy staff can inspect
 * Today's / Monthly / Total Revenue, payment mode breakdowns, and every patient's
 * payment with exact Date & Time + one-click CSV/Excel Export.
 */
'use client';

import { useMemo } from "react";
import { CheckCircle2, Clock, Download, Eye, IndianRupee } from "lucide-react";
import type { PaymentMethod, StoredAppointment } from "../../lib/appointmentsStore";
import { calculateCaseBill } from "../../lib/billingSummary";

function csvEscape(val: unknown): string {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function RevenueAnalytics({
  appointments,
  onViewRecord,
}: {
  appointments: StoredAppointment[];
  onViewRecord?: (appointmentId: string) => void;
}) {
  const todayIso = new Date().toISOString().split("T")[0];
  const monthPrefix = todayIso.slice(0, 7);

  const stats = useMemo(() => {
    let todayCollected = 0;
    let monthCollected = 0;
    let totalCollected = 0;
    let paidCount = 0;
    let pendingCount = 0;

    const byMethod: Record<PaymentMethod | "unspecified", number> = {
      cash: 0,
      upi: 0,
      card: 0,
      insurance: 0,
      unspecified: 0,
    };

    const byTreatment = new Map<string, { count: number; revenue: number }>();

    const paymentRows: {
      id: string;
      patientId: string;
      fullName: string;
      phone: string;
      referenceId: string;
      treatment: string;
      amount: number;
      isPaid: boolean;
      method: string;
      paidAt?: string;
      sortTime: string;
    }[] = [];

    for (const a of appointments) {
      if (a.status === "cancelled") continue;
      const grandTotal = calculateCaseBill(a).grandTotal;
      const isPaid = a.paymentStatus === "paid";
      const paidAmount = isPaid ? (a.amountPaid ?? grandTotal) : 0;
      const latestTx = a.payments?.[a.payments.length - 1];
      const paidAt = isPaid ? (latestTx?.recordedAt || a.updatedAt) : undefined;

      if (isPaid) {
        paidCount += 1;
        totalCollected += paidAmount;
        const dateStr = (paidAt || a.createdAt).slice(0, 10);
        if (dateStr === todayIso) todayCollected += paidAmount;
        if (dateStr.startsWith(monthPrefix)) monthCollected += paidAmount;

        const m = a.paymentMethod ?? latestTx?.method ?? "unspecified";
        byMethod[m] += paidAmount;
      } else {
        pendingCount += 1;
      }

      const key = a.customIssue ? "Custom Consultation" : a.serviceTitle;
      const prev = byTreatment.get(key) ?? { count: 0, revenue: 0 };
      byTreatment.set(key, { count: prev.count + 1, revenue: prev.revenue + paidAmount });

      paymentRows.push({
        id: a.id,
        patientId: a.patientId || "PT-NEW",
        fullName: a.fullName,
        phone: a.phone,
        referenceId: a.referenceId,
        treatment: a.customIssue || a.serviceTitle,
        amount: grandTotal,
        isPaid,
        method: (a.paymentMethod || latestTx?.method || "—").toUpperCase(),
        paidAt,
        sortTime: paidAt || a.updatedAt || a.createdAt || "",
      });
    }

    // Sort purely by most recent date & time (never by paid vs unpaid)
    paymentRows.sort((a, b) => b.sortTime.localeCompare(a.sortTime));

    const topTreatments = Array.from(byTreatment.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 6);

    return {
      todayCollected,
      monthCollected,
      totalCollected,
      paidCount,
      pendingCount,
      byMethod,
      topTreatments,
      paymentRows,
    };
  }, [appointments, todayIso, monthPrefix]);

  function handleExportCsv() {
    const headers = [
      "Patient ID",
      "Reference ID",
      "Patient Name",
      "Phone",
      "Status",
      "Doctor",
      "Treatment / Problem",
      "Total Bill (INR)",
      "Payment Status",
      "Payment Mode",
      "Paid Date & Time",
    ];

    const rows = stats.paymentRows.map((r) =>
      [
        r.patientId,
        r.referenceId,
        r.fullName,
        r.phone,
        r.isPaid ? "Paid" : "Pending",
        "",
        r.treatment,
        r.amount,
        r.isPaid ? "paid" : "unpaid",
        r.method,
        r.paidAt ? formatDateTime(r.paidAt) : "",
      ]
        .map(csvEscape)
        .join(",")
    );

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dental-clinic-payments-${todayIso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Revenue &amp; Patient Payments</h2>
          <p className="text-xs text-ink-soft">
            Live collections across UPI, Cash, Card, and Insurance with payment timestamps
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium text-white transition active:scale-[0.97]"
        >
          <Download className="h-3.5 w-3.5" />
          Export Excel / CSV
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs text-ink-soft">Today&apos;s Collection</p>
          <p className="mt-1.5 flex items-center text-2xl font-semibold text-emerald-700">
            <IndianRupee className="h-5 w-5" />
            {stats.todayCollected.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs text-ink-soft">This Month</p>
          <p className="mt-1.5 flex items-center text-2xl font-semibold text-ink">
            <IndianRupee className="h-5 w-5" />
            {stats.monthCollected.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs text-ink-soft">Total Revenue</p>
          <p className="mt-1.5 flex items-center text-2xl font-semibold text-accent">
            <IndianRupee className="h-5 w-5" />
            {stats.totalCollected.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs text-ink-soft">Paid / Pending</p>
          <p className="mt-1.5 text-2xl font-semibold text-ink">
            <span className="text-emerald-700">{stats.paidCount}</span>
            <span className="mx-1 text-base text-ink-soft">/</span>
            <span className="text-amber-700">{stats.pendingCount}</span>
          </p>
        </div>
      </div>

      {/* Patient Payments with Date & Time */}
      <div className="liquid-glass rounded-3xl p-5 sm:p-6">
        <h3 className="text-sm font-semibold text-ink">
          All Patient Payments (with Date &amp; Time)
        </h3>
        {stats.paymentRows.length === 0 ? (
          <p className="mt-4 text-xs text-ink-soft">No payment records yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {stats.paymentRows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/80 px-4 py-3 text-xs ring-1 ring-black/[0.05]"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-ink px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                      {row.patientId}
                    </span>
                    <span className="font-semibold text-ink">{row.fullName}</span>
                    <span className="text-ink-soft">· {row.phone}</span>
                  </div>
                  <p className="text-[11px] text-ink-soft">
                    {row.treatment} ({row.referenceId})
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 text-left sm:justify-end sm:gap-3 sm:text-right">
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      ₹{row.amount.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] text-ink-soft">
                      {row.isPaid ? `${row.method} · ${formatDateTime(row.paidAt)}` : "Awaiting payment"}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      row.isPaid
                        ? "bg-emerald-100/90 text-emerald-900"
                        : "bg-amber-100/90 text-amber-900"
                    }`}
                  >
                    {row.isPaid ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3" />
                    )}
                    {row.isPaid ? "Paid" : "Pending"}
                  </span>
                  {onViewRecord && (
                    <button
                      type="button"
                      onClick={() => onViewRecord(row.id)}
                      className="liquid-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-ink transition active:scale-[0.97]"
                    >
                      <Eye className="h-3 w-3 text-accent" />
                      View Bill
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="liquid-glass rounded-3xl p-5">
          <h3 className="text-sm font-semibold text-ink">Collections by Payment Mode</h3>
          <dl className="mt-4 space-y-2.5 text-xs">
            {(
              [
                ["UPI", stats.byMethod.upi],
                ["Cash", stats.byMethod.cash],
                ["Card", stats.byMethod.card],
                ["Insurance", stats.byMethod.insurance],
                ["Unspecified", stats.byMethod.unspecified],
              ] as [string, number][]
            ).map(([label, amount]) => (
              <div key={label} className="flex items-center justify-between border-b border-black/[0.05] pb-2">
                <dt className="text-ink-soft">{label}</dt>
                <dd className="font-semibold text-ink">
                  ₹{amount.toLocaleString("en-IN")}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="liquid-glass rounded-3xl p-5">
          <h3 className="text-sm font-semibold text-ink">Top Treatments &amp; Cases</h3>
          {stats.topTreatments.length === 0 ? (
            <p className="mt-4 text-xs text-ink-soft">No case data yet.</p>
          ) : (
            <ul className="mt-4 space-y-2.5 text-xs">
              {stats.topTreatments.map(([name, info]) => (
                <li
                  key={name}
                  className="flex items-center justify-between border-b border-black/[0.05] pb-2"
                >
                  <span className="font-medium text-ink">
                    {name}{" "}
                    <span className="text-ink-soft">({info.count})</span>
                  </span>
                  <span className="font-semibold text-ink">
                    ₹{info.revenue.toLocaleString("en-IN")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
