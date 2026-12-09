/**
 * GET & PUT /api/clinic/settings
 * - GET: returns clinic settings for Clinic or Doctor portal
 * - PUT: saves clinic settings (Clinic Portal session required)
 */
import { NextResponse } from "next/server";
import {
  isClinicAuthenticated,
  isClinicPortalAuthenticated,
} from "@/app/lib/clinicAuth";
import {
  readClinicSettings,
  writeClinicSettings,
  type ClinicSettings,
} from "@/app/lib/settingsStore";

export async function GET() {
  if (!(await isClinicAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const settings = await readClinicSettings();
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  if (!(await isClinicPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Clinic Portal sign-in required to edit settings." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as Partial<ClinicSettings>;
    const updated = await writeClinicSettings(body);
    return NextResponse.json({ ok: true, settings: updated });
  } catch {
    return NextResponse.json({ error: "Could not save settings." }, { status: 400 });
  }
}
