/**
 * POST /api/appointments
 *
 * Validates incoming booking requests from `Appointment.tsx`, resolves the
 * selected treatment from `DENTAL_SERVICES`, generates a booking reference ID,
 * and forwards the event to the automation webhook layer.
 */
import { NextResponse } from "next/server";
import {
  CUSTOM_CONSULT_BASE_PRICE,
  CUSTOM_SERVICE_ID,
  DENTAL_SERVICES,
  formatBasePrice,
} from "@/app/lib/services";
import { buildCalendlyUrl } from "@/app/lib/site";
import {
  createReferenceId,
  dispatchAutomationEvent,
  type AppointmentPayload,
} from "@/app/lib/automation";
import { createAppointment, listAppointments } from "@/app/lib/appointmentsStore";
import { listPatients } from "@/app/lib/patientsStore";
import { isClinicAuthenticated } from "@/app/lib/clinicAuth";
import {
  listAvailabilityEntries,
  resolveDateAvailability,
} from "@/app/lib/availabilityStore";
import { readClinicSettings } from "@/app/lib/settingsStore";
import { pushAppointmentToDoctorCalendar } from "@/app/lib/calendarPush";
import { bookAppointmentInCalendly } from "@/app/lib/calendlyApi";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isClinicAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const data = await listAppointments();
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

interface IncomingBody {
  fullName?: string;
  phone?: string;
  email?: string;
  serviceId?: string;
  customIssue?: string;
  preferredDate?: string;
  preferredTime?: "morning" | "afternoon" | "evening" | "flexible";
  patientType?: "new" | "returning";
  patientId?: string;
  assignedDoctor?: string;
  bookingSource?: "online" | "walk-in";
  notes?: string;
}

