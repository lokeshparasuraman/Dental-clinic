/**
 * Shared layout shell for static legal routes (`/privacy`, `/terms`).
 * Uses `router.back()` when returning from an in-app visit so the user lands
 * right back where they were on the main page instead of reloading from the top.
 */
'use client';

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ReactNode, useEffect } from "react";

export default function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  function handleBack() {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-16">
      <button
        type="button"
        onClick={handleBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to where I was
      </button>
      <article className="liquid-glass mt-6 rounded-[2rem] p-8 sm:p-10">
        <h1 className="text-3xl font-semibold text-ink sm:text-4xl">{title}</h1>
        <p className="mt-2 text-xs text-ink-soft">Last updated: December 2026</p>
        <div className="mt-8 space-y-5 text-sm leading-relaxed text-ink-soft [&_a]:text-accent [&_h2]:mt-7 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-ink">
          {children}
        </div>
      </article>
    </main>
  );
}
