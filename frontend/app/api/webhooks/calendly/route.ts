/**
 * Inbound Scheduling Webhook (`POST /api/webhooks/calendly`).
 *
 * When a patient books or cancels a slot through a doctor's online booking link,
 * this webhook automatically syncs the confirmed date, time (IST), and status
 * straight into `backend/clinic.db` so Reception, Doctor, and Pharmacy stay in sync:
 * - `invitee.created`: Updates an existing matching patient case (or creates a new
 *   confirmed case) with exact `confirmedDate`, `confirmedTime`, and `status: "confirmed"`.
 * - `invitee.canceled`: Marks the matching case as `cancelled` with audit history.
 */
import { NextResponse } from "next/server";
import {
  createAppointment,
  listAppointments,
  updateAppointment,
} from "@/app/lib/appointmentsStore";
import { createReferenceId } from "@/app/lib/automation";
import { DENTAL_SERVICES } from "@/app/lib/services";
import { readClinicSettings } from "@/app/lib/settingsStore";

export const dynamic = "force-dynamic";

interface CalendlyWebhookPayload {
  event?: "invitee.created" | "invitee.canceled" | string;
  payload?: {
    name?: string;
    email?: string;
    uri?: string;
    tracking?: { utm_content?: string };
    questions_and_answers?: { question?: string; answer?: string }[];
    scheduled_event?: {
      name?: string;
      start_time?: string;
      event_memberships?: { user_name?: string; user_email?: string }[];
    };
  };
}

function toIstDateAndTime(iso?: string): { date?: string; time?: string } {
  if (!iso) return {};
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return {};
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(dt);
    const time = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(dt);
    return { date: parts, time: time.toUpperCase() };
  } catch {
    return {};
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CalendlyWebhookPayload;
    const eventType = body.event || "";
    const p = body.payload;
    if (!p) {
      return NextResponse.json({ error: "Missing webhook payload." }, { status: 400 });
    }

    const fullName = p.name?.trim() || "Online Patient";
    const email = p.email?.trim() || undefined;
    const qaText = (p.questions_and_answers ?? [])
      .map((q) => q.answer || "")
      .join(" | ");
    const phoneMatch = /(\+?\d[\d\s-]{8,14}\d)/.exec(qaText);
    const phone = phoneMatch ? phoneMatch[1].trim() : email || "Online Booking";
    const { date, time } = toIstDateAndTime(p.scheduled_event?.start_time);

    const [apptData, settings] = await Promise.all([
      listAppointments(),
      readClinicSettings(),
    ]);

    // Match host name to clinic doctor roster if possible
    const hostName = p.scheduled_event?.event_memberships?.[0]?.user_name || "";
    const matchedDoctor =
      settings.doctors.find(
        (d) =>
          hostName &&
          d.name.toLowerCase().includes(hostName.toLowerCase().split(" ")[0])
      )?.name || settings.doctors[0]?.name;

    // Try matching an existing pending/confirmed case by email or phone
    const existing = apptData.appointments.find((a) => {
      if (email && a.email && a.email.toLowerCase() === email.toLowerCase()) {
        return a.status !== "completed" && a.status !== "cancelled";
      }
      if (phoneMatch) {
        const cleanA = a.phone.replace(/\D/g, "").slice(-10);
        const cleanB = phone.replace(/\D/g, "").slice(-10);
        return cleanA.length === 10 && cleanA === cleanB && a.status !== "completed";
      }
      return false;
    });

    if (eventType === "invitee.canceled") {
      if (existing) {
        await updateAppointment(existing.id, {
          status: "cancelled",
          historySummary: `Patient cancelled scheduled slot (${date || ""} ${time || ""})`,
        });
      }
      return NextResponse.json({ ok: true, handled: "canceled" });
    }

    if (eventType === "invitee.created") {
      if (existing) {
        await updateAppointment(existing.id, {
          status: "confirmed",
          confirmedDate: date || existing.confirmedDate,
          confirmedTime: time || existing.confirmedTime,
          assignedDoctor: existing.assignedDoctor || matchedDoctor,
          historySummary: `Exact slot confirmed online for ${date || "scheduled date"} at ${time || ""}`,
        });
        return NextResponse.json({
          ok: true,
          handled: "updated-existing",
          appointmentId: existing.id,
        });
      }

      const defaultService = DENTAL_SERVICES[0];
      const serviceTitle =
        p.tracking?.utm_content ||
        p.scheduled_event?.name ||
        defaultService.title;

      const created = await createAppointment(
        {
          referenceId: createReferenceId(),
          fullName,
          phone,
          email,
          serviceId: defaultService.id,
          serviceTitle,
          category: defaultService.category,
          basePrice: defaultService.basePrice,
          currency: "INR",
          preferredDate: date,
          preferredTime: "flexible",
          patientType: "new",
          notes: qaText || "Confirmed via online slot booking",
        },
        null,
        matchedDoctor
      );

      if (date || time) {
        await updateAppointment(created.appointment.id, {
          status: "confirmed",
          confirmedDate: date,
          confirmedTime: time,
          historySummary: `Online slot booked & confirmed for ${date || ""} ${time || ""}`,
        });
      }

      return NextResponse.json(
        { ok: true, handled: "created", appointmentId: created.appointment.id },
        { status: 201 }
      );
    }

    return NextResponse.json({ ok: true, ignored: eventType });
  } catch {
    return NextResponse.json(
      { error: "Invalid scheduling webhook payload." },
      { status: 400 }
    );
  }
}
