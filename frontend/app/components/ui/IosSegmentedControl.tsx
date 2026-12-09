/**
 * Apple iOS Segmented Control with spring-animated floating glass thumb.
 */
'use client';

import type { ReactNode } from "react";
import { motion } from "framer-motion";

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

export function IosSegmentedControl<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  fullWidth = false,
  className = "",
}: IosSegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={`flex w-full flex-wrap items-center gap-1 rounded-2xl border border-black/[0.08] bg-black/[0.06] p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)] sm:inline-flex sm:w-auto sm:flex-nowrap sm:rounded-full ${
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
            className={`relative inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:flex-initial sm:rounded-full sm:px-3.5 sm:py-1.5 ${
              active
                ? "text-white"
                : "text-ink/80 hover:bg-white/60 hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 520, damping: 38, mass: 0.75 }}
                className="absolute inset-0 rounded-xl bg-accent shadow-[0_4px_14px_rgba(0,113,227,0.36)] sm:rounded-full"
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
  );
}
