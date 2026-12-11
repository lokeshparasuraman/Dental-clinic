/**
 * Apple-Grade Doctor Calendar, Date Popup Sheet & Per-Doctor Schedule (`DoctorCalendarPanel.tsx`).
 *
 * Strictly clinical & doctor-friendly — zero backend tokens, API keys, or developer forms:
 * - Full-width monthly calendar showing daily Present / Half-Day / Absent status and booked counts.
 * - Clicking any date opens a frosted Apple Liquid Glass popup sheet with booked appointments
 *   (and Present / Half-Day / Absent editor for today & upcoming dates).
 * - Per-Doctor Schedule card below showing each doctor's assigned appointments + 1-click
 *   official in-page Popup Schedule Embed when configured in backend settings.
 */
'use client';

import { FormEvent, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  RotateCcw,
  Save,
  X,
  XCircle,
} from "lucide-react";
import type { StoredAppointment } from "../../lib/appointmentsStore";
import type { DoctorProfile } from "../../lib/settingsStore";
import type {
  DoctorAvailabilityEntry,
  DoctorAvailabilityStatus,
} from "../../lib/availabilityUtils";
import { buildCalendlyUrl } from "../../lib/site";
import { openCalendlyPopup } from "../ui/CalendlyEmbed";
import { IosTabTransition } from "../ui/IosMotion";
import {
  useBodyScrollLock,
  useEscapeDismiss,
  useIsClient,
} from "../ui/ResponsivePopup";

interface DoctorCalendarPanelProps {
  appointments: StoredAppointment[];
  entries: DoctorAvailabilityEntry[];
  doctors: DoctorProfile[];
  calendlyUrl: string;
  onEntriesChange: (next: DoctorAvailabilityEntry[]) => void;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS_META: Record<
  DoctorAvailabilityStatus,
  { label: string; dot: string; badge: string; activeBtn: string }
> = {
  present: {
    label: "Present",
    dot: "bg-emerald-500",
    badge: "bg-emerald-100 text-emerald-900",
    activeBtn: "bg-emerald-600 text-white shadow-[0_4px_12px_rgba(5,150,105,0.3)]",
  },
  "half-day": {
    label: "Half-Day",
    dot: "bg-amber-500",
    badge: "bg-amber-100 text-amber-900",
    activeBtn: "bg-amber-500 text-white shadow-[0_4px_12px_rgba(245,158,11,0.3)]",
  },
  absent: {
    label: "Absent",
    dot: "bg-red-500",
    badge: "bg-red-100 text-red-900",
    activeBtn: "bg-red-600 text-white shadow-[0_4px_12px_rgba(220,38,38,0.3)]",
  },
};

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatDisplayDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(`${iso}T00:00:00`));
  } catch {
    return iso;
  }
}

const inputCls =
  "ios-input w-full rounded-xl px-3 py-2 text-xs text-ink outline-none";

