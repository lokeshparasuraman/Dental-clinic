/**
 * Single source of truth for clinic identity, contact details, hours,
 * and top-level navigation links.
 *
 * Public contact values can be overridden via NEXT_PUBLIC_* env vars
 * (see `.env.example`) without modifying source files.
 */
const phonePrimary = process.env.NEXT_PUBLIC_CLINIC_PHONE || "+91 98422 60450";
const email = process.env.NEXT_PUBLIC_CLINIC_EMAIL || "hello@dentalclinic.com";
const whatsappNumber = process.env.NEXT_PUBLIC_CLINIC_WHATSAPP || "919842260450";

/** Builds a pre-filled WhatsApp chat URL for the clinic's front desk. */
export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

export const CLINIC = {
  name: "Dental Clinic",
  tagline: "Thoughtful dentistry in Dharmapuri, Tamil Nadu.",
  phonePrimary,
  phonePrimaryHref: `tel:+${phonePrimary.replace(/\D/g, "")}`,
  phoneSecondary: "+91 4342 260 450",
  phoneSecondaryHref: "tel:+914342260450",
  email,
  emailHref: `mailto:${email}`,
  whatsappHref: buildWhatsAppUrl("Hi, I'd like to ask about booking a dental visit."),
  addressLine1: "42 Salem Main Road, Near Four Roads",
  addressLine2: "Dharmapuri, Tamil Nadu 636701",
  mapsHref:
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent("Salem Main Road, Dharmapuri, Tamil Nadu 636701"),
  mapsEmbed:
    "https://www.google.com/maps?q=" +
    encodeURIComponent("Dharmapuri, Tamil Nadu 636701") +
    "&output=embed",
  hours: [
    { days: "Monday – Friday", time: "9:00 AM – 7:30 PM" },
    { days: "Saturday", time: "9:00 AM – 5:00 PM" },
    { days: "Sunday", time: "Urgent care by call" },
  ],
};

export const NAV_LINKS = [
  { href: "/#services", label: "Treatments" },
  { href: "/#experience", label: "The Practice" },
  { href: "/#reviews", label: "Patient Notes" },
  { href: "/#faq", label: "Questions" },
  { href: "/#contact", label: "Visit Us" },
];
