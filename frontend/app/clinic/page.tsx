import type { Metadata } from "next";
import { ClinicDashboard } from "@/app/components/clinic/ClinicDashboard";

export const metadata: Metadata = {
  title: "Clinic Portal | Dental Clinic Dharmapuri",
  description: "Staff appointment queue and clinic management portal.",
  robots: { index: false, follow: false },
};

export default function ClinicPortalPage() {
  return <ClinicDashboard />;
}
