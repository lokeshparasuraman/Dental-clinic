/**
 * Custom iOS-style squircle dental brand mark and wordmark.
 * Uses `useId()` so multiple instances on the same page (header + footer)
 * never collide on SVG `<linearGradient>` IDs.
 */
import { useId } from "react";
import { CLINIC } from "../lib/site";

export function BrandLogo() {
  const uid = useId();
  const bgId = `${uid}-bg`;
  const glossId = `${uid}-gloss`;

  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width="32"
        height="32"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_4px_10px_rgba(0,113,227,0.28)]"
      >
        <defs>
          <linearGradient id={bgId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
            <stop stopColor="#42ACFF" />
            <stop offset="0.55" stopColor="#0071E3" />
            <stop offset="1" stopColor="#0A4598" />
          </linearGradient>
          <linearGradient id={glossId} x1="32" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFFFFF" stopOpacity="0.48" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
        <rect x="3" y="3" width="58" height="28" rx="14" fill={`url(#${glossId})`} />
        <path
          d="M23.5 18.5C18.5 18.5 15.5 22.8 15.5 28.2C15.5 34.4 18.2 38.6 19.6 44.2C20.3 47.1 22.1 48.5 24.1 48.5C26.4 48.5 27.6 46.1 28.6 42.3C29.3 39.7 30.3 38.4 32 38.4C33.7 38.4 34.7 39.7 35.4 42.3C36.4 46.1 37.6 48.5 39.9 48.5C41.9 48.5 43.7 47.1 44.4 44.2C45.8 38.6 48.5 34.4 48.5 28.2C48.5 22.8 45.5 18.5 40.5 18.5C37.2 18.5 35.1 20.1 32 20.1C28.9 20.1 26.8 18.5 23.5 18.5Z"
          fill="#FFFFFF"
        />
        <path
          d="M25.5 26.2C27.4 28.1 29.6 29 32 29C34.4 29 36.6 28.1 38.5 26.2"
          stroke="#0071E3"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">
        {CLINIC.name}
      </span>
    </span>
  );
}
