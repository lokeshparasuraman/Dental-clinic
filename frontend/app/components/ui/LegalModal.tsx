/**
 * Liquid Glass modal sheet for viewing Privacy Policy or Terms of Service
 * without leaving the landing page, keeping Google Maps and form state alive.
 */
'use client';

import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { LEGAL_DOCS, type LegalDocKey } from "../../lib/legal";
import {
  useBodyScrollLock,
  useEscapeDismiss,
  useIsClient,
} from "./ResponsivePopup";

interface LegalModalProps {
  docKey: LegalDocKey | null;
  onClose: () => void;
}

export function LegalModal({ docKey, onClose }: LegalModalProps) {
  const isClient = useIsClient();
  useBodyScrollLock(Boolean(docKey));
  useEscapeDismiss(Boolean(docKey), onClose);

  if (!isClient) return null;

  const doc = docKey ? LEGAL_DOCS[docKey] : null;

  return createPortal(
    <AnimatePresence>
      {doc && (
        <motion.div
          key="legal-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 p-4 backdrop-blur-md dark:bg-black/60 sm:p-6"
        >
          <motion.div
            key="legal-modal-sheet"
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="ios-popover relative z-10 flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[2rem]"
          >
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
