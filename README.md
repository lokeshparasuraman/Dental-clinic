# Dental Clinic — Modern Landing Page & Automation-Ready Booking App

A responsive, iOS Liquid Glass inspired dental clinic website built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS v4**, and **Framer Motion**. Designed with crisp Apple-grade typography (`SF Pro` + `Inter`), categorized treatments with transparent Tamil Nadu INR base pricing, zero-reload navigation, and a webhook-ready appointment booking API.

---

## Tech Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Framework** | Next.js `16.2.12` (App Router + Turbopack) | SSR/SSG pages, API route handlers, font optimization |
| **UI Library** | React `19.2.4` + TypeScript `5` | Strongly typed modular components and hooks |
| **Styling** | Tailwind CSS `4` (`@tailwindcss/postcss`) | Utility styling + custom Liquid Glass CSS tokens |
| **Animations** | Framer Motion `12.43` | GPU-accelerated transitions & segmented tab spring physics |
| **Icons** | Lucide React `1.28` + Custom SVG | UI icons + handcrafted iOS-squircle dental brand mark |
| **Typography** | `SF Pro Display / Text` → `Inter` (variable) | Native Apple fonts on macOS/iOS, razor-sharp Inter on Windows/Linux |

---

## Key Features

- **iOS Liquid Glass Design System**: Translucent frosted-glass surfaces (`.liquid-glass`, `.liquid-pill`, `.liquid-dark`, `.liquid-btn`) layered over a seamless viewport-locked ambient glow (`body::before`).
- **Categorized Treatments & INR Base Pricing**: 8 treatments across 4 categories (**Preventive**, **Cosmetic**, **Restorative**, **Family & Urgent**) with standard Tamil Nadu market base fees in INR (`₹`) and condition notes.
- **Zero-Reload In-Page Navigation**:
  - Header, Hero, Services, and Footer links scroll smoothly in place without reloading the page.
  - Clicking **Privacy Policy** or **Terms of Service** opens an in-page Liquid Glass modal so Google Maps and form state stay mounted underneath.
  - Clicking the **Dental Clinic** logo or refreshing the browser reloads cleanly at the top of `/`.
- **Automation-Ready Booking Pipeline**: Submitting the booking form calls `POST /api/appointments`, returns a unique reference ID (`DC-XXXXXX`), offers a pre-filled WhatsApp handoff, and dispatches a structured JSON event to any external webhook (n8n, Make, Zapier, GoHighLevel, or a custom CRM).

---

## Project Structure

```text
dental-clinic-landing-page/
├── .env.example                    # Optional webhook & public clinic env variables
├── next.config.ts                  # Next.js config (`devIndicators: false`)
├── public/
│   └── studio-hero.jpg             # Architectural dental studio hero image
└── app/
    ├── globals.css                 # Design tokens, typography, Liquid Glass utilities
    ├── icon.svg                    # Browser tab favicon (iOS squircle dental mark)
    ├── layout.tsx                  # Root layout, Inter variable font, metadata
    ├── page.tsx                    # Main landing page section composition
    ├── privacy/page.tsx            # Standalone /privacy route
    ├── terms/page.tsx              # Standalone /terms route
    ├── api/
    │   └── appointments/
    │       └── route.ts            # POST /api/appointments validation & webhook dispatch
    ├── lib/
    │   ├── site.ts                 # Clinic info, hours, nav links, buildWhatsAppUrl()
    │   ├── services.ts             # Treatment categories, INR base prices, formatBasePrice()
    │   ├── legal.ts                # Single-source Privacy Policy & Terms copy
    │   └── automation.ts           # Outbound webhook dispatcher & reference ID generator
    └── components/
        ├── BrandLogo.tsx           # Handcrafted SVG brand mark (collision-safe via useId)
        ├── ui/
        │   ├── SectionLink.tsx     # Zero-reload smooth scroll anchor link
        │   ├── LegalModal.tsx      # In-page Liquid Glass modal for Privacy & Terms
        │   └── LegalPage.tsx       # Layout shell for standalone /privacy & /terms pages
        └── sections/
            ├── Header.tsx          # Fixed floating Liquid Glass pill nav & mobile drawer
            ├── Hero.tsx            # Above-the-fold hero, studio image, metrics bar
            ├── Services.tsx        # Category tabs, treatment cards, INR base pricing
            ├── WhyChooseUs.tsx     # Dark obsidian Liquid Glass practice highlights
            ├── Testimonials.tsx    # Patient reviews grid
            ├── FAQ.tsx             # Expandable FAQ accordion & front-desk shortcuts
            ├── Appointment.tsx     # Interactive booking form & confirmation view
            ├── ContactAndLocation.tsx # Hours, contact cards, embedded Google Map
            └── Footer.tsx          # Footer nav, contact links, legal modal triggers
```

