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

/**
 * Smooth Apple iOS animated expand/collapse wrapper for inline forms, editors, and expandable cards.
 * Uses `overflow: hidden` ONLY while animating height, then switches to `overflow: visible`
 * once open so nested dropdown popovers (`IosSelect`) are never clipped.
 */
export function IosCollapse({
  open,
  children,
  className = "",
}: {
  open: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [settledOpen, setSettledOpen] = useState(open);

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0, y: -6 }}
          animate={{ opacity: 1, height: "auto", y: 0 }}
          exit={{ opacity: 0, height: 0, y: -6 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          onAnimationStart={() => setSettledOpen(false)}
          onAnimationComplete={() => setSettledOpen(true)}
          style={{ overflow: settledOpen ? "visible" : "hidden" }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Apple iOS spring-rotating expand/collapse chevron button. */
export function IosExpandChevron({
  expanded,
  onClick,
  ariaLabel = "Toggle patient details",
}: {
  expanded: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
}) {
  return (
    <motion.button
      type="button"
      aria-label={ariaLabel}
      aria-expanded={expanded}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      animate={{ rotate: expanded ? 180 : 0 }}
      transition={IOS_SPRING}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
        expanded
          ? "bg-accent text-white shadow-[0_3px_10px_rgba(0,113,227,0.35)]"
          : "bg-black/[0.06] text-ink/75 hover:bg-accent/15 hover:text-accent group-hover:bg-accent/12 group-hover:text-accent"
      }`}
    >
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M5.5 7.75L10 12.25L14.5 7.75" />
      </svg>
    </motion.button>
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
    <div style={{ overflowAnchor: "none" }}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tabKey}
          initial={{ opacity: 0, y: 10 }}
          animate={{
            opacity: 1,
            y: 0,
            transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
          }}
          exit={{
            opacity: 0,
            y: -6,
            transition: { duration: 0.11, ease: [0.4, 0, 1, 1] },
          }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Authentic Apple segmented filter bar — clean neutral elevated thumb, zero neon glow. */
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
    <div className="flex w-full flex-nowrap items-center justify-between gap-0.5 rounded-xl bg-black/[0.06] p-1">
      {items.map((item) => {
        const active = value === item.id;
        return (
          <motion.button
            key={item.id}
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => onChange(item.id)}
            aria-pressed={active}
            className={`relative flex-1 rounded-[9px] px-2 py-1.5 text-center text-[11px] font-semibold transition-colors xl:px-2.5 xl:text-xs ${
              active ? "text-ink" : "text-ink-soft hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={IOS_SPRING}
                className="ios-segment-thumb absolute inset-0 rounded-[9px]"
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
 * Apple iOS Refresh Button with zero layout shift & smooth Framer Motion icon morphing.
 * - Fixed dimensions (`h-9 w-9 sm:w-[106px]`) so clicking Refresh NEVER wraps the header
 *   or shifts neighboring buttons on any screen size.
 * - Smooth spring-animated icon transitions (`RefreshCw` -> spinning `Loader2` -> `Check`).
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
  const stateKey = isBusy ? "busy" : justUpdated ? "done" : "idle";

  async function handleClick() {
    if (isBusy) return;
    setSpinning(true);
    setJustUpdated(false);
    const minSpin = new Promise((resolve) => setTimeout(resolve, 480));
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
      whileTap={{ scale: 0.93 }}
      transition={IOS_SPRING}
      onClick={handleClick}
      disabled={isBusy}
      aria-busy={isBusy}
      aria-label={isBusy ? "Refreshing" : justUpdated ? "Updated" : "Refresh"}
      title={isBusy ? "Refreshing..." : justUpdated ? "Updated" : "Refresh"}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors duration-200 disabled:cursor-wait sm:w-[108px] sm:px-3.5 ${
        isBusy
          ? "bg-accent text-white shadow-[0_3px_12px_rgba(0,113,227,0.38)]"
          : justUpdated
            ? "bg-emerald-600 text-white shadow-[0_3px_12px_rgba(5,150,105,0.35)]"
            : "liquid-pill text-ink hover:bg-white"
      }`}
    >
      <span className="relative flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        <AnimatePresence mode="wait" initial={false}>
          {stateKey === "busy" ? (
            <motion.span
              key="busy"
              initial={{ opacity: 0, scale: 0.5, rotate: -60 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.5, rotate: 60 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-center"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            </motion.span>
          ) : stateKey === "done" ? (
            <motion.span
              key="done"
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.4 }}
              transition={IOS_SPRING}
              className="flex items-center justify-center"
            >
              <Check className="h-3.5 w-3.5" />
            </motion.span>
          ) : (
            <motion.span
              key="idle"
              initial={{ opacity: 0, scale: 0.6, rotate: -45 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.6, rotate: 45 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-center"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span className="hidden whitespace-nowrap sm:inline">
        {isBusy ? "Syncing" : justUpdated ? "Updated" : "Refresh"}
      </span>
    </motion.button>
  );
}

const SWITCH_SPRING = {
  type: "spring" as const,
  stiffness: 560,
  damping: 34,
  mass: 0.65,
};

/** Authentic Apple iOS toggle switch (`#34c759` green ON state + GPU-composited spring thumb). */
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
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer touch-manipulation select-none items-center rounded-full p-0.5 transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-[#34c759]" : "bg-black/15"
      }`}
    >
      <motion.span
        initial={false}
        animate={{ x: checked ? 20 : 0 }}
        transition={SWITCH_SPRING}
        className="block h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)]"
      />
    </button>
  );
}
