/**
 * Apple iOS Spring Motion Primitives (`IosMotion.tsx`).
 * Provides consistent, hardware-friendly iOS spring animations for expandable
 * drawers/forms, tab transitions, and authentic iOS toggle switches across all portals.
 */
'use client';

import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";

const IOS_SPRING = {
  type: "spring" as const,
  stiffness: 440,
  damping: 36,
  mass: 0.85,
};

/** Smooth Apple iOS animated expand/collapse wrapper for inline forms, editors, and archives. */
export function IosCollapse({
  open,
  children,
  className = "",
}: {
  open: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0, y: -6 }}
          animate={{ opacity: 1, height: "auto", y: 0 }}
          exit={{ opacity: 0, height: 0, y: -6 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Smooth Apple iOS tab content transition wrapper. */
export function IosTabTransition({
  tabKey,
  children,
}: {
  tabKey: string;
  children: ReactNode;
}) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={tabKey}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Authentic Apple iOS toggle switch (`#34c759` green ON state + spring-gliding thumb). */
export function IosSwitch({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-[#34c759]" : "bg-black/15"
      }`}
    >
      <motion.span
        layout
        transition={IOS_SPRING}
        className={`h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] ${
          checked ? "ml-auto" : "mr-auto"
        }`}
      />
    </button>
  );
}
