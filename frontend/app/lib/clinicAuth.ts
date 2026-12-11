/**
 * Separate, zero-dependency session & salted `scrypt` password hashing module
 * for the three independent hospital portals:
 * - Reception Portal (`/reception`) -> cookie `reception_portal_session` (default: `dharmapuri2026`)
 * - Doctor Portal    (`/doctor`)    -> cookie `doctor_portal_session`    (default: `doctor2026`)
 * - Pharmacy Portal  (`/pharmacy`)  -> cookie `pharmacy_portal_session`  (default: `pharmacy2026`)
 *
 * Deployment & Serverless Safety (Vercel + Render):
 * - When `*_PORTAL_PASSWORD` / `*_PORTAL_PASSWORD_HASH` env vars are set (or when running on
 *   a read-only serverless filesystem like Vercel), hashes and HMAC session tokens are derived
 *   deterministically using `PORTAL_AUTH_SECRET` (or `AUTH_SECRET` / `OFFLINE_SERVER_API_KEY`)
 *   so every serverless function instance verifies cookies identically without logging out.
 * - On writable local/Docker hosts without env overrides, rotated passwords are persisted in
 *   `data/auth.json` as `scrypt$<saltHex>$<hashHex>`.
 */
import crypto from "crypto";
import { cookies } from "next/headers";
import { readDataJson, writeDataJson } from "./serverStorage";

export type PortalScope = "reception" | "doctor" | "pharmacy";

export const RECEPTION_COOKIE = "reception_portal_session";
export const DOCTOR_COOKIE = "doctor_portal_session";
export const PHARMACY_COOKIE = "pharmacy_portal_session";

const AUTH_FILE_NAME = "auth.json";

interface AuthStoreData {
  receptionHash: string;
  doctorHash: string;
  pharmacyHash: string;
  updatedAt: string;
}

function getAuthSecret(): string {
  return (
    process.env.PORTAL_AUTH_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.OFFLINE_SERVER_API_KEY ||
    process.env.BACKEND_API_KEY ||
    "dental-clinic-dharmapuri-portal-key-v1"
  ).trim();
}

function getDeterministicSalt(scope: PortalScope): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(`dental-portal-salt:${scope}:v1`)
    .digest("hex")
    .slice(0, 32);
}

