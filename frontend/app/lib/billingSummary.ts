/**
 * Shared Billing & Itemized Pricing Calculator (`billingSummary.ts`).
 *
 * Single source of truth used across:
 * - `/pharmacy` (Medicine Counter, Rx Pricing & Billing Ledger)
 * - `/doctor` (View-Only Bill Modal, Case Cards & Revenue Analytics)
 * - WhatsApp Auto-Bill (`whatsappCloud.ts`)
 * - Optional Printable Bill (`/reception/print/[id]`)
 *
 * Ensures that EVERY medicine prescribed by the Doctor is automatically
 * included in the bill with its individual Pharmacy-entered price, plus
 * the consultation/treatment fee and any extra counter pharmacy items.
 */
import type { PrescriptionItem, StoredAppointment } from "./appointmentsStore";

export interface PricedPrescriptionLine {
  id: string;
  medicine: string;
  medicineType: string;
  dosage: string;
  frequency: string;
  duration: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  isPriced: boolean;
  pricedAt?: string;
}

export interface CaseBillSummary {
  treatmentFee: number;
  prescribedItems: PricedPrescriptionLine[];
  prescribedMedTotal: number;
  unpricedRxCount: number;
  counterMedTotal: number;
  totalMedicinesCost: number;
  grandTotal: number;
}

/** Computes the exact line total for a single prescribed medicine item. */
export function getPrescriptionLineTotal(rx: PrescriptionItem): number {
  const qty = Math.max(1, Math.round(Number(rx.quantity ?? 1)));
  const unit = Math.max(0, Math.round(Number(rx.unitPrice ?? 0)));
  if (typeof rx.totalPrice === "number" && Number.isFinite(rx.totalPrice) && rx.totalPrice >= 0) {
    return Math.round(rx.totalPrice);
  }
  return qty * unit;
}

/** Calculates the complete itemized bill breakdown for any patient case. */
export function calculateCaseBill(appt: StoredAppointment): CaseBillSummary {
  const treatmentFee = Math.max(0, Math.round(appt.treatmentFee ?? appt.basePrice ?? 0));

  const prescribedItems: PricedPrescriptionLine[] = (appt.prescriptions ?? []).map((rx) => {
    const quantity = Math.max(1, Math.round(Number(rx.quantity ?? 1)));
    const unitPrice = Math.max(0, Math.round(Number(rx.unitPrice ?? 0)));
    const totalPrice = getPrescriptionLineTotal(rx);
    const isPriced = typeof rx.unitPrice === "number" && rx.unitPrice > 0;
    return {
      id: rx.id,
      medicine: rx.medicine,
      medicineType: rx.medicineType || "Tablet",
      dosage: rx.dosage || "",
      frequency: rx.frequency || "",
      duration: rx.duration || "",
      quantity,
      unitPrice,
      totalPrice,
      isPriced,
      pricedAt: rx.pricedAt,
    };
  });

  const prescribedMedTotal = prescribedItems.reduce((sum, item) => sum + item.totalPrice, 0);
  const unpricedRxCount = prescribedItems.filter((item) => !item.isPriced).length;
  const counterMedTotal = (appt.pharmacySales ?? []).reduce((sum, item) => sum + item.total, 0);
  const totalMedicinesCost = prescribedMedTotal + counterMedTotal;
  const grandTotal = treatmentFee + totalMedicinesCost;

  return {
    treatmentFee,
    prescribedItems,
    prescribedMedTotal,
    unpricedRxCount,
    counterMedTotal,
    totalMedicinesCost,
    grandTotal,
  };
}
