/**
 * Categorized treatments catalog with an animated segmented tab filter.
 * Clicking "Book" on any card dispatches `SELECT_SERVICE_EVENT` so `Appointment.tsx`
 * automatically pre-selects that treatment before scrolling into view.
 */
'use client';

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  Sparkles,
  Smile,
  Stethoscope,
  Baby,
  Cross,
  Microscope,
  HeartHandshake,
  ArrowUpRight,
  Clock,
} from "lucide-react";
import { SectionLink } from "../ui/SectionLink";
import {
  CUSTOM_SERVICE_ID,
  DENTAL_SERVICES,
  formatBasePrice,
  SELECT_SERVICE_EVENT,
  SERVICE_CATEGORIES,
  type DentalService,
  type ServiceCategoryId,
} from "../../lib/services";

const ICONS: Record<DentalService["iconName"], typeof ShieldCheck> = {
  shield: ShieldCheck,
  sparkles: Sparkles,
  smile: Smile,
  stethoscope: Stethoscope,
  baby: Baby,
  cross: Cross,
  microscope: Microscope,
  heart: HeartHandshake,
};

type TabId = "all" | ServiceCategoryId;

export default function Services() {
  const [selected, setSelected] = useState<TabId>("all");

  const items =
    selected === "all"
      ? DENTAL_SERVICES
      : DENTAL_SERVICES.filter((s) => s.category === selected);

  const currentCategory = SERVICE_CATEGORIES.find((c) => c.id === selected);

  const tabs: { id: TabId; label: string }[] = [
    { id: "all", label: "All" },
    ...SERVICE_CATEGORIES.map((c) => ({ id: c.id, label: c.shortLabel })),
  ];

  return (
    <section id="services" className="py-20 lg:py-28">
      <div className="mx-auto max-w-5xl px-5 lg:px-6">
        <div className="mx-auto max-w-xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
            Treatments
          </p>
          <h2 className="mt-2.5 text-3xl font-semibold text-ink sm:text-4xl">
            Care organized around what you actually need.
          </h2>
          <p className="mt-3 text-base text-ink-soft">
            {currentCategory
              ? currentCategory.summary
              : "Every visit begins with a plain explanation and a written cost estimate."}
          </p>
        </div>

        <div className="mt-8 flex justify-center">
          <div
            role="tablist"
            aria-label="Treatment categories"
            className="liquid-pill inline-flex max-w-full flex-wrap justify-center gap-1 rounded-3xl p-1 sm:rounded-full"
          >
            {tabs.map((tab) => {
              const active = selected === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setSelected(tab.id)}
                  className={`relative shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:px-4 sm:py-2 sm:text-[13px] ${
                    active ? "text-ink" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="treatment-tab"
                      transition={{ type: "spring", stiffness: 520, damping: 38, mass: 0.8 }}
                      className="absolute inset-0 rounded-full bg-white shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <motion.div
          key={selected}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="mt-10 grid gap-5 sm:grid-cols-2"
        >
          {items.map((service) => {
            const Icon = ICONS[service.iconName];
            const category = SERVICE_CATEGORIES.find((c) => c.id === service.category);

            return (
              <article
                key={service.id}
                className="liquid-glass group flex flex-col justify-between overflow-hidden rounded-3xl p-3 transition-transform duration-200 ease-out hover:-translate-y-0.5"
              >
                <div>
                  <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-black/[0.04]">
                    <img
                      src={service.image}
                      alt={service.imageAlt}
                      loading="lazy"
                      className={`h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] ${
                        service.imagePosition ?? "object-center"
                      }`}
                    />
                    <span className="liquid-pill absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-ink">
                      <Icon className="h-3.5 w-3.5 stroke-[1.9]" />
                      {category?.shortLabel}
                    </span>
                    <span className="liquid-pill absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-semibold text-ink">
                      {formatBasePrice(service.basePrice)}
                    </span>
                  </div>

                  <div className="px-4 pt-5">
                    <h3 className="text-lg font-semibold text-ink">
                      {service.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                      {service.description}
                    </p>
                  </div>
                </div>

                <div className="mx-4 mt-5 mb-2 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-4">
                  <div className="flex items-center gap-2 text-xs text-ink-soft">
                    <span className="inline-flex items-center gap-1 font-medium text-ink">
                      <Clock className="h-3.5 w-3.5 text-ink-soft" />
                      {service.duration}
                    </span>
                    <span>·</span>
                    <span>{service.priceCondition}</span>
                  </div>

                  <SectionLink
                    href="/#appointment"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent(SELECT_SERVICE_EVENT, { detail: service.id })
                      );
                    }}
                    className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline"
                  >
                    Book <ArrowUpRight className="h-3.5 w-3.5" />
                  </SectionLink>
                </div>
              </article>
            );
          })}
        </motion.div>

        <div className="mt-8 flex flex-col items-center gap-3 text-center">
          <SectionLink
            href="/#appointment"
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent(SELECT_SERVICE_EVENT, { detail: CUSTOM_SERVICE_ID })
              );
            }}
            className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-medium text-ink transition hover:bg-white/90"
          >
            Not sure or have a different issue? Describe your problem
            <ArrowUpRight className="h-3.5 w-3.5 text-accent" />
          </SectionLink>
          <p className="text-xs text-ink-soft">
            Base fees shown. Final pricing adjusts based on clinical exam, materials, and insurance—always confirmed upfront.
          </p>
        </div>
      </div>
    </section>
  );
}
