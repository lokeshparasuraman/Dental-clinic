# Dental Clinic SQLite Backend (`backend/`)

C# ASP.NET Core 8.0 + SQLite (`clinic.db`) backend API ready for Render Docker deployment or local development.

## Production Deployment (Render)

See `backend/.env.production` for the environment variables to configure in Render:
- `PORT` (set automatically by Render; defaults to `4000` locally)
- `CLINIC_DB_PATH=/data/clinic.db` (mount a Render Persistent Disk at `/data`)
- `API_KEY` (shared secret matching `BACKEND_API_KEY` in Vercel)

## Local Run

1. Start the backend server on `http://localhost:4000`:
   ```powershell
   cd backend
   dotnet run
   ```
2. Set `BACKEND_URL=http://localhost:4000` in your frontend environment when testing locally.

## Tables in `clinic.db`
- `patients` — permanent `PT-XXXX` IDs, demographics, blood group, medical alerts, notes
- `appointments` — bookings, clinical status, diagnosis, structured prescriptions, 32-tooth dental chart, itemized payment transactions, and case timeline
- `doctor_availability` — daily Present / Half-Day / Absent schedule overrides and notes
