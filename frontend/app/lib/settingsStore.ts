/**
 * Persistent white-label clinic settings store (`data/settings.json`).
 * Lets dental hospital admins customize clinic branding, doctors roster,
 * chairs/rooms, DCI registration, GSTIN, and treatment fees from `/clinic`
 * without editing source code.
 */
import { promises as fs } from "fs";
import path from "path";
import { CLINIC } from "./site";
import { DENTAL_SERVICES } from "./services";

export interface DoctorProfile {
  id: string;
  name: string;
  specialty: string;
  registrationNo: string;
  /** Individual scheduling link for this doctor's own dashboard */
  calendlyUrl?: string;
  /** Server-side Personal Access Token (never exposed to browser responses) */
  calendlyToken?: string;
  calendlyUserUri?: string;
  calendlyEventTypeUri?: string;
  calendlyEventTypeName?: string;
  /** Public boolean derived on server indicating whether API token is connected */
  calendlyConnected?: boolean;
  /** Per-doctor Google Apps Script auto-sync URL (optional fallback) */
  calendarSyncWebhookUrl?: string;
}

/** Strips sensitive server-only tokens before returning doctor profiles to the browser. */
export function sanitizeDoctorsForClient(doctors: DoctorProfile[]): DoctorProfile[] {
  return doctors.map((d) => {
    const { calendlyToken, ...rest } = d;
    return {
      ...rest,
      calendlyConnected: Boolean(calendlyToken && d.calendlyEventTypeUri),
    };
  });
}

export interface ClinicSettings {
  clinicName: string;
  tagline: string;
  phonePrimary: string;
  phoneSecondary: string;
  email: string;
  whatsappNumber: string;
  addressLine1: string;
  addressLine2: string;
  gstin: string;
  upiId: string;
  autoRemindersEnabled: boolean;
  lastAutoReminderRun?: string;
  calendlyUrl?: string;
  doctors: DoctorProfile[];
  chairs: string[];
  servicePriceOverrides: Record<string, number>;
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

export function getDefaultSettings(): ClinicSettings {
  const defaultPrices: Record<string, number> = {};
  for (const s of DENTAL_SERVICES) {
    defaultPrices[s.id] = s.basePrice;
  }

  return {
    clinicName: CLINIC.name,
    tagline: CLINIC.tagline,
    phonePrimary: CLINIC.phonePrimary,
    phoneSecondary: CLINIC.phoneSecondary,
    email: CLINIC.email,
    whatsappNumber: (process.env.NEXT_PUBLIC_CLINIC_WHATSAPP || "919842260450").replace(/\D/g, ""),
    addressLine1: CLINIC.addressLine1,
    addressLine2: CLINIC.addressLine2,
    gstin: "",
    upiId: "",
    autoRemindersEnabled: false,
    doctors: [
      {
        id: "dr-1",
        name: "Dr. Kavitha Sundaram",
        specialty: "Chief Dental Surgeon & Endodontist",
        registrationNo: "TN-DCI-14820",
      },
      {
        id: "dr-2",
        name: "Dr. Senthil Murugan",
        specialty: "Implantologist & Prosthodontist",
        registrationNo: "TN-DCI-16204",
      },
      {
        id: "dr-3",
        name: "Dr. Divya Karthikeyan",
        specialty: "Orthodontist & Pediatric Dentist",
        registrationNo: "TN-DCI-19355",
      },
    ],
    chairs: ["Chair 1 (Main)", "Chair 2 (Endo/Ortho)", "Chair 3 (Implant Suite)"],
    servicePriceOverrides: defaultPrices,
    updatedAt: new Date().toISOString(),
  };
}

export async function readClinicSettings(): Promise<ClinicSettings> {
  const defaults = getDefaultSettings();
  try {
    const raw = await fs.readFile(SETTINGS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<ClinicSettings>;
    return {
      ...defaults,
      ...parsed,
      doctors:
        Array.isArray(parsed.doctors) && parsed.doctors.length > 0
          ? parsed.doctors
          : defaults.doctors,
      chairs:
        Array.isArray(parsed.chairs) && parsed.chairs.length > 0
          ? parsed.chairs
          : defaults.chairs,
      servicePriceOverrides: {
        ...defaults.servicePriceOverrides,
        ...(parsed.servicePriceOverrides ?? {}),
      },
    };
  } catch {
    return defaults;
  }
}

export async function writeClinicSettings(
  patch: Partial<ClinicSettings>
): Promise<ClinicSettings> {
  const current = await readClinicSettings();
  const next: ClinicSettings = {
    ...current,
    ...patch,
    doctors: patch.doctors ?? current.doctors,
    chairs: patch.chairs ?? current.chairs,
    servicePriceOverrides: {
      ...current.servicePriceOverrides,
      ...(patch.servicePriceOverrides ?? {}),
    },
    updatedAt: new Date().toISOString(),
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf8");
  return next;
}
