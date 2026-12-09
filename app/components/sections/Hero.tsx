/**
 * Hero section featuring concise, welcoming copy, studio photograph frame,
 * and key clinic metrics sized to fit cleanly above the fold.
 */
'use client';

import { motion } from "framer-motion";
import { ArrowRight, Star } from "lucide-react";
import { SectionLink } from "../ui/SectionLink";

const HERO_STATS = [
  { label: "4.9 / 5", sub: "250+ Google reviews", mobileSub: "250+ reviews", star: true },
  { label: "15 years in Dharmapuri", mobileLabel: "15 yrs", sub: "8,000+ patients cared for", mobileSub: "in Dharmapuri" },
  { label: "Same-day urgent care", mobileLabel: "Same-day", sub: "Slots open every morning", mobileSub: "urgent care" },
];

export default function Hero() {
  return (
    <section id="hero" className="pt-8 pb-16 sm:pt-10 lg:pt-11 lg:pb-20">
      <div className="mx-auto max-w-5xl px-5 lg:px-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-2xl text-center"
        >
          <h1 className="text-[32px] font-semibold leading-[1.08] text-ink sm:text-5xl">
            Gentle dental care, built around you.
          </h1>

          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-soft sm:text-base">
            Clear pricing, calm visits, and same-day care when you need it.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <SectionLink
              href="/#appointment"
              className="liquid-btn inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium text-white transition active:scale-[0.98]"
            >
              Book a visit
            </SectionLink>
            <SectionLink
              href="/#services"
              className="liquid-pill inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium text-ink transition hover:bg-white/90 active:scale-[0.98]"
            >
              Treatments <ArrowRight className="h-4 w-4" />
            </SectionLink>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="liquid-glass relative mt-8 overflow-hidden rounded-[2rem] p-2 sm:mt-9 sm:p-2.5"
        >
          <div className="relative aspect-[16/10] overflow-hidden rounded-[1.5rem] sm:aspect-[21/9]">
            <img
              src="/images/tamilnadu-clinic-hero.jpg"
              alt="Modern Tamil Nadu dental clinic in Dharmapuri"
              className="h-full w-full object-cover"
            />

            <div className="liquid-pill absolute inset-x-3 bottom-3 hidden grid-cols-3 divide-x divide-black/[0.08] rounded-2xl px-5 py-3 sm:grid">
              {HERO_STATS.map((stat, idx) => (
                <div key={stat.label} className={idx === 0 ? "pr-4" : idx === 1 ? "px-4" : "pl-4"}>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    {stat.star && <Star className="h-3.5 w-3.5 fill-ink" />}
                    {stat.label}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">{stat.sub}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-black/[0.08] px-2 pt-3 pb-1.5 text-center sm:hidden">
            {HERO_STATS.map((stat) => (
              <div key={stat.label} className="px-1">
                <p className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-ink">
                  {stat.star && <Star className="h-3 w-3 fill-ink" />}
                  {stat.mobileLabel ?? stat.label}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-soft">{stat.mobileSub}</p>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
