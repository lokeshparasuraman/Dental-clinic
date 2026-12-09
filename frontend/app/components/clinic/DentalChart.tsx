/**
 * Apple-grade Anatomical 32-Tooth FDI Odontogram (`DentalChart.tsx`).
 *
 * Features:
 * - Distinct anatomical SVG silhouettes for Molars, Premolars, Canines, and Incisors
 *   with realistic orientation (upper maxilla roots pointing up, lower mandible roots down).
 * - Visual condition overlays directly inside the tooth SVG (RCT root canal glow,
 *   Implant titanium screw threads, Crown gold sheen, Caries focal lesion, Filling cap,
 *   Extraction mark, and ghosted Missing outline).
 * - Spring-animated Apple iOS brush bar, hover micro-lift, live anatomical tooth name
 *   readout, and removable summary chips.
 */
'use client';

import { useState } from "react";
import { motion } from "framer-motion";
import { RotateCcw, X } from "lucide-react";
import type { ToothCondition } from "../../lib/appointmentsStore";

const UPPER_RIGHT = ["18", "17", "16", "15", "14", "13", "12", "11"];
const UPPER_LEFT = ["21", "22", "23", "24", "25", "26", "27", "28"];
const LOWER_RIGHT = ["48", "47", "46", "45", "44", "43", "42", "41"];
const LOWER_LEFT = ["31", "32", "33", "34", "35", "36", "37", "38"];

type ToothKind = "molar" | "premolar" | "canine" | "incisor";

function getToothKind(fdi: string): ToothKind {
  const pos = Number(fdi[1]);
  if (pos >= 6) return "molar";
  if (pos >= 4) return "premolar";
  if (pos === 3) return "canine";
  return "incisor";
}

function getToothName(fdi: string): string {
  const quadMap: Record<string, string> = {
    "1": "Upper Right",
    "2": "Upper Left",
    "3": "Lower Left",
    "4": "Lower Right",
  };
  const posMap: Record<string, string> = {
    "1": "Central Incisor",
    "2": "Lateral Incisor",
    "3": "Canine",
    "4": "1st Premolar",
    "5": "2nd Premolar",
    "6": "1st Molar",
    "7": "2nd Molar",
    "8": "Wisdom Tooth (3rd Molar)",
  };
  return `#${fdi} · ${quadMap[fdi[0]] ?? ""} ${posMap[fdi[1]] ?? ""}`.trim();
}

export const TOOTH_CONDITIONS: {
  id: ToothCondition;
  label: string;
  short: string;
  dotColor: string;
  fill: string;
  stroke: string;
  pillBg: string;
  pillText: string;
}[] = [
  {
    id: "caries",
    label: "Caries",
    short: "C",
    dotColor: "#ff3b30",
    fill: "#fee2e2",
    stroke: "#ef4444",
    pillBg: "bg-red-500/12",
    pillText: "text-red-700",
  },
  {
    id: "rct",
    label: "RCT",
    short: "RCT",
    dotColor: "#af52de",
    fill: "#f3e8ff",
    stroke: "#9333ea",
    pillBg: "bg-purple-500/12",
    pillText: "text-purple-700",
  },
  {
    id: "filling",
    label: "Filling",
    short: "F",
    dotColor: "#007aff",
    fill: "#e0f2fe",
    stroke: "#0284c7",
    pillBg: "bg-sky-500/12",
    pillText: "text-sky-700",
  },
  {
    id: "crown",
    label: "Crown",
    short: "Cr",
    dotColor: "#ff9500",
    fill: "#fef3c7",
    stroke: "#d97706",
    pillBg: "bg-amber-500/14",
    pillText: "text-amber-800",
  },
  {
    id: "implant",
    label: "Implant",
    short: "Im",
    dotColor: "#34c759",
    fill: "#dcfce7",
    stroke: "#16a34a",
    pillBg: "bg-emerald-500/12",
    pillText: "text-emerald-700",
  },
  {
    id: "extraction",
    label: "Extract",
    short: "Ex",
    dotColor: "#ff6b00",
    fill: "#ffedd5",
    stroke: "#ea580c",
    pillBg: "bg-orange-500/12",
    pillText: "text-orange-800",
  },
  {
    id: "missing",
    label: "Missing",
    short: "×",
    dotColor: "#8e8e93",
    fill: "transparent",
    stroke: "#a1a1aa",
    pillBg: "bg-zinc-500/12",
    pillText: "text-zinc-600",
  },
  {
    id: "healthy",
    label: "Erase",
    short: "",
    dotColor: "#d1d5db",
    fill: "#ffffff",
    stroke: "#d4d4d8",
    pillBg: "bg-black/[0.05]",
    pillText: "text-ink-soft",
  },
];

