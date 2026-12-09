/**
 * Separate, zero-dependency session & salted `scrypt` password hashing module
 * for the three independent hospital portals:
 * - Reception Portal (`/reception`) -> cookie `reception_portal_session` (default: `dharmapuri2026`)
 * - Doctor Portal    (`/doctor`)    -> cookie `doctor_portal_session`    (default: `doctor2026`)
 * - Pharmacy Portal  (`/pharmacy`)  -> cookie `pharmacy_portal_session`  (default: `pharmacy2026`)
 *
 * Security model:
 * - Passwords are NEVER stored in plaintext on disk. They are hashed with
 *   Node's built-in `crypto.scryptSync` (64-byte derived key + 16-byte random salt)
 *   and stored in `data/auth.json` as `scrypt$<saltHex>$<hashHex>`.
 * - Each portal uses its own HttpOnly HMAC-SHA256 cookie so all three portals
 *   can stay open side-by-side in the same browser without interfering.
 */
import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { cookies } from "next/headers";

export type PortalScope = "reception" | "doctor" | "pharmacy";

export const RECEPTION_COOKIE = "reception_portal_session";
export const DOCTOR_COOKIE = "doctor_portal_session";
export const PHARMACY_COOKIE = "pharmacy_portal_session";

const DATA_DIR = path.join(process.cwd(), "data");
const AUTH_FILE = path.join(DATA_DIR, "auth.json");

interface AuthStoreData {
  receptionHash: string;
  doctorHash: string;
  pharmacyHash: string;
  updatedAt: string;
}

