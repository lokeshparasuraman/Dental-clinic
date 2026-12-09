/**
 * Dedicated Doctor Admin Route (`/doctor`).
 * Strictly requires `role === "doctor"` to add, edit, or delete prescribed
 * medications for any patient case. Cases are sorted chronologically by date & time
 * and indexed by permanent unique Patient ID (`PT-XXXX`).
 */
'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  Clock,
  Edit3,
  FileText,
  Lock,
  LogOut,
  Pill,
  Plus,
  RefreshCw,
  Save,
  Search,
  Stethoscope,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "../BrandLogo";
import type {
  PrescriptionItem,
  StoredAppointment,
} from "../../lib/appointmentsStore";
import type { PatientRecord } from "../../lib/patientsStore";
import { sortCases, type CaseSortOrder } from "../../lib/sortCases";
import { DoctorPatientsPanel } from "./DoctorPatientsPanel";
import { IosSelect } from "../ui/IosSelect";
import { IosSegmentedControl } from "../ui/IosSegmentedControl";

const SORT_OPTIONS = [
  { value: "schedule-asc", label: "Date & Time (Earliest)" },
  { value: "schedule-desc", label: "Date & Time (Latest)" },
  { value: "created-desc", label: "Newest Booked" },
  { value: "patient-id", label: "Patient ID (PT-0001 →)" },
];

interface MedFormState {
  medicine: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  markOnMedication: boolean;
}

const EMPTY_MED: MedFormState = {
  medicine: "",
  dosage: "",
  frequency: "1-0-1",
  duration: "5 days",
  instructions: "After food",
  markOnMedication: true,
};

const inputCls =
  "ios-input w-full rounded-xl px-3 py-2 text-xs text-ink outline-none";

