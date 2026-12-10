/**
 * Official Calendly Embed Integration (`CalendlyEmbed.tsx`).
 * Loads Calendly's official `widget.js` + `widget.css` once on demand and supports
 * both Popup Widget (`openCalendlyPopup`) and Inline Embed (`CalendlyInlineWidget`)
 * cleanly inside our site without opening external browser tabs.
 */
'use client';

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    Calendly?: {
      initPopupWidget: (opts: { url: string }) => void;
      initInlineWidget: (opts: {
        url: string;
        parentElement: HTMLElement;
        prefill?: Record<string, unknown>;
      }) => void;
      closePopupWidget?: () => void;
    };
  }
}

let scriptPromise: Promise<void> | null = null;

/** Lazily loads Calendly's official embed stylesheet and script once. */
export function ensureCalendlyWidgetAssets(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.Calendly) return Promise.resolve();

  if (!document.querySelector('link[data-calendly-widget="1"]')) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://assets.calendly.com/assets/external/widget.css";
    link.setAttribute("data-calendly-widget", "1");
    document.head.appendChild(link);
  }

  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[data-calendly-widget="1"]'
      );
      if (existing) {
        if (window.Calendly) return resolve();
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(), { once: true });
        return;
      }

      const script = document.createElement("script");
      script.src = "https://assets.calendly.com/assets/external/widget.js";
      script.async = true;
      script.setAttribute("data-calendly-widget", "1");
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Failed to load schedule widget"));
      document.body.appendChild(script);
    });
  }

  return scriptPromise;
}

/** Opens the official in-page Popup Schedule Widget over the current page. */
export async function openCalendlyPopup(url: string): Promise<void> {
  if (!url) return;
  try {
    await ensureCalendlyWidgetAssets();
    if (window.Calendly?.initPopupWidget) {
      window.Calendly.initPopupWidget({ url });
      return;
    }
  } catch {
    // Fallback if script blocked by an ad-blocker
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

/** Official Inline Schedule Embed component. */
export function CalendlyInlineWidget({
  url,
  className = "h-[620px] w-full",
}: {
  url: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !url) return;
    let cancelled = false;

    el.innerHTML = "";
    ensureCalendlyWidgetAssets()
      .then(() => {
        if (cancelled || !el || !window.Calendly?.initInlineWidget) return;
        window.Calendly.initInlineWidget({ url, parentElement: el });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [url]);

  return <div ref={containerRef} className={className} />;
}
