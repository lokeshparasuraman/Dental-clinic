/**
 * Pharmacy Payment Completion API (`/api/clinic/payments/[id]`).
 *
 * Strictly requires Pharmacy sign-in (`/pharmacy`).
 * - PATCH: Toggles a case's payment status between `paid` and `unpaid` (no partial/due system).
 *   When marked Paid, records the exact paid timestamp & payment mode, and automatically sends
 *   the complete itemized Medical Bill + Doctor's Prescription (Rx) + Paid Amount via
 *   Meta WhatsApp Cloud API, storing delivery acknowledgement (`billSentStatus` / `billSentAt`).
 */
import { NextResponse } from "next/server";
import { isPharmacyPortalAuthenticated } from "@/app/lib/clinicAuth";
import {
  getAppointmentById,
  updateAppointment,
  type PaymentMethod,
  type PaymentTransaction,
} from "@/app/lib/appointmentsStore";
import { readClinicSettings } from "@/app/lib/settingsStore";
import {
  formatMedicalBillMessage,
  sendWhatsAppText,
} from "@/app/lib/whatsappCloud";
import { calculateCaseBill } from "@/app/lib/billingSummary";

const VALID_METHODS: PaymentMethod[] = ["upi", "cash", "card", "insurance"];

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
    return NextResponse.json(
      { error: "Could not update payment status." },
      { status: 400 }
    );
  }
}