function normalizePatientIdInput(raw?: string): string | undefined {
  const trimmed = (raw || "").trim().toUpperCase();
  if (!trimmed) return undefined;
  const digitsMatch = /^(?:PT-?)?(\d+)$/i.exec(trimmed);
  if (digitsMatch) {
    return `PT-${digitsMatch[1].padStart(4, "0")}`;
  }
  return trimmed;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as IncomingBody;

    const fullName = body.fullName?.trim() || "";
    const phone = body.phone?.trim() || "";
    const email = body.email?.trim() || undefined;
    const notes = body.notes?.trim() || undefined;

    if (fullName.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name." },
        { status: 400 }
      );
    }

    if (phone.length < 6) {
      return NextResponse.json(
        { error: "Please enter a valid phone number." },
        { status: 400 }
      );
    }

    const isCustomIssue = body.serviceId === CUSTOM_SERVICE_ID;
    const customIssue = body.customIssue?.trim() || "";

    if (isCustomIssue && customIssue.length < 3) {
      return NextResponse.json(
        { error: "Please briefly describe your dental issue." },
        { status: 400 }
      );
    }

    // Server-side Doctor Availability check: only accept bookings when Doctor is available
    const todayIso = new Date().toISOString().split("T")[0];
    const requestedDate =
      body.preferredDate && /^\d{4}-\d{2}-\d{2}$/.test(body.preferredDate)
        ? body.preferredDate
        : todayIso;
    const [availEntries, clinicSettings] = await Promise.all([
      listAvailabilityEntries(),
      readClinicSettings(),
    ]);
    const dateAvailability = resolveDateAvailability(requestedDate, availEntries);
    if (dateAvailability.status === "absent") {
      return NextResponse.json(
        {
          error: `Doctor is unavailable on ${requestedDate}${
            dateAvailability.alertNote ? ` (${dateAvailability.alertNote})` : ""
          }. Please book on another available date.`,
          unavailableDate: requestedDate,
          alertNote: dateAvailability.alertNote,
          recommendedDates: dateAvailability.recommendedDates,
        },
        { status: 409 }
      );
    }

    const matchedService =
      DENTAL_SERVICES.find((s) => s.id === body.serviceId) ?? DENTAL_SERVICES[0];

    const payload: AppointmentPayload = {
      referenceId: createReferenceId(),
      fullName,
      phone,
      email,
      serviceId: isCustomIssue ? CUSTOM_SERVICE_ID : matchedService.id,
      serviceTitle: isCustomIssue ? customIssue : matchedService.title,
      customIssue: isCustomIssue ? customIssue : undefined,
      category: isCustomIssue ? "custom" : matchedService.category,
      basePrice: isCustomIssue ? CUSTOM_CONSULT_BASE_PRICE : matchedService.basePrice,
      currency: "INR",
      preferredDate: requestedDate,
      preferredTime: body.preferredTime || "flexible",
      patientType: body.patientType === "returning" ? "returning" : "new",
      notes,
    };

    const assignedDoctor = body.assignedDoctor?.trim() || undefined;
    const matchedDoctorProfile = assignedDoctor
      ? clinicSettings.doctors.find(
          (d) => d.name.toLowerCase() === assignedDoctor.toLowerCase()
        )
      : undefined;

    const automation = await dispatchAutomationEvent("appointment.requested", payload);
    const calendlyUrl = buildCalendlyUrl({
      baseUrlOverride:
        matchedDoctorProfile?.calendlyUrl || clinicSettings.calendlyUrl,
      fullName: payload.fullName,
      email: payload.email,
      phone: payload.phone,
      serviceTitle: payload.serviceTitle,
      priceLabel: formatBasePrice(payload.basePrice),
      preferredDate: payload.preferredDate,
      notes: payload.notes,
    });

    // If Returning Patient provided a Patient ID, verify it exists and attach to their visit history
    const requestedPatientId =
      body.patientType === "returning"
        ? normalizePatientIdInput(body.patientId)
        : undefined;
    if (requestedPatientId) {
      const allPatients = await listPatients();
      const matchedExisting = allPatients.find(
        (p) => p.patientId.toUpperCase() === requestedPatientId
      );
      if (!matchedExisting) {
        return NextResponse.json(
          {
            error: `Patient ID ${requestedPatientId} was not found. Please check your Patient ID or leave it blank to match by phone number.`,
          },
          { status: 400 }
        );
      }
    }

    const bookingSource = body.bookingSource === "walk-in" ? "walk-in" : "online";
    const saved = await createAppointment(
      payload,
      calendlyUrl,
      assignedDoctor,
      bookingSource,
      requestedPatientId
    );

    // 1. Official Calendly API v2 (`POST /invitees`): backend-only auto-sync to Doctor's calendar
    const targetApiDoc =
      matchedDoctorProfile?.calendlyToken && matchedDoctorProfile?.calendlyEventTypeUri
        ? matchedDoctorProfile
        : clinicSettings.doctors.find(
            (d) => d.calendlyToken && d.calendlyEventTypeUri
          );
    const apiToken =
      targetApiDoc?.calendlyToken || process.env.CALENDLY_API_TOKEN?.trim() || "";
    const apiEventTypeUri =
      targetApiDoc?.calendlyEventTypeUri ||
      process.env.CALENDLY_EVENT_TYPE_URI?.trim() ||
      "";
    if (apiToken && apiEventTypeUri) {
      await bookAppointmentInCalendly(
        apiToken,
        apiEventTypeUri,
        saved.appointment
      ).catch(() => {});
    }

    // 2. Optional Google Calendar webhook fallback
    const clinicLocation = `${clinicSettings.clinicName}, ${clinicSettings.addressLine1}, ${clinicSettings.addressLine2}`;
    await pushAppointmentToDoctorCalendar(
      saved.appointment,
      clinicLocation,
      matchedDoctorProfile?.calendarSyncWebhookUrl
    ).catch(() => {});

    return NextResponse.json(
      {
        ok: true,
        referenceId: payload.referenceId,
        appointment: saved.appointment,
        calendlyUrl,
        syncedToOfflineServer: saved.syncedToOfflineServer,
        automation,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "We couldn't process your request. Please try again or call the front desk." },
      { status: 400 }
    );
  }
}
