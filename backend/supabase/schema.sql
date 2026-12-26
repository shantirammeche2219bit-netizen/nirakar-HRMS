-- Mosaic HR multi-company Supabase foundation
-- Apply in Supabase SQL Editor after creating the project.

create extension if not exists pgcrypto;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','hr_manager','department_manager','employee','collector')),
  unique(company_id, user_id)
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  employee_number text not null,
  name text not null,
  email text,
  department text,
  position text,
  manager_id uuid references public.employees(id),
  employment_status text not null default 'active',
  joining_date date,
  created_at timestamptz not null default now(),
  unique(company_id, employee_number)
);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  attendance_date date not null,
  check_in timestamptz,
  check_out timestamptz,
  source text not null default 'external_api',
  external_record_id text,
  correction_status text,
  unique(company_id, employee_id, attendance_date)
);

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  leave_type text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'pending',
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.current_company_id()
returns uuid language sql stable security definer set search_path = public as $$
  select company_id from public.memberships
  where user_id = auth.uid()
  limit 1
$$;

alter table public.employees enable row level security;
alter table public.attendance_records enable row level security;
alter table public.leave_requests enable row level security;
alter table public.audit_logs enable row level security;

create policy "company employees isolation" on public.employees
for all using (company_id = public.current_company_id())
with check (company_id = public.current_company_id());

create policy "company attendance isolation" on public.attendance_records
for all using (company_id = public.current_company_id())
with check (company_id = public.current_company_id());

create policy "company leave isolation" on public.leave_requests
for all using (company_id = public.current_company_id())
with check (company_id = public.current_company_id());

create policy "company audit isolation" on public.audit_logs
for select using (company_id = public.current_company_id());
