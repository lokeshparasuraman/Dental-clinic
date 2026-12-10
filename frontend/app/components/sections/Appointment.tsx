/**
 * Interactive appointment booking form.
 * - Listens for `SELECT_SERVICE_EVENT` from `Services.tsx` to pre-select treatments.
 * - Submits to `POST /api/appointments` and renders a confirmation card with the
 *   returned booking reference ID and an optional pre-filled WhatsApp handoff link.
 */
'use client';

import { FormEvent, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Mail,
  MessageCircle,
  Phone,
} from "lucide-react";
import { buildCalendlyUrl, buildWhatsAppUrl, CLINIC } from "../../lib/site";
import type { EffectiveDateAvailability } from "../../lib/availabilityUtils";
import { notifyClinicDataChanged } from "../../lib/clinicSync";
import { IosSelect, type IosSelectGroup } from "../ui/IosSelect";
import { IosSegmentedControl } from "../ui/IosSegmentedControl";
import { openCalendlyPopup } from "../ui/CalendlyEmbed";
import { AutoGrowTextarea } from "../ui/AutoGrowTextarea";
import { IosCollapse } from "../ui/IosMotion";
import {
  COMMON_SYMPTOMS,
  CUSTOM_CONSULT_BASE_PRICE,
  CUSTOM_SERVICE_ID,
  DENTAL_SERVICES,
  formatBasePrice,
  SELECT_SERVICE_EVENT,
  SERVICE_CATEGORIES,
} from "../../lib/services";

const BOOKING_SERVICE_GROUPS: IosSelectGroup[] = [
  ...SERVICE_CATEGORIES.map((cat) => ({
    label: cat.label,
    options: DENTAL_SERVICES.filter((s) => s.category === cat.id).map((s) => ({
      value: s.id,
      label: s.title,
      sublabel: `${formatBasePrice(s.basePrice)} · ${s.duration}`,
    })),
  })),
  {
    label: "Other / Not sure",
    options: [
      {
        value: CUSTOM_SERVICE_ID,
        label: "Other dental issue — Describe your problem",
        sublabel: `${formatBasePrice(CUSTOM_CONSULT_BASE_PRICE)} consult`,
      },
    ],
  },
];

type TimeSlot = "morning" | "afternoon" | "evening" | "flexible";
type PatientType = "new" | "returning";

interface Confirmation {
  referenceId: string;
  patientId?: string;
  serviceTitle: string;
  fullName: string;
  preferredDate?: string;
}

const inputClass =
  "ios-input w-full min-w-0 rounded-xl px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-ink-soft/65";

