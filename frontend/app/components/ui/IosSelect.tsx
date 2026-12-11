/**
 * Apple iOS / macOS Liquid Glass Popover Select Menu (`IosSelect`).
 * Replaces harsh native OS `<select>` popups with a frosted glass floating menu,
 * spring animation, optional status color dots, grouped sections, and Apple blue checkmark.
 */
'use client';

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronsUpDown } from "lucide-react";

export interface IosSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  dotClass?: string;
}

export interface IosSelectGroup {
  label: string;
  options: IosSelectOption[];
}

interface IosSelectProps {
  value: string;
  onChange: (value: string) => void;
  options?: IosSelectOption[];
  groups?: IosSelectGroup[];
  placeholder?: string;
  prefix?: string;
  variant?: "pill" | "field" | "largeField";
  align?: "left" | "right";
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  menuClassName?: string;
}

export function IosSelect({
  value,
  onChange,
  options,
  groups,
  placeholder = "Select...",
  prefix,
  variant = "field",
  align = "left",
  disabled = false,
  ariaLabel,
  className = "",
  menuClassName = "",
}: IosSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const allOptions = useMemo(() => {
    if (options) return options;
    if (groups) return groups.flatMap((g) => g.options);
    return [];
  }, [options, groups]);

  const selected = allOptions.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const triggerStyles =
    variant === "pill"
      ? "liquid-pill rounded-full px-3.5 py-2 text-xs font-medium text-ink"
      : variant === "largeField"
        ? "ios-input w-full rounded-xl px-3.5 py-2.5 text-sm text-ink"
        : "ios-input w-full rounded-xl px-3 py-2 text-xs font-medium text-ink";

  const renderOptionButton = (opt: IosSelectOption) => {
    const isSelected = opt.value === value;
    return (
      <button
        key={opt.value}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => {
          onChange(opt.value);
          setOpen(false);
        }}
        className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
          isSelected
            ? "bg-accent/[0.11] font-semibold text-accent"
            : "font-medium text-ink hover:bg-black/[0.045]"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {opt.dotClass && (
            <span className={`h-2 w-2 shrink-0 rounded-full ${opt.dotClass}`} />
          )}
          <span className="truncate">
            {opt.label}
            {opt.sublabel && (
              <span
                className={`ml-1.5 font-normal ${
                  isSelected ? "text-accent/80" : "text-ink-soft"
                }`}
              >
                {opt.sublabel}
              </span>
            )}
          </span>
        </span>
        {isSelected && <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.4] text-accent" />}
      </button>
    );
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-black/35 backdrop-blur-md dark:bg-black/60"
          />
        )}
      </AnimatePresence>

      <div
        ref={rootRef}
        className={`relative ${open ? "z-50" : ""} ${variant === "pill" ? "inline-block" : "w-full"} ${className}`}
      >
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`flex items-center justify-between gap-2 outline-none transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${triggerStyles} ${
          open ? "ring-2 ring-accent/25 border-accent/60" : ""
        }`}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {selected?.dotClass && (
            <span className={`h-2 w-2 shrink-0 rounded-full ${selected.dotClass}`} />
          )}
          {prefix && <span className="text-ink-soft font-normal">{prefix}</span>}
          <span className="truncate">{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-ink-soft/80" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={`ios-popover absolute z-50 mt-1.5 max-h-72 min-w-[210px] overflow-y-auto rounded-2xl p-1.5 ${
              align === "right" ? "right-0" : "left-0"
            } ${variant !== "pill" ? "w-full" : ""} ${menuClassName}`}
          >
            {groups ? (
              <div className="space-y-1.5">
                {groups.map((group) => (
                  <div key={group.label}>
                    <p className="px-3 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft/80">
                      {group.label}
                    </p>
                    <div className="space-y-0.5">
                      {group.options.map(renderOptionButton)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-0.5">{allOptions.map(renderOptionButton)}</div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </>
  );
}
