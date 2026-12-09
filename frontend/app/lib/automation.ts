/**
 * Outbound webhook dispatcher for future CRM, calendar, or workflow automations
 * (n8n, Make, Zapier, GoHighLevel, etc.).
 *
 * Configure `AUTOMATION_WEBHOOK_URL` (and optional `AUTOMATION_WEBHOOK_SECRET`)
 * in `.env.local`. When unset, events are logged locally so the app works out of the box.
 */
export type AutomationEventType = "appointment.requested";

export interface AppointmentPayload {
  referenceId: string;
  fullName: string;
  phone: string;
  email?: string;
  serviceId: string;
  serviceTitle: string;
  customIssue?: string;
  category: string;
  basePrice: number;
  currency: "INR";
  preferredDate?: string;
  preferredTime?: "morning" | "afternoon" | "evening" | "flexible";
  patientType: "new" | "returning";
  notes?: string;
}

export interface AutomationEnvelope<T = unknown> {
  event: AutomationEventType;
  timestamp: string;
  source: "dental-clinic-web";
  data: T;
}

export interface DispatchResult {
  delivered: boolean;
  mode: "webhook" | "local-ready";
  statusCode?: number;
}

export async function dispatchAutomationEvent<T>(
  event: AutomationEventType,
  data: T
): Promise<DispatchResult> {
  const envelope: AutomationEnvelope<T> = {
    event,
    timestamp: new Date().toISOString(),
    source: "dental-clinic-web",
    data,
  };

  const webhookUrl = process.env.AUTOMATION_WEBHOOK_URL?.trim();

  if (!webhookUrl) {
    console.info(`[automation:local-ready] ${event}`, JSON.stringify(envelope));
    return { delivered: false, mode: "local-ready" };
  }

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    const secret = process.env.AUTOMATION_WEBHOOK_SECRET?.trim();
    if (secret) {
      headers["X-Webhook-Secret"] = secret;
    }

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(envelope),
      signal: AbortSignal.timeout(8000),
    });

    return {
      delivered: response.ok,
      mode: "webhook",
      statusCode: response.status,
    };
  } catch (error) {
    console.error(`[automation:webhook-error] ${event}`, error);
    return { delivered: false, mode: "webhook" };
  }
}

/** Generates a short human-readable booking reference (e.g. `DC-7K4M9P`). */
export function createReferenceId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `DC-${code}`;
}
