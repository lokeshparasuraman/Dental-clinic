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
import { isClinicAuthenticated } from "@/app/lib/clinicAuth";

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
  notes?: string;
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
      preferredDate: body.preferredDate || undefined,
      preferredTime: body.preferredTime || "flexible",
      patientType: body.patientType === "returning" ? "returning" : "new",
      notes,
    };

    const automation = await dispatchAutomationEvent("appointment.requested", payload);
    const calendlyUrl = buildCalendlyUrl({
      fullName: payload.fullName,
      email: payload.email,
      phone: payload.phone,
      serviceTitle: payload.serviceTitle,
      priceLabel: formatBasePrice(payload.basePrice),
      preferredDate: payload.preferredDate,
      notes: payload.notes,
    });

    const saved = await createAppointment(payload, calendlyUrl);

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
