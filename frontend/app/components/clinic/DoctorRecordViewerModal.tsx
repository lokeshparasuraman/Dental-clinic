/**
 * Apple iOS Liquid Glass View-Only Record Sheet for Doctor (`DoctorRecordViewerModal.tsx`).
 *
 * Doctors do not print bills or prescriptions — this modal gives them a crisp,
 * read-only view of both the patient's Prescription (Rx) and Medical Bill
 * (with payment status, timestamp, and WhatsApp bill-sent acknowledgement)
 * directly inside `/doctor` without navigating away or showing any Print controls.
 */
'use client';

import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  IndianRupee,
  Pill,
  Receipt,
  Stethoscope,
  X,
} from "lucide-react";
import type { StoredAppointment } from "../../lib/appointmentsStore";
import { calculateCaseBill } from "../../lib/billingSummary";
import { IosSegmentedControl } from "../ui/IosSegmentedControl";
import { IosTabTransition } from "../ui/IosMotion";
import {
  useBodyScrollLock,
  useEscapeDismiss,
  useIsClient,
} from "../ui/ResponsivePopup";
import { PatientReportsSection } from "./PatientReportsSection";

export type DoctorRecordViewTab = "rx" | "bill";

interface DoctorRecordViewerModalProps {
  appointment: StoredAppointment | null;
  tab: DoctorRecordViewTab;
  onTabChange: (tab: DoctorRecordViewTab) => void;
  onClose: () => void;
  viewerLabel?: string;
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

export function DoctorRecordViewerModal({
  appointment,
  tab,
  onTabChange,
  onClose,
  viewerLabel = "Doctor View-Only Record",
}: DoctorRecordViewerModalProps) {
  const isClient = useIsClient();
  useBodyScrollLock(Boolean(appointment));
  useEscapeDismiss(Boolean(appointment), onClose);

  const rxList = appointment?.prescriptions ?? [];
  const archiveCount = appointment?.prescriptionArchive?.length ?? 0;
  const pharmacyItems = appointment?.pharmacySales ?? [];
  const bill = appointment ? calculateCaseBill(appointment) : null;
  const treatmentFee = bill?.treatmentFee ?? 0;
  const grandTotal = bill?.grandTotal ?? 0;
  const isPaid = appointment?.paymentStatus === "paid";
  const latestPayment = appointment?.payments?.[appointment.payments.length - 1];
  const chartedTeeth = appointment?.dentalChart
    ? Object.entries(appointment.dentalChart)
    : [];

  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {appointment && (
        <motion.div
          key="doctor-record-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 p-3 backdrop-blur-md dark:bg-black/60 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`View prescription and bill for ${appointment.fullName}`}
        >
          <motion.div
            key="doctor-record-sheet"
            initial={{ opacity: 0, scale: 0.95, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 14 }}
            transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/80 bg-white/95 shadow-[0_32px_90px_rgba(15,23,42,0.28)] backdrop-blur-2xl sm:max-h-[88dvh] sm:rounded-[28px]"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] bg-gradient-to-b from-white to-slate-50/70 px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {appointment.patientId}
                  </span>
                  <span className="font-mono text-xs text-ink-soft">
                    {appointment.referenceId}
                  </span>
                  <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
                    View Only
                  </span>
                </div>
                <h2 className="mt-1.5 truncate text-lg font-semibold text-ink">
                  {appointment.fullName}{" "}
                  <span className="text-sm font-normal text-ink-soft">
                    · {appointment.phone}
                  </span>
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close record viewer"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-ink-soft transition hover:bg-black/[0.12] hover:text-ink active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Segmented Tab Switcher (Rx vs Bill) */}
            <div className="border-b border-black/[0.06] bg-slate-50/50 px-4 py-2.5 sm:px-6 sm:py-3">
              <IosSegmentedControl
                layoutId="doctor-record-viewer-tabs"
                value={tab}
                onChange={onTabChange}
                items={[
                  {
                    id: "rx",
                    label: `Prescription (Rx · ${rxList.length})`,
                    icon: <FileText className="h-3.5 w-3.5" />,
                  },
                  {
                    id: "bill",
                    label: `Medical Bill (₹${grandTotal.toLocaleString("en-IN")})`,
                    icon: <Receipt className="h-3.5 w-3.5" />,
                  },
                ]}
              />
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              <IosTabTransition tabKey={tab}>
                {tab === "rx" ? (
                  <div className="space-y-4">
                    {/* Visit & Diagnosis Summary */}
                    <div className="rounded-2xl border border-black/[0.06] bg-slate-50/70 p-4">
                      <div className="grid gap-3 text-xs sm:grid-cols-2">
                        <div>
                          <span className="text-[11px] font-medium text-ink-soft">
                            Current Problem / Reason
                          </span>
                          <p className="mt-0.5 font-semibold text-ink">
                            {appointment.customIssue || appointment.serviceTitle}
                          </p>
                        </div>
                        <div>
                          <span className="text-[11px] font-medium text-ink-soft">
                            Visit Date &amp; Time
                          </span>
                          <p className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-ink">
                            <Calendar className="h-3.5 w-3.5 text-ink-soft" />
                            {appointment.confirmedDate ||
                              appointment.preferredDate ||
                              "TBD"}{" "}
                            ·{" "}
                            {appointment.confirmedTime ||
                              appointment.preferredTime ||
                              "Flexible"}
                          </p>
                        </div>
                        {appointment.diagnosis && (
                          <div className="sm:col-span-2">
                            <span className="text-[11px] font-medium text-ink-soft">
                              Clinical Diagnosis
                            </span>
                            <p className="mt-0.5 font-medium text-ink">
                              {appointment.diagnosis}
                            </p>
                          </div>
                        )}
                      </div>

                      {appointment.medicalAlerts &&
                        appointment.medicalAlerts.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-3">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Medical Alerts:
                            </span>
                            {appointment.medicalAlerts.map((alert) => (
                              <span
                                key={alert}
                                className="rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-semibold text-red-900"
                              >
                                {alert}
                              </span>
                            ))}
                          </div>
                        )}
                    </div>

                    {/* Dental Chart Findings (if any) */}
                    {chartedTeeth.length > 0 && (
                      <div className="rounded-2xl border border-black/[0.06] bg-white p-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                          Dental Chart Findings ({chartedTeeth.length} teeth)
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {chartedTeeth.map(([tooth, cond]) => (
                            <span
                              key={tooth}
                              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-ink"
                            >
                              #{tooth}
                              <span className="text-ink-soft capitalize">
                                · {cond}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Prescribed Medications */}
                    <div className="rounded-2xl border border-purple-200/70 bg-purple-50/40 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-purple-900">
                          <Pill className="h-3.5 w-3.5" />
                          Prescribed Medications (Rx)
                        </h3>
                        {archiveCount > 0 && (
                          <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-semibold text-purple-800">
                            {archiveCount} archived edit{archiveCount > 1 ? "s" : ""}
                          </span>
                        )}
                      </div>

                      {rxList.length === 0 ? (
                        <p className="mt-3 text-xs text-ink-soft">
                          {appointment.medications
                            ? appointment.medications
                            : "No medications prescribed for this case yet."}
                        </p>
                      ) : (
                        <ul className="mt-3 space-y-2.5">
                          {rxList.map((item, idx) => (
                            <li
                              key={item.id}
                              className="rounded-xl border border-black/[0.06] bg-white px-3.5 py-3 text-xs shadow-2xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-[11px] font-semibold text-ink-soft">
                                    {idx + 1}.
                                  </span>
                                  <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-900">
                                    {item.medicineType || "Tablet"}
                                  </span>
                                  <span className="font-semibold text-ink">
                                    {item.medicine}
                                  </span>
                                  {item.dosage && (
                                    <span className="text-ink-soft">
                                      ({item.dosage})
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                                    {item.frequency} · {item.duration}
                                  </span>
                                  {typeof (item.totalPrice ?? item.unitPrice) === "number" &&
                                    (item.totalPrice ?? item.unitPrice ?? 0) > 0 && (
                                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                                        ₹{(item.totalPrice ?? item.unitPrice ?? 0).toLocaleString("en-IN")}
                                      </span>
                                    )}
                                </div>
                              </div>

                              {(item.mealTiming ||
                                item.purpose ||
                                item.instructions) && (
                                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-soft">
                                  {item.mealTiming && (
                                    <span className="font-medium text-ink">
                                      {item.mealTiming}
                                    </span>
                                  )}
                                  {item.purpose && (
                                    <span>Use: {item.purpose}</span>
                                  )}
                                  {item.instructions && (
                                    <span>Note: {item.instructions}</span>
                                  )}
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Re-visit & Clinical Notes */}
                    {(appointment.revisitDate || appointment.clinicNotes) && (
                      <div className="rounded-2xl border border-black/[0.06] bg-white p-4 text-xs space-y-2">
                        {appointment.revisitDate && (
                          <div className="flex items-center gap-2 font-semibold text-orange-800">
                            <Calendar className="h-3.5 w-3.5" />
                            Next Re-visit: {appointment.revisitDate}
                            {appointment.revisitReason
                              ? ` (${appointment.revisitReason})`
                              : ""}
                          </div>
                        )}
                        {appointment.clinicNotes && (
                          <p className="text-ink-soft">
                            <strong className="text-ink">Clinical Notes:</strong>{" "}
                            {appointment.clinicNotes}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Attached Patient Reports & Scans (View-Only Access) */}
                    {(appointment.reports ?? []).length > 0 && (
                      <PatientReportsSection
                        appointment={appointment}
                        canEdit={false}
                      />
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Payment Status & WhatsApp Delivery Banner */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-slate-50/80 p-4">
                      <div>
                        <span className="text-[11px] font-medium text-ink-soft">
                          Total Medical Bill
                        </span>
                        <p className="mt-0.5 text-2xl font-semibold tracking-tight text-ink">
                          ₹{grandTotal.toLocaleString("en-IN")}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                            isPaid
                              ? "bg-emerald-100 text-emerald-900"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          {isPaid ? "Payment Completed" : "Payment Pending"}
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                            appointment.billSentStatus === "sent"
                              ? "bg-sky-100 text-sky-900"
                              : "bg-black/[0.06] text-ink-soft"
                          }`}
                        >
                          {appointment.billSentStatus === "sent"
                            ? "✓ Bill Sent via WhatsApp"
                            : "Bill Not Sent Yet"}
                        </span>
                      </div>
                    </div>

                    {/* Itemized Breakdown */}
                    <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-white">
                      <div className="flex items-center justify-between border-b border-black/[0.06] bg-slate-50/70 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                        <span>Itemized Bill Breakdown</span>
                        <span>Qty · Price</span>
                      </div>
                      <div className="divide-y divide-black/[0.05] text-xs">
                        {/* Consultation & Dental Procedure */}
                        <div className="flex items-center justify-between px-4 py-3">
                          <div>
                            <p className="font-semibold text-ink">
                              {appointment.customIssue || appointment.serviceTitle}
                            </p>
                            <p className="text-[11px] text-ink-soft">
                              Consultation &amp; Dental Procedure
                            </p>
                          </div>
                          <span className="font-semibold text-ink">
                            ₹{treatmentFee.toLocaleString("en-IN")}
                          </span>
                        </div>

                        {/* Prescribed Medicines (from Doctor Rx, Priced by Pharmacy) */}
                        {bill && bill.prescribedItems.length > 0 && (
                          <>
                            <div className="bg-purple-50/50 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-purple-900">
                              Prescribed Medicines (Priced by Pharmacy)
                            </div>
                            {bill.prescribedItems.map((rx) => (
                              <div
                                key={rx.id}
                                className="flex items-center justify-between gap-3 px-4 py-3"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-900">
                                      {rx.medicineType}
                                    </span>
                                    <p className="font-medium text-ink">
                                      {rx.medicine}
                                      {rx.dosage ? ` (${rx.dosage})` : ""}
                                    </p>
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-ink-soft">
                                    {rx.isPriced
                                      ? `Qty: ${rx.quantity} · ${rx.frequency}${rx.duration ? ` · ${rx.duration}` : ""}`
                                      : `Qty: ${rx.quantity} · ${rx.frequency} · ${rx.duration} — Awaiting Pharmacy price`}
                                  </p>
                                </div>
                                {rx.isPriced ? (
                                  <span className="shrink-0 font-semibold text-ink">
                                    ₹{rx.totalPrice.toLocaleString("en-IN")}
                                  </span>
                                ) : (
                                  <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                    Price Pending
                                  </span>
                                )}
                              </div>
                            ))}
                          </>
                        )}

                        {/* Extra Pharmacy Counter Items (if any) */}
                        {pharmacyItems.length > 0 && (
                          <>
                            <div className="bg-emerald-50/50 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-900">
                              Additional Pharmacy Counter Items
                            </div>
                            {pharmacyItems.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-3 px-4 py-3"
                              >
                                <div>
                                  <p className="font-medium text-ink">
                                    {item.medicineName}
                                  </p>
                                  <p className="text-[11px] text-ink-soft">
                                    Counter · Qty: {item.quantity}
                                  </p>
                                </div>
                                <span className="font-semibold text-ink">
                                  ₹{item.total.toLocaleString("en-IN")}
                                </span>
                              </div>
                            ))}
                          </>
                        )}

                        {(!bill || bill.prescribedItems.length === 0) &&
                          pharmacyItems.length === 0 && (
                            <div className="px-4 py-2.5 text-[11px] text-ink-soft">
                              No medicines prescribed or billed on this case.
                            </div>
                          )}

                        {/* Subtotals & Grand Total */}
                        {bill && bill.totalMedicinesCost > 0 && (
                          <div className="space-y-1 bg-slate-50/50 px-4 py-2.5 text-[11px] text-ink-soft">
                            <div className="flex justify-between">
                              <span>Treatment Subtotal</span>
                              <span className="font-medium text-ink">
                                ₹{bill.treatmentFee.toLocaleString("en-IN")}
                              </span>
                            </div>
                            {bill.prescribedMedTotal > 0 && (
                              <div className="flex justify-between">
                                <span>Prescribed Medicines Subtotal</span>
                                <span className="font-medium text-ink">
                                  ₹{bill.prescribedMedTotal.toLocaleString("en-IN")}
                                </span>
                              </div>
                            )}
                            {bill.counterMedTotal > 0 && (
                              <div className="flex justify-between">
                                <span>Counter Pharmacy Subtotal</span>
                                <span className="font-medium text-ink">
                                  ₹{bill.counterMedTotal.toLocaleString("en-IN")}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center justify-between bg-slate-50/90 px-4 py-3 text-sm font-semibold text-ink">
                          <span>Grand Total</span>
                          <span className="inline-flex items-center gap-0.5">
                            <IndianRupee className="h-3.5 w-3.5" />
                            {grandTotal.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Payment & Delivery Audit Details */}
                    <div className="grid gap-3 text-xs sm:grid-cols-2">
                      <div className="rounded-2xl border border-black/[0.06] bg-white p-3.5">
                        <p className="text-[11px] font-medium text-ink-soft">
                          Payment Details
                        </p>
                        {isPaid ? (
                          <div className="mt-1 space-y-0.5 text-ink">
                            <p className="font-semibold">
                              Paid via{" "}
                              {(
                                appointment.paymentMethod ||
                                latestPayment?.method ||
                                "UPI"
                              ).toUpperCase()}
                            </p>
                            <p className="text-[11px] text-ink-soft">
                              {formatDateTime(
                                latestPayment?.recordedAt || appointment.updatedAt
                              )}
                            </p>
                          </div>
                        ) : (
                          <p className="mt-1 text-ink-soft">
                            Awaiting payment at Pharmacy counter.
                          </p>
                        )}
                      </div>

                      <div className="rounded-2xl border border-black/[0.06] bg-white p-3.5">
                        <p className="text-[11px] font-medium text-ink-soft">
                          WhatsApp Bill Acknowledgement
                        </p>
                        {appointment.billSentStatus === "sent" ? (
                          <div className="mt-1 space-y-0.5 text-ink">
                            <p className="font-semibold text-sky-900">
                              Sent to {appointment.billSentTo || appointment.phone}
                            </p>
                            <p className="text-[11px] text-ink-soft">
                              {formatDateTime(appointment.billSentAt)}
                            </p>
                          </div>
                        ) : (
                          <p className="mt-1 text-ink-soft">
                            Bill will auto-send when marked Paid at Pharmacy.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </IosTabTransition>
            </div>

            {/* Footer (View-Only, NO Print Button) */}
            <div className="flex items-center justify-between gap-2 border-t border-black/[0.06] bg-slate-50/70 px-4 py-3 sm:px-6">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-soft">
                <Stethoscope className="h-3.5 w-3.5 text-purple-700" />
                {viewerLabel}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="liquid-btn rounded-full px-5 py-1.5 text-xs font-medium text-white transition active:scale-[0.97]"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
