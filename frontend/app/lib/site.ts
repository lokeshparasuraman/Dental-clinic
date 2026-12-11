/**
 * Single source of truth for clinic identity, contact details, hours,
 * and top-level navigation links.
 *
 * Public contact values can be overridden via NEXT_PUBLIC_* deployment
 * environment variables without modifying source files.
 */
const phonePrimary = process.env.NEXT_PUBLIC_CLINIC_PHONE || "+91 98422 60450";
const email = process.env.NEXT_PUBLIC_CLINIC_EMAIL || "hello@dentalclinic.com";
const whatsappNumber = process.env.NEXT_PUBLIC_CLINIC_WHATSAPP || "919842260450";
const calendlyUrl = (process.env.NEXT_PUBLIC_CALENDLY_URL || "").trim();

/** Builds a pre-filled WhatsApp chat URL for the clinic's front desk. */
export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

/**
 * Builds a pre-filled Calendly scheduling URL (Free Forever plan) using the
 * patient's details from the booking form. Returns null if `NEXT_PUBLIC_CALENDLY_URL` is unset.
 */
export function buildCalendlyUrl(options?: {
  baseUrlOverride?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  serviceTitle?: string;
  priceLabel?: string;
  preferredDate?: string;
  notes?: string;
}): string | null {
  const effectiveBase = (options?.baseUrlOverride || calendlyUrl || "").trim();
  if (!effectiveBase) return null;

  try {
    const url = new URL(effectiveBase);
    if (!url.hostname.endsWith("calendly.com")) return null;

    url.searchParams.set("hide_gdpr_banner", "1");
    url.searchParams.set("primary_color", "0071e3");
    url.searchParams.set("text_color", "1d1d1f");

    if (options?.fullName) url.searchParams.set("name", options.fullName);
    if (options?.email) url.searchParams.set("email", options.email);
    if (options?.preferredDate) {
      url.searchParams.set("date", options.preferredDate);
      url.searchParams.set("month", options.preferredDate.slice(0, 7));
    }

    const summaryParts = [
      options?.serviceTitle &&
        (options.priceLabel
          ? `${options.serviceTitle} (${options.priceLabel})`
          : options.serviceTitle),
      options?.phone && `Phone: ${options.phone}`,
      options?.notes && `Notes: ${options.notes}`,
    ].filter(Boolean);

    if (summaryParts.length > 0) {
      url.searchParams.set("a1", summaryParts.join(" | "));
    }
    if (options?.serviceTitle) {
      url.searchParams.set("utm_content", options.serviceTitle);
    }

    return url.toString();
  } catch {
    return null;
  }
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
  calendlyUrl,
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
