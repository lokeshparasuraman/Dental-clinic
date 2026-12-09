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
    const medTotal = nextSales.reduce((s, m) => s + m.total, 0);
    const grandTotal = (appt.treatmentFee ?? appt.basePrice) + medTotal;
    const totalPaid =
      (appt.payments ?? []).length > 0
        ? (appt.payments ?? []).reduce((s, p) => s + p.amount, 0)
        : (appt.amountPaid ?? 0);

    const result = await updateAppointment(id, {
      pharmacySales: nextSales,
      paymentStatus: computeStatus(grandTotal, totalPaid),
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
  const medTotal = nextSales.reduce((s, m) => s + m.total, 0);
  const grandTotal = (appt.treatmentFee ?? appt.basePrice) + medTotal;
  const totalPaid =
    (appt.payments ?? []).length > 0
      ? (appt.payments ?? []).reduce((s, p) => s + p.amount, 0)
      : (appt.amountPaid ?? 0);

  const result = await updateAppointment(id, {
    pharmacySales: nextSales,
    paymentStatus: computeStatus(grandTotal, totalPaid),
    historySummary: `Pharmacy removed ${target.medicineName} (₹${target.total.toLocaleString("en-IN")})`,
  });

  return NextResponse.json({ ok: true, appointment: result.appointment });
}
