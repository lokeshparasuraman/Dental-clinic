/**
 * Apple iOS / macOS Liquid Glass Popover Select Menu (`IosSelect`).
 * - Mobile (< 768px): Opens centered in the viewport via portal with frosted backdrop,
 *   title header, close button, and touch-friendly option rows.
 * - Tablet / Laptop / Desktop / TV (>= 768px): Anchors cleanly to the trigger via
 *   portal, clamping inside viewport edges and flipping upward if near the bottom.
 */
'use client';

import { useMemo, useRef, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  AnchoredPopoverPortal,
  CenteredPopupDialog,
  useIsMobile,
} from "./ResponsivePopup";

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
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const isMobile = useIsMobile();

  const allOptions = useMemo(() => {
    if (options) return options;
    if (groups) return groups.flatMap((g) => g.options);
    return [];
  }, [options, groups]);

  const selected = allOptions.find((o) => o.value === value);
  const parsedMinWidth =
    Number(menuClassName.match(/min-w-\[(\d+)px\]/)?.[1]) ||
    (variant === "pill" ? 210 : 180);

  const modalTitle =
    ariaLabel ||
    (prefix ? prefix.replace(/:$/, "").trim() : undefined) ||
    placeholder;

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
        className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 text-left transition-colors ${
          isMobile ? "py-2.5 text-[13px]" : "py-2 text-xs"
        } ${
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

  const optionsContent = groups ? (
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
  );

  return (
    <div
      className={`relative ${variant === "pill" ? "inline-block" : "w-full"} ${className}`}
    >
      <button
        ref={triggerRef}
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

      {isMobile ? (
        <CenteredPopupDialog
          open={open}
          onClose={() => setOpen(false)}
          title={modalTitle}
          role="listbox"
          ariaLabel={ariaLabel || modalTitle}
          maxWidthClass="max-w-sm"
        >
          {optionsContent}
        </CenteredPopupDialog>
      ) : (
        <AnchoredPopoverPortal
          open={open}
          onClose={() => setOpen(false)}
          triggerRef={triggerRef}
          align={align}
          minWidth={parsedMinWidth}
          matchTriggerWidth={variant !== "pill"}
          role="listbox"
          ariaLabel={ariaLabel}
          className={menuClassName}
        >
          {optionsContent}
        </AnchoredPopoverPortal>
      )}
    </div>
  );
}
