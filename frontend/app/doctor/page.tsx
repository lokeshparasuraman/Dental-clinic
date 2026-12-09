import type { Metadata } from "next";
import { DoctorPortal } from "@/app/components/clinic/DoctorPortal";

export const metadata: Metadata = {
  title: "Doctor | Dental Clinic Dharmapuri",
  description: "Doctor workspace for managing patients, cases, prescriptions, and revenue.",
  robots: { index: false, follow: false },
};

export default function DoctorPortalPage() {
  return <DoctorPortal />;
}