/** Hashes a plaintext password using `scrypt` with a fresh 16-byte random salt. */
export function hashPassword(plaintext: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plaintext.trim(), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/** Constant-time verification against a stored `scrypt$<salt>$<hash>` string. */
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

/** Reads `data/auth.json`, upgrading legacy `clinicHash` or initializing all 3 hashes on first run. */
async function readOrInitAuthStore(): Promise<AuthStoreData> {
  const defaultReceptionPlain = (
    process.env.RECEPTION_PORTAL_PASSWORD ||
    process.env.CLINIC_PORTAL_PASSWORD ||
    process.env.CLINIC_ADMIN_PASSWORD ||
    "dharmapuri2026"
  ).trim();
  const defaultDoctorPlain = (
    process.env.DOCTOR_PORTAL_PASSWORD ||
    process.env.CLINIC_DOCTOR_PASSWORD ||
    "doctor2026"
  ).trim();
  const defaultPharmacyPlain = (
    process.env.PHARMACY_PORTAL_PASSWORD ||
    "pharmacy2026"
  ).trim();

  try {
    const raw = await fs.readFile(AUTH_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<AuthStoreData> & { clinicHash?: string };
    const receptionHash = parsed.receptionHash || parsed.clinicHash;
    const doctorHash = parsed.doctorHash;
    const pharmacyHash = parsed.pharmacyHash;

    if (receptionHash && doctorHash && pharmacyHash) {
      return {
        receptionHash,
        doctorHash,
        pharmacyHash,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }

    // Migrate partial/legacy auth.json cleanly without losing existing hashes
    const migrated: AuthStoreData = {
      receptionHash:
        receptionHash ||
        process.env.RECEPTION_PORTAL_PASSWORD_HASH?.trim() ||
        hashPassword(defaultReceptionPlain),
      doctorHash:
        doctorHash ||
        process.env.DOCTOR_PORTAL_PASSWORD_HASH?.trim() ||
        hashPassword(defaultDoctorPlain),
      pharmacyHash:
        pharmacyHash ||
        process.env.PHARMACY_PORTAL_PASSWORD_HASH?.trim() ||
        hashPassword(defaultPharmacyPlain),
      updatedAt: new Date().toISOString(),
    };
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(AUTH_FILE, JSON.stringify(migrated, null, 2), "utf8");
    return migrated;
  } catch {
    // Initialize fresh store
  }

  const initial: AuthStoreData = {
    receptionHash:
      process.env.RECEPTION_PORTAL_PASSWORD_HASH?.trim() ||
      hashPassword(defaultReceptionPlain),
    doctorHash:
      process.env.DOCTOR_PORTAL_PASSWORD_HASH?.trim() ||
      hashPassword(defaultDoctorPlain),
    pharmacyHash:
      process.env.PHARMACY_PORTAL_PASSWORD_HASH?.trim() ||
      hashPassword(defaultPharmacyPlain),
    updatedAt: new Date().toISOString(),
  };

  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(AUTH_FILE, JSON.stringify(initial, null, 2), "utf8");
  } catch {
    // Read-only filesystem fallback
  }

  return initial;
}

async function getStoredHash(scope: PortalScope): Promise<string> {
  const store = await readOrInitAuthStore();
  if (scope === "doctor") return store.doctorHash;
  if (scope === "pharmacy") return store.pharmacyHash;
  return store.receptionHash;
}

function signToken(scope: PortalScope, keyMaterial: string): string {
  return crypto
    .createHmac("sha256", keyMaterial)
    .update(`dental-portal:${scope}:scrypt-v5`)
    .digest("hex");
}

export function getCookieName(scope: PortalScope): string {
  if (scope === "doctor") return DOCTOR_COOKIE;
  if (scope === "pharmacy") return PHARMACY_COOKIE;
  return RECEPTION_COOKIE;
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

export async function changePortalPassword(
  scope: PortalScope,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string; newToken?: string }> {
  if (newPassword.trim().length < 6) {
    return { ok: false, error: "New password must be at least 6 characters." };
  }

  const store = await readOrInitAuthStore();
  const existingHash =
    scope === "doctor"
      ? store.doctorHash
      : scope === "pharmacy"
        ? store.pharmacyHash
        : store.receptionHash;

  if (!verifyHashedPassword(currentPassword, existingHash)) {
    return { ok: false, error: "Current password is incorrect." };
  }

  const nextHash = hashPassword(newPassword);
  const updated: AuthStoreData = {
    ...store,
    ...(scope === "doctor"
      ? { doctorHash: nextHash }
      : scope === "pharmacy"
        ? { pharmacyHash: nextHash }
        : { receptionHash: nextHash }),
    updatedAt: new Date().toISOString(),
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(AUTH_FILE, JSON.stringify(updated, null, 2), "utf8");

  return { ok: true, newToken: signToken(scope, nextHash) };
}

/** Verifies Reception Portal session (`reception_portal_session`). */
export async function isReceptionPortalAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(RECEPTION_COOKIE)?.value;
  if (!token) return false;
  const hash = await getStoredHash("reception");
  return safeEqual(token, signToken("reception", hash));
}

/** Backwards-compatible alias for Reception Portal check. */
export const isClinicPortalAuthenticated = isReceptionPortalAuthenticated;

/** Verifies Doctor Portal session (`doctor_portal_session`). */
export async function isDoctorPortalAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(DOCTOR_COOKIE)?.value;
  if (!token) return false;
  const hash = await getStoredHash("doctor");
  return safeEqual(token, signToken("doctor", hash));
}

/** Verifies Pharmacy & Billing Portal session (`pharmacy_portal_session`). */
export async function isPharmacyPortalAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(PHARMACY_COOKIE)?.value;
  if (!token) return false;
  const hash = await getStoredHash("pharmacy");
  return safeEqual(token, signToken("pharmacy", hash));
}

/** True when any of Reception, Doctor, or Pharmacy portals is signed in. */
export async function isClinicAuthenticated(): Promise<boolean> {
  const [reception, doctor, pharmacy] = await Promise.all([
    isReceptionPortalAuthenticated(),
    isDoctorPortalAuthenticated(),
    isPharmacyPortalAuthenticated(),
  ]);
  return reception || doctor || pharmacy;
}
