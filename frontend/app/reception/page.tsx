import type { Metadata } from "next";
import { ClinicDashboard } from "@/app/components/clinic/ClinicDashboard";

export const metadata: Metadata = {
  title: "Reception | Dental Clinic Dharmapuri",
  description: "Reception appointment queue, scheduling, and clinic management.",
  robots: { index: false, follow: false },
};

export default function ReceptionPortalPage() {
  return <ClinicDashboard />;
}
