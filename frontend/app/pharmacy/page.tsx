import type { Metadata } from "next";
import { PharmacyPortal } from "@/app/components/clinic/PharmacyPortal";

export const metadata: Metadata = {
  title: "Pharmacy & Billing | Dental Clinic Dharmapuri",
  description: "Hospital pharmacy medicine counter, patient billing ledger, and revenue reports.",
  robots: { index: false, follow: false },
};

export default function PharmacyPortalPage() {
  return <PharmacyPortal />;
}
