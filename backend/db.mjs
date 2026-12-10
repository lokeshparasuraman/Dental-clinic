/**
 * SQLite database layer (`backend/clinic.db`) using Node's built-in `node:sqlite`.
 * Stores both `patients` (with permanent unique `PT-XXXX` IDs) and `appointments`
 * (including structured prescriptions, 32-tooth dental charts, payment ledgers, and history).
 */
import path from "path";
import { fileURLToPath } from "url";
import { DatabaseSync } from "node:sqlite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DB_PATH = path.join(__dirname, "clinic.db");

export const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and foreign keys for reliable concurrent clinic reads/writes
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS patients (
    patientId TEXT PRIMARY KEY,
    phoneKey TEXT UNIQUE NOT NULL,
    fullName TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    age INTEGER,
    gender TEXT,
    bloodGroup TEXT,
    address TEXT,
    medicalAlerts TEXT DEFAULT '[]',
    notes TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    referenceId TEXT UNIQUE NOT NULL,
    patientId TEXT NOT NULL,
    fullName TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    serviceId TEXT NOT NULL,
    serviceTitle TEXT NOT NULL,
    customIssue TEXT,
    category TEXT NOT NULL,
    basePrice INTEGER NOT NULL DEFAULT 500,
    currency TEXT NOT NULL DEFAULT 'INR',
    preferredDate TEXT,
    preferredTime TEXT DEFAULT 'flexible',
    patientType TEXT DEFAULT 'new',
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    confirmedDate TEXT,
    confirmedTime TEXT,
    clinicNotes TEXT,
    assignedDoctor TEXT,
    assignedChair TEXT,
    diagnosis TEXT,
    medications TEXT,
    prescriptions TEXT DEFAULT '[]',
    revisitDate TEXT,
    revisitReason TEXT,
    treatmentFee INTEGER,
    amountPaid INTEGER,
    paymentStatus TEXT DEFAULT 'unpaid',
    paymentMethod TEXT,
    payments TEXT DEFAULT '[]',
    pharmacySales TEXT DEFAULT '[]',
    medicalAlerts TEXT DEFAULT '[]',
    dentalChart TEXT DEFAULT '{}',
    caseHistory TEXT DEFAULT '[]',
    calendlyUrl TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS doctor_availability (
    date TEXT PRIMARY KEY,
    doctorName TEXT NOT NULL DEFAULT 'All Doctors',
    status TEXT NOT NULL DEFAULT 'present',
    startTime TEXT,
    endTime TEXT,
    alertNote TEXT,
    calendlyEventUrl TEXT,
    updatedAt TEXT NOT NULL
  );
`);

// Safely add newer columns to existing SQLite tables if migrating
for (const colSql of [
  "ALTER TABLE appointments ADD COLUMN pharmacySales TEXT DEFAULT '[]'",
  "ALTER TABLE appointments ADD COLUMN prescriptionArchive TEXT DEFAULT '[]'",
  "ALTER TABLE appointments ADD COLUMN visitedAt TEXT",
  "ALTER TABLE appointments ADD COLUMN lastReminderSentDate TEXT",
  "ALTER TABLE appointments ADD COLUMN billSentStatus TEXT",
  "ALTER TABLE appointments ADD COLUMN billSentAt TEXT",
  "ALTER TABLE appointments ADD COLUMN billSentTo TEXT",
  "ALTER TABLE appointments ADD COLUMN reports TEXT DEFAULT '[]'",
  "ALTER TABLE appointments ADD COLUMN bookingSource TEXT DEFAULT 'walk-in'",
]) {
  try {
    db.exec(colSql);
  } catch {
    // Column already exists
  }
}

export function normalizePhoneKey(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits || String(phone || "").trim().toLowerCase();
}

function safeJsonParse(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function hydratePatient(row) {
  if (!row) return null;
  return {
    ...row,
    email: row.email || undefined,
    age: row.age ?? undefined,
    gender: row.gender || undefined,
    bloodGroup: row.bloodGroup || undefined,
    address: row.address || undefined,
    notes: row.notes || undefined,
    medicalAlerts: safeJsonParse(row.medicalAlerts, []),
  };
}

export function hydrateAppointment(row) {
  if (!row) return null;
  return {
    ...row,
    email: row.email || undefined,
    customIssue: row.customIssue || undefined,
    preferredDate: row.preferredDate || undefined,
    notes: row.notes || undefined,
    confirmedDate: row.confirmedDate || undefined,
    confirmedTime: row.confirmedTime || undefined,
    visitedAt: row.visitedAt || undefined,
    lastReminderSentDate: row.lastReminderSentDate || undefined,
    billSentStatus: row.billSentStatus || undefined,
    billSentAt: row.billSentAt || undefined,
    billSentTo: row.billSentTo || undefined,
    clinicNotes: row.clinicNotes || undefined,
    assignedDoctor: row.assignedDoctor || undefined,
    assignedChair: row.assignedChair || undefined,
    diagnosis: row.diagnosis || undefined,
    medications: row.medications || undefined,
    revisitDate: row.revisitDate || undefined,
    revisitReason: row.revisitReason || undefined,
    treatmentFee: row.treatmentFee ?? undefined,
    amountPaid: row.amountPaid ?? undefined,
    paymentMethod: row.paymentMethod || undefined,
    calendlyUrl: row.calendlyUrl || null,
    bookingSource: row.bookingSource === "online" ? "online" : "walk-in",
    prescriptions: safeJsonParse(row.prescriptions, []),
    prescriptionArchive: safeJsonParse(row.prescriptionArchive, []),
    payments: safeJsonParse(row.payments, []),
    pharmacySales: safeJsonParse(row.pharmacySales, []),
    reports: safeJsonParse(row.reports, []),
    medicalAlerts: safeJsonParse(row.medicalAlerts, []),
    dentalChart: safeJsonParse(row.dentalChart, {}),
    caseHistory: safeJsonParse(row.caseHistory, []),
  };
}

function parsePatientIdNum(patientId) {
  const m = /^PT-(\d+)$/i.exec(String(patientId || "").trim());
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

/**
 * Generates the next strictly increasing unique Patient ID (`PT-0001`, `PT-0002`, ...)
 * by scanning both `patients` and `appointments` so IDs always increase with new dates
 * and never reuse or out-of-order an earlier number.
 */
function getNextPatientId() {
  const pRows = db.prepare("SELECT patientId FROM patients").all();
  const aRows = db.prepare("SELECT patientId FROM appointments").all();
  let max = 0;
  for (const r of [...pRows, ...aRows]) {
    const m = /^PT-(\d+)$/i.exec(String(r.patientId || ""));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `PT-${String(max + 1).padStart(4, "0")}`;
}

export function upsertPatientByPhone({ fullName, phone, email, patientId }) {
  const phoneKey = normalizePhoneKey(phone);
  const existing = db
    .prepare("SELECT * FROM patients WHERE phoneKey = ?")
    .get(phoneKey);
  const now = new Date().toISOString();

  if (existing) {
    db.prepare(
      "UPDATE patients SET fullName = ?, email = COALESCE(?, email), updatedAt = ? WHERE patientId = ?"
    ).run(fullName || existing.fullName, email || null, now, existing.patientId);
    return hydratePatient(
      db.prepare("SELECT * FROM patients WHERE patientId = ?").get(existing.patientId)
    );
  }

  const idInUse = patientId
    ? db.prepare("SELECT patientId FROM patients WHERE patientId = ?").get(patientId)
    : null;
  const assignedId = patientId && !idInUse ? patientId : getNextPatientId();
  db.prepare(
    `INSERT INTO patients (patientId, phoneKey, fullName, phone, email, medicalAlerts, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, '[]', ?, ?)`
  ).run(assignedId, phoneKey, fullName, phone, email || null, now, now);

  return hydratePatient(
    db.prepare("SELECT * FROM patients WHERE patientId = ?").get(assignedId)
  );
}

export function listAllAppointments() {
  const rows = db
    .prepare("SELECT * FROM appointments ORDER BY createdAt DESC")
    .all();
  return rows.map(hydrateAppointment);
}

export function insertAppointment(record) {
  const patient = upsertPatientByPhone({
    fullName: record.fullName,
    phone: record.phone,
    email: record.email,
    patientId: record.patientId,
  });

  const now = new Date().toISOString();
  const id = record.id || record.referenceId;
  const referenceId = record.referenceId || id;

  db.prepare(
    `INSERT OR REPLACE INTO appointments (
      id, referenceId, patientId, fullName, phone, email,
      serviceId, serviceTitle, customIssue, category, basePrice, currency,
      preferredDate, preferredTime, patientType, notes,
      status, confirmedDate, confirmedTime, visitedAt, lastReminderSentDate,
      billSentStatus, billSentAt, billSentTo, clinicNotes,
      assignedDoctor, assignedChair, diagnosis, medications, prescriptions, prescriptionArchive,
      revisitDate, revisitReason, treatmentFee, amountPaid,
      paymentStatus, paymentMethod, payments, pharmacySales, reports, medicalAlerts, dentalChart,
      caseHistory, calendlyUrl, bookingSource, createdAt, updatedAt
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )`
  ).run(
    id,
    referenceId,
    patient.patientId,
    record.fullName,
    record.phone,
    record.email || null,
    record.serviceId || "exam-cleaning",
    record.serviceTitle || "Dental Consultation",
    record.customIssue || null,
    record.category || "preventive",
    Number(record.basePrice ?? 500),
    record.currency || "INR",
    record.preferredDate || null,
    record.preferredTime || "flexible",
    record.patientType || "new",
    record.notes || null,
    record.status || "pending",
    record.confirmedDate || null,
    record.confirmedTime || null,
    record.visitedAt || null,
    record.lastReminderSentDate || null,
    record.billSentStatus || null,
    record.billSentAt || null,
    record.billSentTo || null,
    record.clinicNotes || null,
    record.assignedDoctor || null,
    record.assignedChair || null,
    record.diagnosis || null,
    record.medications || null,
    JSON.stringify(record.prescriptions ?? []),
    JSON.stringify(record.prescriptionArchive ?? []),
    record.revisitDate || null,
    record.revisitReason || null,
    record.treatmentFee ?? null,
    record.amountPaid ?? null,
    record.paymentStatus || "unpaid",
    record.paymentMethod || null,
    JSON.stringify(record.payments ?? []),
    JSON.stringify(record.pharmacySales ?? []),
    JSON.stringify(record.reports ?? []),
    JSON.stringify(record.medicalAlerts ?? []),
    JSON.stringify(record.dentalChart ?? {}),
    JSON.stringify(record.caseHistory ?? []),
    record.calendlyUrl || null,
    record.bookingSource === "online" ? "online" : "walk-in",
    record.createdAt || now,
    record.updatedAt || now
  );

  return hydrateAppointment(
    db.prepare("SELECT * FROM appointments WHERE id = ?").get(id)
  );
}

export function patchAppointmentById(id, patch) {
  const row = db
    .prepare("SELECT * FROM appointments WHERE id = ? OR referenceId = ?")
    .get(id, id);
  if (!row) return null;

  const current = hydrateAppointment(row);
  const merged = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  return insertAppointment(merged);
}

export function listAllPatients() {
  return db
    .prepare("SELECT * FROM patients")
    .all()
    .map(hydratePatient)
    .sort((a, b) => parsePatientIdNum(a.patientId) - parsePatientIdNum(b.patientId));
}

export function listDoctorAvailability() {
  return db
    .prepare("SELECT * FROM doctor_availability ORDER BY date ASC")
    .all()
    .map((r) => ({
      date: r.date,
      doctorName: r.doctorName || "All Doctors",
      status: r.status || "present",
      startTime: r.startTime || undefined,
      endTime: r.endTime || undefined,
      alertNote: r.alertNote || undefined,
      calendlyEventUrl: r.calendlyEventUrl || undefined,
      updatedAt: r.updatedAt,
    }));
}

export function upsertDoctorAvailability(entry) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO doctor_availability (
      date, doctorName, status, startTime, endTime, alertNote, calendlyEventUrl, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET
      doctorName = excluded.doctorName,
      status = excluded.status,
      startTime = excluded.startTime,
      endTime = excluded.endTime,
      alertNote = excluded.alertNote,
      calendlyEventUrl = excluded.calendlyEventUrl,
      updatedAt = excluded.updatedAt`
  ).run(
    entry.date,
    entry.doctorName || "All Doctors",
    entry.status || "present",
    entry.startTime || null,
    entry.endTime || null,
    entry.alertNote || null,
    entry.calendlyEventUrl || null,
    now
  );

  const r = db
    .prepare("SELECT * FROM doctor_availability WHERE date = ?")
    .get(entry.date);
  return {
    date: r.date,
    doctorName: r.doctorName || "All Doctors",
    status: r.status || "present",
    startTime: r.startTime || undefined,
    endTime: r.endTime || undefined,
    alertNote: r.alertNote || undefined,
    calendlyEventUrl: r.calendlyEventUrl || undefined,
    updatedAt: r.updatedAt,
  };
}

export function deleteDoctorAvailability(date) {
  const info = db
    .prepare("DELETE FROM doctor_availability WHERE date = ?")
    .run(date);
  return info.changes > 0;
}
