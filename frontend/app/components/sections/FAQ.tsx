/**
 * Expandable FAQ accordion paired with direct front-desk contact shortcuts.
 */
'use client';

import { useState } from "react";
import { Plus, Minus } from "lucide-react";
import { CLINIC } from "../../lib/site";

const faqs = [
  {
    q: "Do you take my dental insurance?",
    a: "We accept most major PPO plans and submit claims for you. Add your plan name when booking and our front desk will check your benefits before you arrive.",
  },
  {
    q: "How does a first visit work?",
    a: "Plan for about an hour. We take low-radiation digital X-rays, do a gentle cleaning, and review your scans together on screen. If anything needs care, you leave with a clear written estimate.",
  },
  {
    q: "What if I have a sudden toothache or chipped tooth?",
    a: "We keep openings every morning for urgent issues. Call us directly or request Same-Day Emergency Relief and we will get you seen as soon as possible.",
  },
  {
    q: "I get anxious at the dentist. Will this feel different?",
    a: "Yes. Let us know when you book so we can schedule extra time, walk through each step before we begin, and pause whenever you raise a hand.",
  },
  {
    q: "Will whitening make my teeth sensitive?",
    a: "We apply a desensitizing gel before and after treatment to protect your enamel. Most patients notice little to no sensitivity afterward.",
  },
  {
    q: "How do I reschedule or cancel?",
    a: "Call, email, or message us on WhatsApp at least 24 hours ahead and we will move your appointment.",
  },
];

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="py-20 lg:py-28">
      <div className="mx-auto grid max-w-5xl gap-10 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:px-6">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
            Questions
          </p>
          <h2 className="mt-2.5 text-3xl font-semibold text-ink sm:text-4xl">
            Plain answers before you book.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">
            Still wondering about coverage or a specific treatment? Reach our front desk directly.
          </p>

          <div className="liquid-glass mt-6 rounded-3xl p-5">
            <div className="flex flex-wrap gap-4 text-sm font-medium">
              <a href={CLINIC.phonePrimaryHref} className="text-accent hover:underline">
                {CLINIC.phonePrimary}
              </a>
              <a
                href={CLINIC.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:underline"
              >
                WhatsApp
              </a>
              <a href={CLINIC.emailHref} className="text-accent hover:underline">
                Email
              </a>
            </div>
          </div>
        </div>

        <div className="liquid-glass divide-y divide-black/[0.07] rounded-3xl px-6 sm:px-7">
          {faqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 py-5 text-left"
                >
                  <span className="text-[15px] font-medium text-ink">{item.q}</span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/75 text-ink ring-1 ring-black/[0.06]">
                    {isOpen ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  </span>
                </button>
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="pb-5 pr-6 text-sm leading-relaxed text-ink-soft">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
