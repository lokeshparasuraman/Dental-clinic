/**
 * Built-in Dental Pharmacy Medicine Catalog for `/pharmacy`.
 * Staff can select any catalog medicine (with pre-filled INR unit price)
 * or enter a custom medicine & price when dispensing to a patient.
 */
export interface PharmacyCatalogItem {
  id: string;
  name: string;
  unit: string;
  unitPrice: number;
  category: "Antibiotic" | "Pain Relief" | "Oral Care" | "Gastro";
}

export interface PharmacySaleItem {
  id: string;
  medicineName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  soldAt: string;
  note?: string;
}

export const PHARMACY_CATALOG: PharmacyCatalogItem[] = [
  { id: "amox-500", name: "Amoxicillin 500mg (10 tabs)", unit: "strip", unitPrice: 95, category: "Antibiotic" },
  { id: "aug-625", name: "Amoxyclav 625mg (6 tabs)", unit: "strip", unitPrice: 145, category: "Antibiotic" },
  { id: "metro-400", name: "Metronidazole 400mg (15 tabs)", unit: "strip", unitPrice: 45, category: "Antibiotic" },
  { id: "ketorol-dt", name: "Ketorol DT 10mg (10 tabs)", unit: "strip", unitPrice: 120, category: "Pain Relief" },
  { id: "zerodol-sp", name: "Aceclofenac + Paracetamol + Serratiopeptidase (10 tabs)", unit: "strip", unitPrice: 135, category: "Pain Relief" },
  { id: "dolo-650", name: "Paracetamol 650mg (15 tabs)", unit: "strip", unitPrice: 35, category: "Pain Relief" },
  { id: "pan-40", name: "Pantoprazole 40mg (10 tabs)", unit: "strip", unitPrice: 85, category: "Gastro" },
  { id: "chx-mouthwash", name: "Chlorhexidine 0.2% Mouthwash (100ml)", unit: "bottle", unitPrice: 110, category: "Oral Care" },
  { id: "gum-paint", name: "Antiseptic Gum Paint (15ml)", unit: "bottle", unitPrice: 90, category: "Oral Care" },
  { id: "senso-paste", name: "Desensitizing Fluoride Toothpaste (75g)", unit: "tube", unitPrice: 165, category: "Oral Care" },
  { id: "clove-gel", name: "Clove Oil Soothing Dental Gel (15g)", unit: "tube", unitPrice: 80, category: "Oral Care" },
  { id: "ultra-soft-brush", name: "Post-Op Ultra-Soft Toothbrush", unit: "piece", unitPrice: 75, category: "Oral Care" },
];
