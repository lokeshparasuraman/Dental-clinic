/**
 * Persistent appointment storage with seamless offline-server integration.
 *
 * Behavior:
 * - If `OFFLINE_SERVER_URL` is configured in `.env.local` (e.g. `http://localhost:4000`
 *   or `http://192.168.1.50:5000`), all reads/writes sync directly with your offline
 *   clinic server at `${OFFLINE_SERVER_URL}${OFFLINE_SERVER_APPOINTMENTS_PATH}`.
 * - If `OFFLINE_SERVER_URL` is not set (or the offline server is temporarily offline),
 *   appointments are safely persisted locally in `data/appointments.json` so no
 *   patient bookings are ever lost.
 */
import { promises as fs } from "fs";
import path from "path";
import type { AppointmentPayload } from "./automation";
import { resolveOrCreatePatient } from "./patientsStore";
import type { PharmacySaleItem } from "./pharmacyCatalog";

export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "rescheduled"
  | "visited"
  | "medication"
  | "revisit"
  | "completed"
  | "cancelled";

export type PaymentStatus = "unpaid" | "partial" | "paid";
export type PaymentMethod = "cash" | "upi" | "card" | "insurance";
export type ToothCondition =
  | "healthy"
  | "caries"
  | "filling"
  | "rct"
  | "crown"
  | "implant"
  | "extraction"
  | "missing";

export interface PaymentTransaction {
  id: string;
  amount: number;
  method: PaymentMethod;
  date: string;
  reference?: string;
  note?: string;
  recordedAt: string;
}

export type MedicineType =
  | "Tablet"
  | "Capsule"
  | "Syrup"
  | "Mouthwash"
  | "Gel / Ointment"
  | "Injection"
  | "Drops"
  | "Toothpaste";

export interface PrescriptionItem {
  id: string;
  medicine: string;
  medicineType?: MedicineType;
  dosage: string;
  morning?: boolean;
  afternoon?: boolean;
  night?: boolean;
  mealTiming?: "After Food" | "Before Food" | "SOS / If Pain" | "As Directed";
  frequency: string;
  duration: string;
  purpose?: string;
  instructions?: string;
  prescribedBy: string;
  updatedAt: string;
  /** Pharmacy-entered quantity (e.g., 1 strip / 1 bottle / 10 tablets) */
  quantity?: number;
  /** Pharmacy-entered unit price in INR (₹) */
  unitPrice?: number;
  /** Calculated line total (quantity * unitPrice) in INR (₹) */
  totalPrice?: number;
  /** Timestamp when Pharmacy priced this prescribed medicine */
  pricedAt?: string;
}

export interface ArchivedPrescriptionEntry {
  archivedAt: string;
  action: "edited" | "deleted";
  changedBy: string;
  previousItem: PrescriptionItem;
}

export type ReportCategory =
  | "X-Ray / OPG"
  | "Lab Report"
  | "CT / CBCT Scan"
  | "Dental Photo"
  | "Prescription / Referral"
  | "Other";

