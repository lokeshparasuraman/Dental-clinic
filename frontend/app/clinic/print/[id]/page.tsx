/**
 * Printable Prescription (Rx) & Invoice/Receipt page (`/clinic/print/[id]`).
 * Server-protected by clinic session; renders clean A4 print layout with Print/Save PDF button.
 */
import { redirect, notFound } from "next/navigation";
import { isClinicAuthenticated } from "@/app/lib/clinicAuth";
import { getAppointmentById } from "@/app/lib/appointmentsStore";
import { readClinicSettings } from "@/app/lib/settingsStore";
import { PrintDocument } from "@/app/components/clinic/PrintDocument";

export default async function ClinicPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  if (!(await isClinicAuthenticated())) {
    redirect("/clinic");
  }

  const { id } = await params;
  const { type } = await searchParams;
  const [appointment, settings] = await Promise.all([
    getAppointmentById(id),
    readClinicSettings(),
  ]);

  if (!appointment) {
    notFound();
  }

  const docType = type === "invoice" ? "invoice" : "rx";

  return (
    <PrintDocument
      appointment={appointment}
      settings={settings}
      initialType={docType}
    />
  );
}
