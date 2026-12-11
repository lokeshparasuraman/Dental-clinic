/**
 * Apple iOS Segmented Control with spring-animated floating glass thumb.
 * - For 3+ tabs (navigation bars across Reception, Doctor, Pharmacy):
 *   - Small Mobile → Large Mobile (< md / 768px): Renders a sleek Apple iOS Menu Card
 *     dropdown so tabs never wrap onto awkward 2nd rows or clip off-screen.
 *   - Tablet / Laptop / PC / TV (>= md): Renders a single-row floating-glass capsule.
 * - For 2-option binary switches (e.g. New / Returning patient, Bill / Rx):
 *   - Always renders a crisp side-by-side pill toggle across all screen sizes.
 */
'use client';

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";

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
  const menuRef = useRef<HTMLDivElement>(null);

  const useMobileMenuCard = items.length >= 3;
  const activeItem = items.find((item) => item.id === value) ?? items[0];

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <>
      {/* Small Mobile -> Large Mobile (< 768px): Apple iOS Menu Card Dropdown */}
      {useMobileMenuCard && activeItem && (
        <>
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setMenuOpen(false)}
                className="fixed inset-0 z-40 bg-black/35 backdrop-blur-md dark:bg-black/60 md:hidden"
              />
            )}
          </AnimatePresence>

          <div ref={menuRef} className={`relative z-50 w-full md:hidden ${className}`}>
          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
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

            <motion.span
              animate={{ rotate: menuOpen ? 180 : 0 }}
              transition={MENU_SPRING}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-ink-soft"
            >
              <ChevronDown className="h-4 w-4" />
            </motion.span>
          </motion.button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                role="menu"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="ios-popover absolute right-0 left-0 z-50 mt-2 origin-top overflow-hidden rounded-2xl p-1.5"
              >
                {items.map((item) => {
                  const isActive = item.id === value;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      onClick={() => {
                        onChange(item.id);
                        setMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold transition-colors ${
                        isActive
                          ? "bg-accent/10 text-accent"
                          : "text-ink hover:bg-black/[0.04]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {item.icon && (
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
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
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        </>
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
              onClick={() => onChange(item.id)}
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
