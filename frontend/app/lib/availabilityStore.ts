/**
 * Server-Only Persistent Doctor Availability & Daily Calendar Alerts Store (`availabilityStore.ts`).
 *
 * Syncs with SQLite backend (`backend/clinic.db` -> `doctor_availability` table)
 * when `OFFLINE_SERVER_URL` is configured, with automatic JSON fallback
 * (`data/doctor-availability.json`).
 */
import type { DoctorAvailabilityEntry } from "./availabilityUtils";
import { getBackendConfig, readDataJson, writeDataJson } from "./serverStorage";

export {
  getNextAvailableDates,
  resolveDateAvailability,
  type DoctorAvailabilityEntry,
  type DoctorAvailabilityStatus,
  type EffectiveDateAvailability,
  type RecommendedDateOption,
} from "./availabilityUtils";

const AVAILABILITY_FILE_NAME = "doctor-availability.json";

function getOfflineAvailabilityConfig() {
  const cfg = getBackendConfig("/api/availability");
  return {
    configured: cfg.configured,
    baseUrl: cfg.fullUrl,
    timeoutMs: cfg.timeoutMs,
    headers: cfg.headers,
  };
}

async function readLocalAvailability(): Promise<DoctorAvailabilityEntry[]> {
  const parsed = await readDataJson<unknown>(AVAILABILITY_FILE_NAME, []);
  return Array.isArray(parsed) ? (parsed as DoctorAvailabilityEntry[]) : [];
}

async function writeLocalAvailability(entries: DoctorAvailabilityEntry[]): Promise<void> {
  await writeDataJson(AVAILABILITY_FILE_NAME, entries, { ignoreReadOnly: true });
}

export async function listAvailabilityEntries(): Promise<DoctorAvailabilityEntry[]> {
  const cfg = getOfflineAvailabilityConfig();
  if (cfg.configured) {
    try {
      const res = await fetch(cfg.baseUrl, {
        method: "GET",
        headers: cfg.headers,
        cache: "no-store",
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (res.ok) {
        const json = (await res.json()) as { entries?: DoctorAvailabilityEntry[] };
        if (Array.isArray(json.entries)) return json.entries;
      }
    } catch {
      // Fall back to local JSON
    }
  }
  return readLocalAvailability();
}

export async function saveAvailabilityEntry(
  input: Omit<DoctorAvailabilityEntry, "updatedAt">
): Promise<DoctorAvailabilityEntry> {
  const now = new Date().toISOString();
  const entry: DoctorAvailabilityEntry = {
    ...input,
    doctorName: input.doctorName?.trim() || "All Doctors",
    status: input.status || "present",
    updatedAt: now,
  };

  const cfg = getOfflineAvailabilityConfig();
  if (cfg.configured) {
    try {
      const res = await fetch(`${cfg.baseUrl}/${encodeURIComponent(entry.date)}`, {
        method: "PUT",
        headers: cfg.headers,
        body: JSON.stringify(entry),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (res.ok) {
        const json = (await res.json()) as { entry?: DoctorAvailabilityEntry };
        if (json.entry) {
          const local = await readLocalAvailability();
          const next = [
            ...local.filter((e) => e.date !== json.entry!.date),
            json.entry,
          ].sort((a, b) => a.date.localeCompare(b.date));
          await writeLocalAvailability(next).catch(() => {});
          return json.entry;
        }
      }
    } catch {
      // Fall back to local JSON
    }
  }

  const local = await readLocalAvailability();
  const next = [...local.filter((e) => e.date !== entry.date), entry].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  await writeLocalAvailability(next);
  return entry;
}

export async function removeAvailabilityEntry(date: string): Promise<void> {
  const cfg = getOfflineAvailabilityConfig();
  if (cfg.configured) {
    try {
      await fetch(`${cfg.baseUrl}/${encodeURIComponent(date)}`, {
        method: "DELETE",
        headers: cfg.headers,
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
    } catch {
      // Ignore
    }
  }

  const local = await readLocalAvailability();
  await writeLocalAvailability(local.filter((e) => e.date !== date)).catch(() => {});
}
