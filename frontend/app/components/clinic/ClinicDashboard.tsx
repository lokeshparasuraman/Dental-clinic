/**
 * Dental Hospital & Clinic Management Portal (`/clinic`).
 *
 * Modules:
 * - Role-based sign-in (`admin`, `doctor`, `reception`)
 * - Cases Queue with 8 clinical statuses, interactive 32-tooth FDI dental chart,
 *   medical alerts, doctor/chair assignment, billing, case timeline, and Print Rx / Bill
 * - Re-visits Due follow-up queue with one-click WhatsApp reminders
 * - Multi-Doctor & Chair Daily Schedule
 * - Patient Directory with grouped visit history & balances
 * - Daily Revenue & Analytics Dashboard + CSV/Excel export
 * - Admin White-Label Settings (branding, GSTIN, UPI, doctors roster, chairs, fees)
 */
'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Eye,
  Globe,
  History,
  Lock,
  LogOut,
  MessageCircle,
  Phone,
  Pill,
  Plus,
  Search,
  Settings,
  Stethoscope,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "../BrandLogo";
import {
  CUSTOM_SERVICE_ID,
  DENTAL_SERVICES,
  formatBasePrice,
  SERVICE_CATEGORIES,
} from "../../lib/services";
import type {
  AppointmentStatus,
  StoredAppointment,
  ToothCondition,
} from "../../lib/appointmentsStore";
import type { ClinicSettings } from "../../lib/settingsStore";
import type { PatientRecord } from "../../lib/patientsStore";
import {
  resolveDateAvailability,
  type DoctorAvailabilityEntry,
} from "../../lib/availabilityUtils";
import { notifyClinicDataChanged, useClinicLiveSync } from "../../lib/clinicSync";
import { DentalChart } from "./DentalChart";
import { PatientsDirectory } from "./PatientsDirectory";
import { ScheduleAndRevisits } from "./ScheduleAndRevisits";
import { ClinicSettingsPanel } from "./ClinicSettingsPanel";
import {
  DoctorRecordViewerModal,
  type DoctorRecordViewTab,
} from "./DoctorRecordViewerModal";
import { sortCases, type CaseSortOrder } from "../../lib/sortCases";
import { buildCalendlyUrl } from "../../lib/site";
import { IosSelect, type IosSelectGroup } from "../ui/IosSelect";
import { IosSegmentedControl } from "../ui/IosSegmentedControl";
import { ThemeToggle } from "../ui/ThemeToggle";
import {
  IosCollapse,
  IosExpandChevron,
  IosFilterPills,
  IosRefreshButton,
  IosTabTransition,
} from "../ui/IosMotion";

type FilterStatus = "all" | "online" | AppointmentStatus;
type PortalTab = "cases" | "revisits" | "schedule" | "patients" | "settings";

const MEDICAL_ALERT_OPTIONS = [
  "Diabetes",
  "High BP",
  "Drug Allergy",
  "Blood Thinners",
  "Asthma",
  "Heart Condition",
  "Pregnancy",
] as const;

const STATUS_OPTIONS: {
  id: AppointmentStatus;
  label: string;
  badgeClass: string;
  dotClass: string;
}[] = [
  { id: "pending", label: "Pending", badgeClass: "bg-amber-100/90 text-amber-900 ring-amber-500/25", dotClass: "bg-amber-500" },
  { id: "confirmed", label: "Confirmed", badgeClass: "bg-emerald-100/90 text-emerald-900 ring-emerald-500/25", dotClass: "bg-emerald-500" },
  { id: "visited", label: "Visited", badgeClass: "bg-blue-100/90 text-blue-900 ring-blue-500/25", dotClass: "bg-blue-500" },
  { id: "medication", label: "On Medication", badgeClass: "bg-purple-100/90 text-purple-900 ring-purple-500/25", dotClass: "bg-purple-500" },
  { id: "revisit", label: "Re-visit Needed", badgeClass: "bg-orange-100/90 text-orange-900 ring-orange-500/25", dotClass: "bg-orange-500" },
  { id: "rescheduled", label: "Rescheduled", badgeClass: "bg-sky-100/90 text-sky-900 ring-sky-500/25", dotClass: "bg-sky-500" },
  { id: "completed", label: "Completed", badgeClass: "bg-zinc-200/80 text-zinc-800 ring-zinc-500/20", dotClass: "bg-zinc-500" },
  { id: "cancelled", label: "Cancelled", badgeClass: "bg-red-100/90 text-red-800 ring-red-500/20", dotClass: "bg-red-500" },
];

const SORT_OPTIONS = [
  { value: "schedule-asc", label: "Date & Time (Earliest)" },
  { value: "schedule-desc", label: "Date & Time (Latest)" },
  { value: "created-desc", label: "Newest Booked" },
  { value: "patient-id", label: "Patient ID (PT-0001 →)" },
];

const WALKIN_SERVICE_GROUPS: IosSelectGroup[] = [
  ...SERVICE_CATEGORIES.map((cat) => ({
    label: cat.label,
    options: DENTAL_SERVICES.filter((s) => s.category === cat.id).map((s) => ({
      value: s.id,
      label: s.title,
    })),
  })),
  {
    label: "Other",
    options: [{ value: CUSTOM_SERVICE_ID, label: "Other dental issue (custom)" }],
  },
];

const STATUS_MAP = Object.fromEntries(
  STATUS_OPTIONS.map((s) => [s.id, s])
) as Record<AppointmentStatus, (typeof STATUS_OPTIONS)[number]>;

interface CaseEditorDraft {
  status: AppointmentStatus;
  confirmedDate: string;
  confirmedTime: string;
  assignedDoctor: string;
  assignedChair: string;
  diagnosis: string;
  medications: string;
  revisitDate: string;
  revisitReason: string;
  medicalAlerts: string[];
  dentalChart: Record<string, ToothCondition>;
  clinicNotes: string;
}