export function DoctorPortal() {
  const [checked, setChecked] = useState(false);
  const [isDoctor, setIsDoctor] = useState(false);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<"rx" | "patients">("rx");
  const [appointments, setAppointments] = useState<StoredAppointment[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<CaseSortOrder>("schedule-asc");

  // Active medication editor per appointment
  const [addingForId, setAddingForId] = useState<string | null>(null);
  const [editingRx, setEditingRx] = useState<{
    appointmentId: string;
    rxId: string;
  } | null>(null);
  const [medForm, setMedForm] = useState<MedFormState>(EMPTY_MED);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadCases = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const [apptRes, patRes] = await Promise.all([
        fetch("/api/appointments", { cache: "no-store" }),
        fetch("/api/doctor/patients", { cache: "no-store" }),
      ]);
      if (apptRes.ok) {
        const data = (await apptRes.json()) as { appointments: StoredAppointment[] };
        setAppointments(data.appointments ?? []);
      }
      if (patRes.ok) {
        const pData = (await patRes.json()) as { patients: PatientRecord[] };
        setPatients(pData.patients ?? []);
      }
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
    setMedForm({
      medicine: item.medicine,
      dosage: item.dosage,
      frequency: item.frequency,
      duration: item.duration,
      instructions: item.instructions || "",
      markOnMedication: false,
    });
  }

  const visibleCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = appointments.filter((a) => {
      if (!q) return true;
      return (
        a.patientId?.toLowerCase().includes(q) ||
        a.fullName.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        a.referenceId.toLowerCase().includes(q) ||
        a.serviceTitle.toLowerCase().includes(q) ||
        (a.diagnosis || "").toLowerCase().includes(q) ||
        (a.medications || "").toLowerCase().includes(q)
      );
    });
    return sortCases(filtered, sortOrder);
  }, [appointments, query, sortOrder]);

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

          <h1 className="mt-7 text-2xl font-semibold text-ink">
            Doctor Portal
          </h1>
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
              className="liquid-btn w-full rounded-full py-3 text-sm font-medium text-white disabled:opacity-60"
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
      <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 lg:px-6">
          <div className="flex items-center gap-2.5">
            <BrandLogo />
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-700 px-3 py-0.5 text-[11px] font-semibold text-white">
              <Stethoscope className="h-3 w-3" />
              Doctor Portal
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadCases(true)}
              disabled={refreshing}
              className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-ink"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-ink-soft hover:text-ink"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-5 pb-3 lg:px-6">
          <IosSegmentedControl
            layoutId="doctor-portal-tabs"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: "rx",
                label: `Prescriptions & Cases (${appointments.length})`,
                icon: <Pill className="h-3.5 w-3.5" />,
              },
              {
                id: "patients",
                label: `Patients List (${patients.length})`,
                icon: <Users className="h-3.5 w-3.5" />,
              },
            ]}
          />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-7 lg:px-6">
        {activeTab === "patients" ? (
          <DoctorPatientsPanel
            patients={patients}
            appointments={appointments}
            onPatientsChange={setPatients}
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
              placeholder="Search by Patient ID (PT-0001), name, phone, medicine..."
              className="w-full rounded-full border border-black/10 bg-white/80 py-2.5 pr-4 pl-10 text-xs text-ink outline-none focus:border-accent focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <IosSelect
              variant="pill"
              align="right"
              prefix="Sort:"
              ariaLabel="Sort patient cases"
              value={sortOrder}
              onChange={(v) => setSortOrder(v as CaseSortOrder)}
              options={SORT_OPTIONS}
              menuClassName="min-w-[230px]"
            />
          </div>
        </div>

        {actionError && (
          <p className="mt-4 rounded-2xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
            {actionError}
          </p>
        )}

        <div className="mt-6 space-y-4">
          {loading ? (
            <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
              Loading patient cases...
            </div>
          ) : visibleCases.length === 0 ? (
            <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
              No patient cases match your search.
            </div>
          ) : (
            visibleCases.map((appt) => {
              const rxList = appt.prescriptions ?? [];
              const isAdding = addingForId === appt.id;
              const isBusy = busyId === appt.id;

              return (
                <article key={appt.id} className="liquid-glass rounded-3xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                          {appt.patientId}
                        </span>
                        <span className="font-mono text-xs text-ink-soft">
                          {appt.referenceId}
                        </span>
                        <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-semibold uppercase text-ink">
                          {appt.status}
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

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRx(null);
                          setMedForm(EMPTY_MED);
                          setAddingForId(isAdding ? null : appt.id);
                        }}
                        className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium text-white"
                      >
                        {isAdding ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        {isAdding ? "Cancel" : "Add Medicine"}
                      </button>

                      <Link
                        href={`/reception/print/${encodeURIComponent(appt.id)}?type=rx`}
                        target="_blank"
                        className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium text-ink"
                      >
                        <FileText className="h-3.5 w-3.5 text-accent" />
                        Print Rx
                      </Link>
                    </div>
                  </div>

                  {/* Prescribed Medications List (Doctor Edit / Delete) */}
                  <div className="mt-4 rounded-2xl bg-purple-50/60 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-purple-950">
                      <Pill className="h-3.5 w-3.5 text-purple-700" />
                      Prescribed Medications ({rxList.length})
                    </p>

                    {rxList.length === 0 ? (
                      <p className="mt-2 text-xs text-ink-soft">
                        {appt.medications
                          ? `Legacy note: ${appt.medications}`
                          : "No medications prescribed yet. Click \"Add Medicine\" above."}
                      </p>
                    ) : (
                      <ul className="mt-2.5 space-y-2">
                        {rxList.map((item) => {
                          const isEditingThis =
                            editingRx?.appointmentId === appt.id &&
                            editingRx.rxId === item.id;

                          if (isEditingThis) {
                            return (
                              <li key={item.id} className="rounded-xl bg-white p-3 ring-1 ring-purple-200">
                                <form
                                  onSubmit={(e) => handleUpdateMedication(appt.id, item.id, e)}
                                  className="grid gap-2 sm:grid-cols-5"
                                >
                                  <input
                                    required
                                    value={medForm.medicine}
                                    onChange={(e) =>
                                      setMedForm({ ...medForm, medicine: e.target.value })
                                    }
                                    placeholder="Medicine name"
                                    className={inputCls}
                                  />
                                  <input
                                    value={medForm.dosage}
                                    onChange={(e) =>
                                      setMedForm({ ...medForm, dosage: e.target.value })
                                    }
                                    placeholder="Dosage (e.g. 500mg)"
                                    className={inputCls}
                                  />
                                  <input
                                    value={medForm.frequency}
                                    onChange={(e) =>
                                      setMedForm({ ...medForm, frequency: e.target.value })
                                    }
                                    placeholder="Frequency (1-0-1)"
                                    className={inputCls}
                                  />
                                  <input
                                    value={medForm.duration}
                                    onChange={(e) =>
                                      setMedForm({ ...medForm, duration: e.target.value })
                                    }
                                    placeholder="Duration (5 days)"
                                    className={inputCls}
                                  />
                                  <input
                                    value={medForm.instructions}
                                    onChange={(e) =>
                                      setMedForm({ ...medForm, instructions: e.target.value })
                                    }
                                    placeholder="Instructions"
                                    className={inputCls}
                                  />
                                  <div className="flex gap-2 sm:col-span-5">
                                    <button
                                      type="submit"
                                      disabled={isBusy}
                                      className="liquid-btn inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-medium text-white"
                                    >
                                      <Save className="h-3.5 w-3.5" />
                                      Save Change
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

                          return (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs ring-1 ring-black/[0.05]"
                            >
                              <div>
                                <p className="font-semibold text-ink">
                                  {item.medicine}{" "}
                                  {item.dosage && (
                                    <span className="font-normal text-ink-soft">
                                      ({item.dosage})
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-ink-soft">
                                  {[item.frequency, item.duration, item.instructions]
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
                                  className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-black/[0.1]"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteMedication(appt.id, item.id)}
                                  className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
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

                    {/* Add Medication Inline Form */}
                    {isAdding && (
                      <form
                        onSubmit={(e) => handleAddMedication(appt.id, e)}
                        className="mt-3 grid gap-2 rounded-xl bg-white p-3.5 ring-1 ring-purple-200 sm:grid-cols-5"
                      >
                        <input
                          required
                          value={medForm.medicine}
                          onChange={(e) =>
                            setMedForm({ ...medForm, medicine: e.target.value })
                          }
                          placeholder="Medicine (e.g. Amoxicillin)"
                          className={inputCls}
                        />
                        <input
                          value={medForm.dosage}
                          onChange={(e) =>
                            setMedForm({ ...medForm, dosage: e.target.value })
                          }
                          placeholder="Dosage (e.g. 500mg)"
                          className={inputCls}
                        />
                        <input
                          value={medForm.frequency}
                          onChange={(e) =>
                            setMedForm({ ...medForm, frequency: e.target.value })
                          }
                          placeholder="Frequency (1-0-1)"
                          className={inputCls}
                        />
                        <input
                          value={medForm.duration}
                          onChange={(e) =>
                            setMedForm({ ...medForm, duration: e.target.value })
                          }
                          placeholder="Duration (5 days)"
                          className={inputCls}
                        />
                        <input
                          value={medForm.instructions}
                          onChange={(e) =>
                            setMedForm({ ...medForm, instructions: e.target.value })
                          }
                          placeholder="Instructions (After food)"
                          className={inputCls}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 sm:col-span-5">
                          <label className="inline-flex items-center gap-2 text-xs text-ink">
                            <input
                              type="checkbox"
                              checked={medForm.markOnMedication}
                              onChange={(e) =>
                                setMedForm({
                                  ...medForm,
                                  markOnMedication: e.target.checked,
                                })
                              }
                            />
                            Also mark case status as &ldquo;On Medication&rdquo;
                          </label>
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="liquid-btn rounded-full px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                          >
                            {isBusy ? "Saving..." : "Prescribe Medicine"}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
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