export interface PatientReportAttachment {
  id: string;
  title: string;
  category: ReportCategory;
  fileName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  notes?: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface CaseHistoryEntry {
  timestamp: string;
  status: AppointmentStatus;
  summary: string;
}

export type BookingSource = "online" | "walk-in";

export interface StoredAppointment extends AppointmentPayload {
  id: string;
  patientId: string;
  status: AppointmentStatus;
  bookingSource?: BookingSource;
  confirmedDate?: string;
  confirmedTime?: string;
  visitedAt?: string;
  lastReminderSentDate?: string;
  billSentStatus?: "sent" | "failed";
  billSentAt?: string;
  billSentTo?: string;
  clinicNotes?: string;
  assignedDoctor?: string;
  assignedChair?: string;
  diagnosis?: string;
  medications?: string;
  prescriptions?: PrescriptionItem[];
  prescriptionArchive?: ArchivedPrescriptionEntry[];
  revisitDate?: string;
  revisitReason?: string;
  treatmentFee?: number;
  amountPaid?: number;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  payments?: PaymentTransaction[];
  pharmacySales?: PharmacySaleItem[];
  reports?: PatientReportAttachment[];
  medicalAlerts?: string[];
  dentalChart?: Record<string, ToothCondition>;
  caseHistory?: CaseHistoryEntry[];
  calendlyUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentPatch {
  status?: AppointmentStatus;
  serviceTitle?: string;
  customIssue?: string;
  confirmedDate?: string;
  confirmedTime?: string;
  visitedAt?: string;
  lastReminderSentDate?: string;
  billSentStatus?: "sent" | "failed";
  billSentAt?: string;
  billSentTo?: string;
  clinicNotes?: string;
  assignedDoctor?: string;
  assignedChair?: string;
  diagnosis?: string;
  medications?: string;
  prescriptions?: PrescriptionItem[];
  prescriptionArchive?: ArchivedPrescriptionEntry[];
  revisitDate?: string;
  revisitReason?: string;
  treatmentFee?: number | null;
  amountPaid?: number | null;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  payments?: PaymentTransaction[];
  pharmacySales?: PharmacySaleItem[];
  reports?: PatientReportAttachment[];
  medicalAlerts?: string[];
  dentalChart?: Record<string, ToothCondition>;
  historySummary?: string;
}

/** Converts structured prescription items (including Morning/Afternoon/Night & type) into a readable summary. */
export function formatPrescriptionsSummary(items: PrescriptionItem[]): string {
  return items
    .map((item) => {
      const schedule =
        item.morning !== undefined || item.afternoon !== undefined || item.night !== undefined
          ? `${item.morning ? 1 : 0}-${item.afternoon ? 1 : 0}-${item.night ? 1 : 0}`
          : item.frequency;
      const core = [
        item.medicineType ? `[${item.medicineType}]` : "",
        item.medicine,
        item.dosage,
        schedule,
        item.mealTiming || "",
        item.duration,
      ]
        .filter(Boolean)
        .join(" ");
      const tail = [item.purpose, item.instructions].filter(Boolean).join(" · ");
      return tail ? `${core} (${tail})` : core;
    })
    .join("; ");
}

export interface StoreMeta {
  backend: "offline-server" | "local-file";
  offlineServerConfigured: boolean;
  offlineServerReachable: boolean;
  offlineServerUrl?: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "appointments.json");

function getOfflineConfig() {
  const baseUrl = (process.env.OFFLINE_SERVER_URL || "").trim().replace(/\/+$/, "");
  const endpointPath = (process.env.OFFLINE_SERVER_APPOINTMENTS_PATH || "/api/appointments")
    .trim()
    .replace(/^([^/])/, "/$1");
  const apiKey = (process.env.OFFLINE_SERVER_API_KEY || "").trim();

  return {
    configured: Boolean(baseUrl),
    baseUrl,
    fullUrl: baseUrl ? `${baseUrl}${endpointPath}` : "",
    apiKey,
  };
}

function buildOfflineHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
    headers["X-API-Key"] = apiKey;
  }
  return headers;
}

async function readLocalAppointments(): Promise<StoredAppointment[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredAppointment[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalAppointments(items: StoredAppointment[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(items, null, 2), "utf8");
}

function normalizeRemoteList(data: unknown): StoredAppointment[] | null {
  if (Array.isArray(data)) return data as StoredAppointment[];
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.appointments)) return obj.appointments as StoredAppointment[];
    if (Array.isArray(obj.data)) return obj.data as StoredAppointment[];
  }
  return null;
}

/** Lists all appointments (newest first) along with storage connection metadata. */
export async function listAppointments(): Promise<{
  appointments: StoredAppointment[];
  meta: StoreMeta;
}> {
  const cfg = getOfflineConfig();

  if (cfg.configured) {
    try {
      const res = await fetch(cfg.fullUrl, {
        method: "GET",
        headers: buildOfflineHeaders(cfg.apiKey),
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });

      if (res.ok) {
        const json = await res.json();
        const remote = normalizeRemoteList(json);
        if (remote) {
          const sorted = [...remote].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          return {
            appointments: sorted,
            meta: {
              backend: "offline-server",
              offlineServerConfigured: true,
              offlineServerReachable: true,
              offlineServerUrl: cfg.baseUrl,
            },
          };
        }
      }
    } catch {
      // Fall back to local store if offline server is temporarily unreachable
    }
  }

  const local = await readLocalAppointments();
  let needsBackfill = false;
  for (const item of local) {
    if (!item.patientId) {
      const patient = await resolveOrCreatePatient({
        fullName: item.fullName,
        phone: item.phone,
        email: item.email,
      });
      item.patientId = patient.patientId;
      needsBackfill = true;
    }
  }
  if (needsBackfill) {
    await writeLocalAppointments(local);
  }

  const sorted = [...local].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return {
    appointments: sorted,
    meta: {
      backend: "local-file",
      offlineServerConfigured: cfg.configured,
      offlineServerReachable: false,
      offlineServerUrl: cfg.configured ? cfg.baseUrl : undefined,
    },
  };
}

