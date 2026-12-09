/**
 * Site footer with brand mark (reloads to `/`), smooth section navigation,
 * clinic contact links, and in-page Liquid Glass modals for Privacy & Terms
 * so the landing page and embedded map stay alive without reloading.
 */
'use client';

import { useState } from "react";
import Link from "next/link";
import { CLINIC, NAV_LINKS } from "../../lib/site";
import type { LegalDocKey } from "../../lib/legal";
import { BrandLogo } from "../BrandLogo";
import { SectionLink } from "../ui/SectionLink";
import { LegalModal } from "../ui/LegalModal";

export default function Footer() {
  const [openLegal, setOpenLegal] = useState<LegalDocKey | null>(null);

  return (
    <>
      <footer className="border-t border-black/[0.06] bg-white/60 backdrop-blur-xl">
        <div className="mx-auto max-w-5xl px-5 py-14 lg:px-6">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              {/* Use Next.js <Link> instead of <a> to satisfy @next/next/no-html-link-for-pages
                  while smoothly scrolling back to the top when already on the home page. */}
              <Link
                href="/"
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                aria-label="Go to Dental Clinic home"
              >
                <BrandLogo />
              </Link>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-soft">
                {CLINIC.tagline} Gentle care, transparent pricing, and visits that respect your
                schedule.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink">
                Navigation
              </p>
              <ul className="mt-3.5 space-y-2 text-sm text-ink-soft">
                {NAV_LINKS.map((item) => (
                  <li key={item.href}>
                    <SectionLink href={item.href} className="hover:text-ink">
                      {item.label}
                    </SectionLink>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink">
                Clinic
              </p>
              <ul className="mt-3.5 space-y-2 text-sm text-ink-soft">
                <li>
                  <a href={CLINIC.phonePrimaryHref} className="hover:text-ink">
                    {CLINIC.phonePrimary}
                  </a>
                </li>
                <li>
                  <a href={CLINIC.emailHref} className="hover:text-ink">
                    {CLINIC.email}
                  </a>
                </li>
                <li>
                  <a
                    href={CLINIC.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-ink"
                  >
                    WhatsApp Front Desk
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-black/[0.06] pt-6 text-xs text-ink-soft sm:flex-row">
            <p>© {new Date().getFullYear()} {CLINIC.name}. All rights reserved.</p>
            <div className="flex gap-5">
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  setOpenLegal("privacy");
                }}
                className="hover:text-ink"
              >
                Privacy Policy
              </a>
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  setOpenLegal("terms");
                }}
                className="hover:text-ink"
              >
                Terms of Service
              </a>
            </div>
          </div>
        </div>
      </footer>

      <LegalModal docKey={openLegal} onClose={() => setOpenLegal(null)} />
    </>
  );
}
