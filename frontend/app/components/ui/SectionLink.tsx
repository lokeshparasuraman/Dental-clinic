/**
 * In-page anchor link that scrolls smoothly to the visual center of the target
 * section for any viewport size (mobile, tablet, laptop, PC, TV), accounting for
 * the fixed floating header and ignoring outer section padding.
 * Falls back to normal navigation when clicked from another route (`/privacy`, `/terms`).
 */
'use client';

import Link from "next/link";
import { MouseEvent, ReactNode } from "react";

interface SectionLinkProps {
  href: string;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}

export function scrollToSection(targetId: string): boolean {
  const el = document.getElementById(targetId);
  if (!el) return false;

  // Measure the actual inner content container (skip decorative absolute/pointer-events-none layers like in #experience)
  const contentEl =
    (el.querySelector(":scope > div:not(.pointer-events-none)") as HTMLElement | null) ??
    (el.firstElementChild as HTMLElement | null) ??
    el;
  const rect = contentEl.getBoundingClientRect();

  // Dynamically measure the fixed floating header height
  const headerEl = document.querySelector("header");
  const headerHeight = headerEl ? headerEl.getBoundingClientRect().bottom : 76;
  const usableHeight = Math.max(window.innerHeight - headerHeight, 240);

  let targetY: number;
  if (rect.height <= usableHeight - 32) {
    // Section fits in viewport -> center it cleanly below the floating header
    const topOffset = headerHeight + (usableHeight - rect.height) / 2;
    targetY = window.scrollY + rect.top - topOffset;
  } else {
    // Tall section (e.g. Treatments grid or Booking on small mobile) -> align content heading cleanly below header
    const breathingRoom = window.innerWidth < 640 ? 16 : 24;
    targetY = window.scrollY + rect.top - (headerHeight + breathingRoom);
  }

  window.scrollTo({
    top: Math.max(0, Math.round(targetY)),
    behavior: "smooth",
  });
  return true;
}

export function SectionLink({ href, className, onClick, children }: SectionLinkProps) {
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.();

    const hashIndex = href.indexOf("#");
    if (hashIndex === -1) return;

    const targetId = href.slice(hashIndex + 1);
    if (document.getElementById(targetId)) {
      e.preventDefault();
      // Wait one frame so mobile drawer scroll-lock (`overflow: hidden`) clears first
      requestAnimationFrame(() => {
        scrollToSection(targetId);
      });
    }
  }

  return (
    <Link href={href} scroll={false} onClick={handleClick} className={className}>
      {children}
    </Link>
  );
}
