/**
 * Doctor-Only Calendly API v2 Integration Controller (`/api/doctor/calendly`).
 *
 * - GET  ?doctorId=... : Fetches live active events from `GET /scheduled_events`.
 * - POST action="connect" : Verifies Personal Access Token (`GET /users/me` + `GET /event_types`),
 *   stores token + userUri + eventTypeUri securely on the doctor profile.
 * - POST action="sync-upcoming" : Pushes all upcoming appointments assigned to that doctor
 *   directly into Calendly via `POST /invitees` (official Scheduling API v2).
 * - POST action="disconnect" : Removes the stored token cleanly.
 */
import { NextResponse } from "next/server";
import { isDoctorPortalAuthenticated } from "@/app/lib/clinicAuth";
import {
  readClinicSettings,
  sanitizeDoctorsForClient,
  writeClinicSettings,
} from "@/app/lib/settingsStore";
import { listAppointments } from "@/app/lib/appointmentsStore";
import {
  bookAppointmentInCalendly,
  listCalendlyScheduledEvents,
  verifyCalendlyToken,
} from "@/app/lib/calendlyApi";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isDoctorPortalAuthenticated())) {
    return NextResponse.json({ error: "Doctor sign-in required." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const doctorId = searchParams.get("doctorId")?.trim() || "";
  const settings = await readClinicSettings();
  const doc = settings.doctors.find((d) => d.id === doctorId);

  if (!doc || !doc.calendlyToken || !doc.calendlyUserUri) {
    return NextResponse.json({ ok: false, events: [], connected: false });
  }

  const res = await listCalendlyScheduledEvents(
    doc.calendlyToken,
    doc.calendlyUserUri
  );
  return NextResponse.json(
    { ok: res.ok, connected: true, events: res.events, error: res.error },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  if (!(await isDoctorPortalAuthenticated())) {
    return NextResponse.json({ error: "Doctor sign-in required." }, { status: 403 });
  }

  try {
    const body = (await request.json()) as {
      action?: "connect" | "sync-upcoming" | "disconnect";
      doctorId?: string;
      token?: string;
    };

    const doctorId = body.doctorId?.trim() || "";
    const settings = await readClinicSettings();
    const doc = settings.doctors.find((d) => d.id === doctorId);
    if (!doc) {
      return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
    }

    if (body.action === "disconnect") {
      const nextDoctors = settings.doctors.map((d) =>
        d.id === doctorId
          ? {
              ...d,
              calendlyToken: undefined,
              calendlyUserUri: undefined,
              calendlyEventTypeUri: undefined,
              calendlyEventTypeName: undefined,
            }
          : d
      );
      await writeClinicSettings({ doctors: nextDoctors });
      return NextResponse.json({
        ok: true,
        doctors: sanitizeDoctorsForClient(nextDoctors),
      });
    }

    if (body.action === "connect") {
      const token = (body.token || "").trim();
      const verified = await verifyCalendlyToken(token);
      if (!verified.ok) {
        return NextResponse.json(
          { error: verified.error || "Could not verify token." },
          { status: 400 }
        );
      }

      const nextDoctors = settings.doctors.map((d) =>
        d.id === doctorId
          ? {
              ...d,
              calendlyToken: token,
              calendlyUserUri: verified.userUri,
              calendlyEventTypeUri: verified.eventTypeUri,
              calendlyEventTypeName: verified.eventTypeName,
              calendlyUrl: verified.schedulingUrl || d.calendlyUrl,
            }
          : d
      );
      await writeClinicSettings({ doctors: nextDoctors });

      return NextResponse.json({
        ok: true,
        accountName: verified.userName,
        accountEmail: verified.email,
        eventTypeName: verified.eventTypeName,
        schedulingUrl: verified.schedulingUrl,
        doctors: sanitizeDoctorsForClient(nextDoctors),
      });
    }

    if (body.action === "sync-upcoming") {
      if (!doc.calendlyToken || !doc.calendlyEventTypeUri) {
        return NextResponse.json(
          { error: "Connect your Personal Access Token first." },
          { status: 400 }
        );
      }

      const apptData = await listAppointments();
      const todayIso = new Date().toISOString().split("T")[0];
      const upcoming = apptData.appointments.filter(
        (a) =>
          a.status !== "cancelled" &&
          (a.assignedDoctor || "").toLowerCase() === doc.name.toLowerCase() &&
          (a.confirmedDate || a.preferredDate || "") >= todayIso
      );

      let syncedCount = 0;
      const errors: string[] = [];
      for (const appt of upcoming) {
        const booked = await bookAppointmentInCalendly(
          doc.calendlyToken,
          doc.calendlyEventTypeUri,
          appt
        );
        if (booked.ok) {
          syncedCount += 1;
        } else if (booked.error) {
          errors.push(`${appt.patientId}: ${booked.error}`);
        }
      }

      return NextResponse.json({
        ok: true,
        totalUpcoming: upcoming.length,
        syncedCount,
        errors,
      });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: "Could not process schedule API request." },
      { status: 400 }
    );
  }
}
