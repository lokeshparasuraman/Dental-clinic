/**
 * Dedicated Pharmacy & Billing Portal (`/pharmacy`).
 *
 * Independent `pharmacy_portal_session` (default passcode: `pharmacy2026`).
 * Owns all hospital financial & medicine dispensing workflows:
 * 1. Medicine Counter — view Doctor prescriptions, dispense/sell catalog or custom medicines.
 * 2. Billing Ledger — per-patient installments (UPI/Cash/Card/Insurance), balances, Print Bill.
 * 3. Revenue & CSV — daily/monthly collections and Excel/CSV export.
 */
'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  IndianRupee,
  Lock,
  LogOut,
  MessageCircle,
  Pill,
  Plus,
  Receipt,
  Save,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { BrandLogo } from "../BrandLogo";
import type { StoredAppointment } from "../../lib/appointmentsStore";
import { PHARMACY_CATALOG } from "../../lib/pharmacyCatalog";
import { calculateCaseBill } from "../../lib/billingSummary";
import { notifyClinicDataChanged, useClinicLiveSync } from "../../lib/clinicSync";
import { sortCases, type CaseSortOrder } from "../../lib/sortCases";
import { IosSelect } from "../ui/IosSelect";
import { IosSegmentedControl } from "../ui/IosSegmentedControl";
import { ThemeToggle } from "../ui/ThemeToggle";
import {
  IosCollapse,
  IosExpandChevron,
  IosRefreshButton,
  IosSwitch,
  IosTabTransition,
} from "../ui/IosMotion";
import { BillingLedgerPanel } from "./BillingLedgerPanel";
import { RevenueAnalytics } from "./RevenueAnalytics";

type PharmacyTab = "counter" | "billing" | "revenue";

const CATALOG_OPTIONS = [
  { value: "__custom__", label: "Custom medicine (type manually)" },
  ...PHARMACY_CATALOG.map((m) => ({
    value: m.id,
    label: m.name,
    sublabel: `₹${m.unitPrice}/${m.unit}`,
  })),
];

const SORT_OPTIONS = [
  { value: "schedule-asc", label: "Date & Time (Earliest)" },
  { value: "schedule-desc", label: "Date & Time (Latest)" },
  { value: "created-desc", label: "Newest Booked" },
  { value: "patient-id", label: "Patient ID (PT-0001 →)" },
];

const inputCls =
  "ios-input w-full rounded-xl px-3 py-2 text-xs text-ink outline-none";

