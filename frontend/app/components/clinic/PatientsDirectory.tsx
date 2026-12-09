/**
 * Patient Directory & Visit History panel for `/clinic`.
 * Groups all cases by normalized mobile number so staff can look up any
 * returning patient's full clinical history, medical alerts, and balance due.
 */
'use client';

import { useMemo, useState } from "react";
import { AlertTriangle, History, IndianRupee, Phone, Search } from "lucide-react";
import type { StoredAppointment } from "../../lib/appointmentsStore";
import type { PatientRecord } from "../../lib/patientsStore";
import { calculateCaseBill } from "../../lib/billingSummary";
import { parsePatientIdNumber } from "../../lib/sortCases";

interface PatientSummary {
  key: string;
  patientId: string;
  name: string;
  phone: string;
  email?: string;
  visits: StoredAppointment[];
  medicalAlerts: string[];
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
  lastVisit: string;
}

export function PatientsDirectory({
  appointments,
  registeredPatients = [],
}: {
  appointments: StoredAppointment[];
  registeredPatients?: PatientRecord[];
}) {
  const [search, setSearch] = useState("");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const patients = useMemo<PatientSummary[]>(() => {
    const map = new Map<string, PatientSummary>();

    // Seed with registered patients from SQLite so patients added by Doctor appear immediately
    for (const p of registeredPatients) {
      const digits = p.phone.replace(/\D/g, "").slice(-10) || p.phoneKey || p.patientId;
      map.set(digits, {
        key: digits,
        patientId: p.patientId,
        name: p.fullName,
        phone: p.phone,
        email: p.email,
        visits: [],
        medicalAlerts: [...(p.medicalAlerts ?? [])],
        totalBilled: 0,
        totalPaid: 0,
        balanceDue: 0,
        lastVisit: p.updatedAt || p.createdAt,
      });
    }

    for (const appt of appointments) {
      const digits = appt.phone.replace(/\D/g, "").slice(-10) || appt.phone;
      const existing = map.get(digits);
      const fee = calculateCaseBill(appt).grandTotal;
      const paid =
        appt.paymentStatus === "paid"
          ? (appt.amountPaid ?? fee)
          : 0;

      if (!existing) {
        map.set(digits, {
          key: digits,
          patientId: appt.patientId || "PT-NEW",
          name: appt.fullName,
          phone: appt.phone,
          email: appt.email,
          visits: [appt],
          medicalAlerts: [...(appt.medicalAlerts ?? [])],
          totalBilled: appt.status === "cancelled" ? 0 : fee,
          totalPaid: appt.status === "cancelled" ? 0 : paid,
          balanceDue: appt.status === "cancelled" ? 0 : Math.max(0, fee - paid),
          lastVisit: appt.createdAt,
        });
      } else {
        existing.visits.push(appt);
        if (!existing.email && appt.email) existing.email = appt.email;
        for (const alert of appt.medicalAlerts ?? []) {
          if (!existing.medicalAlerts.includes(alert)) {
            existing.medicalAlerts.push(alert);
          }
        }
        if (appt.status !== "cancelled") {
          existing.totalBilled += fee;
          existing.totalPaid += paid;
          existing.balanceDue += Math.max(0, fee - paid);
        }
        if (new Date(appt.createdAt) > new Date(existing.lastVisit)) {
          existing.lastVisit = appt.createdAt;
        }
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => parsePatientIdNumber(a.patientId) - parsePatientIdNumber(b.patientId)
    );
  }, [appointments, registeredPatients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.patientId.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.medicalAlerts.some((a) => a.toLowerCase().includes(q))
    );
  }, [patients, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient by name, phone, or medical alert..."
            className="w-full rounded-full border border-black/10 bg-white/80 py-2.5 pr-4 pl-10 text-xs text-ink outline-none focus:border-accent focus:bg-white"
          />
        </div>
        <p className="text-xs text-ink-soft">
          {filtered.length} unique patient{filtered.length === 1 ? "" : "s"}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
          No patient records found yet.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const open = expandedKey === p.key;
            return (
              <div key={p.key} className="liquid-glass rounded-3xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {p.patientId}
                      </span>
                      <h3 className="text-base font-semibold text-ink">{p.name}</h3>
                      <a
                        href={`tel:${p.phone.replace(/\s+/g, "")}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        {p.phone}
                      </a>
                      <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-ink-soft">
                        {p.visits.length} visit{p.visits.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    {p.medicalAlerts.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" /> Alerts:
                        </span>
                        {p.medicalAlerts.map((alert) => (
                          <span
                            key={alert}
                            className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-medium text-red-900"
                          >
                            {alert}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <div className="text-right">
                      <p className="font-semibold text-ink">
                        <IndianRupee className="inline h-3 w-3" />
                        {p.totalBilled.toLocaleString("en-IN")} billed
                      </p>
                      <p
                        className={`text-[11px] font-medium ${
                          p.balanceDue > 0 ? "text-amber-700" : "text-emerald-700"
                        }`}
                      >
                        {p.balanceDue > 0
                          ? `₹${p.balanceDue.toLocaleString("en-IN")} balance due`
                          : "All settled"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedKey(open ? null : p.key)}
                      className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-ink"
                    >
                      <History className="h-3.5 w-3.5" />
                      {open ? "Hide History" : "Visit History"}
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="mt-4 space-y-2 border-t border-black/[0.06] pt-3">
                    {p.visits.map((v) => (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/75 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-ink">
                            {v.customIssue || v.serviceTitle}{" "}
                            <span className="font-mono font-normal text-ink-soft">
                              ({v.referenceId})
                            </span>
                          </p>
                          {v.diagnosis && (
                            <p className="text-ink-soft">Diagnosis: {v.diagnosis}</p>
                          )}
                          {v.medications && (
                            <p className="text-purple-900">Rx: {v.medications}</p>
                          )}
                        </div>
                        <div className="text-right text-[11px] text-ink-soft">
                          <p className="font-semibold uppercase text-ink">{v.status}</p>
                          <p>{v.confirmedDate || v.preferredDate || v.createdAt.slice(0, 10)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
