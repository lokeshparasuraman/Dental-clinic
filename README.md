# Dental Clinic — Dharmapuri, Tamil Nadu

Full-stack dental clinic website and hospital management suite built with **Next.js 16** (`frontend/`) and **C# ASP.NET Core 8.0 + SQLite** (`backend/`).

---

## Project Structure

```text
├── frontend/   # Next.js 16 (App Router, React 19, Tailwind v4, Framer Motion)
└── backend/    # C# .NET 8 Web API + SQLite (clinic.db) + Dockerfile
```

## Modules & Routes

| Route | Purpose |
| --- | --- |
| `/` | Patient website, treatments, live doctor availability, and Online Booking (with Returning Patient ID linking) |
| `/reception` | Walk-in registration, Online Bookings filter, status workflow, doctor assignment, re-visits, and WhatsApp reminders |
| `/doctor` | Assigned-doctor patient queue, structured prescriptions & immutable archive, interactive dental chart, reports/scans, availability calendar, and revenue overview |
| `/pharmacy` | Itemized medicine pricing, Paid toggle, optional bill printing, and automated WhatsApp bill delivery |

---

## Run Locally

**Prerequisites:** Node.js 20+ and [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)

1. **Install frontend dependencies**
   ```bash
   cd frontend
   npm install
   ```

2. **Start the C# .NET 8 Backend** (Terminal 1 — runs on `http://localhost:4000`)
   ```bash
   cd backend
   dotnet run
   ```

3. **Start the Next.js Frontend** (Terminal 2 — runs on `http://localhost:3000`)
   ```bash
   cd frontend
   npm run dev
   ```

Verify backend health at `http://localhost:4000/health`.

---

## Production Environment Variables (Vercel & Render Dashboard)

Production variables are configured in [frontend/.env.production](frontend/.env.production) and [backend/.env.production](backend/.env.production) — set secret and host values in your **Vercel** and **Render** environment variable settings.

### Frontend (`frontend/` on Vercel)

| Variable | Value |
| --- | --- |
| `BACKEND_URL` | Your live Render service URL (e.g. `https://your-dental-backend.onrender.com`) |
| `BACKEND_API_KEY` | Shared API key matching `API_KEY` on Render |
| `BACKEND_REQUEST_TIMEOUT_MS` | `15000` (handles Render cold starts cleanly) |
| `PORTAL_AUTH_SECRET` | Random 32+ char secret (keeps `/reception`, `/doctor`, `/pharmacy` sessions valid across Vercel serverless functions) |
| `RECEPTION_PORTAL_PASSWORD` | Passcode for `/reception` |
| `DOCTOR_PORTAL_PASSWORD` | Passcode for `/doctor` |
| `PHARMACY_PORTAL_PASSWORD` | Passcode for `/pharmacy` |
| `WHATSAPP_CLOUD_API_KEY` | *(Optional)* Meta WhatsApp Cloud API token |
| `WHATSAPP_PHONE_NUMBER_ID` | *(Optional)* Meta WhatsApp Business Phone Number ID |
| `CALENDLY_API_TOKEN` | *(Optional)* Calendly API v2 token |
| `CALENDLY_EVENT_TYPE_URI` | *(Optional)* Calendly event type URI |

### Backend (`backend/` on Render)

| Variable | Value |
| --- | --- |
| `PORT` | `4000` (Render sets this automatically) |
| `CLINIC_DB_PATH` | `/data/clinic.db` (attach a Render Persistent Disk at `/data`) |
| `API_KEY` | Shared API key matching `BACKEND_API_KEY` on Vercel |

---

## Deployment

1. **Backend (`backend/`)** — Deploy on **Render** using Docker (`Root Directory: backend`, uses `backend/Dockerfile`). Attach a persistent disk at `/data` and set `CLINIC_DB_PATH` and `API_KEY` in Render Environment Variables.
2. **Frontend (`frontend/`)** — Deploy on **Vercel** (`Root Directory: frontend`) and set `BACKEND_URL`, `BACKEND_API_KEY`, `PORTAL_AUTH_SECRET`, `RECEPTION_PORTAL_PASSWORD`, `DOCTOR_PORTAL_PASSWORD`, and `PHARMACY_PORTAL_PASSWORD` in Vercel Environment Variables.
