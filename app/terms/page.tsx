/**
 * Static `/terms` route for direct URL visits, sharing content with `LegalModal`.
 */
import type { Metadata } from "next";
import LegalPage from "../components/ui/LegalPage";
import { LEGAL_DOCS } from "../lib/legal";

export const metadata: Metadata = { title: "Terms of Service | Dental Clinic" };

export default function TermsPage() {
  const doc = LEGAL_DOCS.terms;
  return (
    <LegalPage title={doc.title}>
      <p>{doc.intro}</p>
      {doc.sections.map((s) => (
        <div key={s.heading}>
          <h2>{s.heading}</h2>
          <p className="mt-1.5">{s.body}</p>
        </div>
      ))}
      <p>{doc.contactNote}</p>
    </LegalPage>
  );
}
