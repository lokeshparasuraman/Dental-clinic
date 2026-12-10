/**
 * Doctor Availability & Calendly Alerts API (`/api/doctor/availability`).
 *
 * - GET: Publicly readable so Patient Website (`/`), Reception (`/reception`),
 *   and Doctor (`/doctor`) can all verify whether the doctor is Present / Half-Day / Absent
 *   on any date, read daily alert notes, and get recommended alternative dates.
 * - PUT: Strictly Doctor-only (`/doctor`) to set daily Present / Half-Day / Absent alerts
 *   or update the clinic's Calendly.com scheduling URL.
 * - DELETE: Strictly Doctor-only (`/doctor`) to clear a custom date alert override.
 */
import { NextResponse } from "next/server";
import { isDoctorPortalAuthenticated } from "@/app/lib/clinicAuth";
import {
  listAvailabilityEntries,
  removeAvailabilityEntry,
  resolveDateAvailability,
  saveAvailabilityEntry,
  type DoctorAvailabilityStatus,
} from "@/app/lib/availabilityStore";
import {
  readClinicSettings,
  sanitizeDoctorsForClient,
  writeClinicSettings,
} from "@/app/lib/settingsStore";
import { listAppointments } from "@/app/lib/appointmentsStore";
import { pushAppointmentToDoctorCalendar } from "@/app/lib/calendarPush";

export const dynamic = "force-dynamic";

