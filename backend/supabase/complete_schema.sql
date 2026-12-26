-- Complete Mosaic HR Supabase schema
create extension if not exists pgcrypto;
insert into storage.buckets (id, name, public) values ('employee-documents', 'employee-documents', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('candidate-resumes', 'candidate-resumes', false) on conflict (id) do nothing;

alter table public.companies add column if not exists settings jsonb not null default '{}'::jsonb;
alter table public.employees add column if not exists phone text;
alter table public.employees add column if not exists avatar_url text;
alter table public.employees add column if not exists work_email text;
alter table public.employees add column if not exists user_id uuid references auth.users(id) on delete set null;

create table if not exists public.branches (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, name text not null, address text, timezone text default 'Asia/Kolkata', is_active boolean default true);
create table if not exists public.departments (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, name text not null, manager_id uuid references public.employees(id), is_active boolean default true);
create table if not exists public.sectors (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, name text not null, code text, is_active boolean default true);
create table if not exists public.employee_documents (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, employee_id uuid references public.employees(id) on delete cascade, name text not null, document_type text, storage_path text, created_at timestamptz default now());
create table if not exists public.employee_history (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, employee_id uuid references public.employees(id) on delete cascade, event_type text not null, old_value jsonb default '{}'::jsonb, new_value jsonb default '{}'::jsonb, actor_id uuid references auth.users(id), created_at timestamptz default now());
create table if not exists public.leave_types (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, name text not null, default_balance numeric(7,2) default 0, carry_forward boolean default false, is_active boolean default true);
create table if not exists public.leave_balances (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, employee_id uuid references public.employees(id) on delete cascade, leave_type_id uuid references public.leave_types(id) on delete cascade, year int not null, balance numeric(7,2) default 0, used numeric(7,2) default 0, unique(company_id, employee_id, leave_type_id, year));
create table if not exists public.attendance_corrections (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, attendance_id uuid references public.attendance_records(id) on delete cascade, employee_id uuid references public.employees(id) on delete cascade, requested_check_in timestamptz, requested_check_out timestamptz, reason text, status text default 'pending', requested_by uuid references auth.users(id), reviewed_by uuid references auth.users(id), created_at timestamptz default now());
create table if not exists public.payroll_periods (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, name text not null, start_date date not null, end_date date not null, status text default 'draft', unique(company_id, name));
create table if not exists public.salary_records (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, employee_id uuid references public.employees(id) on delete cascade, period_id uuid references public.payroll_periods(id) on delete cascade, base_salary numeric(12,2) not null default 0, allowances jsonb default '[]'::jsonb, deductions jsonb default '[]'::jsonb, bonuses numeric(12,2) default 0, taxes numeric(12,2) default 0, net_salary numeric(12,2) default 0, status text default 'draft', unique(company_id, employee_id, period_id));
create table if not exists public.job_openings (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, title text not null, department text, location text, employment_type text default 'full_time', status text default 'open', description text, created_at timestamptz default now());
create table if not exists public.candidates (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, opening_id uuid references public.job_openings(id) on delete cascade, name text not null, email text, phone text, resume_path text, stage text default 'applied', rating numeric(3,1), notes text, created_at timestamptz default now());
create table if not exists public.interviews (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, candidate_id uuid references public.candidates(id) on delete cascade, scheduled_at timestamptz not null, interviewer_id uuid references auth.users(id), mode text default 'video', notes text, status text default 'scheduled');
create table if not exists public.performance_goals (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, employee_id uuid references public.employees(id) on delete cascade, title text not null, kpi text, target text, progress numeric(5,2) default 0, status text default 'on_track', period text);
create table if not exists public.performance_reviews (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, employee_id uuid references public.employees(id) on delete cascade, reviewer_id uuid references auth.users(id), period text not null, self_assessment text, manager_feedback text, rating numeric(3,1), training_needs text, status text default 'draft', created_at timestamptz default now());
create table if not exists public.collection_routes (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, name text not null, sector_id uuid references public.sectors(id), is_active boolean default true);
create table if not exists public.collector_assignments (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, collector_id uuid references public.employees(id) on delete cascade, route_id uuid references public.collection_routes(id) on delete cascade, customer_name text, account_number text, outstanding_amount numeric(12,2) default 0, assigned_at timestamptz default now());
create table if not exists public.collection_records (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, collector_id uuid references public.employees(id) on delete cascade, route_id uuid references public.collection_routes(id), customer_name text, account_number text, amount numeric(12,2) not null, receipt_number text, collected_at timestamptz default now());
create table if not exists public.collector_targets (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, collector_id uuid references public.employees(id) on delete cascade, period_type text check (period_type in ('daily','weekly','monthly')), period_start date not null, target_amount numeric(12,2) not null, unique(company_id, collector_id, period_type, period_start));
create table if not exists public.import_batches (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, import_type text not null, file_name text, status text default 'preview', total_rows int default 0, error_count int default 0, preview jsonb default '[]'::jsonb, created_by uuid references auth.users(id), created_at timestamptz default now());
create table if not exists public.notifications (id uuid primary key default gen_random_uuid(), company_id uuid references public.companies(id) on delete cascade, user_id uuid references auth.users(id), title text not null, message text, link text, read_at timestamptz, created_at timestamptz default now());

create index if not exists idx_memberships_user_company on public.memberships(user_id, company_id);
create index if not exists idx_employees_company on public.employees(company_id);
create index if not exists idx_attendance_company_date on public.attendance_records(company_id, attendance_date);
create index if not exists idx_leave_company_status on public.leave_requests(company_id, status);
create index if not exists idx_salary_company_period on public.salary_records(company_id, period_id);
create unique index if not exists idx_employee_user_company on public.employees(company_id, user_id) where user_id is not null;

alter table public.companies enable row level security;
alter table public.memberships enable row level security;
alter table public.branches enable row level security;
alter table public.departments enable row level security;
alter table public.sectors enable row level security;
alter table public.employee_documents enable row level security;
alter table public.employee_history enable row level security;
alter table public.leave_types enable row level security;
alter table public.leave_balances enable row level security;
alter table public.leave_requests enable row level security;
alter table public.attendance_corrections enable row level security;
alter table public.payroll_periods enable row level security;
alter table public.salary_records enable row level security;
alter table public.job_openings enable row level security;
alter table public.candidates enable row level security;
alter table public.interviews enable row level security;
alter table public.performance_goals enable row level security;
alter table public.performance_reviews enable row level security;
alter table public.collection_routes enable row level security;
alter table public.collector_assignments enable row level security;
alter table public.collection_records enable row level security;
alter table public.collector_targets enable row level security;
alter table public.import_batches enable row level security;
alter table public.notifications enable row level security;

create or replace function public.company_member(company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.memberships m where m.company_id = company and m.user_id = auth.uid())
$$;

create or replace function public.company_role_in(company uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.memberships m where m.company_id = company and m.user_id = auth.uid() and m.role = any(allowed_roles))
$$;

-- Tenant isolation policies
DO $$
declare table_name text;
begin
  foreach table_name in array ARRAY['branches','departments','sectors','employee_documents','employee_history','leave_types','leave_balances','leave_requests','attendance_corrections','payroll_periods','salary_records','job_openings','candidates','interviews','performance_goals','performance_reviews','collection_routes','collector_assignments','collection_records','collector_targets','import_batches','notifications','audit_logs','employees','attendance_records'] loop
    execute format('drop policy if exists %I on public.%I', table_name || '_tenant', table_name);
    execute format('create policy %I on public.%I for all using (public.company_member(company_id)) with check (public.company_member(company_id))', table_name || '_tenant', table_name);
  end loop;
end $$;

-- Salary and audit data need tighter access than ordinary tenant records.
drop policy if exists salary_records_tenant on public.salary_records;
create policy salary_records_tenant on public.salary_records for all
  using (public.company_role_in(company_id, array['super_admin','hr_manager']))
  with check (public.company_role_in(company_id, array['super_admin','hr_manager']));
drop policy if exists audit_logs_tenant on public.audit_logs;
create policy audit_logs_tenant on public.audit_logs for select
  using (public.company_role_in(company_id, array['super_admin','hr_manager']));

drop policy if exists "company membership isolation" on public.companies;
create policy "company membership isolation" on public.companies for select using (public.company_member(id));
drop policy if exists "own memberships" on public.memberships;
create policy "own memberships" on public.memberships for select using (user_id = auth.uid());
