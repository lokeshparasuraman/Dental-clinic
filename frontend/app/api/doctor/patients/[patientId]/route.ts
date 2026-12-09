/**
 * Doctor-only Single Patient CRUD API (`/api/doctor/patients/[patientId]`):
 * - PATCH: updates patient profile, medical alerts, blood group, age, address, notes
 * - DELETE: deletes a patient record by `patientId`
 */
import { NextResponse } from "next/server";
import { isDoctorPortalAuthenticated } from "@/app/lib/clinicAuth";
import {
  deletePatientRecord,
  updatePatientRecord,
} from "@/app/lib/patientsStore";

async function requireDoctor() {
  if (!(await isDoctorPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Forbidden: Doctor sign-in required at /doctor." },
      { status: 403 }
    );
  }
  return null;
}

interface PatchBody {
  fullName?: string;
  phone?: string;
  email?: string;
  age?: number | string | null;
  gender?: "Male" | "Female" | "Other" | "";
  bloodGroup?: string;
  address?: string;
  medicalAlerts?: string[];
  notes?: string;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ patientId: string }> }
) {
  const denied = await requireDoctor();
  if (denied) return denied;

  const { patientId } = await context.params;
  try {
    const body = (await request.json()) as PatchBody;
    const parsedAge =
      body.age === undefined
        ? undefined
        : body.age === "" || body.age === null
          ? null
          : Number.isFinite(Number(body.age))
            ? Math.max(0, Math.round(Number(body.age)))
            : undefined;

    const updated = await updatePatientRecord(patientId, {
      fullName: body.fullName,
      phone: body.phone,
      email: body.email,
      age: parsedAge,
      gender: body.gender,
      bloodGroup: body.bloodGroup,
      address: body.address,
      medicalAlerts: Array.isArray(body.medicalAlerts) ? body.medicalAlerts : undefined,
      notes: body.notes,
    });

    if (!updated) {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, patient: updated });
  } catch {
    return NextResponse.json({ error: "Could not update patient." }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ patientId: string }> }
) {
  const denied = await requireDoctor();
  if (denied) return denied;

  const { patientId } = await context.params;
  const deleted = await deletePatientRecord(patientId);
  if (!deleted) {
    return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deletedId: patientId });
}
