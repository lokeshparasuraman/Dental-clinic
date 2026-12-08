/**
 * Single source of truth for clinic identity, contact details, hours,
 * and top-level navigation links.
 *
 * Public contact values can be overridden via NEXT_PUBLIC_* env vars
 * (see `.env.example`) without modifying source files.
 */
const phonePrimary = process.env.NEXT_PUBLIC_CLINIC_PHONE || "+1 (555) 234-5678";
const email = process.env.NEXT_PUBLIC_CLINIC_EMAIL || "hello@dentalclinic.com";
const whatsappNumber = process.env.NEXT_PUBLIC_CLINIC_WHATSAPP || "15552345678";

/** Builds a pre-filled WhatsApp chat URL for the clinic's front desk. */
export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

export const CLINIC = {
  name: "Dental Clinic",
  tagline: "Thoughtful dentistry in Midtown Manhattan.",
  phonePrimary,
  phonePrimaryHref: `tel:+${phonePrimary.replace(/\D/g, "")}`,
  phoneSecondary: "+1 (555) 987-6543",
  phoneSecondaryHref: "tel:+15559876543",
  email,
  emailHref: `mailto:${email}`,
  whatsappHref: buildWhatsAppUrl("Hi, I'd like to ask about booking a dental visit."),
  addressLine1: "123 Health Avenue, Suite 400",
  addressLine2: "Midtown West, New York, NY 10001",
  mapsHref:
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent("123 Health Avenue, Suite 400, New York, NY 10001"),
  mapsEmbed:
    "https://www.google.com/maps?q=" +
    encodeURIComponent("123 Health Avenue, New York, NY 10001") +
    "&output=embed",
  hours: [
    { days: "Monday – Friday", time: "8:00 AM – 6:00 PM" },
    { days: "Saturday", time: "9:00 AM – 2:00 PM" },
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
