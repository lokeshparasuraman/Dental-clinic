/**
 * Multi-Doctor / Multi-Chair Daily Schedule & Re-visits Due Queue for `/clinic`.
 */
'use client';

import { useEffect, useMemo, useRef, useState } from "react";
import { BellRing, Calendar, CalendarClock, MessageCircle, Stethoscope } from "lucide-react";
import type { StoredAppointment } from "../../lib/appointmentsStore";
import type { ClinicSettings } from "../../lib/settingsStore";
import { notifyClinicDataChanged } from "../../lib/clinicSync";
import { IosSwitch } from "../ui/IosMotion";

interface ScheduleAndRevisitsProps {
  appointments: StoredAppointment[];
  settings: ClinicSettings;
  onSettingsChange?: (next: ClinicSettings) => void;
  mode: "schedule" | "revisits";
  buildWhatsApp: (appt: StoredAppointment) => string;
}

export function ScheduleAndRevisits({
  appointments,
  settings,
  onSettingsChange,
  mode,
  buildWhatsApp,
}: ScheduleAndRevisitsProps) {
  const todayIso = new Date().toISOString().split("T")[0];
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [alertStatus, setAlertStatus] = useState<{
    id: string;
    ok: boolean;
    text: string;
  } | null>(null);

  async function sendRevisitAlert(appt: StoredAppointment) {
    setSendingId(appt.id);
    setAlertStatus(null);
    try {
      const res = await fetch("/api/whatsapp/send-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId: appt.id, kind: "revisit" }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; to?: string };
      setAlertStatus({
        id: appt.id,
        ok: Boolean(res.ok && data.ok),
        text:
          res.ok && data.ok
            ? `WhatsApp reminder sent to +${data.to}`
            : data.error || "Could not send reminder. You can open WhatsApp directly.",
      });
    } finally {
      setSendingId(null);
    }
  }

  const dayCases = useMemo(() => {
    return appointments.filter((a) => {
      if (a.status === "cancelled") return false;
      const d = a.confirmedDate || a.preferredDate || a.revisitDate;
      return d === selectedDate;
    });
  }, [appointments, selectedDate]);

  const revisits = useMemo(() => {
    return appointments
      .filter(
        (a) =>
          (a.status === "revisit" || Boolean(a.revisitDate)) &&
          a.status !== "completed" &&
          a.status !== "cancelled"
      )
      .sort((a, b) =>
        (a.revisitDate || "9999-12-31").localeCompare(b.revisitDate || "9999-12-31")
      );
  }, [appointments]);

  const AUTO_REMINDER_STORAGE_KEY = "dental_clinic_auto_reminders_enabled";
  const [optimisticAuto, setOptimisticAuto] = useState<boolean | null>(null);
  const toggleSeqRef = useRef(0);
  const [runningAuto, setRunningAuto] = useState(false);
  const [autoResult, setAutoResult] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(AUTO_REMINDER_STORAGE_KEY);
      if (saved === "true" || saved === "false") {
        const parsed = saved === "true";
        if (parsed !== Boolean(settings.autoRemindersEnabled)) {
          setOptimisticAuto(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [settings.autoRemindersEnabled]);

  const isAutoEnabled =
    optimisticAuto !== null ? optimisticAuto : Boolean(settings.autoRemindersEnabled);

  async function handleToggleAutoReminders(enabled: boolean) {
    const previous = isAutoEnabled;
    const seq = ++toggleSeqRef.current;

    // Instant optimistic UI update so the iOS switch glides with 0ms delay on mobile
    setOptimisticAuto(enabled);
    try {
      window.localStorage.setItem(AUTO_REMINDER_STORAGE_KEY, String(enabled));
    } catch {
      // Ignore storage errors
    }
    onSettingsChange?.({ ...settings, autoRemindersEnabled: enabled });
    setAutoResult(
      enabled
        ? "Auto WhatsApp re-visit reminders turned ON."
        : "Auto WhatsApp re-visit reminders turned OFF."
    );

    try {
      const res = await fetch("/api/clinic/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoRemindersEnabled: enabled }),
      });

      if (seq !== toggleSeqRef.current) return;

      if (res.ok) {
        const data = (await res.json()) as { settings: ClinicSettings };
        setOptimisticAuto(enabled);
        onSettingsChange?.({ ...data.settings, autoRemindersEnabled: enabled });
        notifyClinicDataChanged("reception");
      } else {
        // Roll back if rejected
        setOptimisticAuto(previous);
        try {
          window.localStorage.setItem(AUTO_REMINDER_STORAGE_KEY, String(previous));
        } catch {
          // Ignore storage errors
        }
        onSettingsChange?.({ ...settings, autoRemindersEnabled: previous });
        setAutoResult("Could not save auto reminder setting. Please try again.");
      }
    } catch {
      if (seq !== toggleSeqRef.current) return;
      setOptimisticAuto(previous);
      try {
        window.localStorage.setItem(AUTO_REMINDER_STORAGE_KEY, String(previous));
      } catch {
        // Ignore storage errors
      }
      onSettingsChange?.({ ...settings, autoRemindersEnabled: previous });
      setAutoResult("Could not save auto reminder setting. Please try again.");
    }
  }

  async function handleRunDueNow() {
    setRunningAuto(true);
    setAutoResult(null);
    try {
      const res = await fetch("/api/whatsapp/run-auto-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      const data = (await res.json()) as {
        dueCount?: number;
        sentCount?: number;
        failedCount?: number;
        error?: string;
      };
      if ((data.dueCount ?? 0) === 0) {
        setAutoResult("No pending re-visits due today that haven't been reminded yet.");
      } else {
        setAutoResult(
          `Processed ${data.dueCount} due today: ${data.sentCount} sent, ${data.failedCount} failed${data.error ? ` (${data.error})` : ""}.`
        );
      }
    } finally {
      setRunningAuto(false);
    }
  }

  if (mode === "revisits") {
    return (
      <div className="space-y-4">
        {/* Auto Re-visit WhatsApp Reminder Toggle Card */}
        <div className="liquid-glass rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-ink">
                Auto Re-visit WhatsApp Alerts
              </p>
              <p className="text-xs text-ink-soft">
                When ON, automatically sends WhatsApp reminder alerts to patients whose
                re-visit date is today (once per day).
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`min-w-[28px] text-xs font-semibold transition-colors duration-150 ${
                  isAutoEnabled ? "text-emerald-700" : "text-ink-soft"
                }`}
              >
                {isAutoEnabled ? "ON" : "OFF"}
              </span>
              <IosSwitch
                checked={isAutoEnabled}
                onChange={handleToggleAutoReminders}
                ariaLabel="Toggle automatic WhatsApp re-visit reminders"
              />
              <button
                type="button"
                disabled={runningAuto}
                onClick={handleRunDueNow}
                className="liquid-pill rounded-full px-3.5 py-1.5 text-xs font-medium text-ink transition active:scale-[0.97] disabled:opacity-50"
              >
                {runningAuto ? "Checking..." : "Run Today's Due Alerts"}
              </button>
            </div>
          </div>

          {autoResult && (
            <p className="mt-3 rounded-xl bg-black/[0.04] px-3.5 py-2 text-xs font-medium text-ink">
              {autoResult}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">
            Follow-ups & Re-visits Queue ({revisits.length})
          </h2>
          <p className="text-xs text-ink-soft">Sorted by earliest due date</p>
        </div>

        {revisits.length === 0 ? (
          <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
            No pending re-visits scheduled. Mark any case as &ldquo;Re-visit Needed&rdquo; or add a
            re-visit date in Manage Case to track follow-ups here.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {revisits.map((appt) => {
              const isOverdue = Boolean(appt.revisitDate && appt.revisitDate < todayIso);
              const isToday = appt.revisitDate === todayIso;
              return (
                <div key={appt.id} className="liquid-glass rounded-3xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isOverdue
                              ? "bg-red-100 text-red-900"
                              : isToday
                                ? "bg-orange-100 text-orange-900"
                                : "bg-sky-100 text-sky-900"
                          }`}
                        >
                          <CalendarClock className="mr-1 inline h-3 w-3" />
                          {isOverdue
                            ? `Overdue (${appt.revisitDate})`
                            : isToday
                              ? "Due Today"
                              : appt.revisitDate || "Date TBD"}
                        </span>
                        <span className="font-mono text-[11px] text-ink-soft">
                          {appt.referenceId}
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-semibold text-ink">
                        {appt.fullName}
                      </h3>
                      <p className="text-xs text-ink-soft">{appt.phone}</p>
                      <p className="mt-2 text-xs font-medium text-ink">
                        {appt.revisitReason || appt.customIssue || appt.serviceTitle}
                      </p>
                      {appt.assignedDoctor && (
                        <p className="mt-1 text-[11px] text-ink-soft">
                          Doctor: {appt.assignedDoctor}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <button
                        type="button"
                        disabled={sendingId === appt.id}
                        onClick={() => sendRevisitAlert(appt)}
                        className="liquid-btn inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        {sendingId === appt.id ? "Sending..." : "Send Alert"}
                      </button>
                      <a
                        href={buildWhatsApp(appt)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="liquid-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-ink"
                      >
                        <MessageCircle className="h-3 w-3 text-[#16a34a]" />
                        Open WhatsApp
                      </a>
                    </div>
                  </div>
                  {alertStatus && alertStatus.id === appt.id && (
                    <p
                      className={`mt-3 rounded-xl px-3 py-1.5 text-[11px] font-medium ${
                        alertStatus.ok
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-amber-50 text-amber-900"
                      }`}
                    >
                      {alertStatus.ok ? "✓ " : "! "}
                      {alertStatus.text}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Multi-Doctor & Chair Schedule View
  const doctorNames = [
    ...settings.doctors.map((d) => d.name),
    "Unassigned",
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Calendar className="h-4 w-4 text-accent" />
          <label className="text-xs font-semibold text-ink">Schedule Date:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-medium text-ink outline-none focus:border-accent"
          />
        </div>
        <p className="text-xs text-ink-soft">
          {dayCases.length} appointment{dayCases.length === 1 ? "" : "s"} on {selectedDate}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {doctorNames.map((docName) => {
          const items = dayCases.filter((a) =>
            docName === "Unassigned"
              ? !a.assignedDoctor
              : a.assignedDoctor?.toLowerCase() === docName.toLowerCase()
          );
          if (docName === "Unassigned" && items.length === 0) return null;

          return (
            <div key={docName} className="liquid-glass rounded-3xl p-5">
              <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
                <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <Stethoscope className="h-4 w-4 text-accent" />
                  {docName}
                </p>
                <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-ink-soft">
                  {items.length}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="mt-4 text-xs text-ink-soft">No visits booked for this date.</p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {items.map((a) => (
                    <li
                      key={a.id}
                      className="rounded-2xl bg-white/80 p-3 text-xs ring-1 ring-black/[0.05]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          {a.confirmedTime || a.preferredTime || "Flexible"}
                        </span>
                        <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-soft">
                          {a.assignedChair || a.status}
                        </span>
                      </div>
                      <p className="mt-1 font-medium text-ink">{a.fullName}</p>
                      <p className="text-[11px] text-ink-soft">
                        {a.customIssue || a.serviceTitle}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