/** Hashes a plaintext password using `scrypt` with a fresh 16-byte random salt. */
export function hashPassword(plaintext: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plaintext.trim(), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/**
 * Deterministic `scrypt` hash for stateless serverless deployments (Vercel),
 * ensuring every lambda instance produces the exact same hash & session token.
 */
function hashPasswordDeterministic(scope: PortalScope, plaintext: string): string {
  const salt = getDeterministicSalt(scope);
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

function getEnvHashOverride(scope: PortalScope): string | null {
  if (scope === "doctor") {
    const hash = process.env.DOCTOR_PORTAL_PASSWORD_HASH?.trim();
    if (hash) return hash;
    const plain = (
      process.env.DOCTOR_PORTAL_PASSWORD ||
      process.env.CLINIC_DOCTOR_PASSWORD ||
      ""
    ).trim();
    return plain ? hashPasswordDeterministic("doctor", plain) : null;
  }

  if (scope === "pharmacy") {
    const hash = process.env.PHARMACY_PORTAL_PASSWORD_HASH?.trim();
    if (hash) return hash;
    const plain = (process.env.PHARMACY_PORTAL_PASSWORD || "").trim();
    return plain ? hashPasswordDeterministic("pharmacy", plain) : null;
  }

  const hash = process.env.RECEPTION_PORTAL_PASSWORD_HASH?.trim();
  if (hash) return hash;
  const plain = (
    process.env.RECEPTION_PORTAL_PASSWORD ||
    process.env.CLINIC_PORTAL_PASSWORD ||
    process.env.CLINIC_ADMIN_PASSWORD ||
    ""
  ).trim();
  return plain ? hashPasswordDeterministic("reception", plain) : null;
}

function getDefaultPlainPassword(scope: PortalScope): string {
  if (scope === "doctor") return "doctor2026";
  if (scope === "pharmacy") return "pharmacy2026";
  return "dharmapuri2026";
}

/** Reads `data/auth.json` when available, or returns deterministic hashes safe for serverless hosts. */
async function readOrInitAuthStore(): Promise<AuthStoreData> {
  const fallbackReception =
    getEnvHashOverride("reception") ||
    hashPasswordDeterministic("reception", getDefaultPlainPassword("reception"));
  const fallbackDoctor =
    getEnvHashOverride("doctor") ||
    hashPasswordDeterministic("doctor", getDefaultPlainPassword("doctor"));
  const fallbackPharmacy =
    getEnvHashOverride("pharmacy") ||
    hashPasswordDeterministic("pharmacy", getDefaultPlainPassword("pharmacy"));

  const parsed = await readDataJson<
    Partial<AuthStoreData> & { clinicHash?: string }
  >(AUTH_FILE_NAME, {});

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

  const initial: AuthStoreData = {
    receptionHash: receptionHash || fallbackReception,
    doctorHash: doctorHash || fallbackDoctor,
    pharmacyHash: pharmacyHash || fallbackPharmacy,
    updatedAt: new Date().toISOString(),
  };

  await writeDataJson(AUTH_FILE_NAME, initial, { ignoreReadOnly: true });
  return initial;
}

async function getStoredHash(scope: PortalScope): Promise<string> {
  // Explicit environment variables always take precedence so Vercel/Render config works immediately
  const envOverride = getEnvHashOverride(scope);
  if (envOverride) return envOverride;

  const store = await readOrInitAuthStore();
  if (scope === "doctor") return store.doctorHash;
  if (scope === "pharmacy") return store.pharmacyHash;
  return store.receptionHash;
}

function signToken(scope: PortalScope, keyMaterial: string): string {
  return crypto
    .createHmac("sha256", `${keyMaterial}:${getAuthSecret()}`)
    .update(`dental-portal:${scope}:scrypt-v6`)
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

  if (getEnvHashOverride(scope)) {
    return {
      ok: false,
      error:
        "Portal password is managed by environment variables. Update it in your Vercel Environment Variables.",
    };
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

  const writeResult = await writeDataJson(AUTH_FILE_NAME, updated, {
    ignoreReadOnly: true,
  });

  if (writeResult.persistedTo !== "primary") {
    return {
      ok: false,
      error:
        "Deployment filesystem is read-only. Set RECEPTION_PORTAL_PASSWORD, DOCTOR_PORTAL_PASSWORD, and PHARMACY_PORTAL_PASSWORD in Vercel Environment Variables.",
    };
  }

  return { ok: true, newToken: signToken(scope, nextHash) };
}

async function isScopeCookieValid(scope: PortalScope): Promise<boolean> {
  const store = await cookies();
  const token = store.get(getCookieName(scope))?.value;
  if (!token) return false;
  const hash = await getStoredHash(scope);
  return safeEqual(token, signToken(scope, hash));
}

/** Verifies Reception Portal session (`reception_portal_session`). */
export async function isReceptionPortalAuthenticated(): Promise<boolean> {
  return isScopeCookieValid("reception");
}

/** Backwards-compatible alias for Reception Portal check. */
export const isClinicPortalAuthenticated = isReceptionPortalAuthenticated;

/** Verifies Doctor Portal session (`doctor_portal_session`). */
export async function isDoctorPortalAuthenticated(): Promise<boolean> {
  return isScopeCookieValid("doctor");
}

/** Verifies Pharmacy & Billing Portal session (`pharmacy_portal_session`). */
export async function isPharmacyPortalAuthenticated(): Promise<boolean> {
  return isScopeCookieValid("pharmacy");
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
