/**
 * Multi-Doctor / Multi-Chair Daily Schedule & Re-visits Due Queue for `/clinic`.
 */
'use client';

import { useMemo, useState } from "react";
import { Calendar, CalendarClock, MessageCircle, Stethoscope } from "lucide-react";
import type { StoredAppointment } from "../../lib/appointmentsStore";
import type { ClinicSettings } from "../../lib/settingsStore";

interface ScheduleAndRevisitsProps {
  appointments: StoredAppointment[];
  settings: ClinicSettings;
  mode: "schedule" | "revisits";
  buildWhatsApp: (appt: StoredAppointment) => string;
}

export function ScheduleAndRevisits({
  appointments,
  settings,
  mode,
  buildWhatsApp,
}: ScheduleAndRevisitsProps) {
  const todayIso = new Date().toISOString().split("T")[0];
  const [selectedDate, setSelectedDate] = useState(todayIso);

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

  if (mode === "revisits") {
    return (
      <div className="space-y-4">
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

                    <a
                      href={buildWhatsApp(appt)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="liquid-btn inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-white"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Send Reminder
                    </a>
                  </div>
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
