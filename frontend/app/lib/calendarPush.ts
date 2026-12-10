/**
 * Automatic Zero-Cost Google Calendar & Calendly Calendar Push (`calendarPush.ts`).
 *
 * Works even from `localhost`! When `GOOGLE_CALENDAR_WEBHOOK_URL` is set in
 * `frontend/.env.local` (a free Google Apps Script Web App connected to the
 * doctor's Google Calendar), every new appointment from `/` or `/reception`
 * is pushed automatically into the doctor's Google Calendar — which immediately
 * shows up on their mobile phone AND inside Calendly (`calendly.com/app/calendar`).
 */
import type { StoredAppointment } from "./appointmentsStore";

function parseStartEnd(dateIso: string, timeStr?: string): {
  startIso: string;
  endIso: string;
} {
  const lower = (timeStr || "10:00 AM").trim().toLowerCase();
  let h = 10;
  let m = 0;

  const m12 = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(lower);
  const m24 = /^(\d{1,2}):(\d{2})$/.exec(lower);
  if (m12) {
    h = Number(m12[1]);
    m = Number(m12[2] || "0");
    if (m12[3].toLowerCase() === "pm" && h < 12) h += 12;
    if (m12[3].toLowerCase() === "am" && h === 12) h = 0;
  } else if (m24) {
    h = Number(m24[1]);
    m = Number(m24[2]);
  } else if (lower === "morning") {
    h = 9;
    m = 30;
  } else if (lower === "afternoon") {
    h = 14;
  } else if (lower === "evening" || lower === "late afternoon") {
    h = 17;
  }

  const endMins = h * 60 + m + 30;
  const eh = Math.min(23, Math.floor(endMins / 60));
  const em = endMins % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    startIso: `${dateIso}T${pad(h)}:${pad(m)}:00+05:30`,
    endIso: `${dateIso}T${pad(eh)}:${pad(em)}:00+05:30`,
  };
}

export async function pushAppointmentToDoctorCalendar(
  appt: StoredAppointment,
  location: string,
  webhookUrlOverride?: string
): Promise<{ pushed: boolean; reason?: string }> {
  const webhookUrl = (
    webhookUrlOverride ||
    process.env.GOOGLE_CALENDAR_WEBHOOK_URL ||
    ""
  ).trim();
  if (!webhookUrl) {
    return { pushed: false, reason: "Auto-sync URL not configured" };
  }

  const dateIso =
    appt.confirmedDate || appt.preferredDate || new Date().toISOString().split("T")[0];
  const { startIso, endIso } = parseStartEnd(
    dateIso,
    appt.confirmedTime || appt.preferredTime
  );

  const payload = {
    title: `${appt.patientId} · ${appt.fullName} — ${appt.customIssue || appt.serviceTitle}`,
    description: [
      `Patient: ${appt.fullName} (${appt.patientId})`,
      `Phone: ${appt.phone}`,
      appt.assignedDoctor ? `Doctor: ${appt.assignedDoctor}` : "",
      appt.notes ? `Notes: ${appt.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    location,
    startIso,
    endIso,
    doctorName: appt.assignedDoctor || "All Doctors",
    referenceId: appt.referenceId,
  };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    });
    return { pushed: res.ok };
  } catch {
    return { pushed: false, reason: "Webhook unreachable" };
  }
}
