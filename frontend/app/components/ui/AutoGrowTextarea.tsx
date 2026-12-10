/**
 * Apple-style auto-expanding textarea:
 * - Removes the manual corner resize handle (`resize-none`).
 * - Stays compact at its base `rows` height until typed text actually overflows
 *   below the visible area, then smoothly expands to fit — and re-measures on
 *   screen/container resize across mobile, tablet, PC, and TV widths.
 */
'use client';

import { useCallback, useEffect, useRef, type TextareaHTMLAttributes } from "react";

export function AutoGrowTextarea({
  className = "",
  value,
  rows = 2,
  onChange,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const syncHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // Reset to natural rows height first so shrinking works cleanly too
    el.style.height = "auto";
    // Only grow beyond base height when content overflows vertically
    if (el.scrollHeight > el.clientHeight) {
      el.style.height = `${el.scrollHeight}px`;
    }
  }, []);

  useEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => syncHeight());
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncHeight]);

  return (
    <textarea
      ref={ref}
      rows={rows}
      value={value}
      onChange={(e) => {
        onChange?.(e);
        syncHeight();
      }}
      className={`resize-none overflow-hidden ${className}`}
      {...props}
    />
  );
}
