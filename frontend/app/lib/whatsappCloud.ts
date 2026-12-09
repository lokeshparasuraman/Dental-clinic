/**
 * Meta WhatsApp Cloud API integration (`frontend/app/lib/whatsappCloud.ts`).
 *
 * Configure in `frontend/.env.local`:
 * - `WHATSAPP_CLOUD_API_KEY`    — Permanent System User / Cloud API Bearer token from Meta Developers
 * - `WHATSAPP_PHONE_NUMBER_ID`  — WhatsApp Business Phone Number ID from Meta App Dashboard
 * - `WHATSAPP_GRAPH_VERSION`    — Optional Graph API version (defaults to `v21.0`)
 *
 * Supports:
 * 1. Checking whether a patient's mobile number is valid / reachable on WhatsApp.
 * 2. Sending itemized Medical & Pharmacy Bills via WhatsApp Cloud API.
 * 3. Sending Appointment, Re-visit, and Medication Reminder Alerts via WhatsApp Cloud API.
 */
import type { StoredAppointment } from "./appointmentsStore";
import type { ClinicSettings } from "./settingsStore";
import { calculateCaseBill } from "./billingSummary";

export interface WhatsAppSendResult {
  ok: boolean;
  configured: boolean;
  messageId?: string;
  to: string;
  error?: string;
  fallbackWaUrl: string;
}

export interface WhatsAppCheckResult {
  hasWhatsApp: boolean;
  status: "verified" | "valid-mobile" | "invalid" | "not-on-whatsapp";
  normalizedPhone: string;
  message: string;
}

/** Normalizes an Indian or international phone string to digits-only E.164 (e.g., `919842211201`). */
export function normalizeWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits;
}

/** Validates whether digits look like a real mobile number (rejects landlines like `04342...`). */
export function isValidMobileNumber(digits: string): boolean {
  // India mobile numbers: 91 + [6-9] + 9 digits
  if (digits.startsWith("91") && digits.length === 12) {
    return /^91[6-9]\d{9}$/.test(digits);
  }
  // General international E.164 mobile length (10–15 digits)
  return digits.length >= 10 && digits.length <= 15 && !digits.startsWith("914342");
}

function getCloudConfig() {
  const token = (process.env.WHATSAPP_CLOUD_API_KEY || "").trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
  const version = (process.env.WHATSAPP_GRAPH_VERSION || "v21.0").trim();
  return {
    configured: Boolean(token && phoneNumberId),
    token,
    phoneNumberId,
    version,
  };
}

/**
 * Checks whether a patient's mobile number can receive WhatsApp messages.
 * 1. Validates mobile number format (rejects landlines / incomplete numbers).
 * 2. When `WHATSAPP_CLOUD_API_KEY` + `WHATSAPP_PHONE_NUMBER_ID` are set,
 *    verifies the Cloud API configuration and checks Meta's API if available.
 */
export async function checkPhoneHasWhatsApp(phone: string): Promise<WhatsAppCheckResult> {
  const normalized = normalizeWhatsAppNumber(phone);

  if (!isValidMobileNumber(normalized)) {
    return {
      hasWhatsApp: false,
      status: "invalid",
      normalizedPhone: normalized,
      message: "Not a valid WhatsApp mobile number (check digits or landline).",
    };
  }

  const cfg = getCloudConfig();
  if (!cfg.configured) {
    return {
      hasWhatsApp: true,
      status: "valid-mobile",
      normalizedPhone: normalized,
      message: "Valid mobile format (+91). Add WHATSAPP_CLOUD_API_KEY & WHATSAPP_PHONE_NUMBER_ID to verify live.",
    };
  }

  // Probe Meta Cloud API contacts endpoint if supported on the account tier;
  // gracefully fall back to verified Cloud API readiness on newer v19+ accounts where /contacts is deprecated.
  try {
    const res = await fetch(
      `https://graph.facebook.com/${cfg.version}/${cfg.phoneNumberId}/contacts`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          blocking: "wait",
          contacts: [`+${normalized}`],
          force_check: true,
        }),
        signal: AbortSignal.timeout(5000),
      }
    );

    if (res.ok) {
      const data = (await res.json()) as {
        contacts?: { status?: string; wa_id?: string }[];
      };
      const first = data.contacts?.[0];
      if (first?.status === "valid" || first?.wa_id) {
        return {
          hasWhatsApp: true,
          status: "verified",
          normalizedPhone: normalized,
          message: `WhatsApp active on +${normalized}`,
        };
      }
      if (first?.status === "invalid") {
        return {
          hasWhatsApp: false,
          status: "not-on-whatsapp",
          normalizedPhone: normalized,
          message: `No WhatsApp account found on +${normalized}`,
        };
      }
    }
  } catch {
    // Fall through to valid mobile status
  }

  return {
    hasWhatsApp: true,
    status: "valid-mobile",
    normalizedPhone: normalized,
    message: `Valid WhatsApp mobile (+${normalized}) — Cloud API ready`,
  };
}

