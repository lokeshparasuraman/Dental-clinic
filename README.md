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

## Environment Variables (`frontend/.env.local`)

```env
OFFLINE_SERVER_URL=http://localhost:4000
OFFLINE_SERVER_APPOINTMENTS_PATH=/api/appointments
OFFLINE_SERVER_PATIENTS_PATH=/api/patients
OFFLINE_SERVER_API_KEY=

# Optional: Meta WhatsApp Cloud API
WHATSAPP_CLOUD_API_KEY=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_GRAPH_VERSION=v21.0

# Optional: Calendly API v2 (backend-only)
CALENDLY_API_TOKEN=
CALENDLY_EVENT_TYPE_URI=
```

*(Set `API_KEY` on the backend environment to match `OFFLINE_SERVER_API_KEY` in production.)*

---

## Deployment

1. **Backend (`backend/`)** — Deploy on **Render**, **Railway**, or **Azure** using Docker (`Root Directory: backend`, uses `backend/Dockerfile`). Attach a persistent volume and set `CLINIC_DB_PATH=/data/clinic.db` and `API_KEY`.
2. **Frontend (`frontend/`)** — Deploy on **Vercel** (`Root Directory: frontend`), set `OFFLINE_SERVER_URL` to your live backend URL, and add your production environment variables.