---

## Application & Automation Workflow

### 1. Patient Journey
1. **Browse & Filter**: Visitor explores treatments by category in `Services.tsx` with transparent INR base fees (`From ₹...`) and condition notes.
2. **Pre-Select Treatment**: Clicking **Book** on any treatment card dispatches `SELECT_SERVICE_EVENT` (`app/lib/services.ts`) and scrolls smoothly to `#appointment` with that exact treatment pre-selected.
3. **Submit Booking**: `Appointment.tsx` sends a `POST /api/appointments` request containing patient status (`new` / `returning`), treatment ID, contact info, preferred date/time, and notes.
4. **Server Validation & Dispatch**: `app/api/appointments/route.ts` validates required fields, resolves treatment metadata & base fee from `DENTAL_SERVICES`, generates a booking reference (`DC-XXXXXX`), and calls `dispatchAutomationEvent("appointment.requested", payload)`.
5. **Instant Confirmation**: The UI displays the booking reference ID and a one-click **Continue on WhatsApp** button pre-filled with the appointment summary.

### 2. Automation Webhook Payload
When `AUTOMATION_WEBHOOK_URL` is configured in `.env.local`, every booking fires a `POST` request with the following JSON envelope (plus `X-Webhook-Secret` if `AUTOMATION_WEBHOOK_SECRET` is set):

```json
{
  "event": "appointment.requested",
  "timestamp": "2026-12-08T10:15:00.000Z",
  "source": "dental-clinic-web",
  "data": {
    "referenceId": "DC-7K4M9P",
    "fullName": "Alex Rivera",
    "phone": "+91 98765 43210",
    "email": "alex@example.com",
    "serviceId": "teeth-whitening",
    "serviceTitle": "In-Office Teeth Whitening",
    "category": "cosmetic",
    "basePrice": 5500,
    "currency": "INR",
    "preferredDate": "2026-12-12",
    "preferredTime": "morning",
    "patientType": "new",
    "notes": "Mild tooth sensitivity"
  }
}
```

When `AUTOMATION_WEBHOOK_URL` is unset, events are cleanly logged in `local-ready` mode on the server so development works with zero external setup.

---

## Getting Started

### Prerequisites
- **Node.js** v20+ (tested on Node v26 LTS)
- **npm**

### Local Development
```powershell
cd dental-clinic-landing-page
npm install
npm run dev
```
Open **http://localhost:3000** in your browser.

### Optional Environment Setup
Copy `.env.example` to `.env.local` and fill in any values you want to connect:

```env
AUTOMATION_WEBHOOK_URL=https://your-n8n-or-make-webhook-url
AUTOMATION_WEBHOOK_SECRET=your-shared-secret

NEXT_PUBLIC_CLINIC_PHONE=+91 98765 43210
NEXT_PUBLIC_CLINIC_WHATSAPP=919876543210
NEXT_PUBLIC_CLINIC_EMAIL=hello@dentalclinic.com
```

### Scripts
| Command | Description |
| --- | --- |
| `npm run dev` | Start local Turbopack dev server on `http://localhost:3000` |
| `npm run build` | Type-check and create an optimized production build |
| `npm run start` | Run the production server |
| `npm run lint` | Run ESLint across the project |

---

## Customization Guide

- **Clinic contact details, hours & map**: Edit `app/lib/site.ts` (or set `NEXT_PUBLIC_CLINIC_*` in `.env.local`).
- **Treatments & INR base prices**: Edit `SERVICE_CATEGORIES` and `DENTAL_SERVICES` in `app/lib/services.ts`. All cards, booking dropdowns, and webhook payloads update automatically.
- **Privacy Policy & Terms of Service**: Edit `LEGAL_DOCS` in `app/lib/legal.ts`. Updates both the in-page modal and `/privacy` + `/terms` routes.
- **Connect CRM / WhatsApp / Calendar automation**: Point `AUTOMATION_WEBHOOK_URL` in `.env.local` to your n8n, Make, Zapier, or custom backend endpoint.
