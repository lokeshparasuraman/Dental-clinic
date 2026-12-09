/**
 * Patient testimonials grid displayed in Liquid Glass quote cards.
 */
'use client';

import { motion } from "framer-motion";
import { Star } from "lucide-react";

const reviews = [
  {
    quote:
      "I avoided dentists for four years after a rough experience elsewhere. They walked me through every X-ray, shared the exact cost upfront, and the cleaning was completely painless.",
    name: "Emily Chen",
    visit: "Routine Cleaning",
    avatar: "/images/testimonials/patient-1.jpg",
    avatarPosition: "object-[center_25%]",
  },
  {
    quote:
      "My implant feels just like my own tooth. Every follow-up started right on time and the doctor called the next morning to check how I was feeling.",
    name: "David Brown",
    visit: "Dental Implant",
    avatar: "/images/testimonials/patient-2.jpg",
    avatarPosition: "object-center",
  },
  {
    quote:
      "Did clear aligners over eight months. Seeing the 3D scan at the first visit made it easy to decide, and there were zero surprise fees along the way.",
    name: "Sophia Wang",
    visit: "Clear Aligners",
    avatar: "/images/testimonials/patient-3.jpg",
    avatarPosition: "object-[center_35%]",
  },
  {
    quote:
      "Chipped a front tooth on a Tuesday morning and they saw me before lunch. You honestly cannot tell which tooth was repaired.",
    name: "Marcus Vance",
    visit: "Urgent Repair",
    avatar: "/images/testimonials/patient-4.jpg",
    avatarPosition: "object-[center_25%]",
  },
];

export default function Testimonials() {
  return (
    <section id="reviews" className="py-20 lg:py-28">
      <div className="mx-auto max-w-5xl px-5 lg:px-6">
        <div className="mx-auto max-w-xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
            Patient Notes
          </p>
          <h2 className="mt-2.5 text-3xl font-semibold text-ink sm:text-4xl">
            From people who sit in our chairs.
          </h2>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {reviews.map((item, idx) => (
            <motion.figure
              key={item.name}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.36, delay: (idx % 2) * 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="liquid-glass flex flex-col justify-between rounded-3xl p-7"
            >
              <div>
                <div className="flex gap-1 text-ink">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
                <blockquote className="mt-4 text-[15px] leading-relaxed text-ink">
                  “{item.quote}”
                </blockquote>
              </div>

              <figcaption className="mt-6 flex items-center gap-3.5 border-t border-black/[0.06] pt-4">
                <img
                  src={item.avatar}
                  alt={`Smiling portrait of ${item.name}`}
                  loading="lazy"
                  className={`h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-white/80 shadow-xs ${item.avatarPosition}`}
                />
                <div>
                  <p className="text-sm font-semibold text-ink">{item.name}</p>
                  <p className="text-xs text-ink-soft">{item.visit}</p>
                </div>
              </figcaption>
            </motion.figure>
          ))}
        </div>
      </div>
    </section>
  );
}
