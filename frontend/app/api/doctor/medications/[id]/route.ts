/**
 * Doctor-only Medication Management API (`/api/doctor/medications/[id]`).
 *
 * - Strictly enforces Doctor Portal session (`isDoctorPortalAuthenticated`).
 * - Supports Medicine Type (Tablet, Capsule, Syrup, Mouthwash, Gel, etc.),
 *   Morning / Afternoon / Night intake toggles, Meal Timing (After/Before Food/SOS),
 *   and Purpose / Use.
 * - Legal Record Preservation: every edit (`PUT`) or delete (`DELETE`) automatically
 *   appends an immutable snapshot of the previous prescription to `prescriptionArchive`.
 */
import { NextResponse } from "next/server";
import { isDoctorPortalAuthenticated } from "@/app/lib/clinicAuth";
import {
  formatPrescriptionsSummary,
  getAppointmentById,
  updateAppointment,
  type ArchivedPrescriptionEntry,
  type MedicineType,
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
  medicineType?: MedicineType;
  dosage?: string;
  morning?: boolean;
  afternoon?: boolean;
  night?: boolean;
  mealTiming?: PrescriptionItem["mealTiming"];
  frequency?: string;
  duration?: string;
  purpose?: string;
  instructions?: string;
  prescribedBy?: string;
  markOnMedication?: boolean;
}

function buildFrequency(body: MedBody): string {
  if (
    body.morning !== undefined ||
    body.afternoon !== undefined ||
    body.night !== undefined
  ) {
    return `${body.morning ? 1 : 0}-${body.afternoon ? 1 : 0}-${body.night ? 1 : 0}`;
  }
  return body.frequency?.trim() || "1-0-1";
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
    const frequency = buildFrequency(body);
    const newItem: PrescriptionItem = {
      id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      medicine,
      medicineType: body.medicineType || "Tablet",
      dosage: body.dosage?.trim() || "",
      morning: Boolean(body.morning),
      afternoon: Boolean(body.afternoon),
      night: Boolean(body.night),
      mealTiming: body.mealTiming || "After Food",
      frequency,
      duration: body.duration?.trim() || "5 days",
      purpose: body.purpose?.trim() || undefined,
      instructions: body.instructions?.trim() || undefined,
      prescribedBy: body.prescribedBy?.trim() || appt.assignedDoctor || "Doctor",
      updatedAt: now,
    };

    const nextList = [...(appt.prescriptions ?? []), newItem];
    const result = await updateAppointment(id, {
      prescriptions: nextList,
      medications: formatPrescriptionsSummary(nextList),
      status: body.markOnMedication ? "medication" : undefined,
      historySummary: `Dr. prescribed [${newItem.medicineType}] ${medicine} ${frequency} (${newItem.mealTiming})`,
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
    const target = existing.find((item) => item.id === rxId);
    if (!target) {
      return NextResponse.json({ error: "Prescription entry not found." }, { status: 404 });
    }

    const now = new Date().toISOString();
    const frequency = buildFrequency(body);
    const changedBy = body.prescribedBy?.trim() || appt.assignedDoctor || "Doctor";

    // Preserve previous prescription snapshot in immutable legal archive
    const archiveEntry: ArchivedPrescriptionEntry = {
      archivedAt: now,
      action: "edited",
      changedBy,
      previousItem: target,
    };
    const nextArchive = [archiveEntry, ...(appt.prescriptionArchive ?? [])];

    const nextList = existing.map((item) =>
      item.id === rxId
        ? {
            ...item,
            medicine,
            medicineType: body.medicineType || item.medicineType || "Tablet",
            dosage: body.dosage?.trim() || "",
            morning: body.morning !== undefined ? Boolean(body.morning) : item.morning,
            afternoon: body.afternoon !== undefined ? Boolean(body.afternoon) : item.afternoon,
            night: body.night !== undefined ? Boolean(body.night) : item.night,
            mealTiming: body.mealTiming || item.mealTiming || "After Food",
            frequency,
            duration: body.duration?.trim() || "",
            purpose: body.purpose?.trim() || undefined,
            instructions: body.instructions?.trim() || undefined,
            prescribedBy: changedBy,
            updatedAt: now,
          }
        : item
    );

    const result = await updateAppointment(id, {
      prescriptions: nextList,
      prescriptionArchive: nextArchive,
      medications: formatPrescriptionsSummary(nextList),
      historySummary: `Dr. updated medication: ${medicine} (previous Rx archived)`,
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
    return NextResponse.json(
      { error: "prescriptionId query parameter is required." },
      { status: 400 }
    );
  }

  const existing = appt.prescriptions ?? [];
  const target = existing.find((item) => item.id === rxId);
  if (!target) {
    return NextResponse.json({ error: "Prescription entry not found." }, { status: 404 });
  }

  const now = new Date().toISOString();
  const archiveEntry: ArchivedPrescriptionEntry = {
    archivedAt: now,
    action: "deleted",
    changedBy: appt.assignedDoctor || "Doctor",
    previousItem: target,
  };
  const nextArchive = [archiveEntry, ...(appt.prescriptionArchive ?? [])];
  const nextList = existing.filter((item) => item.id !== rxId);

  const result = await updateAppointment(id, {
    prescriptions: nextList,
    prescriptionArchive: nextArchive,
    medications: formatPrescriptionsSummary(nextList),
    historySummary: `Dr. discontinued medication: ${target.medicine} (archived for records)`,
  });

  return NextResponse.json({ ok: true, appointment: result.appointment });
}
