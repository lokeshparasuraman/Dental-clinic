# Dental Clinic Dharmapuri — Full-Stack Dental Hospital Web Suite

A complete, Apple iOS Liquid Glass–inspired full-stack dental hospital platform built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS v4**, **Framer Motion**, and a standalone **Node.js + SQLite (`node:sqlite`)** offline backend.

Designed for real dental clinic & hospital workflows with **four strictly separated portals**:

| Portal | Route | Default Passcode | Purpose |
| --- | --- | --- | --- |
| **Patient Website** | `/` | Public | Treatments with preview images, custom problem booking, WhatsApp & optional Calendly handoff, Dharmapuri map |
| **Reception Portal** | `/reception` | `dharmapuri2026` | Live case queue (date/time sorted), walk-in registration, 8 clinical statuses, 32-tooth FDI dental chart, doctor/chair schedule, re-visits, patients lookup, clinic settings, Print Rx |
| **Doctor Portal** | `/doctor` | `doctor2026` | Exclusive doctor-only medication CRUD (`add`/`edit`/`delete` prescriptions), full Patients Registry CRUD (`PT-XXXX`), Print Rx |
| **Pharmacy & Billing** | `/pharmacy` | `pharmacy2026` | Medicine counter (dispense catalog or custom medicines), per-patient Billing & Payments ledger (UPI/Cash/Card/Insurance), Revenue analytics, Excel/CSV export, Print GST Bill |

---

## Project Architecture (`frontend/` + `backend/`)

```text
dental-clinic-landing-page/
├── package.json                        # Root orchestrator scripts (dev, backend, build, lint)
├── .gitignore
├── README.md
├── backend/                            # Standalone Offline SQLite Server (port 4000)
│   ├── package.json
│   ├── db.mjs                          # SQLite (`node:sqlite`) schema & queries (`patients`, `appointments`)
│   ├── server.mjs                      # Zero-dependency REST API (`GET/POST/PATCH/DELETE`)
│   ├── seed.mjs                        # Seeds 5 Dharmapuri test patients & 5 realistic cases
│   ├── clinic.db                       # SQLite database file (created on seed/start)
│   └── README.md
└── frontend/                           # Next.js 16 App Router Frontend + API Routes (port 3000)
    ├── .env.example                    # Documented environment variables
    ├── .env.local                      # Local runtime config (connects frontend -> backend)
    ├── next.config.ts                  # HTTPS HSTS & security headers
    ├── proxy.ts                        # Automatic HTTP -> HTTPS redirect in production
    ├── eslint.config.mjs               # ESLint 9 native flat config for Next.js 16
    ├── public/images/                  # Tamil Nadu clinic hero, 8 treatment previews, 4 smile portraits
    └── app/
        ├── page.tsx                    # Public Patient Website (`/`)
        ├── reception/
        │   ├── page.tsx                # Reception Portal (`/reception`)
        │   └── print/[id]/page.tsx     # A4 Printable Prescription (Rx) & GST Invoice/Receipt
        ├── doctor/page.tsx             # Doctor Portal (`/doctor`)
        ├── pharmacy/page.tsx           # Pharmacy & Billing Portal (`/pharmacy`)
        ├── api/
        │   ├── appointments/           # Public POST booking + protected GET/PATCH cases
        │   ├── clinic/
        │   │   ├── auth/route.ts       # Independent scrypt auth & password rotation
        │   │   ├── settings/route.ts   # White-label hospital settings (`GET/PUT`)
        │   │   └── payments/[id]/      # Pharmacy-only payment installments (`POST/DELETE`)
        │   ├── doctor/
        │   │   ├── medications/[id]/   # Doctor-only prescription CRUD (`POST/PUT/DELETE`)
        │   │   └── patients/           # Doctor-only Patients Registry CRUD (`GET/POST/PATCH/DELETE`)
        │   └── pharmacy/
        │       └── sales/[id]/         # Pharmacy-only medicine dispensing (`POST/DELETE`)
        ├── lib/
        │   ├── clinicAuth.ts           # Salted `scrypt` password hashing + 3 separate HttpOnly cookies
        │   ├── appointmentsStore.ts    # Case storage synced with `backend/` + local JSON fallback
        │   ├── patientsStore.ts        # Permanent unique `PT-XXXX` Patient ID registry
        │   ├── settingsStore.ts        # White-label clinic info, doctors, chairs & fees
        │   ├── pharmacyCatalog.ts      # Built-in dental pharmacy medicine catalog
        │   ├── sortCases.ts            # Chronological appointment date & time sorting
        │   ├── services.ts             # Treatment catalog, INR base fees & custom issue support
        │   └── site.ts                 # Dharmapuri clinic details, WhatsApp & Calendly helpers
        └── components/
            ├── ui/
            │   ├── IosSelect.tsx       # Apple iOS Liquid Glass frosted popover dropdown
            │   ├── IosSegmentedControl.tsx # Spring-animated iOS segmented pill bar
            │   ├── LegalModal.tsx      # In-page Privacy/Terms modal
            │   └── SectionLink.tsx     # Smooth in-page anchor scrolling
            ├── sections/               # Patient landing page sections
            └── clinic/
                ├── ClinicDashboard.tsx # Reception Portal UI
                ├── DoctorPortal.tsx    # Doctor Portal UI
                ├── DoctorPatientsPanel.tsx # Doctor full Patient CRUD panel
                ├── PharmacyPortal.tsx  # Pharmacy & Billing Portal UI
                ├── BillingLedgerPanel.tsx # Per-patient installment & balance ledger
                ├── RevenueAnalytics.tsx # Collections dashboard + Excel/CSV export
                ├── DentalChart.tsx     # Interactive 32-tooth FDI Odontogram
                ├── PatientsDirectory.tsx # Reception patient visit history lookup
                ├── ScheduleAndRevisits.tsx # Multi-doctor/chair schedule & re-visits queue
                ├── ClinicSettingsPanel.tsx # White-label settings + password rotation
                └── PrintDocument.tsx   # A4 Print / Save PDF Rx & GST Invoice template
```