const VALID_STATUSES: DoctorAvailabilityStatus[] = ["present", "half-day", "absent"];

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date")?.trim();
  const todayIso = new Date().toISOString().split("T")[0];
  const targetDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayIso;

  const [entries, settings] = await Promise.all([
    listAvailabilityEntries(),
    readClinicSettings(),
  ]);

  const dateStatus = resolveDateAvailability(targetDate, entries);
  const firstDoctorCalendly =
    settings.doctors.find((d) => (d.calendlyUrl || "").trim())?.calendlyUrl?.trim() || "";
  const calendlyUrl =
    (settings.calendlyUrl || "").trim() ||
    firstDoctorCalendly ||
    (process.env.NEXT_PUBLIC_CALENDLY_URL || "").trim();

  return NextResponse.json(
    {
      entries,
      dateStatus,
      calendlyUrl,
      doctors: sanitizeDoctorsForClient(settings.doctors),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function PUT(request: Request) {
  if (!(await isDoctorPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Doctor sign-in required (/doctor) to manage availability alerts." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      date?: string;
      doctorName?: string;
      status?: DoctorAvailabilityStatus;
      startTime?: string;
      endTime?: string;
      alertNote?: string;
      calendlyEventUrl?: string;
      /** Optional clinic-wide Calendly scheduling URL update */
      clinicCalendlyUrl?: string;
      /** Individual doctor scheduling URL update */
      doctorId?: string;
      doctorCalendlyUrl?: string;
      /** Per-doctor Google Calendar auto-sync webhook URL */
      doctorSyncWebhookUrl?: string;
      /** Push all upcoming appointments for this doctor to their connected Google Calendar */
      syncNow?: boolean;
    };

    // Save a per-doctor Google Calendar auto-sync webhook URL (and optionally push upcoming appointments)
    if (body.doctorId && (body.doctorSyncWebhookUrl !== undefined || body.syncNow)) {
      const current = await readClinicSettings();
      let nextDoctors = current.doctors;

      if (body.doctorSyncWebhookUrl !== undefined) {
        const cleaned = body.doctorSyncWebhookUrl.trim();
        if (cleaned && !/^https:\/\//i.test(cleaned)) {
          return NextResponse.json(
            { error: "Auto-sync URL must start with https://" },
            { status: 400 }
          );
        }
        nextDoctors = current.doctors.map((d) =>
          d.id === body.doctorId
            ? { ...d, calendarSyncWebhookUrl: cleaned || undefined }
            : d
        );
        await writeClinicSettings({ doctors: nextDoctors });
      }

      const targetDoc = nextDoctors.find((d) => d.id === body.doctorId);
      let syncedCount = 0;
      if (body.syncNow && targetDoc) {
        const webhook =
          targetDoc.calendarSyncWebhookUrl ||
          (process.env.GOOGLE_CALENDAR_WEBHOOK_URL || "").trim();
        if (!webhook) {
          return NextResponse.json(
            {
              error:
                "Please paste and save your Google Calendar Auto-Sync URL first.",
            },
            { status: 400 }
          );
        }
        const apptData = await listAppointments();
        const todayIso = new Date().toISOString().split("T")[0];
        const clinicLocation = `${current.clinicName}, ${current.addressLine1}, ${current.addressLine2}`;
        const upcoming = apptData.appointments.filter(
          (a) =>
            a.status !== "cancelled" &&
            (a.assignedDoctor || "").toLowerCase() === targetDoc.name.toLowerCase() &&
            (a.confirmedDate || a.preferredDate || "") >= todayIso
        );
        for (const appt of upcoming) {
          const r = await pushAppointmentToDoctorCalendar(
            appt,
            clinicLocation,
            webhook
          );
          if (r.pushed) syncedCount += 1;
        }
      }

      return NextResponse.json({
        ok: true,
        doctors: sanitizeDoctorsForClient(nextDoctors),
        syncedCount,
      });
    }

    // Save a separate Calendly.com URL for a specific doctor
    if (body.doctorId && body.doctorCalendlyUrl !== undefined) {
      const cleaned = body.doctorCalendlyUrl.trim();
      if (cleaned && !/^https:\/\//i.test(cleaned)) {
        return NextResponse.json(
          { error: "Schedule link must be a valid https:// URL." },
          { status: 400 }
        );
      }
      const current = await readClinicSettings();
      const nextDoctors = current.doctors.map((d) =>
        d.id === body.doctorId ? { ...d, calendlyUrl: cleaned || undefined } : d
      );
      const updatedSettings = await writeClinicSettings({ doctors: nextDoctors });
      return NextResponse.json({
        ok: true,
        doctors: sanitizeDoctorsForClient(updatedSettings.doctors),
      });
    }

    if (body.clinicCalendlyUrl !== undefined) {
      const cleaned = body.clinicCalendlyUrl.trim();
      if (cleaned && !/^https:\/\//i.test(cleaned)) {
        return NextResponse.json(
          { error: "Schedule link must be a valid https:// URL." },
          { status: 400 }
        );
      }
      const updatedSettings = await writeClinicSettings({ calendlyUrl: cleaned });
      if (!body.date) {
        return NextResponse.json({
          ok: true,
          calendlyUrl: updatedSettings.calendlyUrl || "",
        });
      }
    }

    const date = body.date?.trim() || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Valid date (YYYY-MM-DD) is required." },
        { status: 400 }
      );
    }

    const todayIso = new Date().toISOString().split("T")[0];
    if (date < todayIso) {
      return NextResponse.json(
        { error: "Past dates cannot be edited." },
        { status: 400 }
      );
    }

    const status: DoctorAvailabilityStatus = VALID_STATUSES.includes(
      body.status as DoctorAvailabilityStatus
    )
      ? (body.status as DoctorAvailabilityStatus)
      : "present";

    const saved = await saveAvailabilityEntry({
      date,
      doctorName: body.doctorName?.trim() || "All Doctors",
      status,
      startTime: body.startTime?.trim() || (status === "absent" ? "" : "09:30 AM"),
      endTime:
        body.endTime?.trim() ||
        (status === "absent" ? "" : status === "half-day" ? "01:30 PM" : "07:30 PM"),
      alertNote: body.alertNote?.trim() || undefined,
      calendlyEventUrl: body.calendlyEventUrl?.trim() || undefined,
    });

    const entries = await listAvailabilityEntries();
    return NextResponse.json({ ok: true, entry: saved, entries });
  } catch {
    return NextResponse.json(
      { error: "Could not save doctor availability." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!(await isDoctorPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Doctor sign-in required (/doctor)." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date")?.trim() || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: "Valid date (YYYY-MM-DD) is required." },
      { status: 400 }
    );
  }

  const todayIso = new Date().toISOString().split("T")[0];
  if (date < todayIso) {
    return NextResponse.json(
      { error: "Past dates cannot be modified." },
      { status: 400 }
    );
  }

  await removeAvailabilityEntry(date);
  const entries = await listAvailabilityEntries();
  return NextResponse.json({ ok: true, deletedDate: date, entries });
}
