/**
 * Single source of truth for Privacy Policy and Terms of Service copy.
 * Rendered both in the in-page `LegalModal` (so the main page and map stay
 * mounted) and on the standalone `/privacy` and `/terms` routes.
 */
import { CLINIC } from "./site";

export type LegalDocKey = "privacy" | "terms";

export interface LegalDocument {
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; body: string }[];
  contactNote: string;
}

export const LEGAL_DOCS: Record<LegalDocKey, LegalDocument> = {
  privacy: {
    title: "Privacy Policy",
    updated: "Last updated: December 2026",
    intro: `This page explains what information ${CLINIC.name} collects through this website and how we use it.`,
    sections: [
      {
        heading: "Information you share",
        body: "When you submit an appointment request, we receive your name, phone number, optional email, preferred date, and requested treatment so our front desk can confirm your visit.",
      },
      {
        heading: "How we use it",
        body: "We use these details strictly to coordinate appointments and answer questions. We never sell or rent patient contact information.",
      },
      {
        heading: "Clinical records",
        body: "Any medical or dental information discussed during treatment is protected under applicable health privacy regulations.",
      },
    ],
    contactNote: `Questions? Email us at ${CLINIC.email}.`,
  },
  terms: {
    title: "Terms of Service",
    updated: "Last updated: December 2026",
    intro: `By using the ${CLINIC.name} website you agree to these terms.`,
    sections: [
      {
        heading: "General information",
        body: "Content on this website is for general guidance and does not replace an in-person dental examination or diagnosis.",
      },
      {
        heading: "Appointments",
        body: "Online requests are confirmed once our front desk contacts you. Please give at least 24 hours notice to cancel or reschedule.",
      },
      {
        heading: "Insurance and fees",
        body: "Estimated costs and insurance coverage are shared before any treatment begins.",
      },
    ],
    contactNote: `Questions? Call ${CLINIC.phonePrimary} or email ${CLINIC.email}.`,
  },
};
