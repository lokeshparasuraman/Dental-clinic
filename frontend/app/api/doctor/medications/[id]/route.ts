/**
 * Doctor-only Medication Management API (`/api/doctor/medications/[id]`).
 * Strictly enforces `session.role === "doctor"` for adding (POST), editing (PUT),
 * and deleting (DELETE) prescribed medications on a patient case.
 */
import { NextResponse } from "next/server";
import { isDoctorPortalAuthenticated } from "@/app/lib/clinicAuth";
import {
  formatPrescriptionsSummary,
  getAppointmentById,
  updateAppointment,
  type PrescriptionItem,
} from "@/app/lib/appointmentsStore";

async function requireDoctor() {
  if (!(await isDoctorPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Forbidden: Doctor sign-in required at /doctor to modify medications." },
      { status: 403 }
    );
  }
  return null;
}

interface MedBody {
  prescriptionId?: string;
  medicine?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
  prescribedBy?: string;
  markOnMedication?: boolean;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireDoctor();
  if (denied) return denied;

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  try {
    const body = (await request.json()) as MedBody;
    const medicine = body.medicine?.trim() || "";
    if (medicine.length < 2) {
      return NextResponse.json({ error: "Please enter a medicine name." }, { status: 400 });
    }

    const now = new Date().toISOString();
    const newItem: PrescriptionItem = {
      id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      medicine,
      dosage: body.dosage?.trim() || "",
      frequency: body.frequency?.trim() || "",
      duration: body.duration?.trim() || "",
      instructions: body.instructions?.trim() || undefined,
      prescribedBy: body.prescribedBy?.trim() || appt.assignedDoctor || "Doctor",
      updatedAt: now,
    };

    const nextList = [...(appt.prescriptions ?? []), newItem];
    const result = await updateAppointment(id, {
      prescriptions: nextList,
      medications: formatPrescriptionsSummary(nextList),
      status: body.markOnMedication ? "medication" : undefined,
      historySummary: `Dr. prescribed ${medicine}${newItem.dosage ? ` ${newItem.dosage}` : ""}`,
    });

    return NextResponse.json({ ok: true, appointment: result.appointment }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid medication payload." }, { status: 400 });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireDoctor();
  if (denied) return denied;

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  try {
    const body = (await request.json()) as MedBody;
    const rxId = body.prescriptionId?.trim();
    const medicine = body.medicine?.trim() || "";
    if (!rxId || medicine.length < 2) {
      return NextResponse.json(
        { error: "Prescription ID and medicine name are required." },
        { status: 400 }
      );
    }

    const existing = appt.prescriptions ?? [];
    if (!existing.some((item) => item.id === rxId)) {
      return NextResponse.json({ error: "Prescription entry not found." }, { status: 404 });
    }

    const now = new Date().toISOString();
    const nextList = existing.map((item) =>
      item.id === rxId
        ? {
            ...item,
            medicine,
            dosage: body.dosage?.trim() || "",
            frequency: body.frequency?.trim() || "",
            duration: body.duration?.trim() || "",
            instructions: body.instructions?.trim() || undefined,
            prescribedBy: body.prescribedBy?.trim() || item.prescribedBy,
            updatedAt: now,
          }
        : item
    );

    const result = await updateAppointment(id, {
      prescriptions: nextList,
      medications: formatPrescriptionsSummary(nextList),
      historySummary: `Dr. updated medication: ${medicine}`,
    });

    return NextResponse.json({ ok: true, appointment: result.appointment });
  } catch {
    return NextResponse.json({ error: "Invalid medication payload." }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireDoctor();
  if (denied) return denied;

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const rxId = searchParams.get("prescriptionId")?.trim();
  if (!rxId) {
    return NextResponse.json({ error: "prescriptionId query parameter is required." }, { status: 400 });
  }

  const existing = appt.prescriptions ?? [];
  const target = existing.find((item) => item.id === rxId);
  if (!target) {
    return NextResponse.json({ error: "Prescription entry not found." }, { status: 404 });
  }

  const nextList = existing.filter((item) => item.id !== rxId);
  const result = await updateAppointment(id, {
    prescriptions: nextList,
    medications: formatPrescriptionsSummary(nextList),
    historySummary: `Dr. removed medication: ${target.medicine}`,
  });

  return NextResponse.json({ ok: true, appointment: result.appointment });
}