export default function Appointment() {
  const todayDefault = new Date().toISOString().split("T")[0];
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    serviceId: DENTAL_SERVICES[0].id,
    customIssue: "",
    preferredDate: todayDefault,
    preferredTime: "flexible" as TimeSlot,
    patientType: "new" as PatientType,
    patientId: "",
    notes: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [dateAvailability, setDateAvailability] =
    useState<EffectiveDateAvailability | null>(null);
  const [doctorCalendlyUrl, setDoctorCalendlyUrl] = useState("");
  const activeCheckDate = form.preferredDate || todayDefault;
  const checkingDate = dateAvailability !== null && dateAvailability.date !== activeCheckDate;

  // Live Doctor Availability check whenever patient selects a date
  useEffect(() => {
    let active = true;
    fetch(`/api/doctor/availability?date=${encodeURIComponent(activeCheckDate)}&t=${Date.now()}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            dateStatus?: EffectiveDateAvailability;
            calendlyUrl?: string;
          } | null
        ) => {
          if (!active || !d) return;
          if (d.dateStatus) setDateAvailability(d.dateStatus);
          if (typeof d.calendlyUrl === "string") setDoctorCalendlyUrl(d.calendlyUrl);
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeCheckDate]);

  useEffect(() => {
    const onSelectService = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (id === CUSTOM_SERVICE_ID || DENTAL_SERVICES.some((s) => s.id === id)) {
        setForm((prev) => ({ ...prev, serviceId: id }));
        setConfirmation(null);
      }
    };
    window.addEventListener(SELECT_SERVICE_EVENT, onSelectService);
    return () => window.removeEventListener(SELECT_SERVICE_EVENT, onSelectService);
  }, []);

  const setField =
    <K extends keyof typeof form>(key: K) =>
      (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const isCustomIssue = form.serviceId === CUSTOM_SERVICE_ID;
  const currentService =
    DENTAL_SERVICES.find((s) => s.id === form.serviceId) ?? DENTAL_SERVICES[0];
  const activeServiceTitle = isCustomIssue
    ? form.customIssue.trim() || "Custom dental consultation"
    : currentService.title;
  const activeBasePrice = isCustomIssue
    ? CUSTOM_CONSULT_BASE_PRICE
    : currentService.basePrice;
  const activePriceCondition = isCustomIssue
    ? "Consultation fee; treatment quoted upfront after exam"
    : currentService.priceCondition;

  const calendlyBookingUrl = buildCalendlyUrl({
    baseUrlOverride: doctorCalendlyUrl || undefined,
    fullName: form.fullName,
    email: form.email || undefined,
    phone: form.phone,
    serviceTitle: activeServiceTitle,
    priceLabel: formatBasePrice(activeBasePrice),
    preferredDate: form.preferredDate || undefined,
    notes: form.notes || undefined,
  });

  const isSelectedDateUnavailable = dateAvailability?.status === "absent";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSelectedDateUnavailable) {
      setError(
        "Doctor is unavailable on this date. Please choose one of the recommended available dates above."
      );
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          patientId:
            form.patientType === "returning" ? form.patientId.trim() || undefined : undefined,
          bookingSource: "online",
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Please check your details and try again.");
        return;
      }

      setConfirmation({
        referenceId: data.referenceId,
        patientId: data.appointment?.patientId,
        serviceTitle: data.appointment.serviceTitle,
        fullName: data.appointment.fullName,
        preferredDate: data.appointment.preferredDate,
      });
      notifyClinicDataChanged("website");
    } catch {
      setError("Could not reach the server. Please try again or call us directly.");
    } finally {
      setSubmitting(false);
    }
  }

  const whatsappLink = buildWhatsAppUrl(
    `Hi, my booking reference is ${confirmation?.referenceId ?? "new"}. Name: ${form.fullName}, Issue/Treatment: ${activeServiceTitle}, Date: ${form.preferredDate || "Flexible"} (${form.preferredTime}).`
  );
  const today = new Date().toISOString().split("T")[0];

  return (
    <section id="appointment" className="py-20 lg:py-28">
      <div className="mx-auto grid max-w-5xl gap-10 px-5 lg:grid-cols-12 lg:items-start lg:px-6">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
            Appointments
          </p>
          <h2 className="mt-2.5 text-3xl font-semibold text-ink sm:text-4xl">
            Book in under a minute.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-soft">
            Pick a treatment or describe your issue. Our coordinator confirms
            your exact slot within one business hour.
          </p>

          <div className="mt-8 space-y-3.5 border-t border-black/[0.07] pt-7 text-sm">
            <a
              href={CLINIC.phonePrimaryHref}
              className="flex items-center gap-3 font-medium text-ink hover:text-accent"
            >
              <Phone className="h-4 w-4 text-ink-soft" />
              {CLINIC.phonePrimary}
            </a>
            <a
              href={CLINIC.emailHref}
              className="flex items-center gap-3 text-ink-soft hover:text-accent"
            >
              <Mail className="h-4 w-4" />
              {CLINIC.email}
            </a>
            <p className="flex items-center gap-3 text-ink-soft">
              <Clock className="h-4 w-4" />
              Mon–Fri 9am–7:30pm · Sat 9am–5pm
            </p>
          </div>

          <a
            href={CLINIC.whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="liquid-pill mt-7 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-medium text-ink transition hover:bg-white/90"
          >
            <MessageCircle className="h-4 w-4 text-[#16a34a]" />
            Message on WhatsApp
          </a>
        </div>

        <div className="liquid-glass min-w-0 rounded-3xl p-5 sm:p-7 lg:col-span-7">
          {confirmation ? (
            <div className="py-6 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent/12 text-accent">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <p className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
                Reference {confirmation.referenceId}
                {confirmation.patientId ? ` · Patient ID ${confirmation.patientId}` : ""}
              </p>
              <h3 className="mt-2 text-2xl font-semibold text-ink">
                Request received, {confirmation.fullName.split(" ")[0]}.
              </h3>
              <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-ink-soft">
                We will confirm your{" "}
                <span className="font-medium text-ink">{confirmation.serviceTitle}</span>{" "}
                visit shortly
                {confirmation.preferredDate ? ` for ${confirmation.preferredDate}` : ""}.
              </p>

              <div className="mt-7 flex flex-wrap justify-center gap-3">
                {calendlyBookingUrl && (
                  <button
                    type="button"
                    onClick={() => void openCalendlyPopup(calendlyBookingUrl)}
                    className="liquid-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-medium text-white"
                  >
                    <Calendar className="h-4 w-4" />
                    Choose exact time slot
                  </button>
                )}
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${
                    calendlyBookingUrl ? "liquid-pill text-ink" : "liquid-btn text-white"
                  } inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-medium`}
                >
                  <MessageCircle className="h-4 w-4" />
                  Continue on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => setConfirmation(null)}
                  className="liquid-pill rounded-full px-5 py-2.5 text-[13px] font-medium text-ink"
                >
                  Book another visit
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <IosSegmentedControl
                layoutId="booking-patient-type"
                fullWidth
                value={form.patientType}
                onChange={(type) =>
                  setForm((prev) => ({
                    ...prev,
                    patientType: type,
                    patientId: type === "new" ? "" : prev.patientId,
                  }))
                }
                items={[
                  { id: "new", label: "New patient" },
                  { id: "returning", label: "Returning patient" },
                ]}
              />

              <IosCollapse open={form.patientType === "returning"}>
                <label className="block pt-1">
                  <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                    Patient ID (to link with your previous visit history)
                  </span>
                  <input
                    id="booking-patient-id"
                    name="patientId"
                    value={form.patientId}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        patientId: e.target.value.toUpperCase(),
                      }))
                    }
                    className={`${inputClass} font-mono uppercase`}
                    placeholder="e.g., PT-0001"
                  />
                  <span className="mt-1 block text-[11px] text-ink-soft">
                    Enter the Patient ID from your previous bill or prescription (optional if using the same phone number).
                  </span>
                </label>
              </IosCollapse>

              <div className="space-y-3">
                <div className="block">
                  <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                    Treatment or dental issue
                  </span>
                  <IosSelect
                    variant="largeField"
                    ariaLabel="Treatment or dental issue"
                    value={form.serviceId}
                    onChange={(v) => setForm((prev) => ({ ...prev, serviceId: v }))}
                    groups={BOOKING_SERVICE_GROUPS}
                  />
                  <span className="mt-1.5 block text-[11px] text-ink-soft">
                    Base fee: {formatBasePrice(activeBasePrice)} · {activePriceCondition}.
                  </span>
                </div>

                {isCustomIssue && (
                  <div className="rounded-2xl border border-black/[0.07] bg-white/60 p-3.5">
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-medium text-ink">
                        What issue are you experiencing?
                      </span>
                      <input
                        id="booking-custom-issue"
                        name="customIssue"
                        required
                        value={form.customIssue}
                        onChange={setField("customIssue")}
                        className={inputClass}
                        placeholder="e.g., Wisdom tooth pain, bleeding gums, loose tooth, jaw clicking..."
                      />
                    </label>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {COMMON_SYMPTOMS.map((symptom) => {
                        const selected = form.customIssue.toLowerCase().includes(symptom.toLowerCase());
                        return (
                          <button
                            key={symptom}
                            type="button"
                            onClick={() =>
                              setForm((prev) => {
                                const current = prev.customIssue.trim();
                                if (!current) return { ...prev, customIssue: symptom };
                                if (current.toLowerCase().includes(symptom.toLowerCase())) return prev;
                                return { ...prev, customIssue: `${current}, ${symptom}` };
                              })
                            }
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                              selected
                                ? "bg-ink text-white"
                                : "bg-black/[0.05] text-ink-soft hover:bg-black/[0.09] hover:text-ink"
                            }`}
                          >
                            + {symptom}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-ink-soft">Full name</span>
                  <input
                    id="booking-name"
                    name="fullName"
                    autoComplete="name"
                    required
                    value={form.fullName}
                    onChange={setField("fullName")}
                    className={inputClass}
                    placeholder="Karthik Subramanian"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-ink-soft">Phone</span>
                  <input
                    id="booking-phone"
                    name="phone"
                    autoComplete="tel"
                    required
                    type="tel"
                    value={form.phone}
                    onChange={setField("phone")}
                    className={inputClass}
                    placeholder="+91 98422 00000"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                    Email (optional)
                  </span>
                  <input
                    id="booking-email"
                    name="email"
                    autoComplete="email"
                    type="email"
                    value={form.email}
                    onChange={setField("email")}
                    className={inputClass}
                    placeholder="karthik@example.com"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                    Preferred date
                  </span>
                  <input
                    id="booking-date"
                    name="preferredDate"
                    type="date"
                    required
                    min={today}
                    value={form.preferredDate}
                    onChange={setField("preferredDate")}
                    className={inputClass}
                  />
                </label>
              </div>

              {/* Live Doctor Availability Indicator & Smart Alternative Date Recommender */}
              {dateAvailability && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs ring-1 ${
                    dateAvailability.status === "absent"
                      ? "bg-red-50/90 text-red-900 ring-red-200"
                      : dateAvailability.status === "half-day"
                        ? "bg-amber-50/90 text-amber-950 ring-amber-200"
                        : "bg-emerald-50/85 text-emerald-950 ring-emerald-200"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {dateAvailability.status === "absent" ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                    <div className="flex-1">
                      <p className="font-semibold">
                        {checkingDate
                          ? "Checking doctor availability..."
                          : dateAvailability.status === "absent"
                            ? `Doctor is unavailable on ${dateAvailability.date}`
                            : dateAvailability.status === "half-day"
                              ? `Doctor available (Half-Day: ${dateAvailability.startTime} – ${dateAvailability.endTime})`
                              : `Doctor available on ${dateAvailability.date} (${dateAvailability.startTime} – ${dateAvailability.endTime})`}
                      </p>
                      {dateAvailability.alertNote && (
                        <p className="mt-0.5 opacity-90">{dateAvailability.alertNote}</p>
                      )}
                      {dateAvailability.status === "absent" &&
                        dateAvailability.recommendedDates.length > 0 && (
                          <div className="mt-2.5">
                            <p className="font-medium text-red-950">
                              Recommended next available dates (tap to select):
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {dateAvailability.recommendedDates.map((rec) => (
                                <button
                                  key={rec.date}
                                  type="button"
                                  onClick={() => {
                                    setForm((prev) => ({
                                      ...prev,
                                      preferredDate: rec.date,
                                    }));
                                    setError(null);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-ink ring-1 ring-red-200 transition hover:bg-accent hover:text-white active:scale-[0.97]"
                                >
                                  <Calendar className="h-3 w-3" />
                                  {rec.label} ({rec.hours})
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                  Time of day
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: "morning", label: "Morning" },
                      { id: "afternoon", label: "Afternoon" },
                      { id: "evening", label: "Late afternoon" },
                      { id: "flexible", label: "Flexible" },
                    ] as { id: TimeSlot; label: string }[]
                  ).map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, preferredTime: slot.id }))}
                      className={`rounded-xl py-2 text-xs font-medium transition ${
                        form.preferredTime === slot.id
                          ? "bg-accent text-white shadow-sm"
                          : "bg-black/[0.05] text-ink-soft hover:bg-black/[0.08] hover:text-ink"
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                  Notes or medical conditions (optional)
                </span>
                <AutoGrowTextarea
                  id="booking-notes"
                  name="notes"
                  rows={2}
                  value={form.notes}
                  onChange={setField("notes")}
                  className={inputClass}
                  placeholder="Sensitive teeth, preferred language, or anything helpful"
                />
              </label>

              {error && (
                <p className="rounded-2xl bg-red-50/90 px-4 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || isSelectedDateUnavailable}
                className="liquid-btn flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-medium text-white transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting
                  ? "Sending request..."
                  : isSelectedDateUnavailable
                    ? "Doctor unavailable — pick another date"
                    : "Request appointment"}
                {!submitting && !isSelectedDateUnavailable && (
                  <ArrowRight className="h-4 w-4" />
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