const CONDITION_MAP = Object.fromEntries(
  TOOTH_CONDITIONS.map((c) => [c.id, c])
) as Record<ToothCondition, (typeof TOOTH_CONDITIONS)[number]>;

/** Handcrafted anatomical tooth SVG oriented for upper (roots up) or lower (roots down) arch. */
function ToothSvg({
  kind,
  arch,
  condition,
}: {
  kind: ToothKind;
  arch: "upper" | "lower";
  condition?: ToothCondition;
}) {
  const style = condition ? CONDITION_MAP[condition] : CONDITION_MAP.healthy;
  const isMissing = condition === "missing";
  const isLower = arch === "lower";

  // SVG paths drawn in upper-arch coordinates (roots at top y=2..18, crown at bottom y=17..42)
  // For lower arch, we vertically flip the group around center y=22.
  const paths: Record<ToothKind, { root: string; crown: string }> = {
    molar: {
      root: "M7 20 C6 11, 8 4, 11 4 C13.5 4, 14.5 11, 16 14 C17.5 11, 18.5 4, 21 4 C24 4, 26 11, 25 20",
      crown: "M5 20 C4 30, 5.5 39, 10 40 C13 40.5, 14.5 38, 16 38 C17.5 38, 19 40.5, 22 40 C26.5 39, 28 30, 27 20 Z",
    },
    premolar: {
      root: "M9 20 C9.5 11, 12 4, 16 4 C20 4, 22.5 11, 23 20",
      crown: "M7 20 C6.5 30, 8.5 39, 13 40 C15 40.2, 17 40.2, 19 40 C23.5 39, 25.5 30, 25 20 Z",
    },
    canine: {
      root: "M10 20 C10.5 10, 13 3, 16 3 C19 3, 21.5 10, 22 20",
      crown: "M8 20 C7.5 29, 10.5 37, 16 41 C21.5 37, 24.5 29, 24 20 Z",
    },
    incisor: {
      root: "M10 20 C10.5 11, 13 4, 16 4 C19 4, 21.5 11, 22 20",
      crown: "M8 20 C8 30, 9 39, 12 40 L20 40 C23 39, 24 30, 24 20 Z",
    },
  };

  const p = paths[kind];

  return (
    <svg
      viewBox="0 0 32 44"
      className={`h-11 w-8 transition-all duration-150 ${isMissing ? "opacity-40" : ""}`}
      aria-hidden="true"
    >
      <g transform={isLower ? "translate(0 44) scale(1 -1)" : undefined}>
        {/* Root */}
        <path
          d={p.root}
          fill={
            condition === "implant"
              ? "#bbf7d0"
              : condition === "rct"
                ? "#ede9fe"
                : isMissing
                  ? "none"
                  : "#f8fafc"
          }
          stroke={style.stroke}
          strokeWidth={isMissing ? 1.2 : 1.35}
          strokeDasharray={isMissing ? "2.5 2" : undefined}
          strokeLinejoin="round"
        />

        {/* Implant titanium screw post inside root */}
        {condition === "implant" && (
          <g stroke="#15803d" strokeWidth="1.25" strokeLinecap="round">
            <line x1="16" y1="6" x2="16" y2="19" />
            <line x1="13" y1="9" x2="19" y2="9" />
            <line x1="13" y1="12.5" x2="19" y2="12.5" />
            <line x1="13.5" y1="16" x2="18.5" y2="16" />
          </g>
        )}

        {/* RCT glowing canal lines inside root */}
        {condition === "rct" && (
          <g stroke="#9333ea" strokeWidth="1.6" strokeLinecap="round">
            {kind === "molar" ? (
              <>
                <line x1="11.5" y1="7" x2="13.5" y2="23" />
                <line x1="20.5" y1="7" x2="18.5" y2="23" />
              </>
            ) : (
              <line x1="16" y1="6.5" x2="16" y2="24" />
            )}
          </g>
        )}

        {/* Crown */}
        <path
          d={p.crown}
          fill={style.fill}
          stroke={style.stroke}
          strokeWidth={isMissing ? 1.2 : 1.5}
          strokeDasharray={isMissing ? "2.5 2" : undefined}
          strokeLinejoin="round"
        />

        {/* Subtle enamel specular highlight */}
        {!isMissing && (
          <path
            d="M11 24 C11 28, 11.5 32, 13 34"
            fill="none"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        )}

        {/* Caries focal lesion dot */}
        {condition === "caries" && (
          <circle cx="16" cy="30" r="3.4" fill="#ef4444" />
        )}

        {/* Filling smooth inlay */}
        {condition === "filling" && (
          <rect x="11.5" y="27" width="9" height="6" rx="3" fill="#0284c7" />
        )}

        {/* Crown metallic shimmer arc */}
        {condition === "crown" && (
          <path
            d="M9 26 Q16 23 23 26"
            fill="none"
            stroke="#d97706"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        )}

        {/* Extraction X overlay */}
        {condition === "extraction" && (
          <g stroke="#ea580c" strokeWidth="2" strokeLinecap="round">
            <line x1="11" y1="25" x2="21" y2="35" />
            <line x1="21" y1="25" x2="11" y2="35" />
          </g>
        )}
      </g>
    </svg>
  );
}

