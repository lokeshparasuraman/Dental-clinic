import type { Metadata } from "next";
import { ClinicDashboard } from "@/app/components/clinic/ClinicDashboard";

export const metadata: Metadata = {
  title: "Reception Portal | Dental Clinic Dharmapuri",
  description: "Reception appointment queue, scheduling, and clinic management portal.",
  robots: { index: false, follow: false },
};

export default function ReceptionPortalPage() {
  return <ClinicDashboard />;
}
