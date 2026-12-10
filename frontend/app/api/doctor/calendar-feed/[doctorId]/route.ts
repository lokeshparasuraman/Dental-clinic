/**
 * Per-Doctor Mobile Calendar Feed (`.ics` — RFC 5545) (`/api/doctor/calendar-feed/[doctorId]`).
 *
 * Allows each doctor to subscribe or download their daily clinic appointments
 * directly into Apple Calendar (iPhone/iPad), Google Calendar (Android), or Outlook
 * so they can view all daily patient appointments natively on their mobile phone.
 */
import { NextResponse } from "next/server";
import { listAppointments } from "@/app/lib/appointmentsStore";
import { readClinicSettings } from "@/app/lib/settingsStore";

export const dynamic = "force-dynamic";

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function parseTimeToHoursMins(timeStr?: string): { h: number; m: number } {
  if (!timeStr) return { h: 10, m: 0 };
  const lower = timeStr.trim().toLowerCase();
  if (lower === "morning") return { h: 9, m: 30 };
  if (lower === "afternoon") return { h: 14, m: 0 };
  if (lower === "evening" || lower === "late afternoon") return { h: 17, m: 0 };

  const m12 = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(lower);
  if (m12) {
    let h = Number(m12[1]);
    const m = Number(m12[2] || "0");
    const period = m12[3].toLowerCase();
    if (period === "pm" && h < 12) h += 12;
    if (period === "am" && h === 12) h = 0;
    return { h, m };
  }
  const m24 = /^(\d{1,2}):(\d{2})$/.exec(lower);
  if (m24) return { h: Number(m24[1]), m: Number(m24[2]) };
  return { h: 10, m: 0 };
}

function formatIcsDateTime(isoDate: string, h: number, m: number): string {
  const cleanDate = isoDate.replace(/-/g, "");
  return `${cleanDate}T${String(h).padStart(2, "0")}${String(m).padStart(2, "0")}00`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ doctorId: string }> }
) {
  const { doctorId } = await context.params;
  const [settings, apptData] = await Promise.all([
    readClinicSettings(),
    listAppointments(),
  ]);

  const doctor = settings.doctors.find((d) => d.id === doctorId);
  if (!doctor) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }

  const targetName = doctor.name.toLowerCase();
  const appts = apptData.appointments.filter(
    (a) =>
      a.status !== "cancelled" &&
      (a.assignedDoctor || "").toLowerCase() === targetName
  );

  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  const location = `${settings.clinicName}, ${settings.addressLine1}, ${settings.addressLine2}`;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Dental Clinic Dharmapuri//Doctor Schedule//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcs(`${doctor.name} — Daily Appointments`)}`,
    "X-WR-TIMEZONE:Asia/Kolkata",
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
    "X-PUBLISHED-TTL:PT15M",
  ];

  for (const appt of appts) {
    const datePart =
      appt.confirmedDate || appt.preferredDate || appt.createdAt.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) continue;

    const { h, m } = parseTimeToHoursMins(appt.confirmedTime || appt.preferredTime);
    const endTotalMins = h * 60 + m + 30;
    const endH = Math.min(23, Math.floor(endTotalMins / 60));
    const endM = endTotalMins % 60;

    const summary = `${appt.patientId} · ${appt.fullName} — ${appt.customIssue || appt.serviceTitle}`;
    const descParts = [
      `Patient: ${appt.fullName} (${appt.patientId})`,
      `Phone: ${appt.phone}`,
      `Status: ${appt.status.toUpperCase()}`,
      appt.diagnosis ? `Diagnosis: ${appt.diagnosis}` : "",
      appt.revisitDate ? `Re-visit: ${appt.revisitDate}` : "",
      appt.clinicNotes ? `Notes: ${appt.clinicNotes}` : "",
    ].filter(Boolean);

    lines.push(
      "BEGIN:VEVENT",
      `UID:${appt.id}@dentalclinic.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Kolkata:${formatIcsDateTime(datePart, h, m)}`,
      `DTEND;TZID=Asia/Kolkata:${formatIcsDateTime(datePart, endH, endM)}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `DESCRIPTION:${escapeIcs(descParts.join("\n"))}`,
      `LOCATION:${escapeIcs(location)}`,
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");

  const safeFile = doctor.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return new NextResponse(lines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${safeFile}-appointments.ics"`,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
