/**
 * Persistent unique Patient ID registry with automatic SQLite backend sync.
 *
 * - When `OFFLINE_SERVER_URL` is configured in `.env.local` (e.g. `http://localhost:4000`),
 *   all Patient CRUD operations (`GET`, `POST`, `PATCH`, `DELETE`) talk directly to
 *   `${OFFLINE_SERVER_URL}${OFFLINE_SERVER_PATIENTS_PATH}` (`backend/clinic.db`).
 * - Always keeps a local JSON backup (`data/patients.json`) if the backend server is offline.
 */
import { promises as fs } from "fs";
import path from "path";

export interface PatientRecord {
  patientId: string;
  phoneKey: string;
  fullName: string;
  phone: string;
  email?: string;
  age?: number;
  gender?: "Male" | "Female" | "Other" | "";
  bloodGroup?: string;
  address?: string;
  medicalAlerts?: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatientInput {
  fullName: string;
  phone: string;
  email?: string;
  age?: number | null;
  gender?: "Male" | "Female" | "Other" | "";
  bloodGroup?: string;
  address?: string;
  medicalAlerts?: string[];
  notes?: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const PATIENTS_FILE = path.join(DATA_DIR, "patients.json");

function getOfflinePatientsConfig() {
  const baseUrl = (process.env.OFFLINE_SERVER_URL || "").trim().replace(/\/+$/, "");
  const endpointPath = (process.env.OFFLINE_SERVER_PATIENTS_PATH || "/api/patients")
    .trim()
    .replace(/^([^/])/, "/$1");
  const apiKey = (process.env.OFFLINE_SERVER_API_KEY || "").trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
    headers["X-API-Key"] = apiKey;
  }
  return {
    configured: Boolean(baseUrl),
    fullUrl: baseUrl ? `${baseUrl}${endpointPath}` : "",
    headers,
  };
}

export function normalizePhoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits || phone.trim().toLowerCase();
}

export async function readPatients(): Promise<PatientRecord[]> {
  try {
    const raw = await fs.readFile(PATIENTS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PatientRecord[]) : [];
  } catch {
    return [];
  }
}

async function writePatients(records: PatientRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(PATIENTS_FILE, JSON.stringify(records, null, 2), "utf8");
}

