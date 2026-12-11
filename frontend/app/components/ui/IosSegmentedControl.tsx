/**
 * Apple iOS Segmented Control with spring-animated floating glass thumb.
 * - For 3+ tabs (navigation bars across Reception, Doctor, Pharmacy):
 *   - Small Mobile -> Large Mobile (< md / 768px): Trigger pill opens a centered
 *     portal Menu Sheet in the middle of the viewport so navigation menus are
 *     never stuck static at the top or clipped by sticky headers.
 *   - Tablet / Laptop / PC / TV (>= md): Renders a single-row floating-glass capsule.
 * - For 2-option binary switches (e.g. New / Returning patient, Bill / Rx):
 *   - Always renders a crisp side-by-side pill toggle across all screen sizes.
 */
'use client';

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { CenteredPopupDialog, useIsMobile } from "./ResponsivePopup";

export interface SegmentedItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
}

interface IosSegmentedControlProps<T extends string> {
  items: SegmentedItem<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  fullWidth?: boolean;
  className?: string;
}

const MENU_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 36,
  mass: 0.72,
};

export function IosSegmentedControl<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  fullWidth = false,
  className = "",
}: IosSegmentedControlProps<T>) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isMobile = useIsMobile();
  const switchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current !== null) {
        window.clearTimeout(switchTimerRef.current);
      }
    };
  }, []);

  const useMobileMenuCard = items.length >= 3;
  const activeItem = items.find((item) => item.id === value) ?? items[0];

  function handleMobileSelect(nextId: T) {
    setMenuOpen(false);
    if (nextId === value) return;

    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
    }

    // Let the centered sheet dismiss first, then reset scroll to top and smoothly animate in the new section.
    switchTimerRef.current = window.setTimeout(() => {
      switchTimerRef.current = null;
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
      onChange(nextId);
    }, 65);
  }

  function handleDesktopSelect(nextId: T) {
    if (nextId === value) return;
    if (useMobileMenuCard && typeof window !== "undefined" && window.scrollY > 120) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    onChange(nextId);
  }

  return (
    <>
      {/* Small Mobile -> Large Mobile (< 768px): Trigger Pill + Centered Portal Menu Sheet */}
      {useMobileMenuCard && activeItem && (
        <div className={`relative w-full md:hidden ${className}`}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="liquid-pill flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-shadow hover:bg-white"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              {activeItem.icon && (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-accent text-white shadow-[0_3px_10px_rgba(0,113,227,0.3)]">
                  {activeItem.icon}
                </span>
              )}
              <span className="truncate text-[13px] font-semibold text-ink">
                {activeItem.label}
              </span>
            </span>

            <span
              style={{
                transform: menuOpen ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-ink-soft"
            >
              <ChevronDown className="h-4 w-4" />
            </span>
          </button>

          <CenteredPopupDialog
            open={menuOpen && isMobile}
            onClose={() => setMenuOpen(false)}
            title="Switch Section"
            role="menu"
            ariaLabel="Portal section navigation"
            maxWidthClass="max-w-sm"
          >
            <div className="space-y-1">
              {items.map((item) => {
                const isActive = item.id === value;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isActive}
                    onClick={() => handleMobileSelect(item.id)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors ${
                      isActive
                        ? "bg-accent/10 text-accent"
                        : "text-ink hover:bg-black/[0.04]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {item.icon && (
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                            isActive
                              ? "bg-accent text-white shadow-sm"
                              : "bg-black/[0.05] text-ink-soft"
                          }`}
                        >
                          {item.icon}
                        </span>
                      )}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {isActive && (
                      <Check className="h-4 w-4 shrink-0 text-accent" strokeWidth={2.5} />
                    )}
                  </button>
                );
              })}
            </div>
          </CenteredPopupDialog>
        </div>
      )}

      {/* Tablet / PC / TV (>= 768px for 3+ tabs, or all sizes for 2-tab binary toggles) */}
      <div
        role="tablist"
        className={`${
          useMobileMenuCard
            ? "hidden md:inline-flex md:w-auto md:flex-nowrap md:rounded-xl"
            : "grid w-full grid-cols-2 rounded-xl sm:inline-flex sm:w-auto sm:flex-nowrap"
        } items-center gap-0.5 bg-black/[0.06] p-1 ${
          fullWidth ? "sm:grid sm:w-full" : ""
        } ${className}`}
        style={
          fullWidth ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` } : undefined
        }
      >
        {items.map((item) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleDesktopSelect(item.id)}
              className={`relative inline-flex items-center justify-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-semibold transition-colors lg:px-3.5 ${
                active
                  ? "text-ink"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              {active && (
                <motion.span
                  layoutId={layoutId}
                  transition={MENU_SPRING}
                  className="ios-segment-thumb absolute inset-0 rounded-[9px]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap">
                {item.icon}
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
