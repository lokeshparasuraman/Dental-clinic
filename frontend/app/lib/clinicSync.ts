/**
 * Real-time Cross-Desk Sync Helper (`clinicSync.ts`).
 *
 * Keeps `/reception`, `/doctor`, and `/pharmacy` interlinked whenever any desk
 * creates a patient/case, updates a prescription, edits medicine prices, or toggles Paid:
 * - Broadcasts instant sync signals across open browser tabs via `BroadcastChannel`.
 * - Falls back to `localStorage` storage events for older browsers.
 * - Triggers a silent refresh when another desk tab receives focus.
 */
'use client';

import { useEffect, useRef } from "react";

const CHANNEL_NAME = "dental-clinic-live-sync";
const STORAGE_KEY = "dental_clinic_last_sync";

export type SyncSource = "reception" | "doctor" | "pharmacy" | "website";

/** Broadcasts that clinic data changed so other open desks auto-refresh. */
export function notifyClinicDataChanged(source: SyncSource): void {
  if (typeof window === "undefined") return;
  const payload = { source, ts: Date.now() };
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

/** Subscribes a desk route to live cross-tab updates and window-focus refreshes. */
export function useClinicLiveSync(
  enabled: boolean,
  onSync: () => void
): void {
  const onSyncRef = useRef(onSync);
  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    let channel: BroadcastChannel | null = null;
    try {
      if ("BroadcastChannel" in window) {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = () => {
          onSyncRef.current();
        };
      }
    } catch {
      // Ignore BroadcastChannel errors
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        onSyncRef.current();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        onSyncRef.current();
      }
    };

    window.addEventListener("storage", handleStorage);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (channel) channel.close();
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [enabled]);
}