function nextPatientId(existing: PatientRecord[]): string {
  let maxNum = 0;
  for (const p of existing) {
    const match = /^PT-(\d+)$/.exec(p.patientId);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `PT-${String(maxNum + 1).padStart(4, "0")}`;
}

/** Lists all registered patients (reads from SQLite backend when reachable, else local JSON). */
export async function listPatients(): Promise<PatientRecord[]> {
  const cfg = getOfflinePatientsConfig();
  if (cfg.configured) {
    try {
      const res = await fetch(cfg.fullUrl, {
        method: "GET",
        headers: cfg.headers,
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const json = (await res.json()) as { patients?: PatientRecord[] };
        if (Array.isArray(json.patients)) {
          return json.patients;
        }
      }
    } catch {
      // Fallback to local JSON store if backend is temporarily offline
    }
  }

  const patients = await readPatients();
  return [...patients].sort((a, b) => {
    const numA = /^PT-(\d+)$/i.exec(a.patientId)?.[1];
    const numB = /^PT-(\d+)$/i.exec(b.patientId)?.[1];
    return (numA ? Number(numA) : Number.MAX_SAFE_INTEGER) -
      (numB ? Number(numB) : Number.MAX_SAFE_INTEGER);
  });
}

/**
 * Resolves an existing permanent `patientId` by phone number, or registers a new
 * patient record and returns their newly assigned `patientId`.
 */
export async function resolveOrCreatePatient(input: {
  fullName: string;
  phone: string;
  email?: string;
  patientId?: string;
}): Promise<PatientRecord> {
  const phoneKey = normalizePhoneKey(input.phone);
  const requestedId = input.patientId?.trim().toUpperCase();

  // Check SQLite backend first so Patient IDs stay strictly sequential across DB & frontend
  const cfg = getOfflinePatientsConfig();
  if (cfg.configured) {
    try {
      const remotePatients = await listPatients();
      if (requestedId) {
        const byId = remotePatients.find(
          (p) => p.patientId.toUpperCase() === requestedId
        );
        if (byId) return byId;
      }
      const remoteExisting = remotePatients.find((p) => p.phoneKey === phoneKey);
      if (remoteExisting) {
        return remoteExisting;
      }
      const createdRemote = await createPatientRecord({
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
      });
      if (createdRemote.patient) {
        return createdRemote.patient;
      }
    } catch {
      // Fall back to local JSON store if backend is unreachable
    }
  }

  const patients = await readPatients();
  const now = new Date().toISOString();

  if (requestedId) {
    const byId = patients.find((p) => p.patientId.toUpperCase() === requestedId);
    if (byId) return byId;
  }

  const existingIndex = patients.findIndex((p) => p.phoneKey === phoneKey);
  if (existingIndex !== -1) {
    const existing = patients[existingIndex];
    const updated: PatientRecord = {
      ...existing,
      fullName: input.fullName || existing.fullName,
      email: input.email || existing.email,
      updatedAt: now,
    };
    patients[existingIndex] = updated;
    await writePatients(patients);
    return updated;
  }

  const created: PatientRecord = {
    patientId: nextPatientId(patients),
    phoneKey,
    fullName: input.fullName,
    phone: input.phone,
    email: input.email,
    medicalAlerts: [],
    createdAt: now,
    updatedAt: now,
  };
  patients.push(created);
  await writePatients(patients);
  return created;
}

/** Creates a brand-new patient record (syncs to SQLite backend when running). */
export async function createPatientRecord(
  input: PatientInput
): Promise<{ patient?: PatientRecord; error?: string }> {
  const cfg = getOfflinePatientsConfig();
  if (cfg.configured) {
    try {
      const res = await fetch(cfg.fullUrl, {
        method: "POST",
        headers: cfg.headers,
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(4000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        patient?: PatientRecord;
        error?: string;
      };
      if (res.ok && data.patient) {
        return { patient: data.patient };
      }
      if (res.status === 409 || res.status === 400) {
        return { error: data.error || "Could not create patient." };
      }
    } catch {
      // Fall through to local store
    }
  }

  const phoneKey = normalizePhoneKey(input.phone);
  const patients = await readPatients();
  const existing = patients.find((p) => p.phoneKey === phoneKey);
  if (existing) {
    return {
      error: `A patient with this phone already exists (${existing.patientId} — ${existing.fullName}).`,
    };
  }

  const now = new Date().toISOString();
  const created: PatientRecord = {
    patientId: nextPatientId(patients),
    phoneKey,
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    email: input.email?.trim() || undefined,
    age: input.age ?? undefined,
    gender: input.gender || undefined,
    bloodGroup: input.bloodGroup?.trim() || undefined,
    address: input.address?.trim() || undefined,
    medicalAlerts: input.medicalAlerts ?? [],
    notes: input.notes?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };

  patients.push(created);
  await writePatients(patients);
  return { patient: created };
}

/** Updates an existing patient record by `patientId` (syncs to SQLite backend when running). */
export async function updatePatientRecord(
  patientId: string,
  patch: Partial<PatientInput>
): Promise<PatientRecord | null> {
  const cfg = getOfflinePatientsConfig();
  if (cfg.configured) {
    try {
      const res = await fetch(`${cfg.fullUrl}/${encodeURIComponent(patientId)}`, {
        method: "PATCH",
        headers: cfg.headers,
        body: JSON.stringify(patch),
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const data = (await res.json()) as { patient?: PatientRecord };
        if (data.patient) return data.patient;
      }
    } catch {
      // Fall through to local store
    }
  }

  const patients = await readPatients();
  const index = patients.findIndex((p) => p.patientId === patientId);
  if (index === -1) return null;

  const prev = patients[index];
  const nextPhone = patch.phone !== undefined ? patch.phone.trim() : prev.phone;

  const updated: PatientRecord = {
    ...prev,
    ...(patch.fullName !== undefined ? { fullName: patch.fullName.trim() } : {}),
    phone: nextPhone,
    phoneKey: normalizePhoneKey(nextPhone),
    ...(patch.email !== undefined ? { email: patch.email.trim() || undefined } : {}),
    ...(patch.age !== undefined ? { age: patch.age === null ? undefined : patch.age } : {}),
    ...(patch.gender !== undefined ? { gender: patch.gender || undefined } : {}),
    ...(patch.bloodGroup !== undefined
      ? { bloodGroup: patch.bloodGroup.trim() || undefined }
      : {}),
    ...(patch.address !== undefined ? { address: patch.address.trim() || undefined } : {}),
    ...(patch.medicalAlerts !== undefined ? { medicalAlerts: patch.medicalAlerts } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes.trim() || undefined } : {}),
    updatedAt: new Date().toISOString(),
  };

  patients[index] = updated;
  await writePatients(patients);
  return updated;
}

/** Deletes a patient record and cascades deletion to linked appointments (SQLite + local cache). */
export async function deletePatientRecord(patientId: string): Promise<boolean> {
  let deletedRemote = false;
  const cfg = getOfflinePatientsConfig();
  if (cfg.configured) {
    try {
      const res = await fetch(`${cfg.fullUrl}/${encodeURIComponent(patientId)}`, {
        method: "DELETE",
        headers: cfg.headers,
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) deletedRemote = true;
    } catch {
      // Fall through to local store
    }
  }

  // Always clean local JSON backups (both patients.json and appointments.json)
  let deletedLocal = false;
  const patients = await readPatients();
  const nextPatients = patients.filter((p) => p.patientId !== patientId);
  if (nextPatients.length !== patients.length) {
    await writePatients(nextPatients);
    deletedLocal = true;
  }

  try {
    const apptFile = path.join(DATA_DIR, "appointments.json");
    const raw = await fs.readFile(apptFile, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const filtered = parsed.filter(
        (a: { patientId?: string }) => a?.patientId !== patientId
      );
      if (filtered.length !== parsed.length) {
        await fs.writeFile(apptFile, JSON.stringify(filtered, null, 2), "utf8");
        deletedLocal = true;
      }
    }
  } catch {
    // No local appointments cache to clean
  }

  return deletedRemote || deletedLocal;
}
