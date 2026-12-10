/**
 * Standalone Offline SQLite Backend Server (`backend/server.mjs`).
 *
 * Connects directly to the Next.js website & `/clinic` + `/doctor` portals when
 * `OFFLINE_SERVER_URL=http://localhost:4000` is set in `.env.local`.
 *
 * Endpoints:
 * - GET    /health
 * - GET    /api/appointments
 * - POST   /api/appointments
 * - PATCH  /api/appointments/:id
 * - GET    /api/patients
 * - POST   /api/patients
 * - PATCH  /api/patients/:patientId
 * - DELETE /api/patients/:patientId
 */
import http from "http";
import {
  db,
  DB_PATH,
  deleteDoctorAvailability,
  hydratePatient,
  insertAppointment,
  listAllAppointments,
  listAllPatients,
  listDoctorAvailability,
  normalizePhoneKey,
  patchAppointmentById,
  upsertDoctorAvailability,
} from "./db.mjs";

const PORT = Number(process.env.PORT || 4000);
const API_KEY = (process.env.API_KEY || "").trim();

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key",
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function isAuthorized(req) {
  if (!API_KEY) return true;
  const headerKey =
    req.headers["x-api-key"] ||
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  return String(headerKey).trim() === API_KEY;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key",
    });
    return res.end();
  }

  const url = new URL(req.url || "/", `http://localhost:${PORT}`);
  const pathname = url.pathname.replace(/\/+$/, "") || "/";

  // Health check
  if (req.method === "GET" && pathname === "/health") {
    const apptCount = db.prepare("SELECT COUNT(*) as c FROM appointments").get().c;
    const patCount = db.prepare("SELECT COUNT(*) as c FROM patients").get().c;
    return sendJson(res, 200, {
      ok: true,
      database: DB_PATH,
      appointments: apptCount,
      patients: patCount,
    });
  }

  if (!isAuthorized(req)) {
    return sendJson(res, 401, { error: "Unauthorized: Invalid API key." });
  }

  try {
    // GET /api/appointments
    if (req.method === "GET" && pathname === "/api/appointments") {
      const appointments = listAllAppointments();
      return sendJson(res, 200, { appointments });
    }

    // POST /api/appointments
    if (req.method === "POST" && pathname === "/api/appointments") {
      const body = await readJsonBody(req);
      if (!body.fullName || !body.phone) {
        return sendJson(res, 400, { error: "fullName and phone are required." });
      }
      const created = insertAppointment(body);
      return sendJson(res, 201, { ok: true, appointment: created });
    }

    // PATCH /api/appointments/:id
    if (
      (req.method === "PATCH" || req.method === "PUT") &&
      pathname.startsWith("/api/appointments/")
    ) {
      const id = decodeURIComponent(pathname.slice("/api/appointments/".length));
      const body = await readJsonBody(req);
      const updated = patchAppointmentById(id, body);
      if (!updated) {
        return sendJson(res, 404, { error: "Appointment not found." });
      }
      return sendJson(res, 200, { ok: true, appointment: updated });
    }

    // GET /api/patients
    if (req.method === "GET" && pathname === "/api/patients") {
      return sendJson(res, 200, { patients: listAllPatients() });
    }

    // POST /api/patients
    if (req.method === "POST" && pathname === "/api/patients") {
      const body = await readJsonBody(req);
      if (!body.fullName || !body.phone) {
        return sendJson(res, 400, { error: "fullName and phone are required." });
      }
      const phoneKey = normalizePhoneKey(body.phone);
      const dup = db
        .prepare("SELECT patientId, fullName FROM patients WHERE phoneKey = ?")
        .get(phoneKey);
      if (dup) {
        return sendJson(res, 409, {
          error: `Patient already exists (${dup.patientId} — ${dup.fullName}).`,
        });
      }

      const rows = db.prepare("SELECT patientId FROM patients").all();
      let max = 0;
      for (const r of rows) {
        const m = /^PT-(\d+)$/.exec(r.patientId);
        if (m) max = Math.max(max, Number(m[1]));
      }
      const patientId = `PT-${String(max + 1).padStart(4, "0")}`;
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO patients (patientId, phoneKey, fullName, phone, email, age, gender, bloodGroup, address, medicalAlerts, notes, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        patientId,
        phoneKey,
        body.fullName.trim(),
        body.phone.trim(),
        body.email || null,
        body.age ?? null,
        body.gender || null,
        body.bloodGroup || null,
        body.address || null,
        JSON.stringify(body.medicalAlerts ?? []),
        body.notes || null,
        now,
        now
      );

      const created = hydratePatient(
        db.prepare("SELECT * FROM patients WHERE patientId = ?").get(patientId)
      );
      return sendJson(res, 201, { ok: true, patient: created });
    }

    // PATCH /api/patients/:patientId
    if (req.method === "PATCH" && pathname.startsWith("/api/patients/")) {
      const patientId = decodeURIComponent(pathname.slice("/api/patients/".length));
      const existing = db
        .prepare("SELECT * FROM patients WHERE patientId = ?")
        .get(patientId);
      if (!existing) {
        return sendJson(res, 404, { error: "Patient not found." });
      }
      const body = await readJsonBody(req);
      const nextPhone = body.phone ? body.phone.trim() : existing.phone;
      const now = new Date().toISOString();

      const nextName = body.fullName !== undefined ? body.fullName.trim() : existing.fullName;
      const nextEmail = body.email !== undefined ? body.email || null : existing.email;
      const nextAlerts =
        body.medicalAlerts !== undefined
          ? JSON.stringify(body.medicalAlerts)
          : existing.medicalAlerts;

      db.prepare(
        `UPDATE patients SET
          fullName = ?, phone = ?, phoneKey = ?, email = ?, age = ?,
          gender = ?, bloodGroup = ?, address = ?, medicalAlerts = ?,
          notes = ?, updatedAt = ?
         WHERE patientId = ?`
      ).run(
        nextName,
        nextPhone,
        normalizePhoneKey(nextPhone),
        nextEmail,
        body.age !== undefined ? body.age : existing.age,
        body.gender !== undefined ? body.gender || null : existing.gender,
        body.bloodGroup !== undefined ? body.bloodGroup || null : existing.bloodGroup,
        body.address !== undefined ? body.address || null : existing.address,
        nextAlerts,
        body.notes !== undefined ? body.notes || null : existing.notes,
        now,
        patientId
      );

      // Propagate patient profile changes to linked appointments across Reception, Doctor & Pharmacy
      db.prepare(
        `UPDATE appointments SET
          fullName = ?, phone = ?, email = ?, medicalAlerts = ?, updatedAt = ?
         WHERE patientId = ?`
      ).run(nextName, nextPhone, nextEmail, nextAlerts, now, patientId);

      const updated = hydratePatient(
        db.prepare("SELECT * FROM patients WHERE patientId = ?").get(patientId)
      );
      return sendJson(res, 200, { ok: true, patient: updated });
    }

    // DELETE /api/patients/:patientId (cascades to all linked appointments)
    if (req.method === "DELETE" && pathname.startsWith("/api/patients/")) {
      const patientId = decodeURIComponent(pathname.slice("/api/patients/".length));
      const info = db
        .prepare("DELETE FROM patients WHERE patientId = ?")
        .run(patientId);
      const apptInfo = db
        .prepare("DELETE FROM appointments WHERE patientId = ?")
        .run(patientId);
      if (info.changes === 0 && apptInfo.changes === 0) {
        return sendJson(res, 404, { error: "Patient not found." });
      }
      return sendJson(res, 200, {
        ok: true,
        deletedId: patientId,
        deletedAppointments: apptInfo.changes,
      });
    }

    // GET /api/availability
    if (req.method === "GET" && pathname === "/api/availability") {
      return sendJson(res, 200, { entries: listDoctorAvailability() });
    }

    // PUT /api/availability/:date
    if (
      (req.method === "PUT" || req.method === "POST") &&
      pathname.startsWith("/api/availability/")
    ) {
      const date = decodeURIComponent(pathname.slice("/api/availability/".length));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return sendJson(res, 400, { error: "Date must be YYYY-MM-DD." });
      }
      const body = await readJsonBody(req);
      const saved = upsertDoctorAvailability({
        date,
        doctorName: body.doctorName,
        status: body.status,
        startTime: body.startTime,
        endTime: body.endTime,
        alertNote: body.alertNote,
        calendlyEventUrl: body.calendlyEventUrl,
      });
      return sendJson(res, 200, { ok: true, entry: saved });
    }

    // DELETE /api/availability/:date
    if (req.method === "DELETE" && pathname.startsWith("/api/availability/")) {
      const date = decodeURIComponent(pathname.slice("/api/availability/".length));
      deleteDoctorAvailability(date);
      return sendJson(res, 200, { ok: true, deletedDate: date });
    }

    return sendJson(res, 404, { error: "Route not found." });
  } catch (err) {
    console.error("[backend-error]", err);
    return sendJson(res, 500, { error: "Internal server error." });
  }
});

server.listen(PORT, () => {
  console.log(`Dental Clinic SQLite Backend running at http://localhost:${PORT}`);
  console.log(`Database file: ${DB_PATH}`);
});
