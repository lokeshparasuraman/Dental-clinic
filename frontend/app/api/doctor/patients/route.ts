/**
 * Doctor-only Patients Registry API (`/api/doctor/patients`):
 * - GET: lists all patients (synced from bookings + doctor entries)
 * - POST: creates a new patient with a permanent unique `PT-XXXX` ID
 */
import { NextResponse } from "next/server";
import {
  isClinicAuthenticated,
  isDoctorPortalAuthenticated,
} from "@/app/lib/clinicAuth";
import { listAppointments } from "@/app/lib/appointmentsStore";
import { createPatientRecord, listPatients } from "@/app/lib/patientsStore";

export const dynamic = "force-dynamic";

async function requireDoctor() {
  if (!(await isDoctorPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Forbidden: Doctor sign-in required at /doctor." },
      { status: 403 }
    );
  }
  return null;
}

export async function GET() {
  // Any authenticated hospital desk (Reception, Doctor, Pharmacy) can read the synced patient registry;
  // write/edit/delete remains strictly Doctor-only.
  if (!(await isClinicAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Ensure any existing appointments have been backfilled into patients registry
  await listAppointments();
  const patients = await listPatients();
  return NextResponse.json(
    { patients },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

interface CreateBody {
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

export async function POST(request: Request) {
  const denied = await requireDoctor();
  if (denied) return denied;

  try {
    const body = (await request.json()) as CreateBody;
    const fullName = body.fullName?.trim() || "";
    const phone = body.phone?.trim() || "";

    if (fullName.length < 2) {
      return NextResponse.json({ error: "Patient full name is required." }, { status: 400 });
    }
    if (phone.length < 6) {
      return NextResponse.json({ error: "Valid phone number is required." }, { status: 400 });
    }

    const parsedAge =
      body.age === "" || body.age === null || body.age === undefined
        ? null
        : Number.isFinite(Number(body.age))
          ? Math.max(0, Math.round(Number(body.age)))
          : null;

    const result = await createPatientRecord({
      fullName,
      phone,
      email: body.email,
      age: parsedAge,
      gender: body.gender,
      bloodGroup: body.bloodGroup,
      address: body.address,
      medicalAlerts: Array.isArray(body.medicalAlerts) ? body.medicalAlerts : [],
      notes: body.notes,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    return NextResponse.json({ ok: true, patient: result.patient }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid patient payload." }, { status: 400 });
  }
}
