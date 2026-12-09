/**
 * Separate, zero-dependency session & salted `scrypt` password hashing module
 * for the two independent portals:
 * - Clinic Portal (`/clinic`) -> cookie `clinic_portal_session`
 * - Doctor Portal (`/doctor`) -> cookie `doctor_portal_session`
 *
 * Security model:
 * - Passwords are NEVER stored in plaintext on disk. They are hashed with
 *   Node's built-in `crypto.scryptSync` (64-byte derived key + 16-byte random salt)
 *   and stored in `data/auth.json` as `scrypt$<saltHex>$<hashHex>`.
 * - Session cookies are signed with HMAC-SHA256 using the stored password hash
 *   as key material—so changing a password immediately invalidates old cookies.
 */
import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { cookies } from "next/headers";

export type PortalScope = "clinic" | "doctor";

export const CLINIC_COOKIE = "clinic_portal_session";
export const DOCTOR_COOKIE = "doctor_portal_session";

const DATA_DIR = path.join(process.cwd(), "data");
const AUTH_FILE = path.join(DATA_DIR, "auth.json");

interface AuthStoreData {
  clinicHash: string;
  doctorHash: string;
  updatedAt: string;
}

/** Hashes a plaintext password using `scrypt` with a fresh 16-byte random salt. */
export function hashPassword(plaintext: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plaintext.trim(), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/** Verifies a candidate password against a stored `scrypt$<salt>$<hash>` string in constant time. */
export function verifyHashedPassword(plaintext: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(plaintext.trim(), salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/** Constant-time string comparison for session tokens. */
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Reads `data/auth.json`, or initializes it on first run with salted `scrypt` hashes. */
async function readOrInitAuthStore(): Promise<AuthStoreData> {
  try {
    const raw = await fs.readFile(AUTH_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
    if (parsed.clinicHash && parsed.doctorHash) {
      return {
        clinicHash: parsed.clinicHash,
        doctorHash: parsed.doctorHash,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // File does not exist yet — initialize below
  }

  const defaultClinicPlain = (
    process.env.CLINIC_PORTAL_PASSWORD ||
    process.env.CLINIC_ADMIN_PASSWORD ||
    "dharmapuri2026"
  ).trim();
  const defaultDoctorPlain = (
    process.env.DOCTOR_PORTAL_PASSWORD ||
    process.env.CLINIC_DOCTOR_PASSWORD ||
    "doctor2026"
  ).trim();

  const initial: AuthStoreData = {
    clinicHash:
      process.env.CLINIC_PORTAL_PASSWORD_HASH?.trim() ||
      hashPassword(defaultClinicPlain),
    doctorHash:
      process.env.DOCTOR_PORTAL_PASSWORD_HASH?.trim() ||
      hashPassword(defaultDoctorPlain),
    updatedAt: new Date().toISOString(),
  };

  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(AUTH_FILE, JSON.stringify(initial, null, 2), "utf8");
  } catch {
    // Read-only filesystem fallback (uses in-memory initialized hashes)
  }

  return initial;
}

async function getStoredHash(scope: PortalScope): Promise<string> {
  const store = await readOrInitAuthStore();
  return scope === "doctor" ? store.doctorHash : store.clinicHash;
}

function signToken(scope: PortalScope, keyMaterial: string): string {
  return crypto
    .createHmac("sha256", keyMaterial)
    .update(`dental-portal:${scope}:scrypt-v4`)
    .digest("hex");
}

export function getCookieName(scope: PortalScope): string {
  return scope === "doctor" ? DOCTOR_COOKIE : CLINIC_COOKIE;
}

export async function verifyPortalPassword(
  scope: PortalScope,
  input: string
): Promise<boolean> {
  const storedHash = await getStoredHash(scope);
  return verifyHashedPassword(input, storedHash);
}

export async function createPortalSessionToken(scope: PortalScope): Promise<string> {
  const storedHash = await getStoredHash(scope);
  return signToken(scope, storedHash);
}

/**
 * Verifies the current password and replaces the stored hash with a newly salted
 * `scrypt` hash for the given portal (`clinic` or `doctor`).
 */
export async function changePortalPassword(
  scope: PortalScope,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string; newToken?: string }> {
  if (newPassword.trim().length < 6) {
    return { ok: false, error: "New password must be at least 6 characters." };
  }

  const store = await readOrInitAuthStore();
  const existingHash = scope === "doctor" ? store.doctorHash : store.clinicHash;
  if (!verifyHashedPassword(currentPassword, existingHash)) {
    return { ok: false, error: "Current password is incorrect." };
  }

  const nextHash = hashPassword(newPassword);
  const updated: AuthStoreData = {
    ...store,
    ...(scope === "doctor" ? { doctorHash: nextHash } : { clinicHash: nextHash }),
    updatedAt: new Date().toISOString(),
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(AUTH_FILE, JSON.stringify(updated, null, 2), "utf8");

  return { ok: true, newToken: signToken(scope, nextHash) };
}

/** Verifies the Clinic Portal session cookie (`clinic_portal_session`). */
export async function isClinicPortalAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(CLINIC_COOKIE)?.value;
  if (!token) return false;
  const hash = await getStoredHash("clinic");
  return safeEqual(token, signToken("clinic", hash));
}

/** Verifies the Doctor Portal session cookie (`doctor_portal_session`). */
export async function isDoctorPortalAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(DOCTOR_COOKIE)?.value;
  if (!token) return false;
  const hash = await getStoredHash("doctor");
  return safeEqual(token, signToken("doctor", hash));
}

/** True when either Clinic Portal or Doctor Portal is signed in. */
export async function isClinicAuthenticated(): Promise<boolean> {
  const [clinic, doctor] = await Promise.all([
    isClinicPortalAuthenticated(),
    isDoctorPortalAuthenticated(),
  ]);
  return clinic || doctor;
}
