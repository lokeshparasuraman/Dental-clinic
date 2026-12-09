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
      className={`inline-flex items-center gap-0.5 rounded-full bg-black/[0.055] p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.05)] ${
        fullWidth ? "grid w-full" : ""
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
            className={`relative inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              active ? "text-ink" : "text-ink-soft hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 520, damping: 38, mass: 0.75 }}
                className="absolute inset-0 rounded-full bg-white shadow-[0_2px_8px_rgba(15,23,42,0.1),0_0_0_0.5px_rgba(0,0,0,0.04)]"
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
