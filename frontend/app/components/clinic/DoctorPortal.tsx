/**
 * Dedicated Doctor Portal (`/doctor`).
 *
 * Independent `doctor_portal_session` with full clinical authority:
 * - Edit EVERYTHING on any patient case (status, visited date/time, diagnosis,
 *   re-visit date/purpose, medical alerts, interactive 32-tooth FDI dental chart, notes).
 * - Prescribe, edit, and discontinue structured medications with Medicine Type
 *   (Tablet, Capsule, Syrup, Mouthwash, Gel, etc.), Morning / Afternoon / Night schedule,
 *   Meal Timing (After/Before Food/SOS), and Purpose/Use.
 * - Immutable Legal Rx Archive: every edited or deleted prescription is preserved
 *   with timestamp & doctor name for future clinical/legal records.
 * - Full Patients List CRUD + Complete Patient Visit & Medication History.
 * - Apple iOS spring animations (`IosTabTransition`, `IosCollapse`, `IosSelect`, `IosSegmentedControl`).
 */
'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Edit3,
  Eye,
  IndianRupee,
  Lock,
  LogOut,
  Moon,
  Pill,
  Plus,
  Save,
  Search,
  Stethoscope,
  Sun,
  Sunset,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "../BrandLogo";
import type {
  AppointmentStatus,
  MedicineType,
  PrescriptionItem,
  StoredAppointment,
  ToothCondition,
} from "../../lib/appointmentsStore";
import type { PatientRecord } from "../../lib/patientsStore";
import type { DoctorProfile } from "../../lib/settingsStore";
import type { DoctorAvailabilityEntry } from "../../lib/availabilityUtils";
import { notifyClinicDataChanged, useClinicLiveSync } from "../../lib/clinicSync";
import { sortCases, type CaseSortOrder } from "../../lib/sortCases";
import { calculateCaseBill } from "../../lib/billingSummary";
import { DoctorPatientsPanel } from "./DoctorPatientsPanel";
import { DoctorCalendarPanel } from "./DoctorCalendarPanel";
import { PatientReportsSection } from "./PatientReportsSection";
import { DentalChart } from "./DentalChart";
import { RevenueAnalytics } from "./RevenueAnalytics";
import {
  DoctorRecordViewerModal,
  type DoctorRecordViewTab,
} from "./DoctorRecordViewerModal";
import { IosSelect } from "../ui/IosSelect";
import { IosSegmentedControl } from "../ui/IosSegmentedControl";
import { ThemeToggle } from "../ui/ThemeToggle";
import {
  IosCollapse,
  IosExpandChevron,
  IosRefreshButton,
  IosTabTransition,
} from "../ui/IosMotion";

const SORT_OPTIONS = [
  { value: "schedule-asc", label: "Date & Time (Earliest)" },
  { value: "schedule-desc", label: "Date & Time (Latest)" },
  { value: "created-desc", label: "Newest Booked" },
  { value: "patient-id", label: "Patient ID (PT-0001 →)" },
];

const MEDICINE_TYPES: MedicineType[] = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Mouthwash",
  "Gel / Ointment",
  "Injection",
  "Drops",
  "Toothpaste",
];

const MEAL_TIMINGS: NonNullable<PrescriptionItem["mealTiming"]>[] = [
  "After Food",
  "Before Food",
  "SOS / If Pain",
  "As Directed",
];

const STATUS_OPTIONS: { value: AppointmentStatus; label: string; dotClass: string }[] = [
  { value: "pending", label: "Pending", dotClass: "bg-amber-500" },
  { value: "confirmed", label: "Confirmed", dotClass: "bg-emerald-500" },
  { value: "visited", label: "Visited", dotClass: "bg-blue-500" },
  { value: "medication", label: "On Medication", dotClass: "bg-purple-500" },
  { value: "revisit", label: "Re-visit Needed", dotClass: "bg-orange-500" },
  { value: "rescheduled", label: "Rescheduled", dotClass: "bg-sky-500" },
  { value: "completed", label: "Completed", dotClass: "bg-zinc-500" },
  { value: "cancelled", label: "Cancelled", dotClass: "bg-red-500" },
];

const MEDICAL_ALERTS = [
  "Diabetes",
  "High BP",
  "Drug Allergy",
  "Blood Thinners",
  "Asthma",
  "Heart Condition",
  "Pregnancy",
] as const;

interface MedFormState {
  medicine: string;
  medicineType: MedicineType;
  dosage: string;
  morning: boolean;
  afternoon: boolean;
  night: boolean;
  mealTiming: NonNullable<PrescriptionItem["mealTiming"]>;
  duration: string;
  purpose: string;
  instructions: string;
  markOnMedication: boolean;
}

interface CaseEditDraft {
  status: AppointmentStatus;
  problemReason: string;
  confirmedDate: string;
  confirmedTime: string;
  diagnosis: string;
  revisitDate: string;
  revisitReason: string;
  medicalAlerts: string[];
  dentalChart: Record<string, ToothCondition>;
  clinicNotes: string;
}

const EMPTY_MED: MedFormState = {
  medicine: "",
  medicineType: "Tablet",
  dosage: "500mg",
  morning: true,
  afternoon: false,
  night: true,
  mealTiming: "After Food",
  duration: "5 days",
  purpose: "",
  instructions: "",
  markOnMedication: true,
};

