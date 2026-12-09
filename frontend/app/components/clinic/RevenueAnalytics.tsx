/**
 * Daily Revenue & Clinic Analytics panel + one-click CSV/Excel Export for `/clinic`.
 */
'use client';

import { useMemo } from "react";
import { Download, IndianRupee } from "lucide-react";
import type { PaymentMethod, StoredAppointment } from "../../lib/appointmentsStore";

function csvEscape(val: unknown): string {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function RevenueAnalytics({
  appointments,
}: {
  appointments: StoredAppointment[];
}) {
  const todayIso = new Date().toISOString().split("T")[0];
  const monthPrefix = todayIso.slice(0, 7);

  const stats = useMemo(() => {
    let todayCollected = 0;
    let monthCollected = 0;
    let totalCollected = 0;
    let totalPending = 0;

    const byMethod: Record<PaymentMethod | "unspecified", number> = {
      cash: 0,
      upi: 0,
      card: 0,
      insurance: 0,
      unspecified: 0,
    };

    const byTreatment = new Map<string, { count: number; revenue: number }>();

    for (const a of appointments) {
      if (a.status === "cancelled") continue;
      const fee = a.treatmentFee ?? a.basePrice;
      const paid =
        a.amountPaid !== undefined
          ? a.amountPaid
          : a.paymentStatus === "paid"
            ? fee
            : 0;
      const pending = Math.max(0, fee - paid);

      totalCollected += paid;
      totalPending += pending;

      const dateStr = (a.confirmedDate || a.createdAt).slice(0, 10);
      if (dateStr === todayIso) todayCollected += paid;
      if (dateStr.startsWith(monthPrefix)) monthCollected += paid;

      if (paid > 0) {
        const m = a.paymentMethod ?? "unspecified";
        byMethod[m] += paid;
      }

      const key = a.customIssue ? "Custom Consultation" : a.serviceTitle;
      const prev = byTreatment.get(key) ?? { count: 0, revenue: 0 };
      byTreatment.set(key, { count: prev.count + 1, revenue: prev.revenue + paid });
    }

    const topTreatments = Array.from(byTreatment.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 6);

    return {
      todayCollected,
      monthCollected,
      totalCollected,
      totalPending,
      byMethod,
      topTreatments,
    };
  }, [appointments, todayIso, monthPrefix]);

  function handleExportCsv() {
    const headers = [
      "Patient ID",
      "Reference ID",
      "Created At",
      "Patient Name",
      "Phone",
      "Email",
      "Patient Type",
      "Status",
      "Doctor",
      "Chair",
      "Treatment / Problem",
      "Diagnosis",
      "Medications",
      "Re-visit Date",
      "Fee (INR)",
      "Paid (INR)",
      "Payment Status",
      "Payment Mode",
      "Notes",
    ];

    const rows = appointments.map((a) => {
      const fee = a.treatmentFee ?? a.basePrice;
      const paid =
        a.amountPaid !== undefined
          ? a.amountPaid
          : a.paymentStatus === "paid"
            ? fee
            : 0;
      return [
        a.patientId ?? "",
        a.referenceId,
        a.createdAt,
        a.fullName,
        a.phone,
        a.email ?? "",
        a.patientType,
        a.status,
        a.assignedDoctor ?? "",
        a.assignedChair ?? "",
        a.customIssue || a.serviceTitle,
        a.diagnosis ?? "",
        a.medications ?? "",
        a.revisitDate ?? "",
        fee,
        paid,
        a.paymentStatus ?? "unpaid",
        a.paymentMethod ?? "",
        a.clinicNotes || a.notes || "",
      ]
        .map(csvEscape)
        .join(",");
    });

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dental-clinic-cases-${todayIso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Revenue & Clinic Reports</h2>
          <p className="text-xs text-ink-soft">
            Live collections across Cash, UPI, Card, and Insurance
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium text-white"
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
          <p className="text-xs text-ink-soft">Total Collected</p>
          <p className="mt-1.5 flex items-center text-2xl font-semibold text-accent">
            <IndianRupee className="h-5 w-5" />
            {stats.totalCollected.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-5">
          <p className="text-xs text-ink-soft">Pending Balances</p>
          <p className="mt-1.5 flex items-center text-2xl font-semibold text-amber-700">
            <IndianRupee className="h-5 w-5" />
            {stats.totalPending.toLocaleString("en-IN")}
          </p>
        </div>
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
          <h3 className="text-sm font-semibold text-ink">Top Treatments & Cases</h3>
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
