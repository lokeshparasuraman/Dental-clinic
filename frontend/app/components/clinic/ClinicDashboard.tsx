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
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  FileText,
  History,
  IndianRupee,
  Lock,
  LogOut,
  MessageCircle,
  Phone,
  Pill,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Server,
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
  PaymentMethod,
  PaymentStatus,
  StoredAppointment,
  StoreMeta,
  ToothCondition,
} from "../../lib/appointmentsStore";
import type { ClinicSettings } from "../../lib/settingsStore";
import { DentalChart } from "./DentalChart";
import { PatientsDirectory } from "./PatientsDirectory";
import { ScheduleAndRevisits } from "./ScheduleAndRevisits";
import { RevenueAnalytics } from "./RevenueAnalytics";
import { ClinicSettingsPanel } from "./ClinicSettingsPanel";
import { BillingLedgerPanel } from "./BillingLedgerPanel";
import { sortCases, type CaseSortOrder } from "../../lib/sortCases";
import { IosSelect, type IosSelectGroup } from "../ui/IosSelect";
import { IosSegmentedControl } from "../ui/IosSegmentedControl";

type FilterStatus = "all" | AppointmentStatus;
type PortalTab =
  | "cases"
  | "billing"
  | "revisits"
  | "schedule"
  | "patients"
  | "revenue"
  | "settings";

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

