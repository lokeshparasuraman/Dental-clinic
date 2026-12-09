/**
 * POST /api/whatsapp/send-bill
 * Sends an itemized Medical & Pharmacy Bill directly to the patient's mobile
 * via Meta's WhatsApp Cloud API. Restricted to signed-in Pharmacy staff.
 */
import { NextResponse } from "next/server";
import { isPharmacyPortalAuthenticated } from "@/app/lib/clinicAuth";
import { getAppointmentById, updateAppointment } from "@/app/lib/appointmentsStore";
import { readClinicSettings } from "@/app/lib/settingsStore";
import {
  formatMedicalBillMessage,
  sendWhatsAppText,
} from "@/app/lib/whatsappCloud";

export async function POST(request: Request) {
  if (!(await isPharmacyPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Pharmacy Portal sign-in required (/pharmacy) to send bills." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as { appointmentId?: string };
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

    const text = formatMedicalBillMessage(appt, settings);
    const sendResult = await sendWhatsAppText(appt.phone, text);

    if (sendResult.ok) {
      await updateAppointment(id, {
        historySummary: `Medical bill sent via WhatsApp Cloud API to +${sendResult.to}`,
      });
    }

    return NextResponse.json(sendResult, { status: sendResult.ok ? 200 : 422 });
  } catch {
    return NextResponse.json({ error: "Could not send bill." }, { status: 400 });
  }
}