---

## Quick Start (Local Testing)

### Prerequisites
- **Node.js v22.5+** (uses built-in `node:sqlite`; tested on Node v26 LTS)
- **npm**

### 1. Install Frontend Dependencies
```powershell
npm --prefix frontend install
```
*(The `backend/` folder has zero external npm dependencies.)*

### 2. Seed the SQLite Test Database
```powershell
npm run backend:seed
```
This creates `backend/clinic.db` with **5 Dharmapuri patients (`PT-0001`–`PT-0005`)** and **5 cases** covering `pending`, `confirmed`, `medication`, `revisit`, and `completed` statuses, complete with prescriptions, 32-tooth dental charts, and payment history.

### 3. Start the Backend & Frontend (2 Terminals)

**Terminal 1 — SQLite Offline Backend (`http://localhost:4000`):**
```powershell
npm run backend
```

**Terminal 2 — Next.js Frontend:**
- **HTTPS (Recommended)**:
  ```powershell
  npm run dev
  ```
  Opens at `https://localhost:3000`.
- **Plain HTTP (no self-signed cert prompt)**:
  ```powershell
  npm run dev:http
  ```
  Opens at `http://localhost:3000`.

---

## Running Across Multiple Clinic Computers (Clinic Wi-Fi / LAN)

To let Reception, Doctor rooms, and the Pharmacy counter all share the same live SQLite database on your local hospital Wi-Fi:

1. Start the backend on the host computer (`npm run backend`).
2. Start the frontend listening on all network interfaces:
   ```powershell
   npx --prefix frontend next dev -H 0.0.0.0
   ```
   *(For daily production use: `npm run build` then `npx --prefix frontend next start -H 0.0.0.0`.)*
3. Run `ipconfig` on the host PC to find its local **IPv4 Address** (e.g. `192.168.1.15`), then open:
   - **Reception PC**: `http://192.168.1.15:3000/reception`
   - **Doctor Tablet / PC**: `http://192.168.1.15:3000/doctor`
   - **Pharmacy Counter**: `http://192.168.1.15:3000/pharmacy`

---

## Security & Authentication Model

- **Salted `scrypt` Password Hashing**: Passwords are never stored in plaintext. On first run, `frontend/app/lib/clinicAuth.ts` hashes each portal's password using Node's `crypto.scryptSync` (64-byte key + random 16-byte salt) and stores `scrypt$<salt>$<hash>` in `frontend/data/auth.json`.
- **Three Independent Sessions**:
  - `reception_portal_session` (`/reception`)
  - `doctor_portal_session` (`/doctor`)
  - `pharmacy_portal_session` (`/pharmacy`)
  All three portals can stay logged in simultaneously in different tabs without interfering.
- **Strict Role Boundaries**:
  - Only **Doctors** (`/doctor`) can add, edit, or delete prescribed medications and manage the Doctor Patients registry.
  - Only **Pharmacy** (`/pharmacy`) can dispense medicines, record/void payments, and view revenue reports.
  - **Reception** (`/reception`) manages appointments, walk-ins, check-ins, schedules, and clinic settings.
- **HTTPS & Security Headers**:
  - `frontend/next.config.ts` sets `Strict-Transport-Security` (HSTS), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`.
  - `frontend/proxy.ts` automatically redirects `http://` to `https://` (`308`) behind production reverse proxies (Vercel, Nginx, Cloudflare).
- **Changing Passwords**: Reception staff can rotate the Reception password directly inside `/reception` → **Settings** → **Change Reception Portal Password** (or override via `.env.local`).

---

## Environment Variables (`frontend/.env.local`)

See [`frontend/.env.example`](frontend/.env.example) for the complete template:

```env
# Offline SQLite Backend Connection
OFFLINE_SERVER_URL=http://localhost:4000
OFFLINE_SERVER_APPOINTMENTS_PATH=/api/appointments
OFFLINE_SERVER_PATIENTS_PATH=/api/patients
OFFLINE_SERVER_API_KEY=

# Portal Passcodes (hashed with salted scrypt on first boot)
RECEPTION_PORTAL_PASSWORD=dharmapuri2026
DOCTOR_PORTAL_PASSWORD=doctor2026
PHARMACY_PORTAL_PASSWORD=pharmacy2026

# Optional Public Clinic Overrides & Integrations
NEXT_PUBLIC_CLINIC_PHONE=+91 98422 60450
NEXT_PUBLIC_CLINIC_WHATSAPP=919842260450
NEXT_PUBLIC_CLINIC_EMAIL=hello@dentalclinic.com
NEXT_PUBLIC_CALENDLY_URL=

# Optional Webhook Automation (n8n, Make, Zapier)
AUTOMATION_WEBHOOK_URL=
AUTOMATION_WEBHOOK_SECRET=
```

---

## Root Scripts Reference

| Command | Description |
| --- | --- |
| `npm run backend` | Start standalone SQLite backend server on `http://localhost:4000` |
| `npm run backend:seed` | Populate `backend/clinic.db` with 5 Dharmapuri test patients & 5 cases |
| `npm run dev` | Start Next.js frontend with local HTTPS (`https://localhost:3000`) |
| `npm run dev:http` | Start Next.js frontend with plain HTTP (`http://localhost:3000`) |
| `npm run build` | Type-check and build optimized production bundle |
| `npm run start` | Run production frontend server |
| `npm run lint` | Run ESLint 9 across `frontend/` |
