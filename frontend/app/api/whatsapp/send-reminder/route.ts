/**
 * POST /api/whatsapp/send-reminder
 * Sends an Appointment, Re-visit, or Medication Reminder Alert directly to
 * the patient's mobile via Meta's WhatsApp Cloud API.
 */
import { NextResponse } from "next/server";
import { isClinicAuthenticated } from "@/app/lib/clinicAuth";
import { getAppointmentById, updateAppointment } from "@/app/lib/appointmentsStore";
import { readClinicSettings } from "@/app/lib/settingsStore";
import {
  formatReminderMessage,
  sendWhatsAppText,
} from "@/app/lib/whatsappCloud";

export async function POST(request: Request) {
  if (!(await isClinicAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      appointmentId?: string;
      kind?: "appointment" | "revisit" | "medication";
    };
    const id = body.appointmentId?.trim();
    if (!id) {
      return NextResponse.json({ error: "appointmentId is required." }, { status: 400 });
    }

    const [appt, settings] = await Promise.all([
      getAppointmentById(id),
      readClinicSettings(),
    ]);

    if (!appt) {
      return NextResponse.json({ error: "Case not found." }, { status: 404 });
    }

    const kind = body.kind ?? "appointment";
    const text = formatReminderMessage(appt, settings, kind);
    const sendResult = await sendWhatsAppText(appt.phone, text);

    if (sendResult.ok) {
      await updateAppointment(id, {
        historySummary: `WhatsApp ${kind} reminder sent via Cloud API to +${sendResult.to}`,
      });
    }

    return NextResponse.json(sendResult, { status: sendResult.ok ? 200 : 422 });
  } catch {
    return NextResponse.json({ error: "Could not send reminder." }, { status: 400 });
  }
}
