/**
 * Client- & Server-Safe Doctor Availability Types and Date Resolution Helpers (`availabilityUtils.ts`).
 * Contains zero Node.js (`fs` / `path`) imports so it can be imported safely by Client Components.
 */
export type DoctorAvailabilityStatus = "present" | "half-day" | "absent";

export interface DoctorAvailabilityEntry {
  date: string; // YYYY-MM-DD
  doctorName: string;
  status: DoctorAvailabilityStatus;
  startTime?: string;
  endTime?: string;
  alertNote?: string;
  calendlyEventUrl?: string;
  updatedAt: string;
}

export interface RecommendedDateOption {
  date: string; // YYYY-MM-DD
  label: string; // e.g. "Fri, 11 Dec"
  status: "present" | "half-day";
  hours: string;
  alertNote?: string;
}

export interface EffectiveDateAvailability {
  date: string;
  status: DoctorAvailabilityStatus;
  doctorName: string;
  startTime: string;
  endTime: string;
  alertNote?: string;
  calendlyEventUrl?: string;
  isCustom: boolean;
  recommendedDates: RecommendedDateOption[];
}

function formatReadableDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(new Date(`${iso}T00:00:00`));
  } catch {
    return iso;
  }
}

/** Finds the next available dates (skipping any date where the doctor is marked Absent). */
export function getNextAvailableDates(
  fromIsoDate: string,
  entries: DoctorAvailabilityEntry[],
  count = 4
): RecommendedDateOption[] {
  const byDate = new Map(entries.map((e) => [e.date, e]));
  const base = /^\d{4}-\d{2}-\d{2}$/.test(fromIsoDate)
    ? new Date(`${fromIsoDate}T00:00:00`)
    : new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = base < today ? today : base;

  const suggestions: RecommendedDateOption[] = [];
  for (let offset = 1; offset <= 30 && suggestions.length < count; offset++) {
    const candidate = new Date(start.getTime() + offset * 86400000);
    const iso = [
      candidate.getFullYear(),
      String(candidate.getMonth() + 1).padStart(2, "0"),
      String(candidate.getDate()).padStart(2, "0"),
    ].join("-");
    const entry = byDate.get(iso);
    if (entry?.status === "absent") continue;

    const status: "present" | "half-day" =
      entry?.status === "half-day" ? "half-day" : "present";
    const startT = entry?.startTime || "09:30 AM";
    const endT = entry?.endTime || (status === "half-day" ? "01:30 PM" : "07:30 PM");

    suggestions.push({
      date: iso,
      label: formatReadableDate(iso),
      status,
      hours: `${startT} – ${endT}`,
      alertNote: entry?.alertNote,
    });
  }
  return suggestions;
}

/** Resolves effective availability for a specific `YYYY-MM-DD` date + alternative recommendations. */
export function resolveDateAvailability(
  date: string,
  entries: DoctorAvailabilityEntry[]
): EffectiveDateAvailability {
  const match = entries.find((e) => e.date === date);
  const status: DoctorAvailabilityStatus = match?.status ?? "present";
  const startTime = match?.startTime || "09:30 AM";
  const endTime =
    match?.endTime || (status === "half-day" ? "01:30 PM" : "07:30 PM");

  return {
    date,
    status,
    doctorName: match?.doctorName || "All Doctors",
    startTime,
    endTime,
    alertNote: match?.alertNote,
    calendlyEventUrl: match?.calendlyEventUrl,
    isCustom: Boolean(match),
    recommendedDates:
      status === "absent" ? getNextAvailableDates(date, entries, 4) : [],
  };
}
