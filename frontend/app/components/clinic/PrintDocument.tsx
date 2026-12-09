/**
 * Hospital-grade A4 Printable Prescription (Rx) & Invoice/Receipt component.
 * Uses native `window.print()` so staff can print directly or "Save as PDF" at $0 cost.
 */
'use client';

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, Printer, Receipt } from "lucide-react";
import type { StoredAppointment } from "../../lib/appointmentsStore";
import type { ClinicSettings } from "../../lib/settingsStore";
import { calculateCaseBill } from "../../lib/billingSummary";

interface PrintDocumentProps {
  appointment: StoredAppointment;
  settings: ClinicSettings;
  initialType: "rx" | "invoice";
}

export function PrintDocument({
  appointment,
  settings,
  initialType,
}: PrintDocumentProps) {
  const [docType, setDocType] = useState<"rx" | "invoice">(initialType);

  const matchedDoctor =
    settings.doctors.find(
      (d) =>
        appointment.assignedDoctor &&
        d.name.toLowerCase() === appointment.assignedDoctor.toLowerCase()
    ) ?? settings.doctors[0];

  const doctorName = appointment.assignedDoctor || matchedDoctor?.name || "Duty Dental Surgeon";
  const doctorReg = matchedDoctor?.registrationNo || "";
  const doctorSpec = matchedDoctor?.specialty || "";

  const bill = calculateCaseBill(appointment);
  const treatmentCost = bill.treatmentFee;
  const totalFee = bill.grandTotal;
  const isPaid = appointment.paymentStatus === "paid";
  const latestPayment = appointment.payments?.[appointment.payments.length - 1];

  const affectedTeeth = Object.entries(appointment.dentalChart ?? {}).filter(
    ([, cond]) => cond && cond !== "healthy"
  );

  const structuredMeds = appointment.prescriptions ?? [];
  const medLines =
    structuredMeds.length > 0
      ? structuredMeds.map((m) =>
          [
            m.medicineType ? `[${m.medicineType}]` : "",
            m.medicine,
            m.dosage,
            m.frequency,
            m.mealTiming || "",
            m.duration,
            m.purpose ? `Use: ${m.purpose}` : "",
            m.instructions ? `(${m.instructions})` : "",
          ]
            .filter(Boolean)
            .join(" — ")
        )
      : (appointment.medications || "")
          .split(/[\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);

  const printDate = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="min-h-screen bg-zinc-100 py-6 px-4 print:bg-white print:p-0">
      {/* Screen-only toolbar */}
      <div className="mx-auto mb-5 flex max-w-3xl flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={docType === "invoice" ? "/pharmacy" : "/reception"}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-medium text-ink shadow-xs ring-1 ring-black/10 hover:bg-zinc-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to {docType === "invoice" ? "Pharmacy & Billing" : "Reception"}
        </Link>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full bg-white p-1 shadow-xs ring-1 ring-black/10">
            <button
              type="button"
              onClick={() => setDocType("rx")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                docType === "rx" ? "bg-ink text-white" : "text-ink-soft hover:text-ink"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Prescription (Rx)
            </button>
            <button
              type="button"
              onClick={() => setDocType("invoice")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                docType === "invoice" ? "bg-ink text-white" : "text-ink-soft hover:text-ink"
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              Bill + Prescription
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* A4 Printable Sheet */}
      <article className="mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-sm ring-1 ring-black/[0.08] sm:p-10 print:max-w-none print:rounded-none print:p-6 print:shadow-none print:ring-0">
        {/* Letterhead */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {settings.clinicName}
            </h1>
            <p className="mt-0.5 text-xs text-ink-soft">{settings.tagline}</p>
            <p className="mt-2 text-xs text-ink">
              {settings.addressLine1}, {settings.addressLine2}
            </p>
            <p className="mt-0.5 text-xs text-ink-soft">
              Ph: {settings.phonePrimary} · {settings.email}
            </p>
            {settings.gstin && docType === "invoice" && (
              <p className="mt-0.5 text-xs font-medium text-ink">
                GSTIN: {settings.gstin}
              </p>
            )}
          </div>

          <div className="text-left sm:text-right print:text-right">
            <span className="inline-block rounded-lg bg-ink px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white">
              {docType === "rx" ? "Dental Prescription" : "Medical Bill & Prescription"}
            </span>
            <p className="mt-2 text-xs font-medium text-ink">
              {docType === "rx"
                ? `Case Ref: ${appointment.referenceId}`
                : `Invoice #: INV-${appointment.referenceId}`}
            </p>
            <p className="mt-0.5 text-xs text-ink-soft">Date: {printDate}</p>
          </div>
        </header>

        {/* Patient & Doctor Block */}
        <section className="mt-5 grid grid-cols-1 gap-4 rounded-xl bg-zinc-50 p-4 text-xs sm:grid-cols-2 print:grid-cols-2 print:border print:border-zinc-200 print:bg-transparent">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
              Patient Details
            </p>
            <p className="mt-1 text-sm font-semibold text-ink">
              {appointment.fullName}{" "}
              {appointment.patientId && (
                <span className="font-mono text-xs font-medium text-ink-soft">
                  ({appointment.patientId})
                </span>
              )}
            </p>
            <p className="mt-0.5 text-ink-soft">Phone: {appointment.phone}</p>
            {appointment.email && <p className="text-ink-soft">{appointment.email}</p>}
            <p className="mt-0.5 text-ink-soft">
              Type: {appointment.patientType === "returning" ? "Returning Patient" : "New Patient"}
            </p>
          </div>

          <div className="text-left sm:text-right print:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
              Attending Doctor
            </p>
            <p className="mt-1 text-sm font-semibold text-ink">{doctorName}</p>
            {doctorSpec && <p className="mt-0.5 text-ink-soft">{doctorSpec}</p>}
            {doctorReg && <p className="text-ink-soft">Reg. No: {doctorReg}</p>}
            {appointment.assignedChair && (
              <p className="text-ink-soft">{appointment.assignedChair}</p>
            )}
          </div>
        </section>

        {/* Medical Alerts */}
        {appointment.medicalAlerts && appointment.medicalAlerts.length > 0 && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900">
            <span className="font-semibold">Medical Alerts: </span>
            {appointment.medicalAlerts.join(", ")}
          </div>
        )}

        {docType === "rx" ? (
          <div className="mt-6 space-y-6">
            {/* Chief Complaint & Diagnosis */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
                  Chief Complaint / Treatment
                </p>
                <p className="mt-1.5 text-sm font-medium text-ink">
                  {appointment.customIssue || appointment.serviceTitle}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
                  Clinical Diagnosis
                </p>
                <p className="mt-1.5 text-sm text-ink">
                  {appointment.diagnosis || "Clinical evaluation completed."}
                </p>
              </div>
            </div>

            {/* Affected Teeth Summary */}
            {affectedTeeth.length > 0 && (
              <div className="rounded-xl border border-zinc-200 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
                  Dental Chart Findings (FDI Notation)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {affectedTeeth.map(([tooth, cond]) => (
                    <span
                      key={tooth}
                      className="rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-medium text-ink"
                    >
                      Tooth #{tooth}: <span className="uppercase">{cond}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Rx Block */}
            <div className="min-h-48 rounded-xl border border-zinc-200 p-5">
              <p className="font-serif text-2xl font-bold text-ink">℞</p>
              {medLines.length > 0 ? (
                <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm text-ink">
                  {medLines.map((line, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {line}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm italic text-ink-soft">
                  No oral medications prescribed for this visit. Follow standard post-care instructions.
                </p>
              )}

              {appointment.clinicNotes && (
                <div className="mt-5 border-t border-zinc-200 pt-3 text-xs text-ink-soft">
                  <span className="font-semibold text-ink">Advice / Notes: </span>
                  {appointment.clinicNotes}
                </div>
              )}
            </div>

            {/* Re-visit Block */}
            {appointment.revisitDate && (
              <div className="rounded-xl border border-orange-200 bg-orange-50/60 px-4 py-3 text-xs text-orange-950">
                <span className="font-semibold">Next Follow-up / Re-visit: </span>
                {appointment.revisitDate}
                {appointment.revisitReason ? ` — ${appointment.revisitReason}` : ""}
              </div>
            )}
          </div>
        ) : (
          /* Invoice / Receipt View */
          <div className="mt-6 space-y-6">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-300 text-[11px] uppercase tracking-wider text-ink-soft">
                  <th className="py-2.5">Description</th>
                  <th className="py-2.5 text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                <tr>
                  <td className="py-3.5">
                    <p className="font-medium text-ink">
                      {appointment.customIssue || appointment.serviceTitle}
                    </p>
                    {appointment.diagnosis && (
                      <p className="mt-0.5 text-xs text-ink-soft">{appointment.diagnosis}</p>
                    )}
                  </td>
                  <td className="py-3.5 text-right font-semibold text-ink">
                    ₹{treatmentCost.toLocaleString("en-IN")}
                  </td>
                </tr>
                {bill.prescribedItems.map((rx) => (
                  <tr key={rx.id}>
                    <td className="py-3">
                      <p className="font-medium text-ink">
                        [{rx.medicineType}] {rx.medicine}
                        {rx.dosage ? ` (${rx.dosage})` : ""} — Qty: {rx.quantity}
                      </p>
                      <p className="text-xs text-ink-soft">
                        {rx.isPriced
                          ? "Prescribed Medicine"
                          : "Prescribed Medicine · Price pending"}
                      </p>
                    </td>
                    <td className="py-3 text-right font-semibold text-ink">
                      {rx.isPriced
                        ? `₹${rx.totalPrice.toLocaleString("en-IN")}`
                        : "—"}
                    </td>
                  </tr>
                ))}
                {(appointment.pharmacySales ?? []).map((sale) => (
                  <tr key={sale.id}>
                    <td className="py-3">
                      <p className="font-medium text-ink">
                        Pharmacy Counter: {sale.medicineName} — Qty: {sale.quantity}
                      </p>
                      {sale.note && (
                        <p className="text-xs text-ink-soft">{sale.note}</p>
                      )}
                    </td>
                    <td className="py-3 text-right font-semibold text-ink">
                      ₹{sale.total.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="ml-auto max-w-xs space-y-2 rounded-xl bg-zinc-50 p-4 text-xs print:border print:border-zinc-200 print:bg-transparent">
              <div className="flex justify-between text-sm font-bold text-ink">
                <span>Total Bill</span>
                <span>₹{totalFee.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between border-t border-zinc-200 pt-2 text-[11px] text-ink-soft">
                <span>Payment Status</span>
                <span
                  className={`font-semibold uppercase ${
                    isPaid ? "text-emerald-700" : "text-amber-700"
                  }`}
                >
                  {isPaid ? "Payment Completed (Paid)" : "Pending Payment"}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-ink-soft">
                <span>Payment Mode</span>
                <span className="font-medium uppercase text-ink">
                  {appointment.paymentMethod || "Cash / UPI"}
                </span>
              </div>
              {latestPayment && (
                <div className="flex justify-between text-[11px] text-ink-soft">
                  <span>Paid Date &amp; Time</span>
                  <span className="font-medium text-ink">
                    {new Intl.DateTimeFormat("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    }).format(new Date(latestPayment.recordedAt))}
                  </span>
                </div>
              )}
            </div>

            {/* Doctor's Prescription Included on Pharmacy Bill */}
            <div className="rounded-xl border border-zinc-200 p-4">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
                  Doctor&apos;s Prescription (℞)
                </p>
                {appointment.revisitDate && (
                  <p className="text-[11px] font-semibold text-orange-800">
                    Next Re-visit: {appointment.revisitDate}
                  </p>
                )}
              </div>
              {medLines.length > 0 ? (
                <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-xs text-ink">
                  {medLines.map((line, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {line}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-xs italic text-ink-soft">
                  No oral medications prescribed for this visit.
                </p>
              )}
            </div>

            {appointment.payments && appointment.payments.length > 0 && (
              <div className="rounded-xl border border-zinc-200 p-4 text-xs">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
                  Payment History
                </p>
                <ul className="mt-2 divide-y divide-zinc-100">
                  {appointment.payments.map((tx) => (
                    <li key={tx.id} className="flex justify-between py-1.5">
                      <span>
                        {tx.date} · {tx.method.toUpperCase()}
                        {tx.reference ? ` (Ref: ${tx.reference})` : ""}
                        {tx.note ? ` — ${tx.note}` : ""}
                      </span>
                      <span className="font-semibold text-ink">
                        ₹{tx.amount.toLocaleString("en-IN")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {settings.upiId && (
              <p className="text-xs text-ink-soft">
                UPI Payment ID: <span className="font-mono font-semibold text-ink">{settings.upiId}</span>
              </p>
            )}
          </div>
        )}

        {/* Footer Signature */}
        <footer className="mt-12 flex items-end justify-between border-t border-zinc-200 pt-6 text-xs text-ink-soft">
          <p>
            Generated by {settings.clinicName} · {settings.phonePrimary}
          </p>
          <div className="text-left sm:text-right print:text-right">
            <div className="mb-1 h-8 w-44 border-b border-zinc-400" />
            <p className="font-semibold text-ink">{doctorName}</p>
            {doctorReg && <p className="text-[11px]">Reg. {doctorReg}</p>}
          </div>
        </footer>
      </article>
    </div>
  );
}