export function PharmacyPortal() {
  const [checked, setChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<PharmacyTab>("counter");
  const [appointments, setAppointments] = useState<StoredAppointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<CaseSortOrder>("schedule-asc");

  // Compact list expand/collapse state (show only important info until clicked)
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);

  // Dispense medicine inline form state
  const [dispensingForId, setDispensingForId] = useState<string | null>(null);
  const [catalogId, setCatalogId] = useState<string>(PHARMACY_CATALOG[0].id);
  const [medicineName, setMedicineName] = useState(PHARMACY_CATALOG[0].name);
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState(String(PHARMACY_CATALOG[0].unitPrice));
  const [saleNote, setSaleNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [optimisticPaid, setOptimisticPaid] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  // Editable Pharmacy pricing drafts for Doctor-prescribed medicines, keyed by `${caseId}:${rxId}`
  const [rxPriceDrafts, setRxPriceDrafts] = useState<
    Record<string, { quantity: string; unitPrice: string }>
  >({});
  const [rxSaveNotice, setRxSaveNotice] = useState<{
    caseId: string;
    text: string;
  } | null>(null);
  const [billNotice, setBillNotice] = useState<{
    caseId: string;
    ok: boolean;
    text: string;
    fallbackUrl?: string;
  } | null>(null);

  async function handleSaveRxPrices(appt: StoredAppointment) {
    const rxList = appt.prescriptions ?? [];
    if (rxList.length === 0) return;

    setBusyId(appt.id);
    setActionError(null);
    setRxSaveNotice(null);
    try {
      const items = rxList.map((rx) => {
        const key = `${appt.id}:${rx.id}`;
        const draft = rxPriceDrafts[key];
        return {
          rxId: rx.id,
          quantity: Math.max(1, Math.round(Number(draft?.quantity ?? rx.quantity ?? 1))),
          unitPrice: Math.max(0, Math.round(Number(draft?.unitPrice ?? rx.unitPrice ?? 0))),
        };
      });

      const res = await fetch(`/api/pharmacy/sales/${encodeURIComponent(appt.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = (await res.json()) as {
        error?: string;
        appointment?: StoredAppointment;
      };
      if (!res.ok || !data.appointment) {
        setActionError(data.error || "Could not save prescribed medicine prices.");
        return;
      }

      setAppointments((prev) =>
        prev.map((a) => (a.id === appt.id ? data.appointment! : a))
      );
      notifyClinicDataChanged("pharmacy");
      const updatedBill = calculateCaseBill(data.appointment);
      setRxSaveNotice({
        caseId: appt.id,
        text: `Saved prices · Prescribed Meds: ₹${updatedBill.prescribedMedTotal.toLocaleString("en-IN")} · Total Bill: ₹${updatedBill.grandTotal.toLocaleString("en-IN")} (synced to Doctor)`,
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePaid(appt: StoredAppointment, nextPaid: boolean) {
    setOptimisticPaid((prev) => ({ ...prev, [appt.id]: nextPaid }));
    setBusyId(appt.id);
    setActionError(null);
    setBillNotice(null);
    try {
      const res = await fetch(`/api/clinic/payments/${encodeURIComponent(appt.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paid: nextPaid,
          method: appt.paymentMethod ?? "upi",
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        appointment?: StoredAppointment;
        whatsappAutoSend?: {
          ok?: boolean;
          to?: string;
          error?: string;
          fallbackWaUrl?: string;
        } | null;
      };
      if (!res.ok || !data.appointment) {
        setActionError(data.error || "Could not update payment status.");
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === appt.id ? data.appointment! : a))
      );
      notifyClinicDataChanged("pharmacy");

      if (nextPaid && data.whatsappAutoSend) {
        if (data.whatsappAutoSend.ok) {
          setBillNotice({
            caseId: appt.id,
            ok: true,
            text: `Payment completed · Bill + Prescription auto-sent via WhatsApp to +${data.whatsappAutoSend.to}`,
          });
        } else {
          setBillNotice({
            caseId: appt.id,
            ok: false,
            text: `Payment completed · ${data.whatsappAutoSend.error || "Automatic WhatsApp bill could not be sent. You can share it manually."}`,
            fallbackUrl: data.whatsappAutoSend.fallbackWaUrl,
          });
        }
      }
    } catch {
      setActionError("Network error while updating payment status.");
    } finally {
      setOptimisticPaid((prev) => {
        const next = { ...prev };
        delete next[appt.id];
        return next;
      });
      setBusyId(null);
    }
  }

  const loadData = useCallback(async (silent = false): Promise<boolean> => {
    if (silent) {
      setRefreshing(true);
      setActionError(null);
      setRxSaveNotice(null);
      setBillNotice(null);
      // Clear local draft overrides so refreshed Doctor prescriptions & saved prices show live
      setRxPriceDrafts({});
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/appointments?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        setAuthenticated(false);
        return false;
      }
      if (!res.ok) return false;
      const data = (await res.json()) as { appointments: StoredAppointment[] };
      setAppointments(data.appointments ?? []);
      return true;
    } catch {
      return false;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/clinic/auth?scope=pharmacy", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { authenticated?: boolean }) => {
        const authed = Boolean(d.authenticated);
        setAuthenticated(authed);
        setChecked(true);
        if (authed) loadData(false);
      })
      .catch(() => setChecked(true));
  }, [loadData]);

  // Auto-sync when Reception adds a patient or Doctor updates prescriptions
  useClinicLiveSync(authenticated, () => {
    void loadData(true);
  });

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/clinic/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "pharmacy", password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAuthError(data.error || "Invalid Pharmacy passcode.");
        return;
      }
      setPassword("");
      setAuthenticated(true);
      await loadData(false);
    } catch {
      setAuthError("Could not reach server.");
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    await fetch("/api/clinic/auth?scope=pharmacy", { method: "DELETE" });
    setAuthenticated(false);
    setAppointments([]);
  }

  function handleCatalogSelect(nextId: string) {
    setCatalogId(nextId);
    const matched = PHARMACY_CATALOG.find((m) => m.id === nextId);
    if (matched) {
      setMedicineName(matched.name);
      setUnitPrice(String(matched.unitPrice));
    } else {
      setMedicineName("");
      setUnitPrice("");
    }
  }

  async function handleDispenseSale(caseId: string, e: FormEvent) {
    e.preventDefault();
    setBusyId(caseId);
    setActionError(null);
    try {
      const res = await fetch(`/api/pharmacy/sales/${encodeURIComponent(caseId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineName,
          quantity,
          unitPrice,
          note: saleNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not record medicine sale.");
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === caseId ? data.appointment : a))
      );
      notifyClinicDataChanged("pharmacy");
      setSaleNote("");
      setQuantity("1");
      setDispensingForId(null);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveSale(caseId: string, saleId: string) {
    setBusyId(caseId);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/pharmacy/sales/${encodeURIComponent(caseId)}?saleId=${encodeURIComponent(saleId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not remove medicine item.");
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === caseId ? data.appointment : a))
      );
    } finally {
      setBusyId(null);
    }
  }

  const visibleCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = appointments.filter((a) => {
      if (a.status === "cancelled") return false;
      if (!q) return true;
      return (
        (a.patientId || "").toLowerCase().includes(q) ||
        a.fullName.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        a.referenceId.toLowerCase().includes(q) ||
        (a.medications || "").toLowerCase().includes(q)
      );
    });
    return sortCases(filtered, sortOrder);
  }, [appointments, query, sortOrder]);

  if (!checked) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-ink-soft">Loading Pharmacy &amp; Billing...</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
        <div className="liquid-glass w-full max-w-md rounded-4xl p-7 sm:p-9">
          <div className="flex items-center justify-between">
            <BrandLogo />
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold text-emerald-900">
              <ShoppingBag className="h-3 w-3" />
              Pharmacy &amp; Billing
            </span>
          </div>

          <h1 className="mt-7 text-2xl font-semibold text-ink">
            Pharmacy &amp; Billing
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
            Sign in with your Pharmacy passcode to dispense medicines and mark payments completed
            (Bill + Rx is automatically sent to the patient&apos;s WhatsApp).
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                Pharmacy passcode
              </span>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Pharmacy passcode"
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
              className="liquid-btn w-full rounded-full py-3 text-sm font-medium text-white disabled:opacity-60"
            >
              {signingIn ? "Verifying..." : "Open Pharmacy & Billing"}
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
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              <ShoppingBag className="h-3 w-3" />
              <span className="sm:hidden">Pharmacy</span>
              <span className="hidden sm:inline">Pharmacy &amp; Billing</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <IosRefreshButton
              refreshing={refreshing}
              onRefresh={() => loadData(true)}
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

        <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-5 lg:px-6">
          <IosSegmentedControl
            layoutId="pharmacy-portal-tabs"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: "counter",
                label: "Medicine Counter",
                icon: <Pill className="h-3.5 w-3.5" />,
              },
              {
                id: "billing",
                label: "Billing & Payments",
                icon: <IndianRupee className="h-3.5 w-3.5" />,
              },
              {
                id: "revenue",
                label: "Revenue & CSV",
                icon: <BarChart3 className="h-3.5 w-3.5" />,
              },
            ]}
          />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-7 lg:px-6">
        <IosTabTransition tabKey={activeTab}>
        {activeTab === "billing" && (
          <BillingLedgerPanel
            appointments={appointments}
            onAppointmentUpdated={(updated) => {
              setAppointments((prev) =>
                prev.map((a) => (a.id === updated.id ? updated : a))
              );
              notifyClinicDataChanged("pharmacy");
            }}
          />
        )}

        {activeTab === "revenue" && <RevenueAnalytics appointments={appointments} />}

        {activeTab === "counter" && (
          <div className="space-y-5">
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
                ariaLabel="Sort pharmacy cases"
                value={sortOrder}
                onChange={(v) => setSortOrder(v as CaseSortOrder)}
                options={SORT_OPTIONS}
                className="w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto"
                menuClassName="min-w-[230px]"
              />
            </div>

            {actionError && (
              <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                {actionError}
              </p>
            )}

            {loading ? (
              <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
                Loading patient prescriptions...
              </div>
            ) : visibleCases.length === 0 ? (
              <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-ink-soft">
                No active patient cases found.
              </div>
            ) : (
              <IosTabTransition tabKey={sortOrder}>
              <div className="space-y-4">
                {visibleCases.map((appt) => {
                  const rxList = appt.prescriptions ?? [];
                  const sales = appt.pharmacySales ?? [];
                  const bill = calculateCaseBill(appt);
                  const medTotal = bill.counterMedTotal;
                  const isExpanded = expandedCaseId === appt.id;
                  const isDispensing = dispensingForId === appt.id;
                  const isBusy = busyId === appt.id;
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
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                isPaid
                                  ? "bg-emerald-100/90 text-emerald-900"
                                  : "bg-amber-100/90 text-amber-900"
                              }`}
                            >
                              {isPaid
                                ? `Paid ₹${bill.grandTotal.toLocaleString("en-IN")}`
                                : `Pending ₹${bill.grandTotal.toLocaleString("en-IN")}`}
                            </span>
                            {bill.unpricedRxCount > 0 && (
                              <span className="rounded-full bg-purple-100/90 px-2.5 py-0.5 text-[10px] font-semibold text-purple-900">
                                {bill.unpricedRxCount} Rx to price
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-ink-soft">
                            {appt.customIssue || appt.serviceTitle} · Rx: {rxList.length} item
                            {rxList.length === 1 ? "" : "s"}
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

                      {/* Full Patient Pharmacy & Billing Details (Expanded on Click) */}
                      <IosCollapse open={isExpanded}>
                      <div className="mt-4 border-t border-black/[0.06] pt-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-ink-soft">
                              {appt.referenceId}
                            </span>
                            <span className="rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                              Total Bill: ₹{bill.grandTotal.toLocaleString("en-IN")}
                            </span>
                            {bill.totalMedicinesCost > 0 && (
                              <span className="rounded-full bg-purple-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-purple-900">
                                Meds: ₹{bill.totalMedicinesCost.toLocaleString("en-IN")}
                              </span>
                            )}
                            {bill.unpricedRxCount > 0 && (
                              <span className="rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                                {bill.unpricedRxCount} Rx price{bill.unpricedRxCount > 1 ? "s" : ""} pending
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                appt.billSentStatus === "sent"
                                  ? "bg-sky-100/90 text-sky-900"
                                  : appt.billSentStatus === "failed"
                                    ? "bg-red-100/80 text-red-800"
                                    : "bg-black/[0.05] text-ink-soft"
                              }`}
                            >
                              {appt.billSentStatus === "sent"
                                ? "✓ Bill Sent to Patient"
                                : appt.billSentStatus === "failed"
                                  ? "✕ Bill Send Failed"
                                  : "Bill Not Sent"}
                            </span>
                          </div>
                          <h2 className="text-lg font-semibold text-ink">
                            {appt.fullName}{" "}
                            <span className="text-sm font-normal text-ink-soft">
                              · {appt.phone}
                            </span>
                          </h2>
                          <p className="text-xs text-ink-soft">
                            {appt.customIssue || appt.serviceTitle}
                            {appt.assignedDoctor ? ` · ${appt.assignedDoctor}` : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-2 rounded-full bg-white/85 px-3 py-1.5 ring-1 ring-black/[0.07]">
                            <span className="text-xs font-semibold text-ink">
                              {(appt.id in optimisticPaid
                                ? optimisticPaid[appt.id]
                                : appt.paymentStatus === "paid")
                                ? "Paid"
                                : "Mark Paid"}
                            </span>
                            <IosSwitch
                              checked={
                                appt.id in optimisticPaid
                                  ? optimisticPaid[appt.id]
                                  : appt.paymentStatus === "paid"
                              }
                              disabled={isBusy}
                              onChange={(next) => handleTogglePaid(appt, next)}
                              ariaLabel={`Toggle payment completed for ${appt.fullName}`}
                            />
                          </div>

                          <button
                            type="button"
                            aria-pressed={isDispensing}
                            onClick={() => {
                              setActionError(null);
                              setDispensingForId(isDispensing ? null : appt.id);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition active:scale-[0.97] ${
                              isDispensing
                                ? "bg-ink shadow-md ring-2 ring-ink/20"
                                : "liquid-btn"
                            }`}
                          >
                            {isDispensing ? (
                              <X className="h-3.5 w-3.5" />
                            ) : (
                              <Plus className="h-3.5 w-3.5" />
                            )}
                            {isDispensing ? "Cancel" : "Dispense / Buy Medicine"}
                          </button>

                          <Link
                            href={`/reception/print/${encodeURIComponent(appt.id)}?type=invoice`}
                            target="_blank"
                            title="Optional printout"
                            className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-ink transition active:scale-[0.97]"
                          >
                            <Receipt className="h-3.5 w-3.5 text-ink-soft" />
                            Print (Optional)
                          </Link>
                        </div>
                      </div>

                      {billNotice && billNotice.caseId === appt.id && (
                        <div
                          className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs font-medium ${
                            billNotice.ok
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-amber-50 text-amber-900"
                          }`}
                        >
                          <span>
                            {billNotice.ok ? "✓ " : "! "}
                            {billNotice.text}
                          </span>
                          {!billNotice.ok && billNotice.fallbackUrl && (
                            <a
                              href={billNotice.fallbackUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Send via WhatsApp Web
                            </a>
                          )}
                        </div>
                      )}

                      {/* Doctor Prescribed Medicines with Pharmacy Price Entry (Added Automatically to Total Bill) */}
                      <div className="mt-4 rounded-2xl bg-purple-50/70 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-purple-950">
                            <Pill className="h-3.5 w-3.5 text-purple-700" />
                            Doctor&apos;s Prescribed Medicines ({rxList.length})
                            {bill.prescribedMedTotal > 0 && (
                              <span className="ml-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-purple-900">
                                Subtotal: ₹{bill.prescribedMedTotal.toLocaleString("en-IN")}
                              </span>
                            )}
                          </p>
                          {rxList.length > 0 && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveRxPrices(appt)}
                              className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-medium text-white transition active:scale-[0.97] disabled:opacity-50"
                            >
                              <Save className="h-3 w-3" />
                              {isBusy ? "Saving..." : "Save Rx Prices"}
                            </button>
                          )}
                        </div>

                        {rxSaveNotice && rxSaveNotice.caseId === appt.id && (
                          <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-800">
                            ✓ {rxSaveNotice.text}
                          </p>
                        )}

                        {rxList.length > 0 ? (
                          <ul className="mt-3 space-y-2">
                            {rxList.map((rx) => {
                              const draftKey = `${appt.id}:${rx.id}`;
                              const draft = rxPriceDrafts[draftKey];
                              const qtyVal = draft?.quantity ?? String(rx.quantity ?? 1);
                              const priceVal =
                                draft?.unitPrice ??
                                (rx.totalPrice !== undefined
                                  ? String(rx.totalPrice)
                                  : rx.unitPrice !== undefined
                                    ? String(rx.unitPrice)
                                    : "");
                              // Manual price entered by Pharmacy (no multiplication by quantity)
                              const lineTotal = Math.max(
                                0,
                                Math.round(Number(priceVal || 0))
                              );

                              return (
                                <li
                                  key={rx.id}
                                  className="flex flex-col gap-2.5 rounded-xl bg-white/95 px-3.5 py-2.5 text-xs ring-1 ring-purple-200/70 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-900">
                                        {rx.medicineType || "Tablet"}
                                      </span>
                                      <strong className="text-ink">{rx.medicine}</strong>
                                      {rx.dosage && (
                                        <span className="text-ink-soft">{rx.dosage}</span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-ink-soft">
                                      {rx.frequency} · {rx.duration}
                                      {rx.mealTiming ? ` · ${rx.mealTiming}` : ""}
                                      {rx.instructions ? ` (${rx.instructions})` : ""}
                                    </p>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <label className="flex items-center gap-1 text-[11px] text-ink-soft">
                                      <span>Qty</span>
                                      <input
                                        type="number"
                                        min="1"
                                        value={qtyVal}
                                        onChange={(e) =>
                                          setRxPriceDrafts((prev) => ({
                                            ...prev,
                                            [draftKey]: {
                                              quantity: e.target.value,
                                              unitPrice: priceVal,
                                            },
                                          }))
                                        }
                                        className="ios-input w-14 rounded-lg px-2 py-1 text-center text-xs text-ink outline-none"
                                      />
                                    </label>
                                    <label className="flex items-center gap-1 text-[11px] text-ink-soft">
                                      <span>Price (₹)</span>
                                      <input
                                        type="number"
                                        min="0"
                                        placeholder="0"
                                        value={priceVal}
                                        onChange={(e) =>
                                          setRxPriceDrafts((prev) => ({
                                            ...prev,
                                            [draftKey]: {
                                              quantity: qtyVal,
                                              unitPrice: e.target.value,
                                            },
                                          }))
                                        }
                                        className="ios-input w-20 rounded-lg px-2 py-1 text-right text-xs text-ink outline-none"
                                      />
                                    </label>
                                    <span className="min-w-[68px] text-right font-semibold text-ink">
                                      ₹{lineTotal.toLocaleString("en-IN")}
                                    </span>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p className="mt-1.5 text-xs text-ink-soft">
                            {appt.medications || "No medicines prescribed by Doctor yet."}
                          </p>
                        )}
                      </div>

                      {/* Dispensed / Purchased Medicines List */}
                      {sales.length > 0 && (
                        <div className="mt-3 rounded-2xl bg-emerald-50/60 p-3.5">
                          <p className="text-xs font-semibold text-emerald-950">
                            Dispensed / Purchased Medicines (Subtotal: ₹
                            {medTotal.toLocaleString("en-IN")})
                          </p>
                          <ul className="mt-2 space-y-1.5">
                            {sales.map((s) => (
                              <li
                                key={s.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-black/[0.05]"
                              >
                                <span>
                                  <strong className="text-ink">{s.medicineName}</strong>{" "}
                                  <span className="text-ink-soft">(Qty: {s.quantity})</span> —{" "}
                                  <strong className="text-emerald-800">
                                    ₹{s.total.toLocaleString("en-IN")}
                                  </strong>
                                  {s.note ? (
                                    <span className="text-ink-soft"> · {s.note}</span>
                                  ) : null}
                                </span>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRemoveSale(appt.id, s.id)}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 hover:underline"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Remove
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Inline Dispense / Sell Medicine Form */}
                      <IosCollapse open={isDispensing}>
                        <form
                          onSubmit={(e) => handleDispenseSale(appt.id, e)}
                          className="mt-3 grid grid-cols-1 gap-2.5 rounded-2xl bg-white/90 p-4 ring-1 ring-black/[0.08] sm:grid-cols-4"
                        >
                          <div className="sm:col-span-2">
                            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                              Select Medicine from Pharmacy Stock
                            </span>
                            <IosSelect
                              value={catalogId}
                              onChange={handleCatalogSelect}
                              options={CATALOG_OPTIONS}
                            />
                          </div>

                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                              Quantity
                            </span>
                            <input
                              required
                              type="number"
                              min={1}
                              value={quantity}
                              onChange={(e) => setQuantity(e.target.value)}
                              className={inputCls}
                            />
                          </label>

                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                              Price (₹)
                            </span>
                            <input
                              required
                              type="number"
                              min={1}
                              value={unitPrice}
                              onChange={(e) => setUnitPrice(e.target.value)}
                              className={inputCls}
                            />
                          </label>

                          {catalogId === "__custom__" && (
                            <label className="block sm:col-span-2">
                              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                                Custom Medicine Name *
                              </span>
                              <input
                                required
                                value={medicineName}
                                onChange={(e) => setMedicineName(e.target.value)}
                                placeholder="e.g., Augmentin Duo 625mg"
                                className={inputCls}
                              />
                            </label>
                          )}

                          <label
                            className={`block ${
                              catalogId === "__custom__" ? "sm:col-span-2" : "sm:col-span-4"
                            }`}
                          >
                            <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                              Batch / Note (optional)
                            </span>
                            <input
                              value={saleNote}
                              onChange={(e) => setSaleNote(e.target.value)}
                              placeholder="Batch #, expiry, or patient instruction..."
                              className={inputCls}
                            />
                          </label>

                          <div className="flex items-center justify-between pt-1 sm:col-span-4">
                            <p className="text-xs font-semibold text-ink">
                              Price: ₹{(Math.max(0, Math.round(Number(unitPrice) || 0))).toLocaleString("en-IN")}
                            </p>
                            <button
                              type="submit"
                              disabled={isBusy}
                              className="liquid-btn rounded-full px-5 py-2 text-xs font-medium text-white transition active:scale-[0.97] disabled:opacity-50"
                            >
                              {isBusy ? "Saving..." : "Add to Patient Bill"}
                            </button>
                          </div>
                        </form>
                      </IosCollapse>
                      </div>
                      </IosCollapse>
                    </article>
                  );
                })}
              </div>
              </IosTabTransition>
            )}
          </div>
        )}
        </IosTabTransition>
      </main>
    </div>
  );
}
