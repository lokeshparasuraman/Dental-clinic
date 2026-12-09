/**
 * Chronological date & time sorting utility for clinic & doctor case queues.
 */
import type { StoredAppointment } from "./appointmentsStore";

export type CaseSortOrder =
  | "schedule-asc"
  | "schedule-desc"
  | "created-desc"
  | "patient-id";

function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr) return 23 * 60 + 59;
  const lower = timeStr.trim().toLowerCase();

  // Named booking windows
  if (lower === "morning") return 9 * 60;
  if (lower === "afternoon") return 13 * 60;
  if (lower === "evening" || lower === "late afternoon") return 17 * 60;
  if (lower === "flexible") return 23 * 60 + 59;

  // 12-hour format e.g. "10:30 AM", "2:15 pm"
  const m12 = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(lower);
  if (m12) {
    let hours = Number(m12[1]);
    const mins = Number(m12[2] || "0");
    const period = m12[3].toLowerCase();
    if (period === "pm" && hours < 12) hours += 12;
    if (period === "am" && hours === 12) hours = 0;
    return hours * 60 + mins;
  }

  // 24-hour format e.g. "14:30"
  const m24 = /^(\d{1,2}):(\d{2})$/.exec(lower);
  if (m24) {
    return Number(m24[1]) * 60 + Number(m24[2]);
  }

  return 23 * 60 + 59;
}

/** Computes a sortable epoch timestamp combining appointment date and time. */
export function getAppointmentScheduleTimestamp(appt: StoredAppointment): number {
  const datePart =
    appt.confirmedDate || appt.preferredDate || appt.createdAt.slice(0, 10);
  const timePart = appt.confirmedTime || appt.preferredTime;
  const baseDate = new Date(`${datePart}T00:00:00`).getTime();
  if (Number.isNaN(baseDate)) {
    return new Date(appt.createdAt).getTime();
  }
  return baseDate + parseTimeToMinutes(timePart) * 60 * 1000;
}

/** Parses numeric sequence from a Patient ID (e.g. `PT-0004` -> 4) for proper numeric ordering. */
export function parsePatientIdNumber(patientId?: string): number {
  const m = /^PT-(\d+)$/i.exec(String(patientId || "").trim());
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

export function sortCases(
  list: StoredAppointment[],
  order: CaseSortOrder
): StoredAppointment[] {
  const copy = [...list];
  switch (order) {
    case "schedule-asc":
      return copy.sort((a, b) => {
        const diff =
          getAppointmentScheduleTimestamp(a) - getAppointmentScheduleTimestamp(b);
        return diff !== 0
          ? diff
          : parsePatientIdNumber(a.patientId) - parsePatientIdNumber(b.patientId);
      });
    case "schedule-desc":
      return copy.sort((a, b) => {
        const diff =
          getAppointmentScheduleTimestamp(b) - getAppointmentScheduleTimestamp(a);
        return diff !== 0
          ? diff
          : parsePatientIdNumber(b.patientId) - parsePatientIdNumber(a.patientId);
      });
    case "patient-id":
      return copy.sort(
        (a, b) =>
          parsePatientIdNumber(a.patientId) - parsePatientIdNumber(b.patientId)
      );
    case "created-desc":
    default:
      return copy.sort((a, b) => {
        const diff =
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return diff !== 0
          ? diff
          : parsePatientIdNumber(b.patientId) - parsePatientIdNumber(a.patientId);
      });
  }
}
