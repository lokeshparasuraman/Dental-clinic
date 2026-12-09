/**
 * Typed catalog of dental treatment categories, individual services, and base pricing.
 *
 * Consumed by:
 * - `Services.tsx` (category tabs, cards, and base price display)
 * - `Appointment.tsx` (grouped `<select>` options and live base-fee note)
 * - `app/api/appointments/route.ts` (server-side service & base-price lookup)
 */
export type ServiceCategoryId =
  | "preventive"
  | "cosmetic"
  | "restorative"
  | "family";

export interface ServiceCategory {
  id: ServiceCategoryId;
  label: string;
  shortLabel: string;
  summary: string;
}

export interface DentalService {
  id: string;
  category: ServiceCategoryId;
  title: string;
  description: string;
  duration: string;
  basePrice: number;
  priceCondition: string;
  image: string;
  imageAlt: string;
  imagePosition?: string;
  iconName:
    | "shield"
    | "sparkles"
    | "smile"
    | "stethoscope"
    | "baby"
    | "cross"
    | "microscope"
    | "heart";
}

/** Browser event name dispatched by service cards to pre-select a treatment in the booking form. */
export const SELECT_SERVICE_EVENT = "select-service";

/** Service ID used when a patient describes a custom dental issue not listed in the catalog. */
export const CUSTOM_SERVICE_ID = "other";

/** Standard consultation base fee (INR) for custom/unlisted dental issues. */
export const CUSTOM_CONSULT_BASE_PRICE = 500;

/** Quick-tap common symptoms for patients choosing "Other / Describe your problem". */
export const COMMON_SYMPTOMS = [
  "Toothache",
  "Wisdom tooth pain",
  "Bleeding gums",
  "Swelling",
  "Broken or chipped tooth",
  "Sensitivity to hot/cold",
  "Jaw pain",
  "Bad breath",
] as const;

/** Formats a numeric INR base fee for display (e.g. `1200` -> `From ₹1,200`). */
export function formatBasePrice(amount: number): string {
  return `From ₹${amount.toLocaleString("en-IN")}`;
}

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: "preventive",
    label: "Preventive & Hygiene",
    shortLabel: "Preventive",
    summary: "Routine checkups, gentle cleanings, and early diagnostics to keep natural teeth healthy.",
  },
  {
    id: "cosmetic",
    label: "Cosmetic & Alignment",
    shortLabel: "Cosmetic",
    summary: "Natural-looking whitening, clear aligners, and subtle refinements tailored to your face.",
  },
  {
    id: "restorative",
    label: "Restorative & Implants",
    shortLabel: "Restorative",
    summary: "Durable, metal-free restorations and implants built to look and feel like your own teeth.",
  },
  {
    id: "family",
    label: "Family & Urgent Care",
    shortLabel: "Family & Urgent",
    summary: "Unrushed pediatric visits, anxiety-friendly care, and reserved slots for same-day toothaches.",
  },
];

export const DENTAL_SERVICES: DentalService[] = [
  {
    id: "exam-cleaning",
    category: "preventive",
    title: "Routine Exam & Gentle Cleaning",
    description:
      "Thorough plaque removal, gum check, and low-radiation digital X-rays reviewed together on screen.",
    duration: "45 min",
    basePrice: 1000,
    priceCondition: "Varies with X-rays & scaling depth",
    image: "/images/exam-cleaning.jpg",
    imageAlt: "Dentist reviewing a digital panoramic X-ray with a patient in a Tamil Nadu dental clinic",
    imagePosition: "object-[center_20%]",
    iconName: "shield",
  },
  {
    id: "digital-diagnostics",
    category: "preventive",
    title: "3D Oral Scan & Gum Health",
    description:
      "Detailed digital impressions and periodontal screening—no messy putty trays or guesswork.",
    duration: "30 min",
    basePrice: 1200,
    priceCondition: "Varies by diagnostic scope",
    image: "/images/digital-diagnostics.jpg",
    imageAlt: "Dentist holding a handheld 3D intraoral scanner beside a digital teeth and gum scan monitor",
    imagePosition: "object-[center_20%]",
    iconName: "microscope",
  },
  {
    id: "teeth-whitening",
    category: "cosmetic",
    title: "In-Office Teeth Whitening",
    description:
      "Sensitivity-conscious whitening that lifts years of coffee and wine stains in a single sitting.",
    duration: "60 min",
    basePrice: 5500,
    priceCondition: "Depends on shade & sessions",
    image: "/images/teeth-whitening.jpg",
    imageAlt: "Dentist matching a patient's bright tooth shade with a clinical whitening guide",
    imagePosition: "object-[center_35%]",
    iconName: "sparkles",
  },
  {
    id: "clear-aligners",
    category: "cosmetic",
    title: "Clear Aligners & Orthodontics",
    description:
      "Custom removable trays planned with 3D modeling so you can see your expected result before starting.",
    duration: "45 min consult",
    basePrice: 35000,
    priceCondition: "Depends on braces/aligner complexity",
    image: "/images/clear-aligners.jpg",
    imageAlt: "Custom transparent clear orthodontic aligner tray held up in bright natural light",
    imagePosition: "object-center",
    iconName: "smile",
  },
  {
    id: "dental-implants",
    category: "restorative",
    title: "Dental Implants",
    description:
      "Permanent, biocompatible tooth replacements shade-matched to blend seamlessly with surrounding teeth.",
    duration: "60 min consult",
    basePrice: 22000,
    priceCondition: "Varies with implant brand & crown",
    image: "/images/dental-implants.jpg",
    imageAlt: "Anatomical dental implant model showing biocompatible post and tooth-colored crown",
    imagePosition: "object-center",
    iconName: "stethoscope",
  },
  {
    id: "ceramic-crowns",
    category: "restorative",
    title: "Ceramic Crowns & Fillings",
    description:
      "Conservative, tooth-colored repairs that strengthen cracked or worn teeth without dark metal margins.",
    duration: "60 min",
    basePrice: 2500,
    priceCondition: "Varies by filling or crown material",
    image: "/images/ceramic-crowns.jpg",
    imageAlt: "Precision tooth-colored ceramic dental crowns mounted on diagnostic models",
    imagePosition: "object-[center_45%]",
    iconName: "heart",
  },
  {
    id: "pediatric-care",
    category: "family",
    title: "Children’s Dentistry",
    description:
      "Calm, unhurried visits designed around kids—building good habits early without fear of the chair.",
    duration: "35 min",
    basePrice: 700,
    priceCondition: "Varies with fluoride & sealants",
    image: "/images/pediatric-care.jpg",
    imageAlt: "Happy child smiling comfortably in a dental chair during a gentle pediatric visit",
    imagePosition: "object-[center_35%]",
    iconName: "baby",
  },
  {
    id: "emergency-care",
    category: "family",
    title: "Same-Day Emergency Relief",
    description:
      "Daily reserved openings for sudden tooth pain, chipped teeth, swelling, or lost crowns.",
    duration: "Priority slot",
    basePrice: 500,
    priceCondition: "Consult fee; treatment quoted upfront",
    image: "/images/emergency-care.jpg",
    imageAlt: "Attentive dentist prepared for a same-day urgent dental consultation in a modern operatory",
    imagePosition: "object-[center_20%]",
    iconName: "cross",
  },
];