export function DoctorCalendarPanel({
  appointments,
  entries,
  doctors,
  calendlyUrl,
  onEntriesChange,
}: DoctorCalendarPanelProps) {
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [modalDate, setModalDate] = useState<string | null>(null);

  const entryMap = useMemo(
    () => new Map(entries.map((e) => [e.date, e])),
    [entries]
  );

  // Day editor draft state inside the popup modal
  const [status, setStatus] = useState<DoctorAvailabilityStatus>("present");
  const [startTime, setStartTime] = useState("09:30 AM");
  const [endTime, setEndTime] = useState("07:30 PM");
  const [alertNote, setAlertNote] = useState("");
  const [savingDay, setSavingDay] = useState(false);
  const [dayNotice, setDayNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const isClient = useIsClient();
  useBodyScrollLock(Boolean(modalDate));
  useEscapeDismiss(Boolean(modalDate), () => setModalDate(null));

  // Selected doctor for per-doctor schedule view
  const [selectedDoctorId, setSelectedDoctorId] = useState(doctors[0]?.id ?? "");
  const activeDoctor =
    doctors.find((d) => d.id === selectedDoctorId) ?? doctors[0] ?? null;

  const activeDoctorScheduleUrl = useMemo(() => {
    const raw = activeDoctor?.calendlyUrl || calendlyUrl || "";
    if (!raw) return null;
    return buildCalendlyUrl({ baseUrlOverride: raw }) || raw;
  }, [activeDoctor, calendlyUrl]);

  const activeDoctorAppointments = useMemo(() => {
    if (!activeDoctor) return [];
    const targetName = activeDoctor.name.toLowerCase();
    return appointments
      .filter(
        (a) =>
          a.status !== "cancelled" &&
          (a.assignedDoctor || "").toLowerCase() === targetName
      )
      .sort((a, b) =>
        (a.confirmedDate || a.preferredDate || "").localeCompare(
          b.confirmedDate || b.preferredDate || ""
        )
      );
  }, [appointments, activeDoctor]);

  function openDatePopup(iso: string) {
    setModalDate(iso);
    setDayNotice(null);
    const saved = entryMap.get(iso);
    const st: DoctorAvailabilityStatus = saved?.status ?? "present";
    setStatus(st);
    setStartTime(saved?.startTime || "09:30 AM");
    setEndTime(saved?.endTime || (st === "half-day" ? "01:30 PM" : "07:30 PM"));
    setAlertNote(saved?.alertNote || "");
  }

  const apptsByDate = useMemo(() => {
    const map = new Map<string, StoredAppointment[]>();
    for (const appt of appointments) {
      if (appt.status === "cancelled") continue;
      const d = appt.confirmedDate || appt.preferredDate || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const list = map.get(d) ?? [];
      list.push(appt);
      map.set(d, list);
    }
    return map;
  }, [appointments]);

  const modalDayAppts = modalDate ? apptsByDate.get(modalDate) ?? [] : [];
  const modalSavedEntry = modalDate ? entryMap.get(modalDate) : undefined;
  const isModalPastDate = Boolean(modalDate && modalDate < todayIso);
  const isViewingCurrentMonth =
    viewYear === now.getFullYear() && viewMonth === now.getMonth();

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(toIsoDate(viewYear, viewMonth, d));
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(new Date(viewYear, viewMonth, 1));

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  async function handleSaveDay(e: FormEvent) {
    e.preventDefault();
    if (!modalDate || isModalPastDate) return;
    setSavingDay(true);
    setDayNotice(null);
    try {
      const res = await fetch("/api/doctor/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: modalDate,
          status,
          startTime: status === "absent" ? "" : startTime,
          endTime: status === "absent" ? "" : endTime,
          alertNote,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        entries?: DoctorAvailabilityEntry[];
      };
      if (!res.ok || !data.entries) {
        setDayNotice({ ok: false, text: data.error || "Could not save daily alert." });
        return;
      }
      onEntriesChange(data.entries);
      setDayNotice({
        ok: true,
        text:
          status === "absent"
            ? "Marked Absent — bookings blocked & Reception alerted."
            : status === "half-day"
              ? "Marked Half-Day — hours & alert synced to Reception and Patients."
              : "Marked Present — bookings open & alert synced.",
      });
    } finally {
      setSavingDay(false);
    }
  }

  async function handleResetDay() {
    if (!modalDate || isModalPastDate) return;
    setSavingDay(true);
    setDayNotice(null);
    try {
      const res = await fetch(
        `/api/doctor/availability?date=${encodeURIComponent(modalDate)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        entries?: DoctorAvailabilityEntry[];
      };
      if (res.ok && data.entries) {
        onEntriesChange(data.entries);
        setStatus("present");
        setStartTime("09:30 AM");
        setEndTime("07:30 PM");
        setAlertNote("");
        setDayNotice({
          ok: true,
          text: "Reset to default Present (09:30 AM – 07:30 PM).",
        });
      }
    } finally {
      setSavingDay(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Full-Width Apple Monthly Calendar */}
      <div className="liquid-glass rounded-3xl p-3.5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-ink">
              {monthLabel}
            </h2>
            <p className="text-xs text-ink-soft">
              Tap any date to view booked appointments or update availability.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="liquid-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (isViewingCurrentMonth) {
                  openDatePopup(todayIso);
                } else {
                  setModalDate(null);
                  setViewYear(now.getFullYear());
                  setViewMonth(now.getMonth());
                }
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                isViewingCurrentMonth
                  ? "liquid-pill text-ink hover:bg-white"
                  : "bg-accent text-white shadow-[0_3px_10px_rgba(0,113,227,0.35)]"
              }`}
            >
              {isViewingCurrentMonth ? "Today" : "Jump to Today"}
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="liquid-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="mt-5 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wider text-ink-soft sm:gap-2 sm:text-[11px]">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-1">
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <IosTabTransition tabKey={`${viewYear}-${viewMonth}`}>
          <div className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2.5">
            {calendarCells.map((iso, idx) => {
              if (!iso) {
                return <div key={`empty-${idx}`} className="h-14 sm:h-24 md:h-28" />;
              }
              const dayNum = Number(iso.slice(-2));
              const saved = entryMap.get(iso);
              const dayStatus: DoctorAvailabilityStatus = saved?.status ?? "present";
              const dayAppts = apptsByDate.get(iso) ?? [];
              const isToday = iso === todayIso;
              const isPast = iso < todayIso;
              const isOpen = iso === modalDate;

              return (
                <motion.button
                  key={iso}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 460, damping: 30 }}
                  onClick={() => openDatePopup(iso)}
                  className={`group relative flex h-14 flex-col items-center justify-between rounded-2xl px-1 py-1.5 text-center transition sm:h-24 sm:items-stretch sm:p-2.5 sm:text-left md:h-28 md:p-3 ${
                    isOpen
                      ? "bg-accent text-white shadow-[0_10px_24px_rgba(0,113,227,0.35)]"
                      : isPast
                        ? "calendar-past-tile bg-black/[0.03] text-ink-soft ring-1 ring-black/[0.07] hover:bg-black/[0.05]"
                        : dayStatus === "absent"
                          ? "bg-red-50/90 text-red-950 ring-1 ring-red-200 hover:bg-red-100/80"
                          : dayStatus === "half-day"
                            ? "bg-amber-50/90 text-amber-950 ring-1 ring-amber-200 hover:bg-amber-100/80"
                            : isToday
                              ? "bg-white text-ink ring-2 ring-accent/60 shadow-sm hover:shadow-md"
                              : "bg-white/90 text-ink ring-1 ring-black/[0.06] hover:bg-white hover:shadow-sm"
                  }`}
                >
                  <div className="flex w-full items-center justify-center sm:justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold sm:h-7 sm:w-7 sm:text-sm ${
                        isToday && !isOpen ? "bg-accent text-white" : ""
                      }`}
                    >
                      {dayNum}
                    </span>

                    {!isPast && (
                      <div className="hidden items-center gap-1 sm:flex">
                        {saved?.alertNote && (
                          <BellRing
                            className={`h-3 w-3 shrink-0 ${
                              isOpen ? "text-white" : "text-accent"
                            }`}
                          />
                        )}
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isOpen ? "bg-white" : STATUS_META[dayStatus].dot
                          }`}
                        />
                      </div>
                    )}
                  </div>

                  {!isPast && dayStatus !== "present" && (
                    <span
                      className={`absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full sm:hidden ${
                        isOpen ? "bg-white" : STATUS_META[dayStatus].dot
                      }`}
                    />
                  )}

                  <div className="flex w-full items-center justify-center sm:block sm:space-y-0.5 sm:overflow-hidden">
                    {dayAppts.length > 0 ? (
                      <>
                        <span
                          className={`inline-flex items-center justify-center whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                            isOpen
                              ? "bg-white/25 text-white"
                              : "bg-accent/12 text-accent"
                          }`}
                        >
                          <span className="sm:hidden">{dayAppts.length}</span>
                          <span className="hidden sm:inline">
                            {dayAppts.length} booked
                          </span>
                        </span>
                        <p
                          className={`hidden truncate text-[11px] sm:block ${
                            isOpen ? "text-white/90" : "text-ink-soft"
                          }`}
                        >
                          {dayAppts[0].fullName}
                        </p>
                      </>
                    ) : !isPast && dayStatus !== "present" ? (
                      <span
                        className={`hidden text-[10px] font-semibold uppercase sm:inline-block ${
                          isOpen
                            ? "text-white/90"
                            : dayStatus === "absent"
                              ? "text-red-700"
                              : "text-amber-800"
                        }`}
                      >
                        {STATUS_META[dayStatus].label}
                      </span>
                    ) : (
                      <span className="h-3.5 sm:hidden" />
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </IosTabTransition>

        {/* Legend */}
        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-black/[0.06] pt-3.5 text-[11px] text-ink-soft">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Present (Bookings Open)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Half-Day
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
            Absent (Bookings Blocked)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <BellRing className="h-3 w-3 text-accent" />
            Daily Alert Set
          </span>
        </div>
      </div>

      {/* Per-Doctor Daily Appointments & Official In-Page Popup Schedule */}
      <div className="liquid-glass rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-ink">
              Doctor Schedule Overview
            </h3>
            <p className="mt-0.5 text-xs text-ink-soft">
              View daily assigned appointments for each doctor.
            </p>
          </div>
          {activeDoctorScheduleUrl && (
            <button
              type="button"
              onClick={() => void openCalendlyPopup(activeDoctorScheduleUrl)}
              className="liquid-btn inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white"
            >
              <Calendar className="h-3.5 w-3.5" />
              Open Slot Calendar
            </button>
          )}
        </div>

        {/* Doctor Selector Pills */}
        {doctors.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
            {doctors.map((doc) => {
              const isSelected = activeDoctor?.id === doc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedDoctorId(doc.id)}
                  className={`inline-flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left text-xs transition sm:justify-start sm:py-2 ${
                    isSelected
                      ? "bg-accent text-white shadow-[0_4px_14px_rgba(0,113,227,0.35)]"
                      : "liquid-pill text-ink hover:bg-white"
                  }`}
                >
                  <div>
                    <p className="font-semibold leading-tight">{doc.name}</p>
                    <p
                      className={`text-[10px] ${
                        isSelected ? "text-white/85" : "text-ink-soft"
                      }`}
                    >
                      {doc.specialty}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Selected Doctor's Booked Appointments */}
        <div className="mt-4">
          <IosTabTransition tabKey={activeDoctor?.id || "none"}>
            <div className="rounded-2xl border border-black/[0.06] bg-white/85 p-4">
              <p className="text-xs font-semibold text-ink">
                Scheduled Appointments for {activeDoctor?.name || "Doctor"} (
                {activeDoctorAppointments.length})
              </p>
              {activeDoctorAppointments.length === 0 ? (
                <p className="mt-2 text-xs text-ink-soft">
                  No appointments assigned to {activeDoctor?.name} yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {activeDoctorAppointments.map((appt) => (
                    <li
                      key={appt.id}
                      className="flex flex-col gap-1.5 rounded-xl bg-slate-50/90 px-3.5 py-2.5 text-xs ring-1 ring-black/[0.05] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-ink px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                            {appt.patientId}
                          </span>
                          <strong className="text-ink">{appt.fullName}</strong>
                          <span className="text-ink-soft">· {appt.phone}</span>
                        </div>
                        <p className="text-[11px] text-ink-soft">
                          {appt.customIssue || appt.serviceTitle}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-medium text-ink">
                          <Calendar className="h-3 w-3 text-accent" />
                          {appt.confirmedDate || appt.preferredDate || "TBD"} ·{" "}
                          {appt.confirmedTime || appt.preferredTime || "Flexible"}
                        </span>
                        <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-semibold uppercase text-ink">
                          {appt.status}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </IosTabTransition>
        </div>
      </div>

      {/* Apple iOS Spring Popup Modal for Clicked Calendar Date */}
      {isClient &&
        createPortal(
          <AnimatePresence>
            {modalDate && (
              <motion.div
                key="calendar-day-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setModalDate(null)}
                className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 p-3 backdrop-blur-md dark:bg-black/60 sm:p-6"
                role="dialog"
                aria-modal="true"
                aria-label={`Schedule and availability for ${modalDate}`}
              >
                <motion.div
                  key="calendar-day-sheet"
                  initial={{ opacity: 0, scale: 0.94, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 14 }}
                  transition={{ type: "spring", stiffness: 400, damping: 32, mass: 0.85 }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/80 bg-white/95 shadow-[0_32px_90px_rgba(15,23,42,0.28)] backdrop-blur-2xl"
                >
              <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] bg-gradient-to-b from-white to-slate-50/70 px-5 py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-accent">
                      {modalDate}
                    </span>
                    {!isModalPastDate && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                          STATUS_META[modalSavedEntry?.status ?? "present"].badge
                        }`}
                      >
                        {STATUS_META[modalSavedEntry?.status ?? "present"].label}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-ink sm:text-lg">
                    {formatDisplayDate(modalDate)}
                  </h3>
                </div>

                <div className="flex items-center gap-1.5">
                  {modalSavedEntry && !isModalPastDate && (
                    <button
                      type="button"
                      disabled={savingDay}
                      onClick={handleResetDay}
                      title="Reset date to default Present"
                      className="inline-flex items-center gap-1 rounded-full bg-black/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-ink-soft hover:bg-black/[0.12] hover:text-ink"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setModalDate(null)}
                    aria-label="Close day popup"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.06] text-ink-soft hover:bg-black/[0.12] hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                {/* 1. Booked Appointments on This Date */}
                <div className="rounded-2xl border border-black/[0.06] bg-slate-50/80 p-4">
                  <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink">
                    <Calendar className="h-3.5 w-3.5 text-accent" />
                    Booked Appointments ({modalDayAppts.length})
                  </h4>

                  {modalDayAppts.length === 0 ? (
                    <p className="mt-2 text-xs text-ink-soft">
                      No patient appointments booked for this day.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {modalDayAppts.map((appt) => (
                        <li
                          key={appt.id}
                          className="rounded-xl bg-white px-3.5 py-2.5 text-xs shadow-2xs ring-1 ring-black/[0.05]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-ink px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                                {appt.patientId}
                              </span>
                              <strong className="text-ink">{appt.fullName}</strong>
                              <span className="text-ink-soft">· {appt.phone}</span>
                            </div>
                            <span className="inline-flex items-center gap-1 font-semibold text-ink">
                              <Clock className="h-3 w-3 text-accent" />
                              {appt.confirmedTime || appt.preferredTime || "Flexible"}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-ink-soft">
                            {appt.customIssue || appt.serviceTitle}
                            {appt.assignedDoctor ? ` · ${appt.assignedDoctor}` : ""} ·{" "}
                            <span className="font-semibold uppercase text-ink">
                              {appt.status}
                            </span>
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* 2. Update Availability & Daily Alert (Today & Upcoming Dates Only) */}
                {isModalPastDate ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setModalDate(null)}
                      className="liquid-pill rounded-full px-5 py-2 text-xs font-semibold text-ink hover:bg-white"
                    >
                      Close
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveDay} className="space-y-4">
                    <div>
                      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                        Update Doctor Availability
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          ["present", "half-day", "absent"] as DoctorAvailabilityStatus[]
                        ).map((st) => {
                          const active = status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => {
                                setStatus(st);
                                if (st === "half-day" && endTime === "07:30 PM") {
                                  setEndTime("01:30 PM");
                                } else if (st === "present" && endTime === "01:30 PM") {
                                  setEndTime("07:30 PM");
                                }
                              }}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold transition ${
                                active
                                  ? STATUS_META[st].activeBtn
                                  : "bg-black/[0.05] text-ink/80 hover:bg-black/[0.09]"
                              }`}
                            >
                              {st === "present" ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : st === "absent" ? (
                                <XCircle className="h-3.5 w-3.5" />
                              ) : (
                                <Clock className="h-3.5 w-3.5" />
                              )}
                              {STATUS_META[st].label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {status !== "absent" && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block">
                          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                            Available From
                          </span>
                          <input
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            placeholder="09:30 AM"
                            className={inputCls}
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                            Available Until
                          </span>
                          <input
                            value={endTime}
                            onChange={(e) => setEndTime(e.target.value)}
                            placeholder="07:30 PM"
                            className={inputCls}
                          />
                        </label>
                      </div>
                    )}

                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                        Daily Alert Note
                      </span>
                      <input
                        value={alertNote}
                        onChange={(e) => setAlertNote(e.target.value)}
                        placeholder={
                          status === "absent"
                            ? "e.g., Out of station for conference — back tomorrow"
                            : "e.g., Morning OPD only, surgeries after 2 PM"
                        }
                        className={inputCls}
                      />
                    </label>

                    {status === "absent" && modalDayAppts.length > 0 && (
                      <div className="flex items-start gap-2 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 ring-1 ring-amber-200">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        <span>
                          <strong>{modalDayAppts.length}</strong> patient
                          {modalDayAppts.length > 1 ? "s are" : " is"} already booked on
                          this date. Reception will see an alert to reschedule them.
                        </span>
                      </div>
                    )}

                    {dayNotice && (
                      <p
                        className={`rounded-xl px-3 py-2 text-xs font-medium ${
                          dayNotice.ok
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {dayNotice.ok ? "✓ " : "! "}
                        {dayNotice.text}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setModalDate(null)}
                        className="liquid-pill rounded-full px-4 py-2 text-xs font-semibold text-ink hover:bg-white"
                      >
                        Close
                      </button>
                      <button
                        type="submit"
                        disabled={savingDay}
                        className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingDay ? "Saving..." : "Save Day Update"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
