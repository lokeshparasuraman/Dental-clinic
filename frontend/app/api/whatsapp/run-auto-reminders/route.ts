/**
 * POST /api/whatsapp/run-auto-reminders
 *
 * Scans active cases whose `revisitDate` is due today (and not yet reminded today)
 * and automatically sends WhatsApp Cloud API re-visit reminders when
 * `settings.autoRemindersEnabled` is ON (or when manually triggered with `force: true`).
 */
import { NextResponse } from "next/server";
import { isReceptionPortalAuthenticated } from "@/app/lib/clinicAuth";
import { listAppointments, updateAppointment } from "@/app/lib/appointmentsStore";
import { readClinicSettings, writeClinicSettings } from "@/app/lib/settingsStore";
import {
  formatReminderMessage,
  sendWhatsAppText,
} from "@/app/lib/whatsappCloud";

export async function POST(request: Request) {
  if (!(await isReceptionPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Reception Portal sign-in required." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as { force?: boolean };
  const settings = await readClinicSettings();

  if (!settings.autoRemindersEnabled && !body.force) {
    return NextResponse.json({
      ok: true,
      enabled: false,
      dueCount: 0,
      sentCount: 0,
      failedCount: 0,
      message: "Auto-reminders are currently turned OFF.",
    });
  }

  const todayIso = new Date().toISOString().split("T")[0];
  const { appointments } = await listAppointments();

  const dueToday = appointments.filter(
    (a) =>
      a.revisitDate === todayIso &&
      a.status !== "completed" &&
      a.status !== "cancelled" &&
      a.lastReminderSentDate !== todayIso
  );

  let sentCount = 0;
  let failedCount = 0;
  let lastError: string | undefined;

  for (const appt of dueToday) {
    const text = formatReminderMessage(appt, settings, "revisit");
    const res = await sendWhatsAppText(appt.phone, text);
    if (res.ok) {
      sentCount += 1;
      await updateAppointment(appt.id, {
        lastReminderSentDate: todayIso,
        historySummary: `Auto re-visit WhatsApp alert sent to +${res.to}`,
      });
    } else {
      failedCount += 1;
      lastError = res.error;
    }
  }

  await writeClinicSettings({ lastAutoReminderRun: new Date().toISOString() });

  return NextResponse.json({
    ok: true,
    enabled: settings.autoRemindersEnabled,
    today: todayIso,
    dueCount: dueToday.length,
    sentCount,
    failedCount,
    error: lastError,
  });
}
