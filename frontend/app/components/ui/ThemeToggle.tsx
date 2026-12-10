/**
 * Apple iOS / macOS Theme Switcher (`Device Default`, `Light`, `Dark`).
 * - Always defaults to `"system"` (Device Default) when no manual choice is saved.
 * - Live-syncs with OS `prefers-color-scheme` when set to Device Default.
 * - Syncs instantaneously across all open tabs (`/`, `/reception`, `/doctor`, `/pharmacy`).
 */
'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Contrast, Moon, Sun } from "lucide-react";

export type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "dc-theme";
const THEME_EVENT = "dc-theme-change";

function readStoredTheme(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    // Ignore storage access errors
  }
  return "system";
}

function subscribeTheme(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  media.addEventListener("change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
    media.removeEventListener("change", callback);
  };
}

function getServerSnapshot(): ThemePreference {
  return "system";
}

function resolveTheme(pref: ThemePreference): "light" | "dark" {
  if (pref === "light" || pref === "dark") return pref;
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyThemeToDocument(pref: ThemePreference): void {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(pref);
  const root = document.documentElement;
  root.setAttribute("data-theme", resolved);
  root.setAttribute("data-theme-pref", pref);
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

const THEME_OPTIONS: {
  id: ThemePreference;
  label: string;
  icon: typeof Contrast;
}[] = [
  { id: "system", label: "Device Default", icon: Contrast },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
];

export function ThemeToggle({ align = "right" }: { align?: "left" | "right" }) {
  const pref = useSyncExternalStore(
    subscribeTheme,
    readStoredTheme,
    getServerSnapshot
  );
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    applyThemeToDocument(pref);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = () => {
      if (readStoredTheme() === "system") {
        applyThemeToDocument("system");
      }
    };
    media.addEventListener("change", handleSystemChange);
    return () => {
      media.removeEventListener("change", handleSystemChange);
    };
  }, [pref]);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function selectTheme(next: ThemePreference) {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
    applyThemeToDocument(next);
    window.dispatchEvent(new Event(THEME_EVENT));
    setOpen(false);
  }

  const ActiveIcon =
    pref === "dark" ? Moon : pref === "light" ? Sun : Contrast;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <motion.button
        type="button"
        whileTap={{ scale: 0.93 }}
        onClick={() => setOpen((v) => !v)}
        aria-label="Appearance theme"
        title={`Theme: ${THEME_OPTIONS.find((o) => o.id === pref)?.label || "Device Default"}`}
        aria-expanded={open}
        aria-haspopup="menu"
        className="liquid-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-ink transition hover:bg-white"
      >
        <ActiveIcon className="h-4 w-4" />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={`ios-popover absolute z-50 mt-2 w-44 overflow-hidden rounded-2xl p-1.5 ${
              align === "left" ? "left-0" : "right-0"
            }`}
          >
            {THEME_OPTIONS.map(({ id, label, icon: Icon }) => {
              const active = pref === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => selectTheme(id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    active
                      ? "bg-accent/12 text-accent"
                      : "text-ink hover:bg-black/[0.05]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </span>
                  {active && <Check className="h-3.5 w-3.5 text-accent" strokeWidth={2.5} />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