function buildPatientWhatsAppHref(appt: StoredAppointment, clinicName = "Dental Clinic, Dharmapuri"): string {
  const digits = appt.phone.replace(/\D/g, "");
  const fullNumber = digits.length === 10 ? `91${digits}` : digits;

  let text = "";
  if (appt.status === "revisit") {
    text = `Hello ${appt.fullName}, this is ${clinicName}. Reminder for your follow-up re-visit (${appt.referenceId})${appt.revisitDate ? ` on ${appt.revisitDate}` : ""}${appt.revisitReason ? ` for ${appt.revisitReason}` : ""}. Please reply to confirm your timing.`;
  } else if (appt.status === "medication") {
    text = `Hello ${appt.fullName}, checking in from ${clinicName} (${appt.referenceId}). Hope you are feeling better while on your prescribed medication${appt.revisitDate ? `. Your next review is on ${appt.revisitDate}` : ""}. Message us if you notice any discomfort.`;
  } else if (appt.status === "completed") {
    text = `Hello ${appt.fullName}, thank you for visiting ${clinicName} (${appt.referenceId}). Reach out anytime if you have questions about post-treatment care.`;
  } else {
    const datePart = appt.confirmedDate || appt.preferredDate || "your preferred date";
    const timePart = appt.confirmedTime || appt.preferredTime || "";
    const statusWord =
      appt.status === "rescheduled"
        ? "rescheduled"
        : appt.status === "cancelled"
          ? "cancelled"
          : "confirmed";
    text = `Hello ${appt.fullName}, your appointment (${appt.referenceId}) at ${clinicName} for ${appt.serviceTitle} is ${statusWord} for ${datePart}${timePart ? ` (${timePart})` : ""}. Please reply if you need any changes.`;
  }

  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(text)}`;
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

const fieldInputClass =
  "ios-input w-full rounded-xl px-3 py-2 text-xs text-ink outline-none";

export function ClinicDashboard() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<PortalTab>("cases");
  const [appointments, setAppointments] = useState<StoredAppointment[]>([]);
  const [registeredPatients, setRegisteredPatients] = useState<PatientRecord[]>([]);
  const [availabilityEntries, setAvailabilityEntries] = useState<
    DoctorAvailabilityEntry[]
  >([]);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [filter, setFilter] = useState<FilterStatus>("all");
  const [sortOrder, setSortOrder] = useState<CaseSortOrder>("schedule-asc");
  const [query, setQuery] = useState("");

  // Walk-in / phone case form + live WhatsApp availability check
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [walkInSaving, setWalkInSaving] = useState(false);
  const [walkInError, setWalkInError] = useState<string | null>(null);
  const [waChecking, setWaChecking] = useState(false);
  const [waCheckResult, setWaCheckResult] = useState<{
    hasWhatsApp: boolean;
    message: string;
  } | null>(null);
  const [reminderNotice, setReminderNotice] = useState<{
    caseId: string;
    ok: boolean;
    text: string;
    fallbackUrl?: string;
  } | null>(null);
  const todayIsoDate = new Date().toISOString().split("T")[0];
  const [walkIn, setWalkIn] = useState({
    fullName: "",
    phone: "",
    serviceId: DENTAL_SERVICES[0].id,
    customIssue: "",
    assignedDoctor: "",
    preferredDate: todayIsoDate,
    patientType: "new" as "new" | "returning",
    patientId: "",
    notes: "",
  });

  const todayAvailability = useMemo(
    () => resolveDateAvailability(todayIsoDate, availabilityEntries),
    [todayIsoDate, availabilityEntries]
  );

  const walkInDateAvailability = useMemo(
    () =>
      resolveDateAvailability(
        walkIn.preferredDate || todayIsoDate,
        availabilityEntries
      ),
    [walkIn.preferredDate, todayIsoDate, availabilityEntries]
  );

  async function checkWalkInWhatsApp(phoneVal: string) {
    if (phoneVal.replace(/\D/g, "").length < 6) {
      setWaCheckResult(null);
      return;
    }
    setWaChecking(true);
    try {
      const res = await fetch("/api/whatsapp/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phoneVal }),
      });
      if (res.ok) {
        const data = (await res.json()) as { hasWhatsApp: boolean; message: string };
        setWaCheckResult(data);
      }
    } finally {
      setWaChecking(false);
    }
  }

  async function sendCloudReminder(appt: StoredAppointment) {
    setBusyId(appt.id);
    setReminderNotice(null);
    try {
      const kind =
        appt.status === "revisit"
          ? "revisit"
          : appt.status === "medication"
            ? "medication"
            : "appointment";
      const res = await fetch("/api/whatsapp/send-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId: appt.id, kind }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        to?: string;
        fallbackWaUrl?: string;
      };
      if (res.ok && data.ok) {
        setReminderNotice({
          caseId: appt.id,
          ok: true,
          text: `WhatsApp ${kind} alert delivered to +${data.to}`,
        });
      } else {
        setReminderNotice({
          caseId: appt.id,
          ok: false,
          text: data.error || "WhatsApp Cloud API send failed.",
          fallbackUrl: data.fallbackWaUrl,
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  // Compact list expand/collapse state (show only important summary until clicked)
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);

  // Case editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CaseEditorDraft | null>(null);

  // View-only Bill & Prescription modal state (Receptionist views for info desk — no Print)
  const [viewingRecord, setViewingRecord] = useState<{
    appointmentId: string;
    tab: DoctorRecordViewTab;
  } | null>(null);

  const loadPortalData = useCallback(async (silent = false): Promise<boolean> => {
    if (silent) {
      setRefreshing(true);
      setReminderNotice(null);
    } else {
      setLoading(true);
    }

    try {
      const bust = `t=${Date.now()}`;
      const [apptRes, settingsRes, patRes, availRes] = await Promise.all([
        fetch(`/api/appointments?${bust}`, { cache: "no-store" }),
        fetch(`/api/clinic/settings?${bust}`, { cache: "no-store" }),
        fetch(`/api/doctor/patients?${bust}`, { cache: "no-store" }),
        fetch(`/api/doctor/availability?${bust}`, { cache: "no-store" }),
      ]);

      if (apptRes.status === 401) {
        setAuthenticated(false);
        return false;
      }

      let ok = false;
      if (apptRes.ok) {
        const data = (await apptRes.json()) as {
          appointments: StoredAppointment[];
        };
        setAppointments(data.appointments ?? []);
        ok = true;
      }

      if (settingsRes.ok) {
        const sData = (await settingsRes.json()) as { settings: ClinicSettings };
        setSettings(sData.settings);
      }

      if (patRes.ok) {
        const pData = (await patRes.json()) as { patients: PatientRecord[] };
        setRegisteredPatients(pData.patients ?? []);
      }

      if (availRes.ok) {
        const aData = (await availRes.json()) as {
          entries?: DoctorAvailabilityEntry[];
        };
        setAvailabilityEntries(aData.entries ?? []);
      }
      return ok;
    } catch {
      return false;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/clinic/auth?scope=reception", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { authenticated?: boolean }) => {
        const isAuthed = Boolean(d.authenticated);
        setAuthenticated(isAuthed);
        setAuthChecked(true);
        if (isAuthed) loadPortalData(false);
      })
      .catch(() => setAuthChecked(true));
  }, [loadPortalData]);

  // Auto-sync when Doctor or Pharmacy updates anything in another tab
  useClinicLiveSync(authenticated, () => {
    void loadPortalData(true);
  });

  useEffect(() => {
    if (!authenticated || !settings?.autoRemindersEnabled) return;
    // When Auto-Reminders are ON, trigger a check on load & every 30 minutes
    const runAuto = () => {
      fetch("/api/whatsapp/run-auto-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: false }),
      }).catch(() => {});
    };
    runAuto();
    const timer = setInterval(runAuto, 30 * 60 * 1000);
    return () => clearInterval(timer);
  }, [authenticated, settings?.autoRemindersEnabled]);

  useEffect(() => {
    if (!authenticated) return;
    const timer = setInterval(() => {
      loadPortalData(true);
    }, 15000);
    return () => clearInterval(timer);
  }, [authenticated, loadPortalData]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/clinic/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "reception", password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAuthError(data.error || "Sign in failed.");
        return;
      }
      setPassword("");
      setAuthenticated(true);
      setActiveTab("cases");
      await loadPortalData(false);
    } catch {
      setAuthError("Could not reach server.");
    } finally {
      setSigningIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/clinic/auth?scope=reception", { method: "DELETE" });
    setAuthenticated(false);
    setAppointments([]);
  }

  async function handleCreateWalkIn(e: FormEvent) {
    e.preventDefault();
    if (walkInDateAvailability.status === "absent") {
      setWalkInError(
        `Doctor is absent on ${walkIn.preferredDate || todayIsoDate}. Please choose an available date below.`
      );
      return;
    }

    setWalkInSaving(true);
    setWalkInError(null);
    try {
      const targetDate = walkIn.preferredDate || todayIsoDate;
      const waTag = waCheckResult
        ? waCheckResult.hasWhatsApp
          ? "[WhatsApp: Yes]"
          : "[WhatsApp: No]"
        : "";
      const combinedNotes = [waTag, walkIn.notes || "Walk-in / phone desk registration"]
        .filter(Boolean)
        .join(" ");

      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: walkIn.fullName,
          phone: walkIn.phone,
          serviceId: walkIn.serviceId,
          customIssue: walkIn.serviceId === CUSTOM_SERVICE_ID ? walkIn.customIssue : undefined,
          assignedDoctor: walkIn.assignedDoctor || undefined,
          preferredDate: targetDate,
          preferredTime: "flexible",
          patientType: walkIn.patientType,
          patientId:
            walkIn.patientType === "returning" ? walkIn.patientId.trim() || undefined : undefined,
          bookingSource: "walk-in",
          notes: combinedNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWalkInError(data.error || "Could not create case.");
        return;
      }
      setWalkIn({
        fullName: "",
        phone: "",
        serviceId: DENTAL_SERVICES[0].id,
        customIssue: "",
        assignedDoctor: "",
        preferredDate: todayIsoDate,
        patientType: "new",
        patientId: "",
        notes: "",
      });
      setWaCheckResult(null);
      setShowWalkIn(false);
      notifyClinicDataChanged("reception");
      await loadPortalData(true);
    } catch {
      setWalkInError("Network error while saving case.");
    } finally {
      setWalkInSaving(false);
    }
  }

  async function patchAppointment(
    id: string,
    patch: Record<string, unknown>,
    closeEditor = false
  ) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/appointments/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { appointment: StoredAppointment };
      setAppointments((prev) =>
        prev.map((item) => (item.id === id ? data.appointment : item))
      );
      notifyClinicDataChanged("reception");
      if (closeEditor && editingId === id) {
        setEditingId(null);
        setDraft(null);
      }
    } finally {
      setBusyId(null);
    }
  }

  function openCaseEditor(appt: StoredAppointment, overrideStatus?: AppointmentStatus) {
    setEditingId(appt.id);
    setDraft({
      status: overrideStatus ?? appt.status,
      confirmedDate: appt.confirmedDate || appt.preferredDate || "",
      confirmedTime: appt.confirmedTime || appt.preferredTime || "",
      assignedDoctor: appt.assignedDoctor || settings?.doctors[0]?.name || "",
      assignedChair: appt.assignedChair || settings?.chairs[0] || "",
      diagnosis: appt.diagnosis || "",
      medications: appt.medications || "",
      revisitDate: appt.revisitDate || "",
      revisitReason: appt.revisitReason || "",
      medicalAlerts: [...(appt.medicalAlerts ?? [])],
      dentalChart: { ...(appt.dentalChart ?? {}) },
      clinicNotes: appt.clinicNotes || "",
    });
  }

  const counts = useMemo(() => {
    const map: Record<FilterStatus, number> = {
      all: appointments.length,
      online: 0,
      pending: 0,
      confirmed: 0,
      visited: 0,
      medication: 0,
      revisit: 0,
      rescheduled: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const a of appointments) {
      if (a.bookingSource === "online") {
        map.online += 1;
      }
      map[a.status] = (map[a.status] || 0) + 1;
    }
    return map;
  }, [appointments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = appointments.filter((a) => {
      if (filter === "online" && a.bookingSource !== "online") return false;
      if (filter !== "all" && filter !== "online" && a.status !== filter) return false;
      if (!q) return true;
      return (
        (a.patientId || "").toLowerCase().includes(q) ||
        a.fullName.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        a.referenceId.toLowerCase().includes(q) ||
        a.serviceTitle.toLowerCase().includes(q) ||
        (a.diagnosis || "").toLowerCase().includes(q) ||
        (a.medications || "").toLowerCase().includes(q) ||
        (a.assignedDoctor || "").toLowerCase().includes(q) ||
        (a.notes || "").toLowerCase().includes(q) ||
        (a.clinicNotes || "").toLowerCase().includes(q)
      );
    });
    return sortCases(list, sortOrder);
  }, [appointments, filter, query, sortOrder]);

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center px-5">
        <p className="text-sm text-ink-soft">Loading clinic portal...</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
        <div className="liquid-glass w-full max-w-md rounded-4xl p-7 sm:p-9">
          <div className="flex items-center justify-between">
            <BrandLogo />
            <span className="rounded-full bg-black/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
              Reception
            </span>
          </div>

          <h1 className="mt-7 text-2xl font-semibold text-ink">
            Reception Sign In
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
            Enter your passcode to manage appointments, walk-ins, schedules, and patient check-ins.
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                Passcode
              </span>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter passcode"
                  className="w-full rounded-2xl border border-black/10 bg-white/80 py-3 pr-4 pl-10 text-sm text-ink outline-none focus:border-accent focus:bg-white focus:ring-4 focus:ring-accent/12"
                />
              </div>
            </label>

            {authError && (
              <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={signingIn}
              className="liquid-btn flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-medium text-white transition active:scale-[0.99] disabled:opacity-60"
            >
              {signingIn ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navTabs: { id: PortalTab; label: string; icon: typeof ClipboardEdit }[] = [
    { id: "cases", label: `Cases (${appointments.length})`, icon: ClipboardEdit },
    { id: "revisits", label: `Re-visits (${counts.revisit})`, icon: CalendarClock },
    { id: "schedule", label: "Doctor Schedule", icon: Calendar },
    { id: "patients", label: "Patients", icon: Users },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const clinicDisplayName = settings?.clinicName || "Dental Clinic, Dharmapuri";

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-30">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 border-b border-black/[0.06] bg-white/85 backdrop-blur-xl"
        />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <BrandLogo />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-pressed={showWalkIn}
              onClick={() => {
                setActiveTab("cases");
                setShowWalkIn((v) => !v);
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-white transition sm:px-3.5 ${
                showWalkIn
                  ? "bg-ink shadow-md ring-2 ring-ink/20"
                  : "liquid-btn"
              }`}
            >
              {showWalkIn ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showWalkIn ? "Close" : "Walk-in"}</span>
            </button>

            <ThemeToggle />

            <IosRefreshButton
              refreshing={refreshing}
              onRefresh={() => loadPortalData(true)}
            />

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-ink-soft hover:bg-black/[0.05] hover:text-ink sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        {/* Module Navigation (Menu Card on Mobile, Segmented Control on Tablet/PC/TV) */}
        <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-5 lg:px-6">
          <IosSegmentedControl
            layoutId="clinic-portal-tabs"
            value={activeTab}
            onChange={setActiveTab}
            items={navTabs.map(({ id, label, icon: Icon }) => ({
              id,
              label,
              icon: <Icon className="h-3.5 w-3.5" />,
            }))}
          />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-6 lg:px-6">
        {/* Live Doctor Present / Absent Alert Banner for Reception Desk */}
        <div
          className={`mb-5 flex flex-col gap-2 rounded-2xl px-4 py-3 text-xs ring-1 sm:flex-row sm:items-center sm:justify-between ${
            todayAvailability.status === "absent"
              ? "bg-red-50 text-red-900 ring-red-200"
              : todayAvailability.status === "half-day"
                ? "bg-amber-50 text-amber-950 ring-amber-200"
                : "bg-emerald-50/90 text-emerald-950 ring-emerald-200"
          }`}
        >
          <div className="flex items-start gap-2">
            {todayAvailability.status === "absent" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            ) : todayAvailability.status === "half-day" ? (
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <div>
              <p className="font-semibold">
                {todayAvailability.status === "absent"
                  ? "Doctor Absent Today — Do Not Book Today's Walk-ins"
                  : todayAvailability.status === "half-day"
                    ? `Doctor Half-Day Today (${todayAvailability.startTime} – ${todayAvailability.endTime})`
                    : `Doctor Present Today (${todayAvailability.startTime} – ${todayAvailability.endTime})`}
              </p>
              {todayAvailability.alertNote && (
                <p className="mt-0.5 opacity-90">
                  Doctor&apos;s Alert: {todayAvailability.alertNote}
                </p>
              )}
              {todayAvailability.status === "absent" &&
                todayAvailability.recommendedDates.length > 0 && (
                  <p className="mt-1 font-medium">
                    Next available dates:{" "}
                    {todayAvailability.recommendedDates
                      .slice(0, 3)
                      .map((r) => r.label)
                      .join(" · ")}
                  </p>
                )}
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 self-start rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider sm:self-center ${
              todayAvailability.status === "absent"
                ? "bg-red-600 text-white"
                : todayAvailability.status === "half-day"
                  ? "bg-amber-500 text-white"
                  : "bg-emerald-600 text-white"
            }`}
          >
            {todayAvailability.status === "absent"
              ? "Doctor Absent"
              : todayAvailability.status === "half-day"
                ? "Half-Day"
                : "Doctor Present"}
          </span>
        </div>

        <IosTabTransition tabKey={activeTab}>
        {activeTab === "patients" && (
          <PatientsDirectory
            appointments={appointments}
            registeredPatients={registeredPatients}
          />
        )}

        {activeTab === "revisits" && settings && (
          <ScheduleAndRevisits
            appointments={appointments}
            settings={settings}
            onSettingsChange={setSettings}
            mode="revisits"
            buildWhatsApp={(a) => buildPatientWhatsAppHref(a, clinicDisplayName)}
          />
        )}

        {activeTab === "schedule" && settings && (
          <ScheduleAndRevisits
            appointments={appointments}
            settings={settings}
            mode="schedule"
            buildWhatsApp={(a) => buildPatientWhatsAppHref(a, clinicDisplayName)}
          />
        )}

        {activeTab === "settings" && settings && (
          <ClinicSettingsPanel settings={settings} onSaved={setSettings} />
        )}

        {activeTab === "cases" && (
          <>
            {/* Walk-in / Phone Desk Quick Registration */}
            <IosCollapse open={showWalkIn}>
              <form
                onSubmit={handleCreateWalkIn}
                className="liquid-glass mb-6 rounded-3xl p-5 sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-ink">
                    Register Walk-in / Phone Patient Case
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowWalkIn(false)}
                    className="text-xs text-ink-soft hover:text-ink"
                  >
                    Cancel
                  </button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                      Patient Name *
                    </span>
                    <input
                      required
                      value={walkIn.fullName}
                      onChange={(e) => setWalkIn((p) => ({ ...p, fullName: e.target.value }))}
                      placeholder="e.g., Senthil Kumar"
                      className={fieldInputClass}
                    />
                  </label>

                  <div className="block">
                    <span className="mb-1 flex items-center justify-between text-[11px] font-medium text-ink-soft">
                      <span>Phone Number *</span>
                      <button
                        type="button"
                        disabled={waChecking || walkIn.phone.replace(/\D/g, "").length < 6}
                        onClick={() => checkWalkInWhatsApp(walkIn.phone)}
                        className="font-semibold text-accent hover:underline disabled:opacity-40"
                      >
                        {waChecking ? "Checking..." : "Check WhatsApp"}
                      </button>
                    </span>
                    <input
                      required
                      type="tel"
                      value={walkIn.phone}
                      onChange={(e) => {
                        setWalkIn((p) => ({ ...p, phone: e.target.value }));
                        setWaCheckResult(null);
                      }}
                      onBlur={(e) => checkWalkInWhatsApp(e.target.value)}
                      placeholder="+91 98422 00000"
                      className={fieldInputClass}
                    />
                    {waCheckResult && (
                      <p
                        className={`mt-1 text-[11px] font-medium ${
                          waCheckResult.hasWhatsApp ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {waCheckResult.hasWhatsApp ? "✓ " : "✕ "}
                        {waCheckResult.message}
                      </p>
                    )}
                  </div>

                  <div className="block">
                    <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                      Treatment / Issue
                    </span>
                    <IosSelect
                      value={walkIn.serviceId}
                      onChange={(v) => setWalkIn((p) => ({ ...p, serviceId: v }))}
                      groups={WALKIN_SERVICE_GROUPS}
                    />
                  </div>

                  <div className="block">
                    <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                      Patient Type
                    </span>
                    <IosSelect
                      value={walkIn.patientType}
                      onChange={(v) =>
                        setWalkIn((p) => ({
                          ...p,
                          patientType: v as "new" | "returning",
                          patientId: v === "new" ? "" : p.patientId,
                        }))
                      }
                      options={[
                        { value: "new", label: "New patient" },
                        { value: "returning", label: "Returning patient" },
                      ]}
                    />
                  </div>

                  {walkIn.patientType === "returning" && (
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                        Existing Patient ID
                      </span>
                      <input
                        value={walkIn.patientId}
                        onChange={(e) =>
                          setWalkIn((p) => ({ ...p, patientId: e.target.value.toUpperCase() }))
                        }
                        placeholder="e.g., PT-0001"
                        className={`${fieldInputClass} font-mono uppercase`}
                      />
                    </label>
                  )}

                  {walkIn.serviceId === CUSTOM_SERVICE_ID && (
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                        Describe Problem *
                      </span>
                      <input
                        required
                        value={walkIn.customIssue}
                        onChange={(e) => setWalkIn((p) => ({ ...p, customIssue: e.target.value }))}
                        placeholder="e.g., Severe molar pain since yesterday, cheek swelling"
                        className={fieldInputClass}
                      />
                    </label>
                  )}

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                      Appointment Date *
                    </span>
                    <input
                      type="date"
                      required
                      min={todayIsoDate}
                      value={walkIn.preferredDate}
                      onChange={(e) =>
                        setWalkIn((p) => ({ ...p, preferredDate: e.target.value }))
                      }
                      className={fieldInputClass}
                    />
                  </label>

                  <div className="block">
                    <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                      Assign Doctor for Problem
                    </span>
                    <IosSelect
                      value={walkIn.assignedDoctor}
                      onChange={(v) =>
                        setWalkIn((p) => ({ ...p, assignedDoctor: v }))
                      }
                      options={[
                        { value: "", label: "Select Doctor..." },
                        ...(settings?.doctors ?? []).map((doc) => ({
                          value: doc.name,
                          label: doc.name,
                          sublabel: doc.specialty,
                        })),
                      ]}
                    />
                  </div>

                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                      Initial Notes
                    </span>
                    <input
                      value={walkIn.notes}
                      onChange={(e) => setWalkIn((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="Walk-in at reception, allergies, BP/diabetes..."
                      className={fieldInputClass}
                    />
                  </label>
                </div>

                {/* Live Doctor Availability Check for Chosen Walk-in Date */}
                {walkInDateAvailability.status === "absent" ? (
                  <div className="mt-3 rounded-2xl bg-red-50 p-3.5 text-xs text-red-900 ring-1 ring-red-200">
                    <p className="font-semibold">
                      Doctor is Absent on {walkIn.preferredDate || todayIsoDate}
                      {walkInDateAvailability.alertNote
                        ? ` — ${walkInDateAvailability.alertNote}`
                        : ""}
                    </p>
                    {walkInDateAvailability.recommendedDates.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium">
                          Pick an available date:
                        </span>
                        {walkInDateAvailability.recommendedDates.map((rec) => (
                          <button
                            key={rec.date}
                            type="button"
                            onClick={() =>
                              setWalkIn((p) => ({ ...p, preferredDate: rec.date }))
                            }
                            className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-ink ring-1 ring-red-200 transition hover:bg-accent hover:text-white"
                          >
                            {rec.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-[11px] font-medium text-emerald-800">
                    ✓ Doctor {walkInDateAvailability.status === "half-day" ? "Half-Day" : "Present"} on{" "}
                    {walkIn.preferredDate || todayIsoDate} ({walkInDateAvailability.startTime} –{" "}
                    {walkInDateAvailability.endTime})
                    {walkInDateAvailability.alertNote
                      ? ` · Note: ${walkInDateAvailability.alertNote}`
                      : ""}
                  </p>
                )}

                {walkInError && (
                  <p className="mt-3 text-xs font-medium text-red-700">{walkInError}</p>
                )}

                <div className="mt-4">
                  <button
                    type="submit"
                    disabled={walkInSaving || walkInDateAvailability.status === "absent"}
                    className="liquid-btn rounded-full px-5 py-2 text-xs font-medium text-white transition active:scale-[0.97] disabled:opacity-50"
                  >
                    {walkInSaving ? "Saving..." : "Create Case"}
                  </button>
                </div>
              </form>
            </IosCollapse>

            {/* Summary Stats — Symmetrical 2x3 (Mobile), 3x2 (Tablet), 6x1 (PC/TV) */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="liquid-glass rounded-3xl p-4 sm:p-5">
                <p className="text-xs font-medium text-ink-soft">Online</p>
                <p className="mt-1 text-2xl font-semibold text-sky-700 sm:text-3xl">{counts.online}</p>
              </div>
              <div className="liquid-glass rounded-3xl p-4 sm:p-5">
                <p className="text-xs font-medium text-ink-soft">Pending</p>
                <p className="mt-1 text-2xl font-semibold text-amber-700 sm:text-3xl">{counts.pending}</p>
              </div>
              <div className="liquid-glass rounded-3xl p-4 sm:p-5">
                <p className="text-xs font-medium text-ink-soft">Visited</p>
                <p className="mt-1 text-2xl font-semibold text-blue-700 sm:text-3xl">{counts.visited}</p>
              </div>
              <div className="liquid-glass rounded-3xl p-4 sm:p-5">
                <p className="text-xs font-medium text-ink-soft">On Medication</p>
                <p className="mt-1 text-2xl font-semibold text-purple-700 sm:text-3xl">{counts.medication}</p>
              </div>
              <div className="liquid-glass rounded-3xl p-4 sm:p-5">
                <p className="text-xs font-medium text-ink-soft">Re-visits Due</p>
                <p className="mt-1 text-2xl font-semibold text-orange-700 sm:text-3xl">{counts.revisit}</p>
              </div>
              <div className="liquid-glass rounded-3xl p-4 sm:p-5">
                <p className="text-xs font-medium text-ink-soft">Completed</p>
                <p className="mt-1 text-2xl font-semibold text-ink sm:text-3xl">{counts.completed}</p>
              </div>
            </div>

            {/* Search, Sort & Status Filter Bar */}
            <div className="mt-6 flex flex-col gap-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-sm">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Patient ID (PT-0001), name, phone, diagnosis..."
                    className="w-full rounded-full border border-black/10 bg-white/80 py-2.5 pr-4 pl-10 text-xs text-ink outline-none focus:border-accent focus:bg-white focus:ring-4 focus:ring-accent/10"
                  />
                </div>

                <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:items-center">
                  {/* Mobile & Tablet (< lg): Clean native iOS Status Filter Dropdown — 100% accessible, zero clipping */}
                  <div className="w-full lg:hidden">
                    <IosSelect
                      variant="pill"
                      align="left"
                      prefix="Status:"
                      ariaLabel="Filter clinic cases by status"
                      value={filter}
                      onChange={(v) => setFilter(v as FilterStatus)}
                      options={[
                        { value: "all", label: `All (${counts.all})` },
                        { value: "online", label: `Online Booking (${counts.online})` },
                        ...STATUS_OPTIONS.map((tab) => ({
                          value: tab.id,
                          label: `${tab.label} (${counts[tab.id]})`,
                        })),
                      ]}
                      className="w-full [&>button]:w-full"
                      menuClassName="min-w-[230px]"
                    />
                  </div>

                  <IosSelect
                    variant="pill"
                    align="right"
                    prefix="Sort:"
                    ariaLabel="Sort clinic cases"
                    value={sortOrder}
                    onChange={(v) => setSortOrder(v as CaseSortOrder)}
                    options={SORT_OPTIONS}
                    className="w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto"
                    menuClassName="min-w-[230px]"
                  />
                </div>
              </div>

              {/* Laptop / PC / TV (>= lg): Crisp single-row pill bar, guaranteed to fit with zero wrapping */}
              <div className="hidden lg:block">
                <IosFilterPills
                  layoutId="reception-status-filter-pill"
                  value={filter}
                  onChange={setFilter}
                  items={[
                    { id: "all", label: `All (${counts.all})` },
                    { id: "online", label: `Online (${counts.online})` },
                    ...STATUS_OPTIONS.map((tab) => ({
                      id: tab.id,
                      label: `${
                        tab.id === "medication"
                          ? "Medication"
                          : tab.id === "revisit"
                            ? "Re-visit"
                            : tab.label
                      } (${counts[tab.id]})`,
                    })),
                  ]}
                />
              </div>
            </div>

            {/* Live Cases List (Animated on filter / sort change) */}
            <IosTabTransition tabKey={`${filter}-${sortOrder}`}>
            <div className="mt-6 space-y-4">
              {loading ? (
                <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
                  Loading clinic cases...
                </div>
              ) : filtered.length === 0 ? (
                <div className="liquid-glass rounded-3xl p-10 text-center">
                  <p className="text-base font-semibold text-ink">
                    {filter === "online" ? "No online bookings found" : "No cases found"}
                  </p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {filter === "online"
                      ? counts.online === 0
                        ? "Appointments booked by patients from the main website will appear here automatically."
                        : "Try clearing your search to view all online bookings."
                      : appointments.length === 0
                        ? "New bookings from the patient website or walk-in registrations will appear here."
                        : "Try clearing your search or choosing another status filter."}
                  </p>
                </div>
              ) : (
                filtered.map((appt) => {
                  const badge = STATUS_MAP[appt.status] ?? STATUS_MAP.pending;
                  const isBusy = busyId === appt.id;
                  const isExpanded = expandedCaseId === appt.id;
                  const isEditing = editingId === appt.id && draft !== null;
                  const affectedTeeth = Object.entries(appt.dentalChart ?? {}).filter(
                    ([, c]) => c && c !== "healthy"
                  );

                  return (
                    <article
                      key={appt.id}
                      className={`liquid-glass rounded-3xl p-4 transition-all duration-200 sm:p-5 ${
                        isExpanded
                          ? "ring-2 ring-accent/30 shadow-[0_18px_42px_-16px_rgba(0,113,227,0.18)]"
                          : "hover:shadow-[0_14px_34px_-12px_rgba(15,23,42,0.12)]"
                      }`}
                    >
                      {/* Compact Patient Row (Click Anywhere on Bar OR Directly on Arrow) */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          setExpandedCaseId(isExpanded ? null : appt.id)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setExpandedCaseId(isExpanded ? null : appt.id);
                          }
                        }}
                        aria-expanded={isExpanded}
                        className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl text-left"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {appt.patientId && (
                              <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                                {appt.patientId}
                              </span>
                            )}
                            <span className="text-sm font-semibold text-ink sm:text-base">
                              {appt.fullName}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold ring-1 ${badge.badgeClass}`}
                            >
                              {badge.label}
                            </span>
                            {appt.bookingSource === "online" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-200/80">
                                <Globe className="h-2.5 w-2.5" />
                                Online Booking
                              </span>
                            )}
                            {appt.assignedDoctor && (
                              <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[10px] font-semibold text-purple-900">
                                {appt.assignedDoctor}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-ink-soft">
                            {appt.customIssue || appt.serviceTitle} ·{" "}
                            {appt.confirmedDate || appt.preferredDate || "Date TBD"}{" "}
                            ({appt.confirmedTime || appt.preferredTime || "Flexible"})
                          </p>
                        </div>

                        <IosExpandChevron
                          expanded={isExpanded}
                          ariaLabel={`${isExpanded ? "Collapse" : "Expand"} details for ${appt.fullName}`}
                          onClick={() =>
                            setExpandedCaseId(isExpanded ? null : appt.id)
                          }
                        />
                      </div>

                      {/* Full Patient Details & Actions (Expanded on Click) */}
                      <IosCollapse open={isExpanded}>
                      <div className="mt-4 border-t border-black/[0.06] pt-4">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        {/* Case Overview */}
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-ink-soft">
                              {appt.referenceId}
                            </span>
                            <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-ink-soft">
                              {appt.patientType === "returning" ? "Returning" : "New patient"}
                            </span>
                            <span className="text-[11px] text-ink-soft">
                              Booked {formatDateTime(appt.createdAt)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <h2 className="text-lg font-semibold text-ink">{appt.fullName}</h2>
                            <a
                              href={`tel:${appt.phone.replace(/\s+/g, "")}`}
                              className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              {appt.phone}
                            </a>
                            {appt.assignedDoctor && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-ink">
                                <Stethoscope className="h-3.5 w-3.5 text-ink-soft" />
                                {appt.assignedDoctor}
                                {appt.assignedChair ? ` · ${appt.assignedChair}` : ""}
                              </span>
                            )}
                          </div>

                          {appt.medicalAlerts && appt.medicalAlerts.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                                <AlertTriangle className="h-3.5 w-3.5" /> Alerts:
                              </span>
                              {appt.medicalAlerts.map((alert) => (
                                <span
                                  key={alert}
                                  className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-900"
                                >
                                  {alert}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                            <span className="font-medium text-ink">
                              {appt.customIssue ? `Problem: ${appt.customIssue}` : appt.serviceTitle}
                            </span>
                            <span className="text-xs text-ink-soft">
                              · Base {formatBasePrice(appt.basePrice)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              Preferred: {appt.preferredDate || "Flexible"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {appt.preferredTime || "flexible"}
                            </span>
                            {(appt.confirmedDate || appt.confirmedTime) && (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Slot: {appt.confirmedDate || appt.preferredDate}{" "}
                                {appt.confirmedTime ? `(${appt.confirmedTime})` : ""}
                              </span>
                            )}
                          </div>

                          {(appt.diagnosis || appt.medications || appt.revisitDate || affectedTeeth.length > 0) && (
                            <div className="mt-2 grid gap-2 sm:grid-cols-3">
                              {appt.diagnosis && (
                                <div className="rounded-2xl bg-blue-50/80 px-3 py-2 text-xs text-blue-950">
                                  <p className="font-semibold text-blue-800">Diagnosis</p>
                                  <p className="mt-0.5">{appt.diagnosis}</p>
                                </div>
                              )}
                              {appt.medications && (
                                <div className="rounded-2xl bg-purple-50/80 px-3 py-2 text-xs text-purple-950">
                                  <p className="flex items-center gap-1 font-semibold text-purple-800">
                                    <Pill className="h-3 w-3" /> Medications
                                  </p>
                                  <p className="mt-0.5">{appt.medications}</p>
                                </div>
                              )}
                              {appt.revisitDate && (
                                <div className="rounded-2xl bg-orange-50/80 px-3 py-2 text-xs text-orange-950">
                                  <p className="flex items-center gap-1 font-semibold text-orange-800">
                                    <CalendarClock className="h-3 w-3" /> Re-visit: {appt.revisitDate}
                                  </p>
                                  {appt.revisitReason && (
                                    <p className="mt-0.5">{appt.revisitReason}</p>
                                  )}
                                </div>
                              )}
                              {affectedTeeth.length > 0 && (
                                <div className="rounded-2xl bg-zinc-100/90 px-3 py-2 text-xs text-ink sm:col-span-3">
                                  <span className="font-semibold">Charted Teeth: </span>
                                  {affectedTeeth
                                    .map(([t, c]) => `#${t} (${c.toUpperCase()})`)
                                    .join(" · ")}
                                </div>
                              )}
                            </div>
                          )}

                          {appt.notes && (
                            <p className="rounded-2xl bg-black/[0.035] px-3.5 py-2 text-xs text-ink-soft">
                              <span className="font-semibold text-ink">Patient note:</span> {appt.notes}
                            </p>
                          )}

                          {appt.clinicNotes && (
                            <p className="rounded-2xl bg-accent/[0.07] px-3.5 py-2 text-xs text-ink">
                              <span className="font-semibold text-accent">Clinic note:</span>{" "}
                              {appt.clinicNotes}
                            </p>
                          )}
                        </div>

                        {/* Quick Staff Controls */}
                        <div className="flex flex-col gap-2 lg:w-68 lg:shrink-0">
                          <IosSelect
                            variant="pill"
                            align="right"
                            prefix="Status:"
                            ariaLabel={`Status for ${appt.fullName}`}
                            disabled={isBusy}
                            value={appt.status}
                            onChange={(v) =>
                              patchAppointment(appt.id, {
                                status: v as AppointmentStatus,
                              })
                            }
                            options={STATUS_OPTIONS.map((opt) => ({
                              value: opt.id,
                              label: opt.label,
                              dotClass: opt.dotClass,
                            }))}
                            className="w-full [&>button]:w-full"
                          />

                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openCaseEditor(appt, "visited")}
                              className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1.5 text-[11px] font-medium text-blue-800 transition hover:bg-blue-100 disabled:opacity-50"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              Visited
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openCaseEditor(appt, "medication")}
                              className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-3 py-1.5 text-[11px] font-medium text-purple-800 transition hover:bg-purple-100 disabled:opacity-50"
                            >
                              <Pill className="h-3.5 w-3.5" />
                              Medication
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openCaseEditor(appt, "revisit")}
                              className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1.5 text-[11px] font-medium text-orange-800 transition hover:bg-orange-100 disabled:opacity-50"
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                              Re-visit
                            </button>
                          </div>

                          {/* Quick Doctor Assignment for This Patient's Problem */}
                          {settings && settings.doctors.length > 0 && (
                            <div className="w-full">
                              <IosSelect
                                variant="pill"
                                align="right"
                                prefix="Doctor:"
                                ariaLabel={`Assign doctor for ${appt.fullName}`}
                                disabled={isBusy}
                                value={appt.assignedDoctor || ""}
                                onChange={async (nextDoc) => {
                                  await patchAppointment(appt.id, {
                                    assignedDoctor: nextDoc || undefined,
                                    historySummary: nextDoc
                                      ? `Reception assigned ${nextDoc} for ${appt.customIssue || appt.serviceTitle}`
                                      : "Reception cleared assigned doctor",
                                  });
                                }}
                                options={[
                                  { value: "", label: "Unassigned" },
                                  ...settings.doctors.map((doc) => ({
                                    value: doc.name,
                                    label: doc.name,
                                    sublabel: doc.specialty,
                                  })),
                                ]}
                                className="w-full [&>button]:w-full"
                                menuClassName="min-w-[240px]"
                              />
                            </div>
                          )}

                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-pressed={isEditing}
                              onClick={() =>
                                isEditing
                                  ? (setEditingId(null), setDraft(null))
                                  : openCaseEditor(appt)
                              }
                              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-[0.97] disabled:opacity-50 ${
                                isEditing
                                  ? "bg-ink shadow-md ring-2 ring-ink/20"
                                  : "liquid-btn"
                              }`}
                            >
                              <ClipboardEdit className="h-3.5 w-3.5" />
                              {isEditing ? "Close" : "Manage Case"}
                            </button>

                            <a
                              href={buildPatientWhatsAppHref(appt, clinicDisplayName)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-white"
                            >
                              <MessageCircle className="h-3.5 w-3.5 text-[#16a34a]" />
                              WhatsApp
                            </a>
                          </div>

                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => sendCloudReminder(appt)}
                              className="liquid-pill inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium text-ink transition hover:bg-white disabled:opacity-50"
                            >
                              <BellRing className="h-3.5 w-3.5 text-[#16a34a]" />
                              Send Alert
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setViewingRecord({
                                  appointmentId: appt.id,
                                  tab: "bill",
                                })
                              }
                              className="liquid-pill inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium text-ink transition hover:bg-white active:scale-[0.97]"
                            >
                              <Eye className="h-3.5 w-3.5 text-accent" />
                              View Bill &amp; Rx
                            </button>
                          </div>

                          {(() => {
                            const docProfile = settings?.doctors.find(
                              (d) =>
                                appt.assignedDoctor &&
                                d.name.toLowerCase() === appt.assignedDoctor.toLowerCase()
                            );
                            const slotBase =
                              docProfile?.calendlyUrl ||
                              settings?.calendlyUrl ||
                              settings?.doctors.find((d) => d.calendlyUrl)?.calendlyUrl;
                            if (!slotBase) return null;
                            const prefilledSlot = buildCalendlyUrl({
                              baseUrlOverride: slotBase,
                              fullName: appt.fullName,
                              email: appt.email,
                              phone: appt.phone,
                              serviceTitle: appt.customIssue || appt.serviceTitle,
                              preferredDate:
                                appt.revisitDate || appt.confirmedDate || appt.preferredDate,
                              notes: appt.revisitReason || appt.notes,
                            });
                            if (!prefilledSlot) return null;
                            const digits = appt.phone.replace(/\D/g, "");
                            const waPhone = digits.length === 10 ? `91${digits}` : digits;
                            const msg = `Hello ${appt.fullName} (${appt.patientId || appt.referenceId}), please pick your convenient time slot with ${appt.assignedDoctor || clinicDisplayName} here:\n${prefilledSlot}`;
                            return (
                              <a
                                href={`https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="liquid-pill inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-accent hover:bg-white"
                              >
                                <Calendar className="h-3.5 w-3.5" />
                                Send Slot Link via WhatsApp
                              </a>
                            );
                          })()}

                          {reminderNotice && reminderNotice.caseId === appt.id && (
                            <p
                              className={`rounded-xl px-2.5 py-1.5 text-[11px] font-medium ${
                                reminderNotice.ok
                                  ? "bg-emerald-50 text-emerald-800"
                                  : "bg-amber-50 text-amber-900"
                              }`}
                            >
                              {reminderNotice.ok ? "✓ " : "! "}
                              {reminderNotice.text}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Full Clinical Case Editor */}
                      <IosCollapse open={isEditing && draft !== null}>
                      {draft && (
                        <div className="mt-5 space-y-4 rounded-2xl border border-black/[0.08] bg-white/85 p-4 sm:p-5">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Case Status
                              </span>
                              <IosSelect
                                value={draft.status}
                                onChange={(v) =>
                                  setDraft({
                                    ...draft,
                                    status: v as AppointmentStatus,
                                  })
                                }
                                options={STATUS_OPTIONS.map((opt) => ({
                                  value: opt.id,
                                  label: opt.label,
                                  dotClass: opt.dotClass,
                                }))}
                              />
                            </div>

                            <div className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Assigned Doctor
                              </span>
                              <IosSelect
                                value={draft.assignedDoctor}
                                onChange={(v) =>
                                  setDraft({ ...draft, assignedDoctor: v })
                                }
                                options={[
                                  { value: "", label: "Unassigned" },
                                  ...(settings?.doctors ?? []).map((doc) => ({
                                    value: doc.name,
                                    label: doc.name,
                                  })),
                                ]}
                              />
                            </div>

                            <div className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Chair / Operatory
                              </span>
                              <IosSelect
                                value={draft.assignedChair}
                                onChange={(v) =>
                                  setDraft({ ...draft, assignedChair: v })
                                }
                                options={[
                                  { value: "", label: "Any Chair" },
                                  ...(settings?.chairs ?? []).map((chair) => ({
                                    value: chair,
                                    label: chair,
                                  })),
                                ]}
                              />
                            </div>

                            <label className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Visit / Confirmed Date
                              </span>
                              <input
                                type="date"
                                value={draft.confirmedDate}
                                onChange={(e) =>
                                  setDraft({ ...draft, confirmedDate: e.target.value })
                                }
                                className={fieldInputClass}
                              />
                            </label>

                            <label className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Exact Time Slot
                              </span>
                              <input
                                type="text"
                                value={draft.confirmedTime}
                                onChange={(e) =>
                                  setDraft({ ...draft, confirmedTime: e.target.value })
                                }
                                placeholder="e.g., 11:00 AM"
                                className={fieldInputClass}
                              />
                            </label>

                            <label className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Next Re-visit Date
                              </span>
                              <input
                                type="date"
                                value={draft.revisitDate}
                                onChange={(e) =>
                                  setDraft({ ...draft, revisitDate: e.target.value })
                                }
                                className={fieldInputClass}
                              />
                            </label>

                            <label className="block sm:col-span-2">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Re-visit Purpose
                              </span>
                              <input
                                type="text"
                                value={draft.revisitReason}
                                onChange={(e) =>
                                  setDraft({ ...draft, revisitReason: e.target.value })
                                }
                                placeholder="e.g., RCT 2nd sitting, Crown cementation, Suture removal"
                                className={fieldInputClass}
                              />
                            </label>

                            <label className="block sm:col-span-2">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Diagnosis / Clinical Findings
                              </span>
                              <input
                                type="text"
                                value={draft.diagnosis}
                                onChange={(e) =>
                                  setDraft({ ...draft, diagnosis: e.target.value })
                                }
                                placeholder="e.g., Lower right molar (#46) deep caries, pulpitis"
                                className={fieldInputClass}
                              />
                            </label>

                            <label className="block sm:col-span-2">
                              <span className="mb-1 flex items-center justify-between text-[11px] font-medium text-ink-soft">
                                <span>Prescribed Medications &amp; Dosage</span>
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-700">
                                  <Lock className="h-3 w-3" />
                                  Doctor only (/doctor)
                                </span>
                              </span>
                              <input
                                type="text"
                                readOnly
                                disabled
                                value={draft.medications}
                                placeholder="Locked — only Doctors can add, edit, or delete medications at /doctor"
                                className={`${fieldInputClass} disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-ink-soft`}
                              />
                            </label>
                          </div>

                          {/* Medical Alerts Multi-Toggle */}
                          <div>
                            <p className="mb-1.5 text-[11px] font-medium text-ink-soft">
                              Medical Alerts (tap to toggle)
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {MEDICAL_ALERT_OPTIONS.map((alert) => {
                                const active = draft.medicalAlerts.includes(alert);
                                return (
                                  <button
                                    key={alert}
                                    type="button"
                                    onClick={() =>
                                      setDraft({
                                        ...draft,
                                        medicalAlerts: active
                                          ? draft.medicalAlerts.filter((a) => a !== alert)
                                          : [...draft.medicalAlerts, alert],
                                      })
                                    }
                                    className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                                      active
                                        ? "bg-red-600 text-white"
                                        : "bg-black/[0.05] text-ink-soft hover:text-ink"
                                    }`}
                                  >
                                    {active ? "✓ " : "+ "}
                                    {alert}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Interactive 32-Tooth Dental Chart */}
                          <DentalChart
                            value={draft.dentalChart}
                            onChange={(next) => setDraft({ ...draft, dentalChart: next })}
                          />

                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                              Internal Clinic / Doctor Notes
                            </span>
                            <textarea
                              rows={2}
                              value={draft.clinicNotes}
                              onChange={(e) =>
                                setDraft({ ...draft, clinicNotes: e.target.value })
                              }
                              placeholder="X-ray notes, post-op instructions, special care..."
                              className={fieldInputClass}
                            />
                          </label>

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-3">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  patchAppointment(
                                    appt.id,
                                    {
                                      status: draft.status,
                                      confirmedDate: draft.confirmedDate,
                                      confirmedTime: draft.confirmedTime,
                                      assignedDoctor: draft.assignedDoctor,
                                      assignedChair: draft.assignedChair,
                                      diagnosis: draft.diagnosis,
                                      revisitDate: draft.revisitDate,
                                      revisitReason: draft.revisitReason,
                                      medicalAlerts: draft.medicalAlerts,
                                      dentalChart: draft.dentalChart,
                                      clinicNotes: draft.clinicNotes,
                                    },
                                    true
                                  )
                                }
                                className="liquid-btn rounded-full px-5 py-2 text-xs font-medium text-white disabled:opacity-50"
                              >
                                {isBusy ? "Saving..." : "Save Case Updates"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setDraft(null);
                                }}
                                className="liquid-pill rounded-full px-4 py-2 text-xs font-medium text-ink"
                              >
                                Cancel
                              </button>
                            </div>

                            {appt.caseHistory && appt.caseHistory.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-ink-soft">
                                <History className="h-3.5 w-3.5" />
                                {appt.caseHistory.length} update
                                {appt.caseHistory.length === 1 ? "" : "s"}
                              </span>
                            )}
                          </div>

                          {appt.caseHistory && appt.caseHistory.length > 0 && (
                            <div className="rounded-xl bg-black/[0.03] p-3">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                                Case Timeline
                              </p>
                              <ul className="mt-2 space-y-1.5 text-xs text-ink-soft">
                                {appt.caseHistory.slice(0, 6).map((entry, i) => (
                                  <li key={`${entry.timestamp}-${i}`} className="flex flex-wrap gap-x-2">
                                    <span className="font-mono text-[11px] text-ink">
                                      {formatDateTime(entry.timestamp)}
                                    </span>
                                    <span>·</span>
                                    <span>{entry.summary}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                      </IosCollapse>
                      </div>
                      </IosCollapse>
                    </article>
                  );
                })
              )}
            </div>
            </IosTabTransition>
          </>
        )}
        </IosTabTransition>
      </main>

      {/* View-only Bill & Prescription sheet for Reception info desk (no Print button) */}
      <DoctorRecordViewerModal
        appointment={
          viewingRecord
            ? appointments.find((a) => a.id === viewingRecord.appointmentId) ??
              null
            : null
        }
        tab={viewingRecord?.tab ?? "bill"}
        onTabChange={(tab) =>
          setViewingRecord((prev) => (prev ? { ...prev, tab } : null))
        }
        onClose={() => setViewingRecord(null)}
        viewerLabel="Reception Info Desk · View-Only"
      />
    </div>
  );
}
