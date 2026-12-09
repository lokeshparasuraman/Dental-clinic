/**
 * Pharmacy Medicine Sales API (`/api/pharmacy/sales/[id]`).
 * Strictly requires Pharmacy Portal sign-in (`/pharmacy`).
 *
 * - POST: Dispenses / sells a medicine item (from catalog or custom) to a patient case
 *   and recalculates the patient's paymentStatus (including treatment fee + pharmacy bill).
 * - DELETE: Removes a pharmacy sale item by `?saleId=...` and recalculates balances.
 */
import { NextResponse } from "next/server";
import { isPharmacyPortalAuthenticated } from "@/app/lib/clinicAuth";
import {
  getAppointmentById,
  updateAppointment,
  type PaymentStatus,
} from "@/app/lib/appointmentsStore";
import type { PharmacySaleItem } from "@/app/lib/pharmacyCatalog";
import { calculateCaseBill } from "@/app/lib/billingSummary";

function computeStatus(grandTotal: number, totalPaid: number): PaymentStatus {
  if (totalPaid <= 0) return "unpaid";
  if (totalPaid >= grandTotal && grandTotal > 0) return "paid";
  return "partial";
}

interface SaleBody {
  medicineName?: string;
  quantity?: number | string;
  unitPrice?: number | string;
  note?: string;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isPharmacyPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Pharmacy Portal sign-in required (/pharmacy)." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  try {
    const body = (await request.json()) as SaleBody;
    const medicineName = body.medicineName?.trim() || "";
    const quantity = Math.max(1, Math.round(Number(body.quantity || 1)));
    const unitPrice = Math.max(0, Math.round(Number(body.unitPrice || 0)));

    if (medicineName.length < 2) {
      return NextResponse.json({ error: "Medicine name is required." }, { status: 400 });
    }
    if (unitPrice <= 0) {
      return NextResponse.json({ error: "Unit price must be greater than ₹0." }, { status: 400 });
    }

    const total = quantity * unitPrice;
    const now = new Date().toISOString();
    const sale: PharmacySaleItem = {
      id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      medicineName,
      quantity,
      unitPrice,
      total,
      soldAt: now,
      note: body.note?.trim() || undefined,
    };

    const nextSales = [...(appt.pharmacySales ?? []), sale];
    const bill = calculateCaseBill({ ...appt, pharmacySales: nextSales });
    const totalPaid =
      (appt.payments ?? []).length > 0
        ? (appt.payments ?? []).reduce((s, p) => s + p.amount, 0)
        : (appt.amountPaid ?? 0);

    const result = await updateAppointment(id, {
      pharmacySales: nextSales,
      paymentStatus: computeStatus(bill.grandTotal, totalPaid),
      historySummary: `Pharmacy dispensed ${medicineName} ×${quantity} (₹${total.toLocaleString("en-IN")})`,
    });

    return NextResponse.json({ ok: true, appointment: result.appointment }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid medicine sale payload." }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isPharmacyPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Pharmacy Portal sign-in required (/pharmacy)." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const saleId = searchParams.get("saleId")?.trim();
  if (!saleId) {
    return NextResponse.json({ error: "saleId is required." }, { status: 400 });
  }

  const existing = appt.pharmacySales ?? [];
  const target = existing.find((s) => s.id === saleId);
  if (!target) {
    return NextResponse.json({ error: "Pharmacy sale not found." }, { status: 404 });
  }

  const nextSales = existing.filter((s) => s.id !== saleId);
  const bill = calculateCaseBill({ ...appt, pharmacySales: nextSales });
  const totalPaid =
    (appt.payments ?? []).length > 0
      ? (appt.payments ?? []).reduce((s, p) => s + p.amount, 0)
      : (appt.amountPaid ?? 0);

  const result = await updateAppointment(id, {
    pharmacySales: nextSales,
    paymentStatus: computeStatus(bill.grandTotal, totalPaid),
    historySummary: `Pharmacy removed ${target.medicineName} (₹${target.total.toLocaleString("en-IN")})`,
  });

  return NextResponse.json({ ok: true, appointment: result.appointment });
}

interface RxPricingItemBody {
  rxId?: string;
  quantity?: number | string;
  unitPrice?: number | string;
}

/**
 * PATCH: Pharmacy enters/updates individual Quantity & Unit Price (₹)
 * for each medicine prescribed by the Doctor so it is automatically included
 * in the patient's itemized Medical Bill and visible to the Doctor.
 * Note: Pharmacy can ONLY update pricing fields — never clinical Rx instructions.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isPharmacyPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Pharmacy sign-in required (/pharmacy) to set medicine prices." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  try {
    const body = (await request.json()) as { items?: RxPricingItemBody[] };
    const updates = Array.isArray(body.items) ? body.items : [];
    if (updates.length === 0) {
      return NextResponse.json(
        { error: "No prescribed medicine pricing items provided." },
        { status: 400 }
      );
    }

    const updateMap = new Map<string, { quantity: number; unitPrice: number }>();
    for (const u of updates) {
      if (!u.rxId) continue;
      const quantity = Math.max(1, Math.round(Number(u.quantity || 1)));
      const unitPrice = Math.max(0, Math.round(Number(u.unitPrice || 0)));
      updateMap.set(u.rxId, { quantity, unitPrice });
    }

    const now = new Date().toISOString();
    const existingRx = appt.prescriptions ?? [];
    const nextRx = existingRx.map((rx) => {
      const pricing = updateMap.get(rx.id);
      if (!pricing) return rx;
      return {
        ...rx,
        quantity: pricing.quantity,
        unitPrice: pricing.unitPrice,
        totalPrice: pricing.quantity * pricing.unitPrice,
        pricedAt: now,
      };
    });

    const bill = calculateCaseBill({ ...appt, prescriptions: nextRx });
    const totalPaid =
      (appt.payments ?? []).length > 0
        ? (appt.payments ?? []).reduce((s, p) => s + p.amount, 0)
        : (appt.amountPaid ?? 0);

    const result = await updateAppointment(id, {
      prescriptions: nextRx,
      paymentStatus:
        appt.paymentStatus === "paid"
          ? computeStatus(bill.grandTotal, totalPaid)
          : appt.paymentStatus,
      historySummary: `Pharmacy updated Rx medicine prices (Prescribed Meds: ₹${bill.prescribedMedTotal.toLocaleString("en-IN")}, Total Bill: ₹${bill.grandTotal.toLocaleString("en-IN")})`,
    });

    return NextResponse.json({ ok: true, appointment: result.appointment });
  } catch {
    return NextResponse.json(
      { error: "Invalid prescription pricing payload." },
      { status: 400 }
    );
  }
}