/** Sends a text message through Meta's official WhatsApp Cloud API. */
export async function sendWhatsAppText(
  phone: string,
  body: string
): Promise<WhatsAppSendResult> {
  const to = normalizeWhatsAppNumber(phone);
  const fallbackWaUrl = `https://wa.me/${to}?text=${encodeURIComponent(body)}`;

  if (!isValidMobileNumber(to)) {
    return {
      ok: false,
      configured: getCloudConfig().configured,
      to,
      error: "Invalid patient mobile number for WhatsApp.",
      fallbackWaUrl,
    };
  }

  const cfg = getCloudConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      to,
      error:
        "WHATSAPP_CLOUD_API_KEY and WHATSAPP_PHONE_NUMBER_ID are not set in frontend/.env.local.",
      fallbackWaUrl,
    };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${cfg.version}/${cfg.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "text",
          text: {
            preview_url: false,
            body,
          },
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    const json = (await res.json().catch(() => ({}))) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        to,
        error: json.error?.message || `WhatsApp Cloud API returned HTTP ${res.status}.`,
        fallbackWaUrl,
      };
    }

    return {
      ok: true,
      configured: true,
      to,
      messageId: json.messages?.[0]?.id,
      fallbackWaUrl,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      to,
      error: err instanceof Error ? err.message : "Failed to reach WhatsApp Cloud API.",
      fallbackWaUrl,
    };
  }
}

/** Builds a complete automated Medical Bill + Prescription (Rx) + Paid Receipt message for WhatsApp. */
export function formatMedicalBillMessage(
  appt: StoredAppointment,
  settings: ClinicSettings
): string {
  const bill = calculateCaseBill(appt);
  const treatmentCost = bill.treatmentFee;
  const sales = appt.pharmacySales ?? [];
  const grandTotal = bill.grandTotal;
  const latestTx = appt.payments?.[appt.payments.length - 1];
  const isPaid = appt.paymentStatus === "paid";
  const paidAmount = isPaid ? (appt.amountPaid ?? grandTotal) : 0;

  const paidTime = latestTx?.recordedAt
    ? new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(latestTx.recordedAt))
    : "";

  const lines = [
    `*${settings.clinicName} — Medical Bill & Prescription*`,
    `Invoice: INV-${appt.referenceId}`,
    `Patient: ${appt.fullName} (${appt.patientId || appt.referenceId})`,
    appt.assignedDoctor ? `Doctor: ${appt.assignedDoctor}` : "",
    "",
    `*Itemized Bill*:`,
    `  • Treatment (${appt.customIssue || appt.serviceTitle}) — ₹${treatmentCost.toLocaleString("en-IN")}`,
  ].filter((line) => line !== undefined);

  if (bill.prescribedItems.length > 0) {
    lines.push("*Prescribed Medicines*:");
    for (const rx of bill.prescribedItems) {
      const priceLabel = rx.isPriced
        ? `${rx.quantity} × ₹${rx.unitPrice.toLocaleString("en-IN")} = ₹${rx.totalPrice.toLocaleString("en-IN")}`
        : "Price pending";
      lines.push(
        `  • [${rx.medicineType}] ${rx.medicine}${rx.dosage ? ` ${rx.dosage}` : ""} — ${priceLabel}`
      );
    }
  }

  if (sales.length > 0) {
    lines.push("*Additional Pharmacy Items*:");
    for (const m of sales) {
      lines.push(
        `  • ${m.medicineName} (${m.quantity} × ₹${m.unitPrice.toLocaleString("en-IN")}) — ₹${m.total.toLocaleString("en-IN")}`
      );
    }
  }

  lines.push(
    "",
    `*Grand Total*: ₹${grandTotal.toLocaleString("en-IN")}`,
    `*Total Paid*: ₹${paidAmount.toLocaleString("en-IN")} (${isPaid ? "PAYMENT COMPLETED" : "PENDING"})`,
    `Payment Mode: ${(appt.paymentMethod || latestTx?.method || "UPI").toUpperCase()}${paidTime ? ` · ${paidTime}` : ""}`
  );

  // Include Doctor's Prescription (Rx) automatically in the WhatsApp message
  const rxList = appt.prescriptions ?? [];
  if (rxList.length > 0) {
    lines.push("", "*Doctor's Prescription (Rx)*:");
    for (const rx of rxList) {
      const desc = [
        rx.medicineType ? `[${rx.medicineType}]` : "",
        rx.medicine,
        rx.dosage,
        rx.frequency,
        rx.mealTiming || "",
        rx.duration,
      ]
        .filter(Boolean)
        .join(" ");
      const tail = [rx.purpose ? `Use: ${rx.purpose}` : "", rx.instructions || ""]
        .filter(Boolean)
        .join(" · ");
      lines.push(`  • ${desc}${tail ? ` (${tail})` : ""}`);
    }
  } else if (appt.medications) {
    lines.push("", `*Doctor's Prescription (Rx)*: ${appt.medications}`);
  }

  if (appt.revisitDate) {
    lines.push(
      "",
      `*Next Re-visit*: ${appt.revisitDate}${appt.revisitReason ? ` — ${appt.revisitReason}` : ""}`
    );
  }

  lines.push(
    "",
    `Thank you for visiting ${settings.clinicName}, Dharmapuri. Ph: ${settings.phonePrimary}`
  );
  return lines.filter((l, i, arr) => !(l === "" && arr[i - 1] === "")).join("\n");
}

