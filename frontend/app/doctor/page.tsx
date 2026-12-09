import type { Metadata } from "next";
import { DoctorPortal } from "@/app/components/clinic/DoctorPortal";

export const metadata: Metadata = {
  title: "Doctor Portal | Dental Clinic Dharmapuri",
  description: "Doctor portal for managing patients, cases, and prescriptions.",
  robots: { index: false, follow: false },
};

export default function DoctorPortalPage() {
  return <DoctorPortal />;
}
