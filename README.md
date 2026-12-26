# Mosaic HR

A responsive HR operations workspace built with Next.js, Express, and a company scoped Supabase data model.

## Run locally

```bash
cp .env.example .env
cp .env.example frontend/.env.local
npm install
npm run dev:all
```

Open `http://localhost:3000`. The Express API runs on `http://localhost:4000`.

## Supabase

The application is ready for Supabase but needs your project credentials before sign in or company data can be used. Add the project URL and anon key to the backend environment, and add the service role key to `.env` only. Put the public URL and anon key in `frontend/.env.local`. Apply `backend/supabase/schema.sql` followed by `backend/supabase/complete_schema.sql` in the Supabase SQL editor. Create an Auth user and company membership to sign in.

## Attendance provider

The NIRAKAR attendance app exposes a private server-to-server feed at `/api/integration/attendance`. Set `NIRAKAR_ATTENDANCE_INTEGRATION_KEY` in the attendance app and set `ATTENDANCE_API_BASE_URL` to the attendance app's origin plus `/api/integration` in the HRMS backend. Set `ATTENDANCE_API_KEY` to the same secret in the HRMS backend. Keep both values server-only. The HRMS sync requests `GET {ATTENDANCE_API_BASE_URL}/attendance` with a bearer token and matches attendance profiles to HRMS employees by email (employee ID and employee number are also supported). HR can sync from the Attendance page; synced records appear in attendance reports and CSV exports. Set `NEXT_PUBLIC_ATTENDANCE_CONNECTED=true` in the frontend build environment to show the connected state.

Create matching employee accounts in both apps with the same email address. The HRMS will skip records without a unique matching employee email or employee ID.

## Payroll

Payroll is manual. HR Manager and Super Admin users create payroll periods and enter each employee's base salary, allowances, deductions, bonuses, and taxes. Net salary is calculated by the API, and payslips can be downloaded as PDF.

## Checks

```bash
npm run lint
npm run build
```
