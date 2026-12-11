/**
 * Dark obsidian showcase highlighting core clinic principles (transparency,
 * digital diagnostics, comfort, and on-time scheduling).
 */
'use client';

import { motion } from "framer-motion";
import { Microscope, HeartHandshake, Clock, FileCheck2 } from "lucide-react";
import { SectionLink } from "../ui/SectionLink";

const highlights = [
  {
    icon: Microscope,
    title: "See what we see",
    text: "We look through your digital X-rays and 3D scans together on screen so every option makes sense.",
  },
  {
    icon: FileCheck2,
    title: "Pricing before we begin",
    text: "We verify your insurance ahead of time and share exact out-of-pocket costs before any treatment.",
  },
  {
    icon: HeartHandshake,
    title: "Built for nervous visitors",
    text: "Quiet rooms, gentle numbing, and the freedom to pause whenever you raise a hand.",
  },
  {
    icon: Clock,
    title: "Visits that start on time",
    text: "One patient per clinician, never double-booked, so your hour is spent in care instead of the lobby.",
  },
];

export default function WhyChooseUs() {
  return (
    <section
      id="experience"
      className="relative overflow-hidden bg-obsidian py-24 text-white lg:py-32"
    >
      <div className="pointer-events-none absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-accent/25 blur-[120px]" />
      <div className="pointer-events-none absolute right-1/4 -bottom-24 h-80 w-80 rounded-full bg-cyan-400/15 blur-[120px]" />

      <div className="relative mx-auto max-w-5xl px-5 lg:px-6">
        <div className="mx-auto max-w-xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/55">
            The Practice
          </p>
          <h2 className="mt-2.5 text-3xl font-semibold sm:text-4xl">
            A calmer kind of dental visit.
          </h2>
          <p className="mt-3 text-base text-white/65">
            Most people put off the dentist because it feels rushed or unclear. We built our
            clinic to feel the opposite.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          {highlights.map(({ icon: Icon, title, text }, idx) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.36, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
              className="liquid-dark rounded-3xl p-7"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-white">
                <Icon className="h-5 w-5 stroke-[1.75]" />
              </span>
              <h3 className="mt-6 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/65">{text}</p>
            </motion.div>
          ))}
        </div>

        <div className="liquid-dark mt-4 flex flex-col items-start justify-between gap-6 rounded-3xl p-6 sm:flex-row sm:items-center sm:p-7">
          <div>
            <p className="text-xl font-semibold sm:text-2xl">98% of patients refer a friend or family member.</p>
            <p className="mt-1 text-sm text-white/60">
              New patients receive a full exam, gentle cleaning, and 3D digital scan on their first visit.
            </p>
          </div>
          <SectionLink
            href="/#appointment"
            className="w-full shrink-0 rounded-full bg-[#ffffff] px-5 py-2.5 text-center text-sm font-medium text-[#1d1d1f] transition hover:bg-white/90 sm:w-auto"
          >
            Schedule first visit
          </SectionLink>
        </div>
      </div>
    </section>
  );
}
