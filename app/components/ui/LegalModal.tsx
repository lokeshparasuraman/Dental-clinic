/**
 * Liquid Glass modal sheet for viewing Privacy Policy or Terms of Service
 * without leaving the landing page, keeping Google Maps and form state alive.
 */
'use client';

import { useEffect } from "react";
import { X } from "lucide-react";
import { LEGAL_DOCS, type LegalDocKey } from "../../lib/legal";

interface LegalModalProps {
  docKey: LegalDocKey | null;
  onClose: () => void;
}

export function LegalModal({ docKey, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!docKey) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [docKey, onClose]);

  if (!docKey) return null;

  const doc = LEGAL_DOCS[docKey];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/30 backdrop-blur-xs"
      />

      <div className="liquid-glass relative z-10 flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[2rem] bg-white/90">
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] px-6 py-5 sm:px-8">
          <div>
            <h2 id="legal-modal-title" className="text-xl font-semibold text-ink sm:text-2xl">
              {doc.title}
            </h2>
            <p className="mt-0.5 text-xs text-ink-soft">{doc.updated}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-ink-soft transition hover:bg-black/[0.06] hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-6 text-sm leading-relaxed text-ink-soft sm:px-8">
          <p>{doc.intro}</p>
          {doc.sections.map((s) => (
            <div key={s.heading}>
              <h3 className="text-base font-semibold text-ink">{s.heading}</h3>
              <p className="mt-1.5">{s.body}</p>
            </div>
          ))}
          <p className="border-t border-black/[0.06] pt-4 text-xs">{doc.contactNote}</p>
        </div>
      </div>
    </div>
  );
}
