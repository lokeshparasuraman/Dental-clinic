/**
 * Floating Liquid Glass navigation bar with centered mobile/tablet popup drawer.
 * - Uses `position: fixed` (with an inline spacer) for the top pill bar.
 * - Mobile/tablet menu (< 1024px) portals into `document.body` and centers cleanly
 *   in the viewport on all phone and tablet screen sizes.
 */
'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { CLINIC, NAV_LINKS } from "../../lib/site";
import { BrandLogo } from "../BrandLogo";
import { CenteredPopupDialog, useMediaQuery } from "../ui/ResponsivePopup";
import { SectionLink } from "../ui/SectionLink";
import { ThemeToggle } from "../ui/ThemeToggle";

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const isCompactNav = useMediaQuery("(max-width: 1023px)");

  // Always start at the top on full page load / browser reload
  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, []);

  /** Closes the mobile drawer and scrolls to the top when clicking the brand mark. */
  function handleLogoClick() {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 px-4 pt-3 sm:px-6">
        <div className="relative mx-auto flex h-14 max-w-5xl items-center justify-between rounded-full px-4 sm:px-5">
          <div
            aria-hidden="true"
            className="liquid-pill pointer-events-none absolute inset-0 -z-10 rounded-full"
          />
          <Link
            href="/"
            onClick={handleLogoClick}
            aria-label="Go to Dental Clinic home"
          >
            <BrandLogo />
          </Link>

          <nav className="hidden lg:block" aria-label="Main">
            <ul className="flex items-center gap-6">
              {NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <SectionLink
                    href={item.href}
                    className="text-[13px] font-medium text-ink/75 transition-colors hover:text-ink"
                  >
                    {item.label}
                  </SectionLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <a
              href={CLINIC.phonePrimaryHref}
              className="text-[13px] font-medium text-ink-soft transition-colors hover:text-ink"
            >
              {CLINIC.phonePrimary}
            </a>
            <ThemeToggle />
            <SectionLink
              href="/#appointment"
              className="liquid-btn rounded-full px-4 py-1.5 text-[13px] font-medium text-white transition active:scale-[0.97]"
            >
              Book visit
            </SectionLink>
          </div>

          <div className="flex items-center gap-1.5 lg:hidden">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="rounded-full p-2 text-ink hover:bg-black/[0.05]"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      <CenteredPopupDialog
        open={menuOpen && isCompactNav}
        onClose={() => setMenuOpen(false)}
        title={<BrandLogo />}
        role="dialog"
        ariaLabel="Site navigation menu"
        maxWidthClass="max-w-sm"
      >
        <div className="px-2 pb-2">
          <nav className="flex flex-col divide-y divide-black/[0.06]" aria-label="Mobile">
            {NAV_LINKS.map((item) => (
              <SectionLink
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-2 py-3.5 text-center text-base font-medium text-ink transition-colors hover:bg-black/[0.04]"
              >
                {item.label}
              </SectionLink>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2.5">
            <SectionLink
              href="/#appointment"
              onClick={() => setMenuOpen(false)}
              className="liquid-btn rounded-full py-3 text-center text-sm font-medium text-white"
            >
              Book a visit
            </SectionLink>
            <a
              href={CLINIC.phonePrimaryHref}
              className="py-1.5 text-center text-sm font-medium text-ink-soft hover:text-ink"
            >
              {CLINIC.phonePrimary}
            </a>
          </div>
        </div>
      </CenteredPopupDialog>

      <div className="h-18" aria-hidden="true" />
    </>
  );
}