const inputCls =
  "ios-input w-full rounded-xl px-3 py-2 text-xs text-ink outline-none";

function formatShortTime(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DoctorPortal() {
  const [checked, setChecked] = useState(false);
  const [isDoctor, setIsDoctor] = useState(false);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<
    "rx" | "calendar" | "patients" | "revenue"
  >("rx");
  const [appointments, setAppointments] = useState<StoredAppointment[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [availabilityEntries, setAvailabilityEntries] = useState<
    DoctorAvailabilityEntry[]
  >([]);
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [calendlyUrl, setCalendlyUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<CaseSortOrder>("schedule-asc");
  const [selectedDoctorFilter, setSelectedDoctorFilter] = useState<string>("all");

  // Medication editor states
  const [addingForId, setAddingForId] = useState<string | null>(null);
  const [editingRx, setEditingRx] = useState<{
    appointmentId: string;
    rxId: string;
  } | null>(null);
  const [medForm, setMedForm] = useState<MedFormState>(EMPTY_MED);
  const [archiveOpenId, setArchiveOpenId] = useState<string | null>(null);

  // Full case editor states (Doctor can edit everything on a case)
  const [editingCaseId, setEditingCaseId] = useState<string | null>(null);
  const [caseDraft, setCaseDraft] = useState<CaseEditDraft | null>(null);

  // View-only Bill & Prescription modal state (Doctor does not print)
  const [viewingRecord, setViewingRecord] = useState<{
    appointmentId: string;
    tab: DoctorRecordViewTab;
  } | null>(null);

  // Expandable compact list state (show only key info in list; expand full details on click)
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadCases = useCallback(async (silent = false): Promise<boolean> => {
    if (silent) {
      setRefreshing(true);
      setActionError(null);
    } else {
      setLoading(true);
    }
    try {
      const bust = `t=${Date.now()}`;
      const [apptRes, patRes, availRes] = await Promise.all([
        fetch(`/api/appointments?${bust}`, { cache: "no-store" }),
        fetch(`/api/doctor/patients?${bust}`, { cache: "no-store" }),
        fetch(`/api/doctor/availability?${bust}`, { cache: "no-store" }),
      ]);
      if (apptRes.status === 401 || patRes.status === 401) {
        setIsDoctor(false);
        return false;
      }
      let ok = false;
      if (apptRes.ok) {
        const data = (await apptRes.json()) as { appointments: StoredAppointment[] };
        setAppointments(data.appointments ?? []);
        ok = true;
      }
      if (patRes.ok) {
        const pData = (await patRes.json()) as { patients: PatientRecord[] };
        setPatients(pData.patients ?? []);
      }
      if (availRes.ok) {
        const aData = (await availRes.json()) as {
          entries?: DoctorAvailabilityEntry[];
          doctors?: DoctorProfile[];
          calendlyUrl?: string;
        };
        setAvailabilityEntries(aData.entries ?? []);
        setDoctors(aData.doctors ?? []);
        setCalendlyUrl(aData.calendlyUrl ?? "");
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
    fetch("/api/clinic/auth?scope=doctor", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { authenticated?: boolean }) => {
        const authed = Boolean(d.authenticated);
        setIsDoctor(authed);
        setChecked(true);
        if (authed) loadCases(false);
      })
      .catch(() => setChecked(true));
  }, [loadCases]);

  // Auto-sync when Reception adds a patient or Pharmacy updates bills/Paid toggle
  useClinicLiveSync(isDoctor, () => {
    void loadCases(true);
  });

  async function handleDoctorLogin(e: FormEvent) {
    e.preventDefault();
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/clinic/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "doctor", password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAuthError(data.error || "Invalid Doctor passcode.");
        return;
      }
      setPassword("");
      setIsDoctor(true);
      await loadCases(false);
    } catch {
      setAuthError("Could not reach server.");
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    await fetch("/api/clinic/auth?scope=doctor", { method: "DELETE" });
    setIsDoctor(false);
    setAppointments([]);
  }

  function openCaseEditor(appt: StoredAppointment) {
    if (editingCaseId === appt.id) {
      setEditingCaseId(null);
      setCaseDraft(null);
      return;
    }
    setEditingCaseId(appt.id);
    setCaseDraft({
      status: appt.status,
      problemReason: appt.customIssue || appt.serviceTitle || "",
      confirmedDate: appt.confirmedDate || appt.preferredDate || "",
      confirmedTime: appt.confirmedTime || appt.preferredTime || "",
      diagnosis: appt.diagnosis || "",
      revisitDate: appt.revisitDate || "",
      revisitReason: appt.revisitReason || "",
      medicalAlerts: [...(appt.medicalAlerts ?? [])],
      dentalChart: { ...(appt.dentalChart ?? {}) },
      clinicNotes: appt.clinicNotes || "",
    });
  }

  async function handleQuickStatusChange(
    apptId: string,
    nextStatus: AppointmentStatus
  ) {
    setBusyId(apptId);
    setActionError(null);
    try {
      const res = await fetch(`/api/appointments/${encodeURIComponent(apptId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not update patient status.");
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === apptId ? data.appointment : a))
      );
      notifyClinicDataChanged("doctor");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveCase(apptId: string) {
    if (!caseDraft) return;
    setBusyId(apptId);
    setActionError(null);
    try {
      const res = await fetch(`/api/appointments/${encodeURIComponent(apptId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: caseDraft.status,
          serviceTitle: caseDraft.problemReason,
          customIssue: caseDraft.problemReason,
          confirmedDate: caseDraft.confirmedDate,
          confirmedTime: caseDraft.confirmedTime,
          diagnosis: caseDraft.diagnosis,
          revisitDate: caseDraft.revisitDate,
          revisitReason: caseDraft.revisitReason,
          medicalAlerts: caseDraft.medicalAlerts,
          dentalChart: caseDraft.dentalChart,
          clinicNotes: caseDraft.clinicNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not update case details.");
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === apptId ? data.appointment : a))
      );
      notifyClinicDataChanged("doctor");
      setEditingCaseId(null);
      setCaseDraft(null);
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddMedication(appointmentId: string, e: FormEvent) {
    e.preventDefault();
    setBusyId(appointmentId);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/doctor/medications/${encodeURIComponent(appointmentId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(medForm),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not add medication.");
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? data.appointment : a))
      );
      setMedForm(EMPTY_MED);
      setAddingForId(null);
    } finally {
      setBusyId(null);
    }
  }

  async function handleUpdateMedication(
    appointmentId: string,
    rxId: string,
    e: FormEvent
  ) {
    e.preventDefault();
    setBusyId(appointmentId);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/doctor/medications/${encodeURIComponent(appointmentId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...medForm, prescriptionId: rxId }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not update medication.");
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? data.appointment : a))
      );
      setEditingRx(null);
      setMedForm(EMPTY_MED);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteMedication(appointmentId: string, rxId: string) {
    setBusyId(appointmentId);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/doctor/medications/${encodeURIComponent(appointmentId)}?prescriptionId=${encodeURIComponent(rxId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not delete medication.");
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? data.appointment : a))
      );
    } finally {
      setBusyId(null);
    }
  }

  function startEditingRx(appointmentId: string, item: PrescriptionItem) {
    setAddingForId(null);
    setEditingRx({ appointmentId, rxId: item.id });
    const parts = (item.frequency || "").split("-");
    setMedForm({
      medicine: item.medicine,
      medicineType: item.medicineType || "Tablet",
      dosage: item.dosage,
      morning: item.morning !== undefined ? item.morning : parts[0] === "1",
      afternoon: item.afternoon !== undefined ? item.afternoon : parts[1] === "1",
      night: item.night !== undefined ? item.night : parts[2] === "1",
      mealTiming: item.mealTiming || "After Food",
      duration: item.duration,
      purpose: item.purpose || "",
      instructions: item.instructions || "",
      markOnMedication: false,
    });
  }

  const renderMedFormFields = (isNew: boolean) => (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Medicine Type
          </span>
          <IosSelect
            value={medForm.medicineType}
            onChange={(v) =>
              setMedForm({ ...medForm, medicineType: v as MedicineType })
            }
            options={MEDICINE_TYPES.map((t) => ({ value: t, label: t }))}
          />
        </div>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Medicine Name *
          </span>
          <input
            required
            value={medForm.medicine}
            onChange={(e) => setMedForm({ ...medForm, medicine: e.target.value })}
            placeholder="e.g., Amoxicillin, Ketorol DT"
            className={inputCls}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Dosage / Strength
          </span>
          <input
            value={medForm.dosage}
            onChange={(e) => setMedForm({ ...medForm, dosage: e.target.value })}
            placeholder="e.g., 500mg, 10ml"
            className={inputCls}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Duration
          </span>
          <input
            value={medForm.duration}
            onChange={(e) => setMedForm({ ...medForm, duration: e.target.value })}
            placeholder="e.g., 5 days"
            className={inputCls}
          />
        </label>
      </div>

      {/* Morning / Afternoon / Night + Meal Timing */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-[11px] font-medium text-ink-soft">
            Intake Schedule (Morning – Afternoon – Night:{" "}
            <strong className="font-mono text-ink">
              {medForm.morning ? 1 : 0}-{medForm.afternoon ? 1 : 0}-
              {medForm.night ? 1 : 0}
            </strong>
            )
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setMedForm({ ...medForm, morning: !medForm.morning })}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-[0.97] ${
                medForm.morning
                  ? "bg-amber-500 text-white shadow-xs"
                  : "bg-black/[0.05] text-ink-soft hover:text-ink"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Morning
            </button>
            <button
              type="button"
              onClick={() =>
                setMedForm({ ...medForm, afternoon: !medForm.afternoon })
              }
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-[0.97] ${
                medForm.afternoon
                  ? "bg-orange-500 text-white shadow-xs"
                  : "bg-black/[0.05] text-ink-soft hover:text-ink"
              }`}
            >
              <Sunset className="h-3.5 w-3.5" />
              Afternoon
            </button>
            <button
              type="button"
              onClick={() => setMedForm({ ...medForm, night: !medForm.night })}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-[0.97] ${
                medForm.night
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-black/[0.05] text-ink-soft hover:text-ink"
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Night
            </button>
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-[11px] font-medium text-ink-soft">
            When to Take / Meal Timing
          </span>
          <IosSelect
            value={medForm.mealTiming}
            onChange={(v) =>
              setMedForm({
                ...medForm,
                mealTiming: v as NonNullable<PrescriptionItem["mealTiming"]>,
              })
            }
            options={MEAL_TIMINGS.map((m) => ({ value: m, label: m }))}
          />
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Purpose / Use of Medicine
          </span>
          <input
            value={medForm.purpose}
            onChange={(e) => setMedForm({ ...medForm, purpose: e.target.value })}
            placeholder="e.g., Antibiotic for infection, Pain relief, Gum swelling"
            className={inputCls}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Special Instructions
          </span>
          <input
            value={medForm.instructions}
            onChange={(e) =>
              setMedForm({ ...medForm, instructions: e.target.value })
            }
            placeholder="e.g., Rinse for 30 sec, complete full 5-day course"
            className={inputCls}
          />
        </label>
      </div>

      {isNew && (
        <label className="inline-flex items-center gap-2 text-xs text-ink">
          <input
            type="checkbox"
            checked={medForm.markOnMedication}
            onChange={(e) =>
              setMedForm({ ...medForm, markOnMedication: e.target.checked })
            }
          />
          Also mark case status as &ldquo;On Medication&rdquo;
        </label>
      )}
    </div>
  );

  // Only show cases that have a doctor assigned (never show unassigned cases in Doctor view)
  const allAssignedAppointments = useMemo(
    () => appointments.filter((a) => Boolean(a.assignedDoctor?.trim())),
    [appointments]
  );

  // Build unique doctor options from clinic roster + any assigned doctor on existing cases
  const doctorFilterOptions = useMemo(() => {
    const names = new Set<string>();
    for (const d of doctors) {
      if (d.name?.trim()) names.add(d.name.trim());
    }
    for (const a of allAssignedAppointments) {
      if (a.assignedDoctor?.trim()) names.add(a.assignedDoctor.trim());
    }
    return [
      { value: "all", label: `All Assigned (${allAssignedAppointments.length})` },
      ...Array.from(names).map((name) => {
        const count = allAssignedAppointments.filter(
          (a) => a.assignedDoctor?.trim().toLowerCase() === name.toLowerCase()
        ).length;
        return { value: name, label: `${name} (${count})` };
      }),
    ];
  }, [doctors, allAssignedAppointments]);

  const doctorScopedAppointments = useMemo(() => {
    if (selectedDoctorFilter === "all") return allAssignedAppointments;
    const target = selectedDoctorFilter.toLowerCase();
    return allAssignedAppointments.filter(
      (a) => a.assignedDoctor?.trim().toLowerCase() === target
    );
  }, [allAssignedAppointments, selectedDoctorFilter]);

  const doctorScopedPatients = useMemo(() => {
    const allowedIds = new Set(doctorScopedAppointments.map((a) => a.patientId));
    return patients.filter((p) => allowedIds.has(p.patientId));
  }, [patients, doctorScopedAppointments]);

  const visibleCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = doctorScopedAppointments.filter((a) => {
      if (!q) return true;
      return (
        a.patientId?.toLowerCase().includes(q) ||
        a.fullName.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        a.referenceId.toLowerCase().includes(q) ||
        a.serviceTitle.toLowerCase().includes(q) ||
        (a.assignedDoctor || "").toLowerCase().includes(q) ||
        (a.diagnosis || "").toLowerCase().includes(q) ||
        (a.medications || "").toLowerCase().includes(q)
      );
    });
    return sortCases(filtered, sortOrder);
  }, [doctorScopedAppointments, query, sortOrder]);

  if (!checked) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-ink-soft">Checking doctor session...</p>
      </div>
    );
  }

  if (!isDoctor) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
        <div className="liquid-glass w-full max-w-md rounded-4xl p-7 sm:p-9">
          <div className="flex items-center justify-between">
            <BrandLogo />
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-3 py-1 text-[11px] font-semibold text-purple-900">
              <Stethoscope className="h-3 w-3" />
              Doctor Only
            </span>
          </div>

          <h1 className="mt-7 text-2xl font-semibold text-ink">Doctor</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
            Sign in with your Doctor passcode to manage patients, cases, and prescribed medications.
          </p>

          <form onSubmit={handleDoctorLogin} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                Doctor passcode
              </span>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Doctor passcode"
                  className="ios-input w-full rounded-2xl py-3 pr-4 pl-10 text-sm text-ink outline-none"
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
              className="liquid-btn w-full rounded-full py-3 text-sm font-medium text-white transition active:scale-[0.98] disabled:opacity-60"
            >
              {signingIn ? "Verifying..." : "Sign in as Doctor"}
            </button>
          </form>
        </div>
      </div>
    );
  }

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
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-purple-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              <Stethoscope className="h-3 w-3" />
              Doctor
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <IosRefreshButton
              refreshing={refreshing}
              onRefresh={() => loadCases(true)}
            />
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-ink-soft hover:bg-black/[0.05] hover:text-ink sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:px-6">
          <IosSegmentedControl
            layoutId="doctor-portal-tabs"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: "rx",
                label: `Cases & Rx (${doctorScopedAppointments.length})`,
                icon: <Pill className="h-3.5 w-3.5" />,
              },
              {
                id: "calendar",
                label: "Calendar & Schedule",
                icon: <Calendar className="h-3.5 w-3.5" />,
              },
              {
                id: "patients",
                label: `Patients (${doctorScopedPatients.length})`,
                icon: <Users className="h-3.5 w-3.5" />,
              },
              {
                id: "revenue",
                label: "Revenue & Payments",
                icon: <BarChart3 className="h-3.5 w-3.5" />,
              },
            ]}
          />

          <IosSelect
            variant="pill"
            align="right"
            prefix="Doctor:"
            ariaLabel="Filter by assigned doctor"
            value={selectedDoctorFilter}
            onChange={setSelectedDoctorFilter}
            options={doctorFilterOptions}
            className="w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto"
            menuClassName="min-w-[240px]"
          />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-7 lg:px-6">
        <IosTabTransition tabKey={`${activeTab}-${selectedDoctorFilter}`}>
          {activeTab === "revenue" ? (
            <RevenueAnalytics
              appointments={doctorScopedAppointments}
              onViewRecord={(appointmentId) =>
                setViewingRecord({ appointmentId, tab: "bill" })
              }
            />
          ) : activeTab === "calendar" ? (
            <DoctorCalendarPanel
              appointments={doctorScopedAppointments}
              entries={availabilityEntries}
              doctors={doctors}
              calendlyUrl={calendlyUrl}
              onEntriesChange={(next) => {
                setAvailabilityEntries(next);
                notifyClinicDataChanged("doctor");
              }}
            />
          ) : activeTab === "patients" ? (
            <DoctorPatientsPanel
              patients={doctorScopedPatients}
              appointments={doctorScopedAppointments}
              onPatientsChange={(next) => {
                setPatients(next);
                notifyClinicDataChanged("doctor");
                void loadCases(false);
              }}
            />
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-sm">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Patient ID (PT-0001), name, phone, medicine..."
                    className="ios-input w-full rounded-full py-2.5 pr-4 pl-10 text-xs text-ink outline-none"
                  />
                </div>

                <IosSelect
                  variant="pill"
                  align="right"
                  prefix="Sort:"
                  ariaLabel="Sort patient cases"
                  value={sortOrder}
                  onChange={(v) => setSortOrder(v as CaseSortOrder)}
                  options={SORT_OPTIONS}
                  className="w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto"
                  menuClassName="min-w-[230px]"
                />
              </div>

              {actionError && (
                <p className="mt-4 rounded-2xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                  {actionError}
                </p>
              )}

              <IosTabTransition tabKey={sortOrder}>
              <div className="mt-6 space-y-4">
                {loading ? (
                  <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
                    Loading patient cases...
                  </div>
                ) : visibleCases.length === 0 ? (
                  <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
                    {doctorScopedAppointments.length === 0
                      ? "No patients assigned yet. Reception must assign a doctor before cases appear here."
                      : "No assigned patient cases match your search."}
                  </div>
                ) : (
                  visibleCases.map((appt) => {
                    const rxList = appt.prescriptions ?? [];
                    const archiveList = appt.prescriptionArchive ?? [];
                    const isExpanded = expandedCaseId === appt.id;
                    const isAdding = addingForId === appt.id;
                    const isEditingCase = editingCaseId === appt.id && caseDraft !== null;
                    const isArchiveOpen = archiveOpenId === appt.id;
                    const isBusy = busyId === appt.id;
                    const billTotal = calculateCaseBill(appt).grandTotal;
                    const isPaid = appt.paymentStatus === "paid";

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
                              <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                                {appt.patientId}
                              </span>
                              <span className="text-sm font-semibold text-ink sm:text-base">
                                {appt.fullName}
                              </span>
                              <span className="rounded-full bg-black/[0.06] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-ink">
                                {appt.status}
                              </span>
                              {appt.assignedDoctor && (
                                <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[10px] font-semibold text-purple-900">
                                  {appt.assignedDoctor}
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  isPaid
                                    ? "bg-emerald-100/90 text-emerald-900"
                                    : "bg-amber-100/90 text-amber-900"
                                }`}
                              >
                                {isPaid
                                  ? `Paid ₹${billTotal.toLocaleString("en-IN")}`
                                  : `Pending ₹${billTotal.toLocaleString("en-IN")}`}
                              </span>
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
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs text-ink-soft">
                                {appt.referenceId}
                              </span>
                              {appt.visitedAt && (
                                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-800">
                                  Visited: {formatShortTime(appt.visitedAt)}
                                </span>
                              )}
                              {(() => {
                                const latestPay =
                                  appt.payments?.[appt.payments.length - 1];
                                return (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                      isPaid
                                        ? "bg-emerald-100/90 text-emerald-900"
                                        : "bg-amber-100/90 text-amber-900"
                                    }`}
                                  >
                                    {isPaid ? (
                                      <CheckCircle2 className="h-3 w-3" />
                                    ) : (
                                      <IndianRupee className="h-3 w-3" />
                                    )}
                                    {isPaid
                                      ? `Paid ₹${billTotal.toLocaleString("en-IN")}${latestPay ? ` · ${formatShortTime(latestPay.recordedAt)}` : ""}`
                                      : `Pending ₹${billTotal.toLocaleString("en-IN")}`}
                                  </span>
                                );
                              })()}
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  appt.billSentStatus === "sent"
                                    ? "bg-sky-100/90 text-sky-900"
                                    : "bg-black/[0.05] text-ink-soft"
                                }`}
                              >
                                {appt.billSentStatus === "sent"
                                  ? `✓ Bill Sent${appt.billSentAt ? ` · ${formatShortTime(appt.billSentAt)}` : ""}`
                                  : "Bill Not Sent"}
                              </span>
                            </div>

                            <h2 className="text-lg font-semibold text-ink">
                              {appt.fullName}{" "}
                              <span className="text-sm font-normal text-ink-soft">
                                · {appt.phone}
                              </span>
                            </h2>

                            <p className="text-sm font-medium text-ink">
                              {appt.customIssue || appt.serviceTitle}
                              {appt.diagnosis ? ` — ${appt.diagnosis}` : ""}
                            </p>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5" />
                                {appt.confirmedDate || appt.preferredDate || "Date TBD"}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5" />
                                {appt.confirmedTime || appt.preferredTime || "Flexible"}
                              </span>
                              {appt.revisitDate && (
                                <span className="font-semibold text-orange-700">
                                  Re-visit: {appt.revisitDate}
                                  {appt.revisitReason ? ` (${appt.revisitReason})` : ""}
                                </span>
                              )}
                            </div>

                            {appt.medicalAlerts && appt.medicalAlerts.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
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
                          </div>

                          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
                            <div className="w-full sm:w-44">
                              <IosSelect
                                variant="pill"
                                align="right"
                                prefix="Status:"
                                ariaLabel={`Change status for ${appt.fullName}`}
                                disabled={isBusy}
                                value={appt.status}
                                onChange={(v) =>
                                  handleQuickStatusChange(
                                    appt.id,
                                    v as AppointmentStatus
                                  )
                                }
                                options={STATUS_OPTIONS}
                                className="w-full [&>button]:w-full"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => openCaseEditor(appt)}
                              aria-pressed={isEditingCase}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition active:scale-[0.97] ${
                                isEditingCase
                                  ? "bg-ink text-white shadow-md ring-2 ring-ink/20"
                                  : "liquid-pill text-ink hover:bg-white"
                              }`}
                            >
                              <ClipboardEdit
                                className={`h-3.5 w-3.5 ${
                                  isEditingCase ? "text-white" : "text-accent"
                                }`}
                              />
                              {isEditingCase ? "Close Editor" : "Edit Case"}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingRx(null);
                                setMedForm(EMPTY_MED);
                                setAddingForId(isAdding ? null : appt.id);
                              }}
                              aria-pressed={isAdding}
                              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition active:scale-[0.97] ${
                                isAdding
                                  ? "bg-ink shadow-md ring-2 ring-ink/20"
                                  : "liquid-btn"
                              }`}
                            >
                              {isAdding ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                              {isAdding ? "Cancel" : "Add Medicine"}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setViewingRecord({
                                  appointmentId: appt.id,
                                  tab: "rx",
                                })
                              }
                              aria-pressed={viewingRecord?.appointmentId === appt.id}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition active:scale-[0.97] ${
                                viewingRecord?.appointmentId === appt.id
                                  ? "bg-ink text-white shadow-md ring-2 ring-ink/20"
                                  : "liquid-pill text-ink hover:bg-white"
                              }`}
                            >
                              <Eye
                                className={`h-3.5 w-3.5 ${
                                  viewingRecord?.appointmentId === appt.id
                                    ? "text-white"
                                    : "text-accent"
                                }`}
                              />
                              View Bill &amp; Rx
                            </button>
                          </div>
                        </div>

                        {/* Full Doctor Case Editor (Everything Editable) */}
                        <IosCollapse open={isEditingCase}>
                          {caseDraft && (
                            <div className="mt-4 space-y-4 rounded-2xl border border-black/[0.08] bg-white/85 p-4">
                              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                <div>
                                  <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                    Case Status
                                  </span>
                                  <IosSelect
                                    value={caseDraft.status}
                                    onChange={(v) =>
                                      setCaseDraft({
                                        ...caseDraft,
                                        status: v as AppointmentStatus,
                                      })
                                    }
                                    options={STATUS_OPTIONS}
                                  />
                                </div>
                                <label className="block">
                                  <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                    Visit Date
                                  </span>
                                  <input
                                    type="date"
                                    value={caseDraft.confirmedDate}
                                    onChange={(e) =>
                                      setCaseDraft({
                                        ...caseDraft,
                                        confirmedDate: e.target.value,
                                      })
                                    }
                                    className={inputCls}
                                  />
                                </label>
                                <label className="block">
                                  <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                    Visit Time
                                  </span>
                                  <input
                                    value={caseDraft.confirmedTime}
                                    onChange={(e) =>
                                      setCaseDraft({
                                        ...caseDraft,
                                        confirmedTime: e.target.value,
                                      })
                                    }
                                    placeholder="e.g., 10:30 AM"
                                    className={inputCls}
                                  />
                                </label>
                                <label className="block sm:col-span-2 lg:col-span-3">
                                  <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                    Patient&apos;s Current Problem / Reason for Visit
                                  </span>
                                  <input
                                    value={caseDraft.problemReason}
                                    onChange={(e) =>
                                      setCaseDraft({
                                        ...caseDraft,
                                        problemReason: e.target.value,
                                      })
                                    }
                                    placeholder="e.g., Severe molar pain, swollen gums, chipped front tooth..."
                                    className={inputCls}
                                  />
                                </label>
                                <label className="block sm:col-span-2 lg:col-span-3">
                                  <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                    Clinical Diagnosis
                                  </span>
                                  <input
                                    value={caseDraft.diagnosis}
                                    onChange={(e) =>
                                      setCaseDraft({
                                        ...caseDraft,
                                        diagnosis: e.target.value,
                                      })
                                    }
                                    placeholder="e.g., #46 deep caries with acute pulpitis"
                                    className={inputCls}
                                  />
                                </label>
                                <label className="block">
                                  <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                    Next Re-visit Date
                                  </span>
                                  <input
                                    type="date"
                                    value={caseDraft.revisitDate}
                                    onChange={(e) =>
                                      setCaseDraft({
                                        ...caseDraft,
                                        revisitDate: e.target.value,
                                      })
                                    }
                                    className={inputCls}
                                  />
                                </label>
                                <label className="block sm:col-span-2">
                                  <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                    Re-visit Purpose
                                  </span>
                                  <input
                                    value={caseDraft.revisitReason}
                                    onChange={(e) =>
                                      setCaseDraft({
                                        ...caseDraft,
                                        revisitReason: e.target.value,
                                      })
                                    }
                                    placeholder="e.g., RCT 2nd sitting, Suture removal"
                                    className={inputCls}
                                  />
                                </label>
                              </div>

                              <div>
                                <p className="mb-1.5 text-[11px] font-medium text-ink-soft">
                                  Medical Alerts
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {MEDICAL_ALERTS.map((alert) => {
                                    const active = caseDraft.medicalAlerts.includes(alert);
                                    return (
                                      <button
                                        key={alert}
                                        type="button"
                                        onClick={() =>
                                          setCaseDraft({
                                            ...caseDraft,
                                            medicalAlerts: active
                                              ? caseDraft.medicalAlerts.filter((a) => a !== alert)
                                              : [...caseDraft.medicalAlerts, alert],
                                          })
                                        }
                                        className={`rounded-full px-3 py-1 text-[11px] font-medium transition active:scale-[0.97] ${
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

                              <DentalChart
                                value={caseDraft.dentalChart}
                                onChange={(next) =>
                                  setCaseDraft({ ...caseDraft, dentalChart: next })
                                }
                              />

                              <label className="block">
                                <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                  Clinical Notes
                                </span>
                                <textarea
                                  rows={2}
                                  value={caseDraft.clinicNotes}
                                  onChange={(e) =>
                                    setCaseDraft({
                                      ...caseDraft,
                                      clinicNotes: e.target.value,
                                    })
                                  }
                                  className={inputCls}
                                />
                              </label>

                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleSaveCase(appt.id)}
                                  className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium text-white transition active:scale-[0.97] disabled:opacity-50"
                                >
                                  <Save className="h-3.5 w-3.5" />
                                  {isBusy ? "Saving..." : "Save All Case Updates"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCaseId(null);
                                    setCaseDraft(null);
                                  }}
                                  className="liquid-pill rounded-full px-4 py-2 text-xs font-medium text-ink"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </IosCollapse>

                        {/* Prescribed Medications Section */}
                        <div className="mt-4 rounded-2xl bg-purple-50/60 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-purple-950">
                              <Pill className="h-3.5 w-3.5 text-purple-700" />
                              Active Prescriptions ({rxList.length})
                            </p>
                            {archiveList.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setArchiveOpenId(isArchiveOpen ? null : appt.id)
                                }
                                className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-purple-900 ring-1 ring-purple-200 transition active:scale-[0.97]"
                              >
                                <Archive className="h-3 w-3" />
                                {isArchiveOpen
                                  ? "Hide Legal Rx Archive"
                                  : `Legal Rx Archive (${archiveList.length})`}
                              </button>
                            )}
                          </div>

                          {rxList.length === 0 ? (
                            <p className="mt-2 text-xs text-ink-soft">
                              {appt.medications || "No medications prescribed yet."}
                            </p>
                          ) : (
                            <ul className="mt-2.5 space-y-2">
                              {rxList.map((item) => {
                                const isEditingThis =
                                  editingRx?.appointmentId === appt.id &&
                                  editingRx.rxId === item.id;

                                if (isEditingThis) {
                                  return (
                                    <li
                                      key={item.id}
                                      className="rounded-2xl bg-white p-4 ring-1 ring-purple-200"
                                    >
                                      <form
                                        onSubmit={(e) =>
                                          handleUpdateMedication(appt.id, item.id, e)
                                        }
                                        className="space-y-3"
                                      >
                                        {renderMedFormFields(false)}
                                        <div className="flex gap-2 pt-1">
                                          <button
                                            type="submit"
                                            disabled={isBusy}
                                            className="liquid-btn inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-medium text-white transition active:scale-[0.97]"
                                          >
                                            <Save className="h-3.5 w-3.5" />
                                            Save &amp; Archive Old Rx
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditingRx(null)}
                                            className="liquid-pill rounded-full px-3.5 py-1.5 text-xs font-medium text-ink"
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      </form>
                                    </li>
                                  );
                                }

                                const scheduleStr =
                                  item.morning !== undefined ||
                                  item.afternoon !== undefined ||
                                  item.night !== undefined
                                    ? `${item.morning ? "Morning" : ""}${item.morning && (item.afternoon || item.night) ? " · " : ""}${item.afternoon ? "Afternoon" : ""}${item.afternoon && item.night ? " · " : ""}${item.night ? "Night" : ""}`
                                    : "";

                                return (
                                  <li
                                    key={item.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs ring-1 ring-black/[0.05]"
                                  >
                                    <div className="space-y-0.5">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {item.medicineType && (
                                          <span className="rounded-md bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-900">
                                            {item.medicineType}
                                          </span>
                                        )}
                                        <span className="font-semibold text-ink">
                                          {item.medicine}
                                        </span>
                                        {item.dosage && (
                                          <span className="text-ink-soft">({item.dosage})</span>
                                        )}
                                        <span className="rounded-md bg-black/[0.05] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                                          {item.frequency}
                                        </span>
                                        {item.mealTiming && (
                                          <span className="text-[11px] font-medium text-accent">
                                            {item.mealTiming}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[11px] text-ink-soft">
                                        {[
                                          scheduleStr,
                                          item.duration,
                                          item.purpose ? `Use: ${item.purpose}` : "",
                                          item.instructions,
                                        ]
                                          .filter(Boolean)
                                          .join(" · ")}{" "}
                                        — by {item.prescribedBy}
                                      </p>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => startEditingRx(appt.id, item)}
                                        className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-medium text-ink transition hover:bg-black/[0.1] active:scale-[0.97]"
                                      >
                                        <Edit3 className="h-3 w-3" />
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          handleDeleteMedication(appt.id, item.id)
                                        }
                                        className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 transition hover:bg-red-100 active:scale-[0.97]"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                        Delete
                                      </button>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          )}

                          {/* Add New Medication Animated Drawer */}
                          <IosCollapse open={isAdding}>
                            <form
                              onSubmit={(e) => handleAddMedication(appt.id, e)}
                              className="mt-3 space-y-3 rounded-2xl bg-white p-4 ring-1 ring-purple-200"
                            >
                              {renderMedFormFields(true)}
                              <div className="flex justify-end pt-1">
                                <button
                                  type="submit"
                                  disabled={isBusy}
                                  className="liquid-btn rounded-full px-5 py-2 text-xs font-medium text-white transition active:scale-[0.97] disabled:opacity-50"
                                >
                                  {isBusy ? "Saving..." : "Prescribe Medicine"}
                                </button>
                              </div>
                            </form>
                          </IosCollapse>

                          {/* Immutable Legal Archive of Old/Superseded Prescriptions */}
                          <IosCollapse open={isArchiveOpen && archiveList.length > 0}>
                            <div className="mt-3 rounded-xl border border-purple-200/80 bg-white/90 p-3.5">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-900">
                                Archived Old Prescriptions (Immutable Legal Record)
                              </p>
                              <ul className="mt-2 space-y-1.5 text-xs text-ink-soft">
                                {archiveList.map((entry, idx) => (
                                  <li
                                    key={`${entry.archivedAt}-${idx}`}
                                    className="rounded-lg bg-zinc-50 px-3 py-2"
                                  >
                                    <span className="font-semibold uppercase text-ink">
                                      [{entry.action}]
                                    </span>{" "}
                                    {entry.previousItem.medicineType || "Med"}:{" "}
                                    <strong className="text-ink">
                                      {entry.previousItem.medicine}
                                    </strong>{" "}
                                    {entry.previousItem.dosage} ({entry.previousItem.frequency},{" "}
                                    {entry.previousItem.duration})
                                    <span className="block text-[10px] text-ink-soft">
                                      Archived {formatShortTime(entry.archivedAt)} by{" "}
                                      {entry.changedBy}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </IosCollapse>
                        </div>

                        {/* Patient Reports & Scans (Upload, View In-Site, Download, Delete) */}
                        <PatientReportsSection
                          appointment={appt}
                          canEdit
                          onAppointmentUpdated={(updated) => {
                            setAppointments((prev) =>
                              prev.map((a) => (a.id === updated.id ? updated : a))
                            );
                            notifyClinicDataChanged("doctor");
                          }}
                        />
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

      {/* View-only Bill & Prescription sheet for Doctor (no Print button) */}
      <DoctorRecordViewerModal
        appointment={
          viewingRecord
            ? appointments.find((a) => a.id === viewingRecord.appointmentId) ??
              null
            : null
        }
        tab={viewingRecord?.tab ?? "rx"}
        onTabChange={(tab) =>
          setViewingRecord((prev) => (prev ? { ...prev, tab } : null))
        }
        onClose={() => setViewingRecord(null)}
      />
    </div>
  );
}
