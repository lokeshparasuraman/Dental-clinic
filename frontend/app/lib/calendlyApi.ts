/**
 * Official Calendly API v2 Client (`calendlyApi.ts`).
 * Reference: https://developer.calendly.com/api-docs/overview/api/reference
 *
 * Uses Personal Access Token / OAuth 2.0 Bearer authentication against
 * `https://api.calendly.com`:
 * - GET  /users/me                         (verify token & get user URI + scheduling URL)
 * - GET  /event_types                      (discover doctor's active event type URI)
 * - GET  /event_type_available_times       (fetch valid UTC slots for a date)
 * - POST /invitees                         (programmatically create appointment in Calendly)
 * - GET  /scheduled_events                 (retrieve live booked meetings from Calendly)
 */
import type { StoredAppointment } from "./appointmentsStore";

const CALENDLY_API = "https://api.calendly.com";

export interface CalendlyConnectionInfo {
  ok: boolean;
  userUri?: string;
  organizationUri?: string;
  userName?: string;
  email?: string;
  schedulingUrl?: string;
  eventTypeUri?: string;
  eventTypeName?: string;
  error?: string;
}

export interface CalendlyScheduledEvent {
  uri: string;
  name: string;
  status: string;
  startTime: string;
  endTime: string;
}

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

/** Verifies a Calendly Personal Access Token via `GET /users/me` + `GET /event_types`. */
export async function verifyCalendlyToken(
  token: string
): Promise<CalendlyConnectionInfo> {
  const clean = token.trim();
  if (!clean) return { ok: false, error: "Personal Access Token is required." };

  try {
    const meRes = await fetch(`${CALENDLY_API}/users/me`, {
      headers: authHeaders(clean),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!meRes.ok) {
      const errText = await meRes.text().catch(() => "");
      return {
        ok: false,
        error:
          meRes.status === 401
            ? "Invalid or expired access token. Please generate a fresh Personal Access Token."
            : `Account verification failed (${meRes.status}): ${errText.slice(0, 120)}`,
      };
    }

    const meJson = (await meRes.json()) as {
      resource?: {
        uri?: string;
        current_organization?: string;
        name?: string;
        email?: string;
        scheduling_url?: string;
      };
    };

    const userUri = meJson.resource?.uri;
    if (!userUri) {
      return { ok: false, error: "Could not read user profile from API." };
    }

    // Fetch active Event Types for this user
    const etUrl = new URL(`${CALENDLY_API}/event_types`);
    etUrl.searchParams.set("user", userUri);
    etUrl.searchParams.set("active", "true");

    const etRes = await fetch(etUrl.toString(), {
      headers: authHeaders(clean),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    let eventTypeUri: string | undefined;
    let eventTypeName: string | undefined;
    let eventSchedulingUrl: string | undefined;

    if (etRes.ok) {
      const etJson = (await etRes.json()) as {
        collection?: {
          uri?: string;
          name?: string;
          scheduling_url?: string;
          active?: boolean;
        }[];
      };
      const firstActive =
        etJson.collection?.find((e) => e.active !== false) ??
        etJson.collection?.[0];
      eventTypeUri = firstActive?.uri;
      eventTypeName = firstActive?.name;
      eventSchedulingUrl = firstActive?.scheduling_url;
    }

    return {
      ok: true,
      userUri,
      organizationUri: meJson.resource?.current_organization,
      userName: meJson.resource?.name,
      email: meJson.resource?.email,
      schedulingUrl: eventSchedulingUrl || meJson.resource?.scheduling_url,
      eventTypeUri,
      eventTypeName,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Network error while verifying token.",
    };
  }
}

/** Lists active scheduled events from `GET /scheduled_events`. */
export async function listCalendlyScheduledEvents(
  token: string,
  userUri: string
): Promise<{ ok: boolean; events: CalendlyScheduledEvent[]; error?: string }> {
  try {
    const url = new URL(`${CALENDLY_API}/scheduled_events`);
    url.searchParams.set("user", userUri);
    url.searchParams.set("status", "active");
    url.searchParams.set("sort", "start_time:asc");
    url.searchParams.set("count", "50");

    const res = await fetch(url.toString(), {
      headers: authHeaders(token),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return { ok: false, events: [], error: `API error (${res.status})` };
    }

    const json = (await res.json()) as {
      collection?: {
        uri?: string;
        name?: string;
        status?: string;
        start_time?: string;
        end_time?: string;
      }[];
    };

    const events: CalendlyScheduledEvent[] = (json.collection ?? []).map((e) => ({
      uri: e.uri || "",
      name: e.name || "Scheduled Visit",
      status: e.status || "active",
      startTime: e.start_time || "",
      endTime: e.end_time || "",
    }));

    return { ok: true, events };
  } catch (err) {
    return {
      ok: false,
      events: [],
      error: err instanceof Error ? err.message : "Could not load scheduled events.",
    };
  }
}

/** Parses an appointment's date + IST time into a target epoch ms for closest-slot matching. */
function targetEpochMs(dateIso: string, timeStr?: string): number {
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
  const pad = (n: number) => String(n).padStart(2, "0");
  return new Date(`${dateIso}T${pad(h)}:${pad(m)}:00+05:30`).getTime();
}

/**
 * Programmatically creates an appointment inside Calendly via `POST /invitees`
 * (official Calendly Scheduling API v2).
 *
 * First queries `GET /event_type_available_times` for the appointment's date
 * to select the closest valid available UTC slot, then posts to `/invitees` so
 * the appointment immediately appears in the doctor's Calendly calendar & phone app.
 */
export async function bookAppointmentInCalendly(
  token: string,
  eventTypeUri: string,
  appt: StoredAppointment
): Promise<{
  ok: boolean;
  inviteeUri?: string;
  startTime?: string;
  error?: string;
}> {
  if (!token.trim() || !eventTypeUri.trim()) {
    return { ok: false, error: "Token and event type URI are required." };
  }

  try {
    const dateIso =
      appt.confirmedDate ||
      appt.preferredDate ||
      new Date().toISOString().split("T")[0];
    const desiredMs = targetEpochMs(
      dateIso,
      appt.confirmedTime || appt.preferredTime
    );

    // Build a future-safe search window (Calendly requires start_time in the future)
    const nowPlus2Min = Date.now() + 2 * 60 * 1000;
    const dayStartMs = Math.max(
      nowPlus2Min,
      new Date(`${dateIso}T00:00:00+05:30`).getTime()
    );
    const dayEndMs = new Date(`${dateIso}T23:59:00+05:30`).getTime();
    if (dayEndMs <= nowPlus2Min) {
      return { ok: false, error: "Date is in the past; cannot schedule in Calendly." };
    }

    // 1. Fetch available slots for that date via GET /event_type_available_times
    const availUrl = new URL(`${CALENDLY_API}/event_type_available_times`);
    availUrl.searchParams.set("event_type", eventTypeUri);
    availUrl.searchParams.set("start_time", new Date(dayStartMs).toISOString());
    availUrl.searchParams.set("end_time", new Date(dayEndMs).toISOString());

    let chosenStartTime: string | null = null;
    const availRes = await fetch(availUrl.toString(), {
      headers: authHeaders(token),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (availRes.ok) {
      const availJson = (await availRes.json()) as {
        collection?: { start_time?: string; status?: string }[];
      };
      const slots = (availJson.collection ?? []).filter(
        (s) => s.start_time && s.status !== "unavailable"
      );
      if (slots.length > 0) {
        slots.sort(
          (a, b) =>
            Math.abs(new Date(a.start_time!).getTime() - desiredMs) -
            Math.abs(new Date(b.start_time!).getTime() - desiredMs)
        );
        chosenStartTime = slots[0].start_time!;
      }
    }

    if (!chosenStartTime) {
      // Fallback to desired UTC time if available_times returned empty
      chosenStartTime = new Date(Math.max(desiredMs, nowPlus2Min)).toISOString();
    }

    // Split patient name into first_name & last_name
    const nameParts = appt.fullName.trim().split(/\s+/);
    const firstName = nameParts[0] || "Patient";
    const lastName = nameParts.slice(1).join(" ") || appt.patientId || "Visit";
    const email =
      appt.email && appt.email.includes("@")
        ? appt.email.trim()
        : `${(appt.patientId || appt.referenceId).toLowerCase().replace(/[^a-z0-9]/g, "")}@dentalclinic.local`;

    // 2. Create the booking via POST /invitees
    const res = await fetch(`${CALENDLY_API}/invitees`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({
        event_type: eventTypeUri,
        start_time: chosenStartTime,
        invitee: {
          first_name: `${appt.patientId} ${firstName}`.trim(),
          last_name: lastName,
          email,
          timezone: "Asia/Kolkata",
        },
        tracking: {
          utm_content: (appt.customIssue || appt.serviceTitle).slice(0, 120),
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      resource?: { uri?: string };
      message?: string;
      title?: string;
      details?: { message?: string }[];
    };

    if (!res.ok) {
      const detail = data.details?.[0]?.message || data.message || data.title || `HTTP ${res.status}`;
      return { ok: false, error: detail };
    }

    return {
      ok: true,
      inviteeUri: data.resource?.uri,
      startTime: chosenStartTime,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to create event via API.",
    };
  }
}
