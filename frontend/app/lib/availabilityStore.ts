/**
 * Server-Only Persistent Doctor Availability & Daily Calendar Alerts Store (`availabilityStore.ts`).
 *
 * Syncs with SQLite backend (`backend/clinic.db` -> `doctor_availability` table)
 * when `OFFLINE_SERVER_URL` is configured, with automatic JSON fallback
 * (`data/doctor-availability.json`).
 */
import { promises as fs } from "fs";
import path from "path";
import type { DoctorAvailabilityEntry } from "./availabilityUtils";

export {
  getNextAvailableDates,
  resolveDateAvailability,
  type DoctorAvailabilityEntry,
  type DoctorAvailabilityStatus,
  type EffectiveDateAvailability,
  type RecommendedDateOption,
} from "./availabilityUtils";

const DATA_DIR = path.join(process.cwd(), "data");
const AVAILABILITY_FILE = path.join(DATA_DIR, "doctor-availability.json");

function getOfflineAvailabilityConfig() {
  const baseUrl = (process.env.OFFLINE_SERVER_URL || "").trim().replace(/\/+$/, "");
  const apiKey = (process.env.OFFLINE_SERVER_API_KEY || "").trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
    headers["X-API-Key"] = apiKey;
  }
  return {
    configured: Boolean(baseUrl),
    baseUrl: baseUrl ? `${baseUrl}/api/availability` : "",
    headers,
  };
}

async function readLocalAvailability(): Promise<DoctorAvailabilityEntry[]> {
  try {
    const raw = await fs.readFile(AVAILABILITY_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DoctorAvailabilityEntry[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalAvailability(entries: DoctorAvailabilityEntry[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(AVAILABILITY_FILE, JSON.stringify(entries, null, 2), "utf8");
}

export async function listAvailabilityEntries(): Promise<DoctorAvailabilityEntry[]> {
  const cfg = getOfflineAvailabilityConfig();
  if (cfg.configured) {
    try {
      const res = await fetch(cfg.baseUrl, {
        method: "GET",
        headers: cfg.headers,
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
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
        signal: AbortSignal.timeout(4000),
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
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // Ignore
    }
  }

  const local = await readLocalAvailability();
  await writeLocalAvailability(local.filter((e) => e.date !== date)).catch(() => {});
}
