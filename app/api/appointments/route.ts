/**
 * POST /api/appointments
 *
 * Validates incoming booking requests from `Appointment.tsx`, resolves the
 * selected treatment from `DENTAL_SERVICES`, generates a booking reference ID,
 * and forwards the event to the automation webhook layer.
 */
import { NextResponse } from "next/server";
import { DENTAL_SERVICES } from "@/app/lib/services";
import {
  createReferenceId,
  dispatchAutomationEvent,
  type AppointmentPayload,
} from "@/app/lib/automation";

interface IncomingBody {
  fullName?: string;
  phone?: string;
  email?: string;
  serviceId?: string;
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

    const matchedService =
      DENTAL_SERVICES.find((s) => s.id === body.serviceId) ?? DENTAL_SERVICES[0];

    const payload: AppointmentPayload = {
      referenceId: createReferenceId(),
      fullName,
      phone,
      email,
      serviceId: matchedService.id,
      serviceTitle: matchedService.title,
      category: matchedService.category,
      basePrice: matchedService.basePrice,
      currency: "INR",
      preferredDate: body.preferredDate || undefined,
      preferredTime: body.preferredTime || "flexible",
      patientType: body.patientType === "returning" ? "returning" : "new",
      notes,
    };

    const automation = await dispatchAutomationEvent("appointment.requested", payload);

    return NextResponse.json(
      {
        ok: true,
        referenceId: payload.referenceId,
        appointment: payload,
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
