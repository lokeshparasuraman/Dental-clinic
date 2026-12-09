/**
 * Doctor-only Patients List with full CRUD (`Create`, `Read`, `Update`, `Delete`)
 * rendered inside `/doctor`. Connected to `/api/doctor/patients` and linked with
 * each patient's appointment history by permanent `patientId` (`PT-XXXX`).
 */
'use client';

import { FormEvent, useMemo, useState } from "react";
import {
  AlertTriangle,
  Edit3,
  History,
  Phone,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { PatientRecord } from "../../lib/patientsStore";
import { parsePatientIdNumber } from "../../lib/sortCases";
import type { StoredAppointment } from "../../lib/appointmentsStore";
import { IosSelect } from "../ui/IosSelect";
import { IosCollapse } from "../ui/IosMotion";

const ALERT_OPTIONS = [
  "Diabetes",
  "High BP",
  "Drug Allergy",
  "Blood Thinners",
  "Asthma",
  "Heart Condition",
  "Pregnancy",
] as const;

const BLOOD_GROUPS = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

interface PatientFormDraft {
  fullName: string;
  phone: string;
  email: string;
  age: string;
  gender: "" | "Male" | "Female" | "Other";
  bloodGroup: string;
  address: string;
  medicalAlerts: string[];
  notes: string;
}

const EMPTY_FORM: PatientFormDraft = {
  fullName: "",
  phone: "",
  email: "",
  age: "",
  gender: "",
  bloodGroup: "",
  address: "",
  medicalAlerts: [],
  notes: "",
};

const inputCls =
  "ios-input w-full rounded-xl px-3 py-2 text-xs text-ink outline-none";

interface DoctorPatientsPanelProps {
  patients: PatientRecord[];
  appointments: StoredAppointment[];
  onPatientsChange: (next: PatientRecord[]) => void;
}

export function DoctorPatientsPanel({
  patients,
  appointments,
  onPatientsChange,
}: DoctorPatientsPanelProps) {
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [form, setForm] = useState<PatientFormDraft>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visitsByPatientId = useMemo(() => {
    const map = new Map<string, StoredAppointment[]>();
    for (const appt of appointments) {
      if (!appt.patientId) continue;
      const list = map.get(appt.patientId) ?? [];
      list.push(appt);
      map.set(appt.patientId, list);
    }
    return map;
  }, [appointments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? patients
      : patients.filter(
          (p) =>
            p.patientId.toLowerCase().includes(q) ||
            p.fullName.toLowerCase().includes(q) ||
            p.phone.toLowerCase().includes(q) ||
            (p.bloodGroup || "").toLowerCase().includes(q) ||
            (p.address || "").toLowerCase().includes(q) ||
            (p.medicalAlerts ?? []).some((a) => a.toLowerCase().includes(q))
        );
    return [...list].sort(
      (a, b) => parsePatientIdNumber(a.patientId) - parsePatientIdNumber(b.patientId)
    );
  }, [patients, search]);

  function toggleAlert(alert: string) {
    setForm((prev) => ({
      ...prev,
      medicalAlerts: prev.medicalAlerts.includes(alert)
        ? prev.medicalAlerts.filter((a) => a !== alert)
        : [...prev.medicalAlerts, alert],
    }));
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/doctor/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create patient.");
        return;
      }
      onPatientsChange([data.patient, ...patients]);
      setForm(EMPTY_FORM);
      setShowCreate(false);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(p: PatientRecord) {
    setShowCreate(false);
    setConfirmDeleteId(null);
    setError(null);
    setEditingId(p.patientId);
    setForm({
      fullName: p.fullName,
      phone: p.phone,
      email: p.email || "",
      age: p.age !== undefined ? String(p.age) : "",
      gender: p.gender || "",
      bloodGroup: p.bloodGroup || "",
      address: p.address || "",
      medicalAlerts: [...(p.medicalAlerts ?? [])],
      notes: p.notes || "",
    });
  }

  async function handleUpdate(patientId: string, e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/doctor/patients/${encodeURIComponent(patientId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update patient.");
        return;
      }
      onPatientsChange(
        patients.map((p) => (p.patientId === patientId ? data.patient : p))
      );
      setEditingId(null);
      setForm(EMPTY_FORM);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(patientId: string) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/doctor/patients/${encodeURIComponent(patientId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not delete patient.");
        return;
      }
      onPatientsChange(patients.filter((p) => p.patientId !== patientId));
      setConfirmDeleteId(null);
    } finally {
      setSaving(false);
    }
  }

  const renderFormFields = () => (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Full Name *
          </span>
          <input
            required
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            placeholder="e.g., Priya Raman"
            className={inputCls}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Phone Number *
          </span>
          <input
            required
            type="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="+91 98422 00000"
            className={inputCls}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Email
          </span>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="patient@example.com"
            className={inputCls}
          />
        </label>

        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">Age</span>
            <input
              type="number"
              min={0}
              max={120}
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              placeholder="32"
              className={inputCls}
            />
          </label>
          <div className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">Gender</span>
            <IosSelect
              value={form.gender}
              onChange={(v) =>
                setForm({
                  ...form,
                  gender: v as PatientFormDraft["gender"],
                })
              }
              options={[
                { value: "", label: "—" },
                { value: "Female", label: "Female" },
                { value: "Male", label: "Male" },
                { value: "Other", label: "Other" },
              ]}
              menuClassName="min-w-[130px]"
            />
          </div>
          <div className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">Blood</span>
            <IosSelect
              value={form.bloodGroup}
              onChange={(v) => setForm({ ...form, bloodGroup: v })}
              options={BLOOD_GROUPS.map((bg) => ({ value: bg, label: bg || "—" }))}
              align="right"
              menuClassName="min-w-[110px]"
            />
          </div>
        </div>

        <label className="block sm:col-span-2">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Address
          </span>
          <input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="Dharmapuri, Tamil Nadu"
            className={inputCls}
          />
        </label>

        <label className="block sm:col-span-2">
          <span className="mb-1 block text-[11px] font-medium text-ink-soft">
            Doctor Notes / Clinical Summary
          </span>
          <input
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Allergies, ongoing conditions, dental history..."
            className={inputCls}
          />
        </label>
      </div>

      <div>
        <p className="mb-1.5 text-[11px] font-medium text-ink-soft">
          Medical Alerts
        </p>
        <div className="flex flex-wrap gap-1.5">
          {ALERT_OPTIONS.map((alert) => {
            const active = form.medicalAlerts.includes(alert);
            return (
              <button
                key={alert}
                type="button"
                onClick={() => toggleAlert(alert)}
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
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Patient ID (PT-0001), name, phone, blood group..."
            className="w-full rounded-full border border-black/10 bg-white/80 py-2.5 pr-4 pl-10 text-xs text-ink outline-none focus:border-accent focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-ink-soft">
            {filtered.length} patient{filtered.length === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setError(null);
              setForm(EMPTY_FORM);
              setShowCreate((v) => !v);
            }}
            className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium text-white"
          >
            {showCreate ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showCreate ? "Close" : "Add Patient"}
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {/* Create Patient Form */}
      <IosCollapse open={showCreate}>
        <form onSubmit={handleCreate} className="liquid-glass rounded-3xl p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-ink">
            Add New Patient Record
          </h2>
          {renderFormFields()}
          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium text-white transition active:scale-[0.97] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Creating..." : "Create Patient"}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="liquid-pill rounded-full px-4 py-2 text-xs font-medium text-ink"
            >
              Cancel
            </button>
          </div>
        </form>
      </IosCollapse>

      {/* Patients List */}
      {filtered.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
          No patient records found. Add a patient above or wait for website bookings.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const visits = visitsByPatientId.get(p.patientId) ?? [];
            const isEditing = editingId === p.patientId;
            const showHistory = historyId === p.patientId;
            const confirmingDelete = confirmDeleteId === p.patientId;

            return (
              <article key={p.patientId} className="liquid-glass rounded-3xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {p.patientId}
                      </span>
                      <h3 className="text-base font-semibold text-ink">{p.fullName}</h3>
                      <a
                        href={`tel:${p.phone.replace(/\s+/g, "")}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        {p.phone}
                      </a>
                      {p.bloodGroup && (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                          {p.bloodGroup}
                        </span>
                      )}
                      <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-ink-soft">
                        {visits.length} case{visits.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-soft">
                      {p.age !== undefined && <span>Age: {p.age}</span>}
                      {p.gender && <span>{p.gender}</span>}
                      {p.email && <span>{p.email}</span>}
                      {p.address && <span>{p.address}</span>}
                    </div>

                    {p.medicalAlerts && p.medicalAlerts.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" /> Alerts:
                        </span>
                        {p.medicalAlerts.map((a) => (
                          <span
                            key={a}
                            className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-900"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    )}

                    {p.notes && (
                      <p className="text-xs text-ink-soft">
                        <span className="font-semibold text-ink">Notes:</span> {p.notes}
                      </p>
                    )}
                  </div>

                  {/* CRUD Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {visits.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryId(showHistory ? null : p.patientId)
                        }
                        className="liquid-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-ink"
                      >
                        <History className="h-3.5 w-3.5" />
                        {showHistory ? "Hide Cases" : "Cases"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        isEditing ? setEditingId(null) : startEdit(p)
                      }
                      className="liquid-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-ink"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {isEditing ? "Close" : "Edit"}
                    </button>

                    {confirmingDelete ? (
                      <div className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleDelete(p.patientId)}
                          className="font-semibold text-red-700 hover:underline"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="ml-1 text-ink-soft hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.patientId)}
                        className="inline-flex items-center gap-1 rounded-full bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Edit Patient Form */}
                <IosCollapse open={isEditing}>
                  <form
                    onSubmit={(e) => handleUpdate(p.patientId, e)}
                    className="mt-4 rounded-2xl border border-black/[0.08] bg-white/85 p-4"
                  >
                    {renderFormFields()}
                    <div className="mt-4 flex gap-2">
                      <button
                        type="submit"
                        disabled={saving}
                        className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium text-white transition active:scale-[0.97] disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {saving ? "Saving..." : "Save Changes"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="liquid-pill rounded-full px-4 py-2 text-xs font-medium text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </IosCollapse>

                {/* Complete Patient Visit & Medication History (Including Archived Legal Prescriptions) */}
                <IosCollapse open={showHistory && visits.length > 0}>
                  <div className="mt-4 space-y-2.5 border-t border-black/[0.06] pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                      Complete Visit &amp; Medication History ({visits.length} visit
                      {visits.length === 1 ? "" : "s"})
                    </p>
                    {visits.map((v) => {
                      const activeRx = v.prescriptions ?? [];
                      const archivedRx = v.prescriptionArchive ?? [];
                      return (
                        <div
                          key={v.id}
                          className="space-y-1.5 rounded-2xl bg-white/80 p-3.5 text-xs ring-1 ring-black/[0.05]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-ink">
                              {v.customIssue || v.serviceTitle}{" "}
                              <span className="font-mono font-normal text-ink-soft">
                                ({v.referenceId})
                              </span>
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-soft">
                              <span className="rounded-full bg-black/[0.05] px-2 py-0.5 font-semibold uppercase text-ink">
                                {v.status}
                              </span>
                              <span>
                                Visit: {v.confirmedDate || v.preferredDate || v.createdAt.slice(0, 10)}{" "}
                                {v.confirmedTime ? `at ${v.confirmedTime}` : ""}
                              </span>
                            </div>
                          </div>

                          {v.diagnosis && (
                            <p className="text-ink-soft">
                              <strong className="text-ink">Diagnosis:</strong> {v.diagnosis}
                            </p>
                          )}

                          {activeRx.length > 0 ? (
                            <div className="rounded-xl bg-purple-50/70 px-3 py-2 text-[11px] text-purple-950">
                              <p className="font-semibold">Prescribed Medications:</p>
                              <ul className="mt-1 space-y-0.5">
                                {activeRx.map((rx) => (
                                  <li key={rx.id}>
                                    • [{rx.medicineType || "Med"}] <strong>{rx.medicine}</strong>{" "}
                                    {rx.dosage} ({rx.frequency}, {rx.mealTiming || "After Food"},{" "}
                                    {rx.duration})
                                    {rx.purpose ? ` — ${rx.purpose}` : ""}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : v.medications ? (
                            <p className="text-purple-900">Rx: {v.medications}</p>
                          ) : null}

                          {archivedRx.length > 0 && (
                            <div className="rounded-xl bg-zinc-100/80 px-3 py-2 text-[11px] text-ink-soft">
                              <p className="font-semibold text-ink">
                                Archived Previous Prescriptions ({archivedRx.length}):
                              </p>
                              <ul className="mt-1 space-y-0.5">
                                {archivedRx.map((ar, idx) => (
                                  <li key={`${ar.archivedAt}-${idx}`}>
                                    • [{ar.action.toUpperCase()}] {ar.previousItem.medicine}{" "}
                                    {ar.previousItem.dosage} ({ar.previousItem.frequency}) —{" "}
                                    {ar.archivedAt.slice(0, 10)}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </IosCollapse>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
