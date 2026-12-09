/**
 * Interactive 32-tooth FDI Odontogram (Dental Chart) for dentists.
 * Select a clinical condition brush and tap any tooth to mark or clear it.
 */
'use client';

import { useState } from "react";
import type { ToothCondition } from "../../lib/appointmentsStore";

const UPPER_RIGHT = ["18", "17", "16", "15", "14", "13", "12", "11"];
const UPPER_LEFT = ["21", "22", "23", "24", "25", "26", "27", "28"];
const LOWER_RIGHT = ["48", "47", "46", "45", "44", "43", "42", "41"];
const LOWER_LEFT = ["31", "32", "33", "34", "35", "36", "37", "38"];

export const TOOTH_CONDITIONS: {
  id: ToothCondition;
  label: string;
  short: string;
  chipClass: string;
  toothClass: string;
}[] = [
  {
    id: "caries",
    label: "Caries",
    short: "C",
    chipClass: "bg-red-100 text-red-900 ring-red-500/30",
    toothClass: "bg-red-500 text-white border-red-600",
  },
  {
    id: "rct",
    label: "RCT",
    short: "R",
    chipClass: "bg-purple-100 text-purple-900 ring-purple-500/30",
    toothClass: "bg-purple-600 text-white border-purple-700",
  },
  {
    id: "filling",
    label: "Filling",
    short: "F",
    chipClass: "bg-sky-100 text-sky-900 ring-sky-500/30",
    toothClass: "bg-sky-500 text-white border-sky-600",
  },
  {
    id: "crown",
    label: "Crown",
    short: "Cr",
    chipClass: "bg-amber-100 text-amber-900 ring-amber-500/30",
    toothClass: "bg-amber-500 text-white border-amber-600",
  },
  {
    id: "implant",
    label: "Implant",
    short: "Im",
    chipClass: "bg-emerald-100 text-emerald-900 ring-emerald-500/30",
    toothClass: "bg-emerald-600 text-white border-emerald-700",
  },
  {
    id: "extraction",
    label: "Extract",
    short: "Ex",
    chipClass: "bg-orange-100 text-orange-900 ring-orange-500/30",
    toothClass: "bg-orange-600 text-white border-orange-700",
  },
  {
    id: "missing",
    label: "Missing",
    short: "×",
    chipClass: "bg-zinc-200 text-zinc-800 ring-zinc-400/40",
    toothClass: "bg-zinc-300 text-zinc-600 border-zinc-400 line-through",
  },
  {
    id: "healthy",
    label: "Clear",
    short: "",
    chipClass: "bg-white text-ink-soft ring-black/10",
    toothClass: "bg-white text-ink border-black/15 hover:border-accent",
  },
];

const CONDITION_MAP = Object.fromEntries(
  TOOTH_CONDITIONS.map((c) => [c.id, c])
) as Record<ToothCondition, (typeof TOOTH_CONDITIONS)[number]>;

interface DentalChartProps {
  value: Record<string, ToothCondition>;
  onChange: (next: Record<string, ToothCondition>) => void;
}

export function DentalChart({ value, onChange }: DentalChartProps) {
  const [brush, setBrush] = useState<ToothCondition>("caries");

  function toggleTooth(tooth: string) {
    const next = { ...value };
    if (brush === "healthy" || next[tooth] === brush) {
      delete next[tooth];
    } else {
      next[tooth] = brush;
    }
    onChange(next);
  }

  const renderRow = (leftSide: string[], rightSide: string[], label: string) => (
    <div>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
        {label}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <div className="flex gap-1">
          {leftSide.map((tooth) => {
            const cond = value[tooth];
            const style = cond ? CONDITION_MAP[cond] : CONDITION_MAP.healthy;
            return (
              <button
                key={tooth}
                type="button"
                onClick={() => toggleTooth(tooth)}
                title={`Tooth #${tooth}${cond ? ` (${CONDITION_MAP[cond].label})` : ""}`}
                className={`flex h-9 w-8 flex-col items-center justify-center rounded-lg border text-[10px] font-semibold transition ${style.toothClass}`}
              >
                <span>{tooth}</span>
                {style.short && <span className="text-[8px] leading-none opacity-90">{style.short}</span>}
              </button>
            );
          })}
        </div>
        <span className="mx-1 h-7 w-px bg-black/15" aria-hidden="true" />
        <div className="flex gap-1">
          {rightSide.map((tooth) => {
            const cond = value[tooth];
            const style = cond ? CONDITION_MAP[cond] : CONDITION_MAP.healthy;
            return (
              <button
                key={tooth}
                type="button"
                onClick={() => toggleTooth(tooth)}
                title={`Tooth #${tooth}${cond ? ` (${CONDITION_MAP[cond].label})` : ""}`}
                className={`flex h-9 w-8 flex-col items-center justify-center rounded-lg border text-[10px] font-semibold transition ${style.toothClass}`}
              >
                <span>{tooth}</span>
                {style.short && <span className="text-[8px] leading-none opacity-90">{style.short}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="rounded-2xl border border-black/[0.07] bg-zinc-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-ink">
          Interactive Dental Chart (FDI 32-Tooth)
        </p>
        <div className="flex flex-wrap gap-1">
          {TOOTH_CONDITIONS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setBrush(c.id)}
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ring-1 transition ${
                c.chipClass
              } ${brush === c.id ? "ring-2 ring-ink" : "opacity-75 hover:opacity-100"}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 space-y-2.5 overflow-x-auto pb-1">
        {renderRow(UPPER_RIGHT, UPPER_LEFT, "Upper Arch (Right 18–11 | Left 21–28)")}
        {renderRow(LOWER_RIGHT, LOWER_LEFT, "Lower Arch (Right 48–41 | Left 31–38)")}
      </div>
    </div>
  );
}
