# Dental Clinic Offline SQLite Backend (`backend/`)

Standalone, zero-dependency Node.js + SQLite (`node:sqlite`) backend server for local testing and offline clinic deployments.

## Quick Start

1. **Seed the SQLite test database** (`backend/clinic.db`):
   ```powershell
   cd backend
   npm run seed
   ```
2. **Start the backend server** on `http://localhost:4000`:
   ```powershell
   npm start
   ```
3. **Connect the Next.js website & `/clinic` portal** by adding this to `.env.local` in the project root:
   ```env
   OFFLINE_SERVER_URL=http://localhost:4000
   OFFLINE_SERVER_APPOINTMENTS_PATH=/api/appointments
   ```
   Restart `npm run dev` — `/clinic` will automatically show **Offline Server** connected in green!

## Tables in `clinic.db`
- `patients` — permanent `PT-XXXX` IDs, demographics, blood group, medical alerts, notes
- `appointments` — bookings, clinical status, diagnosis, structured prescriptions, 32-tooth dental chart, itemized payment transactions, and case timeline
