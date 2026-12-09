/**
 * Per-Case & Per-Patient Billing Ledger API (`/api/clinic/payments/[id]`).
 *
 * - POST: Records an itemized payment installment (amount, mode, date, UPI/receipt ref, note),
 *   recalculates total `amountPaid` and `paymentStatus` (`unpaid` / `partial` / `paid`),
 *   and logs the transaction in the case timeline.
 * - DELETE: Voids/removes a payment transaction by `?paymentId=...` and recalculates balances.
 */
import { NextResponse } from "next/server";
import { isPharmacyPortalAuthenticated } from "@/app/lib/clinicAuth";
import {
  getAppointmentById,
  updateAppointment,
  type PaymentMethod,
  type PaymentStatus,
  type PaymentTransaction,
} from "@/app/lib/appointmentsStore";
import { readClinicSettings } from "@/app/lib/settingsStore";
import {
  formatMedicalBillMessage,
  sendWhatsAppText,
} from "@/app/lib/whatsappCloud";
import { calculateCaseBill } from "@/app/lib/billingSummary";

const VALID_METHODS: PaymentMethod[] = ["upi", "cash", "card", "insurance"];

function computePaymentStatus(totalFee: number, totalPaid: number): PaymentStatus {
  if (totalPaid <= 0) return "unpaid";
  if (totalPaid >= totalFee && totalFee > 0) return "paid";
  return "partial";
}

interface AddPaymentBody {
  amount?: number | string;
  method?: PaymentMethod;
  date?: string;
  reference?: string;
  note?: string;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isPharmacyPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Pharmacy & Billing sign-in required (/pharmacy) to record payments." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  try {
    const body = (await request.json()) as AddPaymentBody;
    const amount = Math.round(Number(body.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Enter a valid payment amount greater than ₹0." },
        { status: 400 }
      );
    }

    const method: PaymentMethod = VALID_METHODS.includes(body.method as PaymentMethod)
      ? (body.method as PaymentMethod)
      : "upi";

    const now = new Date().toISOString();
    const tx: PaymentTransaction = {
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amount,
      method,
      date: body.date?.trim() || now.slice(0, 10),
      reference: body.reference?.trim() || undefined,
      note: body.note?.trim() || undefined,
      recordedAt: now,
    };

    const nextPayments = [...(appt.payments ?? []), tx];
    const totalPaid = nextPayments.reduce((sum, p) => sum + p.amount, 0);
    const totalFee = calculateCaseBill(appt).grandTotal;
    const nextStatus = computePaymentStatus(totalFee, totalPaid);

    const result = await updateAppointment(id, {
      payments: nextPayments,
      amountPaid: totalPaid,
      paymentStatus: nextStatus,
      paymentMethod: method,
      historySummary: `Payment received: ₹${amount.toLocaleString("en-IN")} via ${method.toUpperCase()}${tx.reference ? ` (${tx.reference})` : ""}`,
    });

    return NextResponse.json({ ok: true, appointment: result.appointment }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid payment payload." }, { status: 400 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isPharmacyPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Pharmacy & Billing sign-in required (/pharmacy) to toggle payment status." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  try {
    const body = (await request.json()) as {
      paid?: boolean;
      method?: PaymentMethod;
      reference?: string;
    };
    const isPaid = Boolean(body.paid);
    const method: PaymentMethod = VALID_METHODS.includes(body.method as PaymentMethod)
      ? (body.method as PaymentMethod)
      : (appt.paymentMethod ?? "upi");

    const grandTotal = calculateCaseBill(appt).grandTotal;
    const now = new Date().toISOString();

    if (isPaid) {
      const tx: PaymentTransaction = {
        id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        amount: grandTotal,
        method,
        date: now.slice(0, 10),
        reference: body.reference?.trim() || undefined,
        note: "Payment completed at Pharmacy",
        recordedAt: now,
      };

      const result = await updateAppointment(id, {
        payments: [tx],
        amountPaid: grandTotal,
        paymentStatus: "paid",
        paymentMethod: method,
        historySummary: `Payment completed: ₹${grandTotal.toLocaleString("en-IN")} via ${method.toUpperCase()}`,
      });

      // Automatically send the complete Bill + Prescription + Paid Amount to patient WhatsApp
      let whatsappAutoSend = null;
      let finalAppointment = result.appointment;
      if (result.appointment) {
        const settings = await readClinicSettings();
        const billText = formatMedicalBillMessage(result.appointment, settings);
        whatsappAutoSend = await sendWhatsAppText(result.appointment.phone, billText);
        const ackRes = await updateAppointment(id, {
          billSentStatus: whatsappAutoSend.ok ? "sent" : "failed",
          billSentAt: new Date().toISOString(),
          billSentTo: `+${whatsappAutoSend.to}`,
          historySummary: whatsappAutoSend.ok
            ? `Auto-sent Medical Bill + Rx via WhatsApp to +${whatsappAutoSend.to}`
            : `Bill auto-send pending/failed (${whatsappAutoSend.error || "API not configured"})`,
        });
        if (ackRes.appointment) {
          finalAppointment = ackRes.appointment;
        }
      }

      return NextResponse.json({
        ok: true,
        appointment: finalAppointment,
        whatsappAutoSend,
      });
    }

    const result = await updateAppointment(id, {
      payments: [],
      amountPaid: 0,
      paymentStatus: "unpaid",
      historySummary: "Payment marked as pending",
    });
    return NextResponse.json({ ok: true, appointment: result.appointment });
  } catch {
    return NextResponse.json({ error: "Could not update payment status." }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isPharmacyPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Pharmacy & Billing sign-in required (/pharmacy) to void payments." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const paymentId = searchParams.get("paymentId")?.trim();
  if (!paymentId) {
    return NextResponse.json({ error: "paymentId is required." }, { status: 400 });
  }

  const existing = appt.payments ?? [];
  const target = existing.find((p) => p.id === paymentId);
  if (!target) {
    return NextResponse.json({ error: "Payment entry not found." }, { status: 404 });
  }

  const nextPayments = existing.filter((p) => p.id !== paymentId);
  const totalPaid = nextPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalFee = calculateCaseBill(appt).grandTotal;
  const nextStatus = computePaymentStatus(totalFee, totalPaid);

  const result = await updateAppointment(id, {
    payments: nextPayments,
    amountPaid: totalPaid,
    paymentStatus: nextStatus,
    historySummary: `Payment voided: ₹${target.amount.toLocaleString("en-IN")}`,
  });

  return NextResponse.json({ ok: true, appointment: result.appointment });
}
