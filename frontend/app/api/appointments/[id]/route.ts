/**
 * GET & PATCH /api/appointments/[id]
 *
 * Protected clinic-side endpoints to fetch or update a patient case:
 * status, slot, assigned doctor & chair, diagnosis, prescribed medications,
 * next re-visit date/reason, billing & payment mode, medical alerts, and 32-tooth dental chart.
 */
import { NextResponse } from "next/server";
import {
  isClinicAuthenticated,
  isDoctorPortalAuthenticated,
} from "@/app/lib/clinicAuth";
import {
  getAppointmentById,
  updateAppointment,
  type AppointmentStatus,
  type PaymentMethod,
  type PaymentStatus,
  type ToothCondition,
} from "@/app/lib/appointmentsStore";

const VALID_STATUSES: AppointmentStatus[] = [
  "pending",
  "confirmed",
  "rescheduled",
  "visited",
  "medication",
  "revisit",
  "completed",
  "cancelled",
];

const VALID_PAYMENTS: PaymentStatus[] = ["unpaid", "partial", "paid"];
const VALID_METHODS: PaymentMethod[] = ["cash", "upi", "card", "insurance"];

interface PatchBody {
  status?: AppointmentStatus;
  serviceTitle?: string;
  customIssue?: string;
  confirmedDate?: string;
  confirmedTime?: string;
  clinicNotes?: string;
  assignedDoctor?: string;
  assignedChair?: string;
  diagnosis?: string;
  medications?: string;
  revisitDate?: string;
  revisitReason?: string;
  treatmentFee?: number | string | null;
  amountPaid?: number | string | null;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  medicalAlerts?: string[];
  dentalChart?: Record<string, ToothCondition>;
  historySummary?: string;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isClinicAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const appointment = await getAppointmentById(id);
  if (!appointment) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
  }
  return NextResponse.json({ appointment });
}

function parseMoney(val: number | string | null | undefined): number | null | undefined {
  if (val === "" || val === null) return null;
  if (val === undefined) return undefined;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isClinicAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as PatchBody;

    // Enforce doctor-only control over prescribed medications
    if (body.medications !== undefined && !(await isDoctorPortalAuthenticated())) {
      const existing = await getAppointmentById(id);
      if (existing && body.medications.trim() !== (existing.medications || "").trim()) {
        return NextResponse.json(
          { error: "Only a signed-in Doctor can modify prescribed medications." },
          { status: 403 }
        );
      }
      body.medications = undefined;
    }

    if (body.status && !VALID_STATUSES.includes(body.status)) {
      return NextResponse.json({ error: "Invalid appointment status." }, { status: 400 });
    }

    if (body.paymentStatus && !VALID_PAYMENTS.includes(body.paymentStatus)) {
      return NextResponse.json({ error: "Invalid payment status." }, { status: 400 });
    }

    if (body.paymentMethod && !VALID_METHODS.includes(body.paymentMethod)) {
      return NextResponse.json({ error: "Invalid payment method." }, { status: 400 });
    }

    const result = await updateAppointment(id, {
      status: body.status,
      serviceTitle:
        body.serviceTitle !== undefined ? body.serviceTitle.trim() : undefined,
      customIssue:
        body.customIssue !== undefined ? body.customIssue.trim() : undefined,
      confirmedDate: body.confirmedDate !== undefined ? body.confirmedDate.trim() : undefined,
      confirmedTime: body.confirmedTime !== undefined ? body.confirmedTime.trim() : undefined,
      clinicNotes: body.clinicNotes !== undefined ? body.clinicNotes.trim() : undefined,
      assignedDoctor: body.assignedDoctor !== undefined ? body.assignedDoctor.trim() : undefined,
      assignedChair: body.assignedChair !== undefined ? body.assignedChair.trim() : undefined,
      diagnosis: body.diagnosis !== undefined ? body.diagnosis.trim() : undefined,
      medications: body.medications !== undefined ? body.medications.trim() : undefined,
      revisitDate: body.revisitDate !== undefined ? body.revisitDate.trim() : undefined,
      revisitReason: body.revisitReason !== undefined ? body.revisitReason.trim() : undefined,
      treatmentFee: parseMoney(body.treatmentFee),
      amountPaid: parseMoney(body.amountPaid),
      paymentStatus: body.paymentStatus,
      paymentMethod: body.paymentMethod,
      medicalAlerts: Array.isArray(body.medicalAlerts) ? body.medicalAlerts : undefined,
      dentalChart:
        body.dentalChart && typeof body.dentalChart === "object"
          ? body.dentalChart
          : undefined,
      historySummary: body.historySummary?.trim(),
    });

    if (!result.appointment) {
      return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      appointment: result.appointment,
      syncedToOfflineServer: result.syncedToOfflineServer,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not update appointment." },
      { status: 400 }
    );
  }
}