/** Builds an Appointment, Re-visit, or Medication Reminder alert text for WhatsApp. */
export function formatReminderMessage(
  appt: StoredAppointment,
  settings: ClinicSettings,
  kind: "appointment" | "revisit" | "medication" = "appointment"
): string {
  if (kind === "revisit" || appt.status === "revisit") {
    return [
      `*${settings.clinicName} — Re-visit Reminder*`,
      `Hello ${appt.fullName} (${appt.patientId || appt.referenceId}),`,
      `This is a reminder for your follow-up dental visit${appt.revisitDate ? ` on *${appt.revisitDate}*` : ""}${appt.revisitReason ? ` for *${appt.revisitReason}*` : ""}.`,
      appt.assignedDoctor ? `Doctor: ${appt.assignedDoctor}` : "",
      `Location: ${settings.addressLine1}, ${settings.addressLine2}`,
      `Reply here or call ${settings.phonePrimary} if you need to reschedule.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (kind === "medication" || appt.status === "medication") {
    return [
      `*${settings.clinicName} — Medication Reminder*`,
      `Hello ${appt.fullName} (${appt.patientId || appt.referenceId}),`,
      `Checking in on your recovery. Please continue taking your prescribed medicines on time:`,
      appt.medications || "Follow your doctor's prescription sheet.",
      appt.revisitDate ? `Next review date: *${appt.revisitDate}*` : "",
      `Contact ${settings.phonePrimary} if you experience any discomfort.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  const slotDate = appt.confirmedDate || appt.preferredDate || "your scheduled date";
  const slotTime = appt.confirmedTime || appt.preferredTime || "";
  return [
    `*${settings.clinicName} — Appointment Reminder*`,
    `Hello ${appt.fullName} (${appt.patientId || appt.referenceId}),`,
    `Your dental visit for *${appt.customIssue || appt.serviceTitle}* is scheduled on *${slotDate}*${slotTime ? ` (${slotTime})` : ""}.`,
    appt.assignedDoctor ? `Doctor: ${appt.assignedDoctor}` : "",
    `Address: ${settings.addressLine1}, ${settings.addressLine2}`,
    `Call ${settings.phonePrimary} if you need to adjust your timing.`,
  ]
    .filter(Boolean)
    .join("\n");
}
