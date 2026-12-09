/**
 * Apple iOS Spring Motion Primitives (`IosMotion.tsx`).
 * Provides consistent, hardware-friendly iOS spring animations for expandable
 * drawers/forms, tab transitions, and authentic iOS toggle switches across all portals.
 */
'use client';

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, RefreshCw } from "lucide-react";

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

/** Smooth Apple iOS tab / filter content transition wrapper. */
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
        initial={{ opacity: 0, y: 8, scale: 0.995 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.995 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Smooth Apple iOS spring pill group (used for multi-option filter bars like Reception status filters). */
export function IosFilterPills<T extends string>({
  layoutId,
  value,
  onChange,
  items,
}: {
  layoutId: string;
  value: T;
  onChange: (next: T) => void;
  items: { id: T; label: string }[];
}) {
  return (
    <div className="liquid-pill flex w-full flex-wrap gap-1.5 rounded-2xl p-1.5 sm:inline-flex sm:w-auto sm:rounded-full">
      {items.map((item) => {
        const active = value === item.id;
        return (
          <motion.button
            key={item.id}
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => onChange(item.id)}
            aria-pressed={active}
            className={`relative rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              active ? "text-white" : "text-ink/80 hover:bg-white/70 hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={IOS_SPRING}
                className="absolute inset-0 rounded-full bg-accent shadow-[0_3px_10px_rgba(0,113,227,0.35)]"
              />
            )}
            <span className="relative z-10 whitespace-nowrap">{item.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

/**
 * Apple iOS Refresh Button with visible circular loader spinner (`Loader2`),
 * minimum spin duration (so fast local responses still give clear tactile feedback),
 * and brief green checkmark confirmation.
 */
export function IosRefreshButton({
  onRefresh,
  refreshing = false,
}: {
  onRefresh: () => Promise<boolean | void> | boolean | void;
  refreshing?: boolean;
}) {
  const [spinning, setSpinning] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);

  const isBusy = spinning || refreshing;

  async function handleClick() {
    if (isBusy) return;
    setSpinning(true);
    setJustUpdated(false);
    const minSpin = new Promise((resolve) => setTimeout(resolve, 450));
    try {
      const [result] = await Promise.all([Promise.resolve(onRefresh()), minSpin]);
      if (result !== false) {
        setJustUpdated(true);
        setTimeout(() => setJustUpdated(false), 1100);
      }
    } catch {
      // Do not show "Updated" if refresh failed
    } finally {
      setSpinning(false);
    }
  }

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      onClick={handleClick}
      disabled={isBusy}
      aria-busy={isBusy}
      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all disabled:cursor-wait ${
        isBusy
          ? "bg-accent text-white shadow-[0_3px_10px_rgba(0,113,227,0.35)]"
          : justUpdated
            ? "bg-emerald-600 text-white shadow-sm"
            : "liquid-pill text-ink hover:bg-white"
      }`}
    >
      {isBusy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : justUpdated ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <RefreshCw className="h-3.5 w-3.5" />
      )}
      <span>{isBusy ? "Refreshing..." : justUpdated ? "Updated" : "Refresh"}</span>
    </motion.button>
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
