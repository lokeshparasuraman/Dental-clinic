/**
 * Shared server-side storage & backend client helpers (`serverStorage.ts`).
 *
 * - Supports both `OFFLINE_SERVER_*` and `BACKEND_*` / `RENDER_BACKEND_URL` env vars
 *   for seamless Render + Vercel production deployments as well as local dev.
 * - Handles read-only serverless filesystems (e.g. Vercel `/var/task`) gracefully by
 *   falling back to `os.tmpdir()` instead of crashing with `EROFS`.
 */
import { promises as fs } from "fs";
import os from "os";
import path from "path";

const PRIMARY_DATA_DIR = path.join(process.cwd(), "data");
const FALLBACK_DATA_DIR = path.join(os.tmpdir(), "dental-clinic-data");

export function isReadOnlyFsError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | null)?.code;
  return code === "EROFS" || code === "EACCES" || code === "EPERM";
}

/** Reads a JSON file from the primary `data/` dir, falling back to `os.tmpdir()` if present. */
export async function readDataJson<T>(relativePath: string, fallback: T): Promise<T> {
  const candidates = [
    path.join(PRIMARY_DATA_DIR, relativePath),
    path.join(FALLBACK_DATA_DIR, relativePath),
  ];

  for (const filePath of candidates) {
    try {
      const raw = await fs.readFile(filePath, "utf8");
      return JSON.parse(raw) as T;
    } catch {
      // Try next candidate
    }
  }
  return fallback;
}

/**
 * Writes a JSON file to `data/` (local/Docker) or falls back to `os.tmpdir()` on
 * read-only serverless hosts (Vercel). Never throws on read-only FS when `ignoreReadOnly` is true.
 */
export async function writeDataJson(
  relativePath: string,
  data: unknown,
  options?: { ignoreReadOnly?: boolean }
): Promise<{ persistedTo: "primary" | "tmp" | "none" }> {
  const serialized = JSON.stringify(data, null, 2);
  const primaryPath = path.join(PRIMARY_DATA_DIR, relativePath);

  try {
    await fs.mkdir(path.dirname(primaryPath), { recursive: true });
    await fs.writeFile(primaryPath, serialized, "utf8");
    return { persistedTo: "primary" };
  } catch (err) {
    if (!isReadOnlyFsError(err)) {
      if (!options?.ignoreReadOnly) throw err;
    }
  }

  const tmpPath = path.join(FALLBACK_DATA_DIR, relativePath);
  try {
    await fs.mkdir(path.dirname(tmpPath), { recursive: true });
    await fs.writeFile(tmpPath, serialized, "utf8");
    return { persistedTo: "tmp" };
  } catch (err) {
    if (options?.ignoreReadOnly) {
      return { persistedTo: "none" };
    }
    throw err;
  }
}

export function getReportsDirCandidates(caseSegment: string): string[] {
  return [
    path.join(PRIMARY_DATA_DIR, "reports", caseSegment),
    path.join(FALLBACK_DATA_DIR, "reports", caseSegment),
  ];
}

export interface BackendServerConfig {
  configured: boolean;
  baseUrl: string;
  fullUrl: string;
  apiKey: string;
  timeoutMs: number;
  headers: Record<string, string>;
}

/**
 * Resolves the remote C# / SQLite backend configuration from environment variables.
 * Supports `OFFLINE_SERVER_URL` (primary) as well as `BACKEND_URL` / `RENDER_BACKEND_URL`.
 */
export function getBackendConfig(
  defaultPath: string,
  pathEnvVar?: "OFFLINE_SERVER_APPOINTMENTS_PATH" | "OFFLINE_SERVER_PATIENTS_PATH"
): BackendServerConfig {
  const rawBase =
    process.env.OFFLINE_SERVER_URL ||
    process.env.BACKEND_URL ||
    process.env.RENDER_BACKEND_URL ||
    "";
  const baseUrl = rawBase.trim().replace(/\/+$/, "");

  const rawPath = (pathEnvVar ? process.env[pathEnvVar] : undefined) || defaultPath;
  const endpointPath = rawPath.trim().replace(/^([^/])/, "/$1");

  const apiKey = (
    process.env.OFFLINE_SERVER_API_KEY ||
    process.env.BACKEND_API_KEY ||
    ""
  ).trim();

  const parsedTimeout = Number(process.env.BACKEND_REQUEST_TIMEOUT_MS || "15000");
  const timeoutMs = Number.isFinite(parsedTimeout)
    ? Math.min(60000, Math.max(3000, Math.round(parsedTimeout)))
    : 15000;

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
    baseUrl,
    fullUrl: baseUrl ? `${baseUrl}${endpointPath}` : "",
    apiKey,
    timeoutMs,
    headers,
  };
}
