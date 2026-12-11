# Dental Clinic — Hospital & Clinic Management Suite

Full-stack dental clinic website and hospital management platform built with **Next.js 16 (App Router, React 19, Tailwind CSS v4, Framer Motion)** in `frontend/` and **C# ASP.NET Core 8.0 + SQLite** in `backend/`.

---

## Project Structure

```text
├── frontend/   # Next.js 16 web app (patient site + Reception, Doctor & Pharmacy portals)
└── backend/    # C# .NET 8 Web API + SQLite (clinic.db) + Docker deployment config
```

---

## Portals & Routes

| Route | Purpose |
| --- | --- |
| `/` | Public dental clinic website, treatments showcase, live doctor availability, and Online Appointment Booking (with Returning Patient ID linking) |
| `/reception` | Walk-in & online booking queue, status workflow, doctor/chair assignment, re-visit follow-ups, WhatsApp reminders, patient directory, and clinic white-label settings |
| `/doctor` | Doctor-filtered patient queue, structured prescriptions (Rx) with immutable archive, interactive 32-tooth FDI dental chart, diagnostic reports/scans, availability calendar, and revenue overview |
| `/pharmacy` | Medicine counter & itemized prescription pricing, instant payment status toggle, optional bill printing, and automated WhatsApp bill delivery |
| `/reception/print/[id]` | Printable Prescription (Rx) and Invoice / Receipt view |

---

## Key Features

- **Cross-Desk Live Sync:** Updates across Reception, Doctor, and Pharmacy desks stay synchronized automatically.
- **Role-Isolated Portal Authentication:** Separate HTTP-only session cookies for `/reception`, `/doctor`, and `/pharmacy`, with salted `scrypt` verification. Portal passcodes are managed exclusively through server environment variables (no in-app password-change endpoints or forms).
- **Responsive Mobile & Desktop UI:** Adaptive Apple-inspired interface with light/dark theme support, mobile-centered navigation sheets, smooth tab transitions, and instant optimistic toggles.
- **Optional Integrations:** Meta WhatsApp Cloud API (automated re-visit alerts & bill notifications) and Calendly API v2 sync.

---

## Local Development

### Prerequisites
- **Node.js 20+**
- **[.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)**

### 1. Start the Backend (`http://localhost:4000`)
```bash
cd backend
dotnet run
```
Verify health at `http://localhost:4000/health`.

### 2. Configure Frontend Local Environment
Create `frontend/.env.local` (gitignored — never commit secrets) with your local configuration:
```env
BACKEND_URL=http://localhost:4000
BACKEND_API_KEY=<your-local-shared-api-key>
PORTAL_AUTH_SECRET=<your-random-32-plus-char-secret>
RECEPTION_PORTAL_PASSWORD=<your-reception-passcode>
DOCTOR_PORTAL_PASSWORD=<your-doctor-passcode>
PHARMACY_PORTAL_PASSWORD=<your-pharmacy-passcode>
```

### 3. Start the Frontend (`http://localhost:3000`)
```bash
cd frontend
npm install
npm run dev
```

---

## Environment Variables Reference

> **Security Note:** Never commit actual API keys, tokens, or passcodes to the repository. Configure all secret values directly in your **Vercel** and **Render** dashboards (or local `.env.local` files).

### Frontend (`frontend/` on Vercel)

| Variable | Required | Description |
| --- | --- | --- |
| `BACKEND_URL` | Yes | Base URL of your deployed backend service (e.g., `https://<your-backend-host>`) |
| `BACKEND_API_KEY` | Yes | Shared secret key matching `API_KEY` on the backend |
| `BACKEND_REQUEST_TIMEOUT_MS` | No | Request timeout in milliseconds (recommended: `15000`) |
| `PORTAL_AUTH_SECRET` | Yes | Random 32+ character signing secret for serverless session cookies |
| `RECEPTION_PORTAL_PASSWORD` | Yes | Passcode for `/reception` (or use `RECEPTION_PORTAL_PASSWORD_HASH`) |
| `DOCTOR_PORTAL_PASSWORD` | Yes | Passcode for `/doctor` (or use `DOCTOR_PORTAL_PASSWORD_HASH`) |
| `PHARMACY_PORTAL_PASSWORD` | Yes | Passcode for `/pharmacy` (or use `PHARMACY_PORTAL_PASSWORD_HASH`) |
| `NEXT_PUBLIC_CLINIC_WHATSAPP` | No | Public clinic WhatsApp contact number for patient booking links |
| `WHATSAPP_CLOUD_API_KEY` | No | Meta WhatsApp Cloud API access token |
| `WHATSAPP_PHONE_NUMBER_ID` | No | Meta WhatsApp Business Phone Number ID |
| `CALENDLY_API_TOKEN` | No | Calendly API v2 personal access token |
| `CALENDLY_EVENT_TYPE_URI` | No | Calendly event type URI |

### Backend (`backend/` on Render)

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | Auto | Listening port (Render injects this automatically; defaults to `4000` locally) |
| `CLINIC_DB_PATH` | Yes | SQLite database file path (e.g., `/data/clinic.db` on a Render Persistent Disk) |
| `API_KEY` | Yes | Shared secret key matching `BACKEND_API_KEY` in Vercel |

---

## Production Deployment

1. **Backend (`backend/`) on Render**
   - Create a Web Service with **Root Directory** set to `backend` and **Runtime** set to **Docker** (`backend/Dockerfile`).
   - Attach a **Persistent Disk** mounted at `/data`.
   - Set `CLINIC_DB_PATH` (`/data/clinic.db`) and `API_KEY` in Render Environment Variables.

2. **Frontend (`frontend/`) on Vercel**
   - Import the repository with **Root Directory** set to `frontend`.
   - Add the required Frontend environment variables in the Vercel dashboard and deploy.
   - To rotate any portal passcode, update `RECEPTION_PORTAL_PASSWORD`, `DOCTOR_PORTAL_PASSWORD`, or `PHARMACY_PORTAL_PASSWORD` in Vercel Environment Variables and redeploy.
