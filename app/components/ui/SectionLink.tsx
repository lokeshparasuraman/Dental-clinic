/**
 * In-page anchor link that scrolls smoothly to a section without triggering
 * a Next.js route reload. Falls back to normal navigation when clicked from
 * another route (e.g. `/privacy` or `/terms`).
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

export function SectionLink({ href, className, onClick, children }: SectionLinkProps) {
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.();

    const hashIndex = href.indexOf("#");
    if (hashIndex === -1) return;

    const targetId = href.slice(hashIndex + 1);
    const el = document.getElementById(targetId);

    if (el) {
      e.preventDefault();
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <Link href={href} scroll={false} onClick={handleClick} className={className}>
      {children}
    </Link>
  );
}
