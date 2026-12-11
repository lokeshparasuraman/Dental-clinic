/**
 * Admin-only White-Label Clinic Settings Panel for `/clinic`.
 * Lets hospital buyers edit clinic identity, GSTIN, UPI ID, doctors roster,
 * chairs, and treatment base prices without touching code.
 */
'use client';

import { FormEvent, useState } from "react";
import { KeyRound, Plus, Save, Trash2 } from "lucide-react";
import { DENTAL_SERVICES } from "../../lib/services";
import type { ClinicSettings, DoctorProfile } from "../../lib/settingsStore";

const inputCls =
  "w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-xs text-ink outline-none focus:border-accent";

export function ClinicSettingsPanel({
  settings,
  onSaved,
}: {
  settings: ClinicSettings;
  onSaved: (next: ClinicSettings) => void;
}) {
  const [form, setForm] = useState<ClinicSettings>(settings);
  const [chairsText, setChairsText] = useState(settings.chairs.join(", "));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Scrypt password rotation state for Clinic Portal
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function handlePasswordChange() {
    setPwSaving(true);
    setPwMessage(null);
    try {
      const res = await fetch("/api/clinic/auth", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "reception",
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwMessage({ ok: false, text: data.error || "Could not update password." });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setPwMessage({
        ok: true,
        text: "Reception password updated and stored securely with salted scrypt hashing.",
      });
    } finally {
      setPwSaving(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const chairs = chairsText
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);

      const res = await fetch("/api/clinic/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, chairs }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || "Could not save settings.");
        return;
      }
      onSaved(data.settings);
      setMessage("Clinic settings saved successfully.");
    } catch {
      setMessage("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  }

  function updateDoctor(index: number, patch: Partial<DoctorProfile>) {
    setForm((prev) => ({
      ...prev,
      doctors: prev.doctors.map((d, i) => (i === index ? { ...d, ...patch } : d)),
    }));
  }

  function addDoctor() {
    setForm((prev) => ({
      ...prev,
      doctors: [
        ...prev.doctors,
        {
          id: `dr-${Date.now()}`,
          name: "",
          specialty: "",
          registrationNo: "",
        },
      ],
    }));
  }

  function removeDoctor(index: number) {
    setForm((prev) => ({
      ...prev,
      doctors: prev.doctors.filter((_, i) => i !== index),
    }));
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="liquid-glass rounded-3xl p-5 sm:p-6">
        <h2 className="text-base font-semibold text-ink">
          Hospital Identity & Billing Info
        </h2>
        <p className="mt-0.5 text-xs text-ink-soft">
          Used automatically on printable prescriptions (Rx), invoices, and receipts.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              Clinic / Hospital Name
            </span>
            <input
              value={form.clinicName}
              onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              Tagline
            </span>
            <input
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              Address Line 1
            </span>
            <input
              value={form.addressLine1}
              onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              Address Line 2 (City, State, PIN)
            </span>
            <input
              value={form.addressLine2}
              onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              Primary Phone
            </span>
            <input
              value={form.phonePrimary}
              onChange={(e) => setForm({ ...form, phonePrimary: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              Email
            </span>
            <input
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              GSTIN (Optional — shown on invoices)
            </span>
            <input
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value })}
              placeholder="e.g., 33AAAAA0000A1Z5"
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              Clinic UPI ID (Shown on receipts)
            </span>
            <input
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              placeholder="e.g., dentalclinic@okaxis"
              className={inputCls}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              Dental Chairs / Rooms (comma separated)
            </span>
            <input
              value={chairsText}
              onChange={(e) => setChairsText(e.target.value)}
              placeholder="Chair 1 (Main), Chair 2 (Endo), Chair 3 (Implant Suite)"
              className={inputCls}
            />
          </label>
        </div>
      </div>

      {/* Doctors Roster */}
      <div className="liquid-glass rounded-3xl p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Doctors Roster</h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              Available in case assignment, daily schedule, and Rx letterheads.
            </p>
          </div>
          <button
            type="button"
            onClick={addDoctor}
            className="liquid-pill inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium text-ink"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Doctor
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {form.doctors.map((doc, idx) => (
            <div
              key={doc.id}
              className="grid gap-2 rounded-2xl bg-white/75 p-3 sm:grid-cols-[1fr_1fr_0.8fr_auto]"
            >
              <input
                value={doc.name}
                onChange={(e) => updateDoctor(idx, { name: e.target.value })}
                placeholder="Doctor Name"
                className={inputCls}
              />
              <input
                value={doc.specialty}
                onChange={(e) => updateDoctor(idx, { specialty: e.target.value })}
                placeholder="Specialty"
                className={inputCls}
              />
              <input
                value={doc.registrationNo}
                onChange={(e) => updateDoctor(idx, { registrationNo: e.target.value })}
                placeholder="DCI Reg No"
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => removeDoctor(idx)}
                aria-label="Remove doctor"
                className="inline-flex items-center justify-center rounded-xl bg-red-50 px-2.5 py-2 text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Base Treatment Fees */}
      <div className="liquid-glass rounded-3xl p-5 sm:p-6">
        <h2 className="text-base font-semibold text-ink">Treatment Base Fees (₹)</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {DENTAL_SERVICES.map((svc) => (
            <label key={svc.id} className="block">
              <span className="mb-1 block truncate text-[11px] font-medium text-ink-soft">
                {svc.title}
              </span>
              <input
                type="number"
                min={0}
                value={form.servicePriceOverrides[svc.id] ?? svc.basePrice}
                onChange={(e) =>
                  setForm({
                    ...form,
                    servicePriceOverrides: {
                      ...form.servicePriceOverrides,
                      [svc.id]: Number(e.target.value) || 0,
                    },
                  })
                }
                className={inputCls}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-6 py-2.5 text-xs font-medium text-white disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Saving..." : "Save Clinic Settings"}
        </button>
        {message && <p className="text-xs font-medium text-emerald-700">{message}</p>}
      </div>

      {/* Portal Password Rotation (Salted scrypt hash) */}
      <div className="liquid-glass rounded-3xl p-5 sm:p-6">
        <h2 className="flex items-center gap-1.5 text-base font-semibold text-ink">
          <KeyRound className="h-4 w-4 text-accent" />
          Change Reception Password
        </h2>
        <p className="mt-0.5 text-xs text-ink-soft">
          Uses salted <code>scrypt</code> hashing. In Vercel deployments, set{" "}
          <code>RECEPTION_PORTAL_PASSWORD</code>, <code>DOCTOR_PORTAL_PASSWORD</code>, and{" "}
          <code>PHARMACY_PORTAL_PASSWORD</code> in Environment Variables.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              Current Password
            </span>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current Clinic password"
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
              New Password (min 6 chars)
            </span>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new Clinic password"
              className={inputCls}
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={pwSaving || !currentPassword || newPassword.length < 6}
            onClick={handlePasswordChange}
            className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium text-ink disabled:opacity-50"
          >
            {pwSaving ? "Updating..." : "Update Reception Password"}
          </button>
          {pwMessage && (
            <p
              className={`text-xs font-medium ${
                pwMessage.ok ? "text-emerald-700" : "text-red-700"
              }`}
            >
              {pwMessage.text}
            </p>
          )}
        </div>
      </div>
    </form>
  );
}
