/**
 * Interactive appointment booking form.
 * - Listens for `SELECT_SERVICE_EVENT` from `Services.tsx` to pre-select treatments.
 * - Submits to `POST /api/appointments` and renders a confirmation card with the
 *   returned booking reference ID and an optional pre-filled WhatsApp handoff link.
 */
'use client';

import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, ArrowRight, Phone, Mail, Clock, MessageCircle } from "lucide-react";
import { buildWhatsAppUrl, CLINIC } from "../../lib/site";
import {
  DENTAL_SERVICES,
  formatBasePrice,
  SELECT_SERVICE_EVENT,
  SERVICE_CATEGORIES,
} from "../../lib/services";

type TimeSlot = "morning" | "afternoon" | "evening" | "flexible";
type PatientType = "new" | "returning";

interface Confirmation {
  referenceId: string;
  serviceTitle: string;
  fullName: string;
  preferredDate?: string;
}

const inputClass =
  "w-full min-w-0 rounded-2xl border border-black/10 bg-white/75 px-4 py-3 text-sm text-ink outline-none backdrop-blur-md transition placeholder:text-ink-soft/60 focus:border-accent focus:bg-white focus:ring-4 focus:ring-accent/12";

export default function Appointment() {
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    serviceId: DENTAL_SERVICES[0].id,
    preferredDate: "",
    preferredTime: "flexible" as TimeSlot,
    patientType: "new" as PatientType,
    notes: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  useEffect(() => {
    const onSelectService = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (DENTAL_SERVICES.some((s) => s.id === id)) {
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

  const currentService =
    DENTAL_SERVICES.find((s) => s.id === form.serviceId) ?? DENTAL_SERVICES[0];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Please check your details and try again.");
        return;
      }

      setConfirmation({
        referenceId: data.referenceId,
        serviceTitle: data.appointment.serviceTitle,
        fullName: data.appointment.fullName,
        preferredDate: data.appointment.preferredDate,
      });
    } catch {
      setError("Could not reach the server. Please try again or call us directly.");
    } finally {
      setSubmitting(false);
    }
  }

  const whatsappLink = buildWhatsAppUrl(
    `Hi, my booking reference is ${confirmation?.referenceId ?? "new"}. Name: ${form.fullName}, Treatment: ${currentService.title}, Date: ${form.preferredDate || "Flexible"} (${form.preferredTime}).`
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
            Pick a treatment and a time window that works for you. Our coordinator confirms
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

        <div className="liquid-glass min-w-0 rounded-4xl p-5 sm:p-8 lg:col-span-7">
          {confirmation ? (
            <div className="py-6 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent/12 text-accent">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <p className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
                Reference {confirmation.referenceId}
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
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="liquid-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-medium text-white"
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
              <div className="grid grid-cols-2 rounded-2xl bg-black/5 p-1">
                {(["new", "returning"] as PatientType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, patientType: type }))}
                    className={`rounded-xl py-2 text-xs font-medium transition ${form.patientType === type
                      ? "bg-white text-ink shadow-xs"
                      : "text-ink-soft hover:text-ink"
                      }`}
                  >
                    {type === "new" ? "New patient" : "Returning patient"}
                  </button>
                ))}
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-soft">Treatment</span>
                <select
                  id="booking-service"
                  name="serviceId"
                  value={form.serviceId}
                  onChange={setField("serviceId")}
                  className={inputClass}
                >
                  {SERVICE_CATEGORIES.map((cat) => (
                    <optgroup key={cat.id} label={cat.label}>
                      {DENTAL_SERVICES.filter((s) => s.category === cat.id).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title} — {formatBasePrice(s.basePrice)} ({s.duration})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <span className="mt-1.5 block text-[11px] text-ink-soft">
                  Base fee: {formatBasePrice(currentService.basePrice)} · {currentService.priceCondition}.
                </span>
              </label>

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
                    min={today}
                    value={form.preferredDate}
                    onChange={setField("preferredDate")}
                    className={inputClass}
                  />
                </label>
              </div>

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
                      className={`rounded-xl border py-2 text-xs font-medium transition ${form.preferredTime === slot.id
                        ? "border-ink bg-ink text-white"
                        : "border-black/10 bg-white/70 text-ink-soft hover:text-ink"
                        }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-soft">
                  Insurance or notes (optional)
                </span>
                <textarea
                  id="booking-notes"
                  name="notes"
                  rows={2}
                  value={form.notes}
                  onChange={setField("notes")}
                  className={inputClass}
                  placeholder="Sensitive teeth, preferred language (Tamil/English), or anything helpful"
                />
              </label>

              {error && (
                <p className="rounded-2xl bg-red-50/90 px-4 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="liquid-btn flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-medium text-white transition active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? "Sending request..." : "Request appointment"}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