/** Saves a newly submitted patient appointment to the offline server and/or local store. */
export async function createAppointment(
  payload: AppointmentPayload,
  calendlyUrl?: string | null,
  assignedDoctor?: string,
  bookingSource: BookingSource = "online",
  existingPatientId?: string
): Promise<{ appointment: StoredAppointment; syncedToOfflineServer: boolean }> {
  const now = new Date().toISOString();
  const patient = await resolveOrCreatePatient({
    fullName: payload.fullName,
    phone: payload.phone,
    email: payload.email,
    patientId: existingPatientId,
  });

  const record: StoredAppointment = {
    ...payload,
    id: payload.referenceId,
    patientId: patient.patientId,
    status: "pending",
    bookingSource,
    assignedDoctor: assignedDoctor?.trim() || undefined,
    paymentStatus: "unpaid",
    payments: [],
    pharmacySales: [],
    prescriptions: [],
    prescriptionArchive: [],
    caseHistory: [
      {
        timestamp: now,
        status: "pending",
        summary: existingPatientId
          ? `Returning visit linked to ${patient.patientId} (${bookingSource === "online" ? "Online booking" : "Walk-in"})`
          : bookingSource === "online"
            ? `Online booking requested from website (${patient.patientId})`
            : assignedDoctor?.trim()
              ? `Walk-in case registered (${patient.patientId}) · Assigned to ${assignedDoctor.trim()}`
              : `Walk-in case registered (${patient.patientId})`,
      },
    ],
    calendlyUrl: calendlyUrl ?? null,
    createdAt: now,
    updatedAt: now,
  };

  const cfg = getOfflineConfig();
  let synced = false;
  let savedRecord: StoredAppointment = record;

  if (cfg.configured) {
    try {
      const res = await fetch(cfg.fullUrl, {
        method: "POST",
        headers: buildOfflineHeaders(cfg.apiKey),
        body: JSON.stringify(record),
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const json = (await res.json().catch(() => null)) as
          | { appointment?: StoredAppointment }
          | null;
        if (json?.appointment) {
          savedRecord = json.appointment;
        }
        synced = true;
      }
    } catch {
      // Keep local backup so no patient booking is lost
    }
  }

  // Always keep local copy updated as cache / offline resilience
  const existing = await readLocalAppointments();
  const next = [savedRecord, ...existing.filter((item) => item.id !== savedRecord.id)];
  await writeLocalAppointments(next);

  return { appointment: savedRecord, syncedToOfflineServer: synced };
}

/** Updates an appointment's status, confirmed slot, or clinic notes. */
export async function updateAppointment(
  id: string,
  patch: AppointmentPatch
): Promise<{ appointment: StoredAppointment | null; syncedToOfflineServer: boolean }> {
  const cfg = getOfflineConfig();
  const now = new Date().toISOString();
  let synced = false;
  let remoteUpdated: StoredAppointment | null = null;

  if (cfg.configured) {
    try {
      const res = await fetch(`${cfg.fullUrl}/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: buildOfflineHeaders(cfg.apiKey),
        body: JSON.stringify({ ...patch, updatedAt: now }),
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        synced = true;
        const json = await res.json().catch(() => null);
        if (json && typeof json === "object") {
          const obj = json as Record<string, unknown>;
          remoteUpdated = (obj.appointment as StoredAppointment) ?? (obj as unknown as StoredAppointment);
        }
      }
    } catch {
      // Fall through to local update
    }
  }

  const existing = await readLocalAppointments();
  const index = existing.findIndex((item) => item.id === id || item.referenceId === id);

  if (index === -1) {
    return { appointment: remoteUpdated, syncedToOfflineServer: synced };
  }

  const prev = existing[index];
  const nextStatus = patch.status ?? prev.status;

  const summaryParts: string[] = [];
  if (patch.historySummary) {
    summaryParts.push(patch.historySummary);
  } else {
    if (patch.status && patch.status !== prev.status) {
      summaryParts.push(`Status changed to ${patch.status}`);
    }
    if (patch.medications && patch.medications !== prev.medications) {
      summaryParts.push("Medications updated");
    }
    if (patch.revisitDate && patch.revisitDate !== prev.revisitDate) {
      summaryParts.push(`Re-visit set for ${patch.revisitDate}`);
    }
    if (patch.diagnosis && patch.diagnosis !== prev.diagnosis) {
      summaryParts.push("Diagnosis recorded");
    }
    if (patch.confirmedDate && patch.confirmedDate !== prev.confirmedDate) {
      summaryParts.push(`Slot set for ${patch.confirmedDate}${patch.confirmedTime ? ` ${patch.confirmedTime}` : ""}`);
    }
    if (summaryParts.length === 0) {
      summaryParts.push("Case details updated");
    }
  }

  const nextHistory: CaseHistoryEntry[] = [
    {
      timestamp: now,
      status: nextStatus,
      summary: summaryParts.join(" · "),
    },
    ...(prev.caseHistory ?? []),
  ].slice(0, 20);

  const updated: StoredAppointment = {
    ...prev,
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.serviceTitle !== undefined ? { serviceTitle: patch.serviceTitle } : {}),
    ...(patch.customIssue !== undefined ? { customIssue: patch.customIssue } : {}),
    ...(patch.status === "visited" && !prev.visitedAt ? { visitedAt: now } : {}),
    ...(patch.visitedAt !== undefined ? { visitedAt: patch.visitedAt } : {}),
    ...(patch.lastReminderSentDate !== undefined
      ? { lastReminderSentDate: patch.lastReminderSentDate }
      : {}),
    ...(patch.billSentStatus !== undefined ? { billSentStatus: patch.billSentStatus } : {}),
    ...(patch.billSentAt !== undefined ? { billSentAt: patch.billSentAt } : {}),
    ...(patch.billSentTo !== undefined ? { billSentTo: patch.billSentTo } : {}),
    ...(patch.confirmedDate !== undefined ? { confirmedDate: patch.confirmedDate } : {}),
    ...(patch.confirmedTime !== undefined ? { confirmedTime: patch.confirmedTime } : {}),
    ...(patch.clinicNotes !== undefined ? { clinicNotes: patch.clinicNotes } : {}),
    ...(patch.assignedDoctor !== undefined ? { assignedDoctor: patch.assignedDoctor } : {}),
    ...(patch.assignedChair !== undefined ? { assignedChair: patch.assignedChair } : {}),
    ...(patch.diagnosis !== undefined ? { diagnosis: patch.diagnosis } : {}),
    ...(patch.medications !== undefined ? { medications: patch.medications } : {}),
    ...(patch.prescriptions !== undefined ? { prescriptions: patch.prescriptions } : {}),
    ...(patch.prescriptionArchive !== undefined
      ? { prescriptionArchive: patch.prescriptionArchive }
      : {}),
    ...(patch.revisitDate !== undefined ? { revisitDate: patch.revisitDate } : {}),
    ...(patch.revisitReason !== undefined ? { revisitReason: patch.revisitReason } : {}),
    ...(patch.treatmentFee !== undefined
      ? { treatmentFee: patch.treatmentFee === null ? undefined : patch.treatmentFee }
      : {}),
    ...(patch.amountPaid !== undefined
      ? { amountPaid: patch.amountPaid === null ? undefined : patch.amountPaid }
      : {}),
    ...(patch.paymentStatus !== undefined ? { paymentStatus: patch.paymentStatus } : {}),
    ...(patch.paymentMethod !== undefined ? { paymentMethod: patch.paymentMethod } : {}),
    ...(patch.payments !== undefined ? { payments: patch.payments } : {}),
    ...(patch.pharmacySales !== undefined ? { pharmacySales: patch.pharmacySales } : {}),
    ...(patch.medicalAlerts !== undefined ? { medicalAlerts: patch.medicalAlerts } : {}),
    ...(patch.dentalChart !== undefined ? { dentalChart: patch.dentalChart } : {}),
    caseHistory: nextHistory,
    updatedAt: now,
  };

  existing[index] = updated;
  await writeLocalAppointments(existing);

  return { appointment: remoteUpdated ?? updated, syncedToOfflineServer: synced };
}

/** Fetches a single appointment by ID or referenceId. */
export async function getAppointmentById(id: string): Promise<StoredAppointment | null> {
  const { appointments } = await listAppointments();
  return appointments.find((item) => item.id === id || item.referenceId === id) ?? null;
}