const PAYMENT_META: Record<PaymentStatus, { label: string; cls: string }> = {
  unpaid: { label: "Unpaid", cls: "bg-black/[0.05] text-ink-soft" },
  partial: { label: "Partial", cls: "bg-amber-100/80 text-amber-900" },
  paid: { label: "Paid", cls: "bg-emerald-100/80 text-emerald-900" },
};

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
  treatmentFee: string;
  amountPaid: string;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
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
  const [meta, setMeta] = useState<StoreMeta | null>(null);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [filter, setFilter] = useState<FilterStatus>("all");
  const [sortOrder, setSortOrder] = useState<CaseSortOrder>("schedule-asc");
  const [query, setQuery] = useState("");

  // Walk-in / phone case form
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [walkInSaving, setWalkInSaving] = useState(false);
  const [walkInError, setWalkInError] = useState<string | null>(null);
  const [walkIn, setWalkIn] = useState({
    fullName: "",
    phone: "",
    serviceId: DENTAL_SERVICES[0].id,
    customIssue: "",
    patientType: "new" as "new" | "returning",
    notes: "",
  });

  // Case editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CaseEditorDraft | null>(null);

  const loadPortalData = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);

    try {
      const [apptRes, settingsRes] = await Promise.all([
        fetch("/api/appointments", { cache: "no-store" }),
        fetch("/api/clinic/settings", { cache: "no-store" }),
      ]);

      if (apptRes.status === 401) {
        setAuthenticated(false);
        return;
      }

      if (apptRes.ok) {
        const data = (await apptRes.json()) as {
          appointments: StoredAppointment[];
          meta: StoreMeta;
        };
        setAppointments(data.appointments ?? []);
        setMeta(data.meta ?? null);
      }

      if (settingsRes.ok) {
        const sData = (await settingsRes.json()) as { settings: ClinicSettings };
        setSettings(sData.settings);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/clinic/auth?scope=clinic", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { authenticated?: boolean }) => {
        const isAuthed = Boolean(d.authenticated);
        setAuthenticated(isAuthed);
        setAuthChecked(true);
        if (isAuthed) loadPortalData(false);
      })
      .catch(() => setAuthChecked(true));
  }, [loadPortalData]);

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
        body: JSON.stringify({ scope: "clinic", password }),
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
    await fetch("/api/clinic/auth?scope=clinic", { method: "DELETE" });
    setAuthenticated(false);
    setAppointments([]);
  }

  async function handleCreateWalkIn(e: FormEvent) {
    e.preventDefault();
    setWalkInSaving(true);
    setWalkInError(null);
    try {
      const today = new Date().toISOString().split("T")[0];
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: walkIn.fullName,
          phone: walkIn.phone,
          serviceId: walkIn.serviceId,
          customIssue: walkIn.serviceId === CUSTOM_SERVICE_ID ? walkIn.customIssue : undefined,
          preferredDate: today,
          preferredTime: "flexible",
          patientType: walkIn.patientType,
          notes: walkIn.notes || "Walk-in / phone desk registration",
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
        patientType: "new",
        notes: "",
      });
      setShowWalkIn(false);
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
      treatmentFee:
        appt.treatmentFee !== undefined
          ? String(appt.treatmentFee)
          : String(appt.basePrice),
      amountPaid: appt.amountPaid !== undefined ? String(appt.amountPaid) : "",
      paymentStatus: appt.paymentStatus ?? "unpaid",
      paymentMethod: appt.paymentMethod ?? "upi",
      medicalAlerts: [...(appt.medicalAlerts ?? [])],
      dentalChart: { ...(appt.dentalChart ?? {}) },
      clinicNotes: appt.clinicNotes || "",
    });
  }

  const counts = useMemo(() => {
    const map: Record<FilterStatus, number> = {
      all: appointments.length,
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
      map[a.status] = (map[a.status] || 0) + 1;
    }
    return map;
  }, [appointments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = appointments.filter((a) => {
      if (filter !== "all" && a.status !== filter) return false;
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
              Clinic Portal
            </span>
          </div>

          <h1 className="mt-7 text-2xl font-semibold text-ink">
            Clinic Portal Sign In
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
            Enter your Clinic passcode to manage appointments, schedules, patients, billing, and settings.
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                Clinic passcode
              </span>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Clinic passcode"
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
              {signingIn ? "Signing in..." : "Open Clinic Portal"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navTabs: { id: PortalTab; label: string; icon: typeof ClipboardEdit }[] = [
    { id: "cases", label: `Cases (${appointments.length})`, icon: ClipboardEdit },
    { id: "billing", label: "Billing Ledger", icon: IndianRupee },
    { id: "revisits", label: `Re-visits (${counts.revisit})`, icon: CalendarClock },
    { id: "schedule", label: "Doctor Schedule", icon: Calendar },
    { id: "patients", label: "Patients", icon: Users },
    { id: "revenue", label: "Revenue & CSV", icon: BarChart3 },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const clinicDisplayName = settings?.clinicName || "Dental Clinic, Dharmapuri";

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 lg:px-6">
          <div className="flex items-center gap-2.5">
            <BrandLogo />
            <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-medium text-white">
              Clinic Portal
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {meta && (
              <span
                title={
                  meta.offlineServerUrl
                    ? `Offline server: ${meta.offlineServerUrl}`
                    : "Using local storage (set OFFLINE_SERVER_URL in .env.local to sync with your offline server)"
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ${
                  meta.backend === "offline-server"
                    ? "bg-emerald-50 text-emerald-800 ring-emerald-500/20"
                    : meta.offlineServerConfigured
                      ? "bg-amber-50 text-amber-800 ring-amber-500/20"
                      : "bg-black/[0.04] text-ink-soft ring-black/[0.06]"
                }`}
              >
                <Server className="h-3.5 w-3.5" />
                {meta.backend === "offline-server"
                  ? "Offline Server"
                  : meta.offlineServerConfigured
                    ? "Local Backup"
                    : "Local Store"}
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveTab("cases");
                setShowWalkIn((v) => !v);
              }}
              className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white"
            >
              {showWalkIn ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showWalkIn ? "Close" : "Walk-in Case"}
            </button>

            <button
              type="button"
              onClick={() => loadPortalData(true)}
              disabled={refreshing}
              className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-ink transition hover:bg-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-ink-soft hover:text-ink"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>

        {/* Portal Module Tabs */}
        <div className="mx-auto max-w-6xl overflow-x-auto px-5 pb-3 lg:px-6">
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

      <main className="mx-auto max-w-6xl px-5 pt-7 lg:px-6">
        {activeTab === "billing" && (
          <BillingLedgerPanel
            appointments={appointments}
            onAppointmentUpdated={(updated) =>
              setAppointments((prev) =>
                prev.map((item) => (item.id === updated.id ? updated : item))
              )
            }
          />
        )}

        {activeTab === "patients" && <PatientsDirectory appointments={appointments} />}

        {activeTab === "revisits" && settings && (
          <ScheduleAndRevisits
            appointments={appointments}
            settings={settings}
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

        {activeTab === "revenue" && <RevenueAnalytics appointments={appointments} />}

        {activeTab === "settings" && settings && (
          <ClinicSettingsPanel settings={settings} onSaved={setSettings} />
        )}

        {activeTab === "cases" && (
          <>
            {/* Walk-in / Phone Desk Quick Registration */}
            {showWalkIn && (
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

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                      Phone Number *
                    </span>
                    <input
                      required
                      type="tel"
                      value={walkIn.phone}
                      onChange={(e) => setWalkIn((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="+91 98422 00000"
                      className={fieldInputClass}
                    />
                  </label>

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
                        }))
                      }
                      options={[
                        { value: "new", label: "New patient" },
                        { value: "returning", label: "Returning patient" },
                      ]}
                    />
                  </div>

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

                {walkInError && (
                  <p className="mt-3 text-xs font-medium text-red-700">{walkInError}</p>
                )}

                <div className="mt-4">
                  <button
                    type="submit"
                    disabled={walkInSaving}
                    className="liquid-btn rounded-full px-5 py-2 text-xs font-medium text-white disabled:opacity-50"
                  >
                    {walkInSaving ? "Saving..." : "Create Case"}
                  </button>
                </div>
              </form>
            )}

            {/* Summary Stats */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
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
              <div className="liquid-glass col-span-2 rounded-3xl p-4 sm:col-span-1 sm:p-5">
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

                <div className="flex items-center gap-2">
                  <IosSelect
                    variant="pill"
                    align="right"
                    prefix="Sort:"
                    ariaLabel="Sort clinic cases"
                    value={sortOrder}
                    onChange={(v) => setSortOrder(v as CaseSortOrder)}
                    options={SORT_OPTIONS}
                    menuClassName="min-w-[230px]"
                  />
                </div>
              </div>

              <div className="liquid-pill inline-flex flex-wrap gap-1 self-start rounded-2xl p-1 sm:rounded-full">
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    filter === "all" ? "bg-white text-ink shadow-xs" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  All ({counts.all})
                </button>
                {STATUS_OPTIONS.map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        active ? "bg-white text-ink shadow-xs" : "text-ink-soft hover:text-ink"
                      }`}
                    >
                      {tab.label} ({counts[tab.id]})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Cases List */}
            <div className="mt-6 space-y-4">
              {loading ? (
                <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
                  Loading clinic cases...
                </div>
              ) : filtered.length === 0 ? (
                <div className="liquid-glass rounded-3xl p-10 text-center">
                  <p className="text-base font-semibold text-ink">No cases found</p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {appointments.length === 0
                      ? "New bookings from the patient website or walk-in registrations will appear here."
                      : "Try clearing your search or choosing another status tab."}
                  </p>
                </div>
              ) : (
                filtered.map((appt) => {
                  const badge = STATUS_MAP[appt.status] ?? STATUS_MAP.pending;
                  const payment = PAYMENT_META[appt.paymentStatus ?? "unpaid"];
                  const isBusy = busyId === appt.id;
                  const isEditing = editingId === appt.id && draft !== null;
                  const affectedTeeth = Object.entries(appt.dentalChart ?? {}).filter(
                    ([, c]) => c && c !== "healthy"
                  );

                  return (
                    <article key={appt.id} className="liquid-glass rounded-3xl p-5 sm:p-6">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        {/* Case Overview */}
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {appt.patientId && (
                              <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                                {appt.patientId}
                              </span>
                            )}
                            <span className="font-mono text-xs font-semibold text-ink-soft">
                              {appt.referenceId}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${badge.badgeClass}`}
                            >
                              {badge.label}
                            </span>
                            <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-ink-soft">
                              {appt.patientType === "returning" ? "Returning" : "New patient"}
                            </span>
                            {appt.treatmentFee !== undefined && (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${payment.cls}`}
                              >
                                <IndianRupee className="h-3 w-3" />
                                {appt.treatmentFee.toLocaleString("en-IN")} · {payment.label}
                              </span>
                            )}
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

                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                isEditing
                                  ? (setEditingId(null), setDraft(null))
                                  : openCaseEditor(appt)
                              }
                              className="liquid-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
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
                            <Link
                              href={`/clinic/print/${encodeURIComponent(appt.id)}?type=rx`}
                              target="_blank"
                              className="liquid-pill inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium text-ink transition hover:bg-white"
                            >
                              <FileText className="h-3.5 w-3.5 text-accent" />
                              Print Rx
                            </Link>
                            <Link
                              href={`/clinic/print/${encodeURIComponent(appt.id)}?type=invoice`}
                              target="_blank"
                              className="liquid-pill inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium text-ink transition hover:bg-white"
                            >
                              <Receipt className="h-3.5 w-3.5 text-emerald-700" />
                              Print Bill
                            </Link>
                          </div>
                        </div>
                      </div>

                      {/* Full Clinical Case Editor */}
                      {isEditing && draft && (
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

                            <label className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Final Fee (₹)
                              </span>
                              <input
                                type="number"
                                min={0}
                                value={draft.treatmentFee}
                                onChange={(e) =>
                                  setDraft({ ...draft, treatmentFee: e.target.value })
                                }
                                className={fieldInputClass}
                              />
                            </label>

                            <label className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Amount Paid (₹)
                              </span>
                              <input
                                type="number"
                                min={0}
                                value={draft.amountPaid}
                                onChange={(e) =>
                                  setDraft({ ...draft, amountPaid: e.target.value })
                                }
                                placeholder="0"
                                className={fieldInputClass}
                              />
                            </label>

                            <div className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Payment Status
                              </span>
                              <IosSelect
                                value={draft.paymentStatus}
                                onChange={(v) =>
                                  setDraft({
                                    ...draft,
                                    paymentStatus: v as PaymentStatus,
                                  })
                                }
                                options={[
                                  { value: "unpaid", label: "Unpaid", dotClass: "bg-zinc-400" },
                                  { value: "partial", label: "Partial", dotClass: "bg-amber-500" },
                                  { value: "paid", label: "Paid", dotClass: "bg-emerald-500" },
                                ]}
                              />
                            </div>

                            <div className="block">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Payment Mode
                              </span>
                              <IosSelect
                                align="right"
                                value={draft.paymentMethod}
                                onChange={(v) =>
                                  setDraft({
                                    ...draft,
                                    paymentMethod: v as PaymentMethod,
                                  })
                                }
                                options={[
                                  { value: "upi", label: "UPI" },
                                  { value: "cash", label: "Cash" },
                                  { value: "card", label: "Card" },
                                  { value: "insurance", label: "Insurance" },
                                ]}
                              />
                            </div>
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
                                      treatmentFee: draft.treatmentFee,
                                      amountPaid: draft.amountPaid,
                                      paymentStatus: draft.paymentStatus,
                                      paymentMethod: draft.paymentMethod,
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
                    </article>
                  );
                })
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
