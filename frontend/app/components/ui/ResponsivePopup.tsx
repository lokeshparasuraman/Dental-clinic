/**
 * Shared responsive portal popup & modal primitives (`ResponsivePopup.tsx`).
 *
 * Ensures every menu, select popover, and modal across `/`, `/reception`, `/doctor`,
 * and `/pharmacy` portals into `document.body` so ancestors with `transform`,
 * `backdrop-filter`, `sticky`, or `overflow-hidden` never trap or misalign popups:
 * - Mobile (< 768px): Menus open dead-center in the viewport with frosted backdrop,
 *   body scroll lock, title bar, close button, and touch-friendly spacing.
 * - Tablet / Laptop / Desktop / TV (>= 768px): Dropdown menus anchor cleanly to
 *   their trigger element, clamp inside viewport edges, and flip upward if needed.
 */
'use client';

import {
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

const POPUP_SPRING = {
  type: "spring" as const,
  stiffness: 460,
  damping: 34,
  mass: 0.78,
};

let activeScrollLocks = 0;
let savedBodyOverflow = "";
let savedHtmlOverflow = "";

/** SSR-safe client mount check without setState-in-effect warnings. */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

/** Reactive CSS media-query hook for responsive popup layouts. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onStoreChange);
      return () => mql.removeEventListener("change", onStoreChange);
    },
    () => (typeof window !== "undefined" ? window.matchMedia(query).matches : false),
    () => false
  );
}

export function useIsMobile(): boolean {
  return useMediaQuery("(max-width: 767px)");
}

/** Reference-counted body scroll lock so nested popups never prematurely unlock scroll. */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === "undefined") return;
    if (activeScrollLocks === 0) {
      savedBodyOverflow = document.body.style.overflow;
      savedHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
    }
    activeScrollLocks += 1;
    return () => {
      activeScrollLocks = Math.max(0, activeScrollLocks - 1);
      if (activeScrollLocks === 0) {
        document.body.style.overflow = savedBodyOverflow;
        document.documentElement.style.overflow = savedHtmlOverflow;
      }
    };
  }, [locked]);
}

/** Closes on Escape key while open. */
export function useEscapeDismiss(open: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

interface CenteredPopupProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: string;
  role?: "dialog" | "menu" | "listbox";
  ariaLabel?: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  children: ReactNode;
}

/**
 * Centered Liquid Glass portal sheet for mobile menus, selects, and modal dialogs.
 */
export function CenteredPopupDialog({
  open,
  onClose,
  title,
  subtitle,
  role = "dialog",
  ariaLabel,
  maxWidthClass = "max-w-sm",
  zIndexClass = "z-[110]",
  children,
}: CenteredPopupProps) {
  const isClient = useIsClient();
  useBodyScrollLock(open);
  useEscapeDismiss(open, onClose);

  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="centered-popup-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-black/45 p-4 dark:bg-black/70 sm:p-6`}
        >
          <motion.div
            key="centered-popup-panel"
            role={role}
            aria-modal="true"
            aria-label={ariaLabel}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
            }}
            exit={{
              opacity: 0,
              scale: 0.96,
              y: 6,
              transition: { duration: 0.11, ease: [0.4, 0, 1, 1] },
            }}
            onClick={(e) => e.stopPropagation()}
            className={`ios-popover flex max-h-[82dvh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-3xl`}
          >
            {(title || subtitle) && (
              <div className="flex items-center justify-between gap-3 border-b border-black/[0.06] px-4 py-3.5">
                <div className="min-w-0">
                  {title && (
                    <div className="truncate text-sm font-semibold text-ink">
                      {title}
                    </div>
                  )}
                  {subtitle && (
                    <p className="mt-0.5 truncate text-[11px] text-ink-soft">
                      {subtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close menu"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-ink-soft transition hover:bg-black/[0.12] hover:text-ink active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <div className="flex-1 overflow-y-auto overscroll-contain p-2">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

interface AnchoredPosition {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
  openUpward: boolean;
}

function computeAnchoredPosition(
  rect: DOMRect,
  align: "left" | "right",
  minMenuWidth: number,
  matchTriggerWidth: boolean
): AnchoredPosition {
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  const margin = 12;
  const gap = 6;

  const desiredWidth = matchTriggerWidth
    ? Math.max(rect.width, minMenuWidth)
    : Math.max(minMenuWidth, rect.width);
  const clampedWidth = Math.min(desiredWidth, viewportW - margin * 2);

  const spaceBelow = viewportH - rect.bottom - margin - gap;
  const spaceAbove = rect.top - margin - gap;
  const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(
    140,
    Math.min(320, openUpward ? spaceAbove : spaceBelow)
  );

  const rawLeft =
    align === "right" ? rect.right - clampedWidth : rect.left;
  const left = Math.max(
    margin,
    Math.min(rawLeft, viewportW - clampedWidth - margin)
  );

  return openUpward
    ? {
        bottom: viewportH - rect.top + gap,
        left,
        minWidth: clampedWidth,
        maxWidth: viewportW - margin * 2,
        maxHeight,
        openUpward: true,
      }
    : {
        top: rect.bottom + gap,
        left,
        minWidth: clampedWidth,
        maxWidth: viewportW - margin * 2,
        maxHeight,
        openUpward: false,
      };
}

interface AnchoredPopoverProps {
  open: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
  align?: "left" | "right";
  minWidth?: number;
  matchTriggerWidth?: boolean;
  role?: "menu" | "listbox";
  ariaLabel?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Viewport-aware anchored portal popover for tablet & desktop (`>= 768px`).
 * Automatically clamps horizontally inside the screen and flips upward if near bottom.
 */
export function AnchoredPopoverPortal({
  open,
  onClose,
  triggerRef,
  align = "left",
  minWidth = 210,
  matchTriggerWidth = true,
  role = "listbox",
  ariaLabel,
  className = "",
  children,
}: AnchoredPopoverProps) {
  const isClient = useIsClient();
  const [pos, setPos] = useState<AnchoredPosition | null>(null);
  useEscapeDismiss(open, onClose);

  useLayoutEffect(() => {
    if (!open || typeof window === "undefined") return;

    const update = () => {
      const el = triggerRef.current;
      if (!el) return;
      setPos(
        computeAnchoredPosition(
          el.getBoundingClientRect(),
          align,
          minWidth,
          matchTriggerWidth
        )
      );
    };

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, triggerRef, align, minWidth, matchTriggerWidth]);

  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {open && pos && (
        <>
          <motion.div
            key="anchored-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            onClick={onClose}
            className="fixed inset-0 z-[105] bg-black/15 backdrop-blur-[1.5px] dark:bg-black/35"
          />
          <motion.div
            key="anchored-popover"
            role={role}
            aria-label={ariaLabel}
            initial={{
              opacity: 0,
              y: pos.openUpward ? 6 : -6,
              scale: 0.97,
            }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: pos.openUpward ? 6 : -6,
              scale: 0.97,
            }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: "fixed",
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              minWidth: pos.minWidth,
              maxWidth: pos.maxWidth,
              maxHeight: pos.maxHeight,
            }}
            className={`ios-popover z-[110] overflow-y-auto overscroll-contain rounded-2xl p-1.5 ${
              pos.openUpward ? "origin-bottom" : "origin-top"
            } ${className}`}
          >
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