interface DentalChartProps {
  value: Record<string, ToothCondition>;
  onChange: (next: Record<string, ToothCondition>) => void;
}

export function DentalChart({ value, onChange }: DentalChartProps) {
  const [brush, setBrush] = useState<ToothCondition>("caries");
  const [hoveredTooth, setHoveredTooth] = useState<string | null>(null);

  const chartedEntries = Object.entries(value).filter(
    ([, cond]) => cond && cond !== "healthy"
  );

  function toggleTooth(tooth: string) {
    const next = { ...value };
    if (brush === "healthy" || next[tooth] === brush) {
      delete next[tooth];
    } else {
      next[tooth] = brush;
    }
    onChange(next);
  }

  function clearTooth(tooth: string) {
    const next = { ...value };
    delete next[tooth];
    onChange(next);
  }

  const renderArch = (
    rightQuad: string[],
    leftQuad: string[],
    arch: "upper" | "lower",
    archLabel: string
  ) => (
    <div
      className={`rounded-2xl px-3 py-3 ${
        arch === "upper"
          ? "bg-gradient-to-b from-rose-50/60 via-white/70 to-white/40"
          : "bg-gradient-to-t from-rose-50/60 via-white/70 to-white/40"
      }`}
    >
      <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft/80">
        <span>Right · Q{arch === "upper" ? "1" : "4"}</span>
        <span className="text-ink-soft">{archLabel}</span>
        <span>Left · Q{arch === "upper" ? "2" : "3"}</span>
      </div>

      <div className="flex items-center justify-center gap-1 overflow-x-auto pb-1">
        {[rightQuad, leftQuad].map((quad, qIdx) => (
          <div key={qIdx} className="flex items-center gap-1">
            {qIdx === 1 && (
              <div
                className="mx-1.5 flex h-12 flex-col items-center justify-center"
                aria-hidden="true"
              >
                <span className="h-full w-px bg-gradient-to-b from-transparent via-black/20 to-transparent" />
              </div>
            )}
            {quad.map((tooth) => {
              const cond = value[tooth];
              const kind = getToothKind(tooth);
              return (
                <motion.button
                  key={tooth}
                  type="button"
                  whileHover={{ y: arch === "upper" ? -2 : 2, scale: 1.07 }}
                  whileTap={{ scale: 0.93 }}
                  transition={{ type: "spring", stiffness: 520, damping: 32 }}
                  onMouseEnter={() => setHoveredTooth(tooth)}
                  onMouseLeave={() => setHoveredTooth(null)}
                  onClick={() => toggleTooth(tooth)}
                  title={`${getToothName(tooth)}${cond ? ` — ${CONDITION_MAP[cond].label}` : ""}`}
                  className={`group flex flex-col items-center rounded-xl px-0.5 py-1 transition-colors ${
                    cond
                      ? "bg-white shadow-[0_3px_10px_rgba(15,23,42,0.08)] ring-1 ring-black/[0.08]"
                      : "hover:bg-white/80"
                  }`}
                >
                  {arch === "upper" && (
                    <span
                      className={`mb-0.5 font-mono text-[10px] font-semibold ${
                        cond ? "text-ink" : "text-ink-soft"
                      }`}
                    >
                      {tooth}
                    </span>
                  )}
                  <ToothSvg kind={kind} arch={arch} condition={cond} />
                  {arch === "lower" && (
                    <span
                      className={`mt-0.5 font-mono text-[10px] font-semibold ${
                        cond ? "text-ink" : "text-ink-soft"
                      }`}
                    >
                      {tooth}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="rounded-3xl border border-black/[0.07] bg-gradient-to-b from-white/95 to-slate-50/75 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] sm:p-5">
      {/* Header & Live Anatomical Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-ink">
            Anatomical Dental Chart · FDI 32-Tooth
          </p>
          <p className="mt-0.5 text-[11px] text-ink-soft">
            {hoveredTooth
              ? `${getToothName(hoveredTooth)}${
                  value[hoveredTooth]
                    ? ` (${CONDITION_MAP[value[hoveredTooth]].label})`
                    : " — Healthy"
                }`
              : "Select a condition brush below and tap any tooth to chart."}
          </p>
        </div>

        {chartedEntries.length > 0 && (
          <button
            type="button"
            onClick={() => onChange({})}
            className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-3 py-1 text-[11px] font-medium text-ink-soft transition hover:bg-black/[0.09] hover:text-ink"
          >
            <RotateCcw className="h-3 w-3" />
            Clear ({chartedEntries.length})
          </button>
        )}
      </div>

      {/* Apple iOS Condition Brush Bar */}
      <div className="mt-3 flex flex-wrap gap-1.5 rounded-2xl bg-black/[0.04] p-1.5">
        {TOOTH_CONDITIONS.map((c) => {
          const active = brush === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setBrush(c.id)}
              className={`relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                active ? "text-ink" : "text-ink-soft hover:text-ink"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="dental-chart-brush"
                  transition={{ type: "spring", stiffness: 520, damping: 36 }}
                  className="absolute inset-0 rounded-full bg-white shadow-[0_2px_8px_rgba(15,23,42,0.12)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: c.dotColor }}
                />
                {c.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Upper & Lower Anatomical Arches */}
      <div className="mt-4 space-y-2.5">
        {renderArch(UPPER_RIGHT, UPPER_LEFT, "upper", "Upper Arch · Maxilla")}
        {renderArch(LOWER_RIGHT, LOWER_LEFT, "lower", "Lower Arch · Mandible")}
      </div>

      {/* Charted Teeth Summary Pills */}
      {chartedEntries.length > 0 && (
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-3">
          {chartedEntries.map(([tooth, cond]) => {
            const c = CONDITION_MAP[cond];
            return (
              <span
                key={tooth}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${c.pillBg} ${c.pillText}`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: c.dotColor }}
                />
                #{tooth} {c.label}
                <button
                  type="button"
                  aria-label={`Remove ${c.label} on tooth ${tooth}`}
                  onClick={() => clearTooth(tooth)}
                  className="ml-0.5 opacity-60 hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
