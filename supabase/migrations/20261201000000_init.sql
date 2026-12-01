-- REGISYNC — initial schema
-- Academic prototype. Intended for SYNTHETIC data only.
-- Enforces role-based access with Row Level Security, server-side workflow
-- guards (triggers) and transactional RPCs for payment verification and
-- document release (duplicate-safe).

create extension if not exists "pgcrypto";

-- ───────────────────────── Enums ─────────────────────────
create type app_role as enum ('registrar', 'cashier', 'supervisor', 'admin');
create type doc_stage as enum ('received','awaiting_payment','payment_verified','preparation','quality','certification','ready','released');
create type doc_exception as enum ('on_hold','correction','reprint','cancelled');
create type payment_method as enum ('gcash','maya','bank','cashier');
create type payment_status as enum ('pending','verified','failed','cancelled');
create type print_status as enum ('queued','preparing','printing','printed','failed','reprint');
create type claim_status as enum ('active','used','void');
create type issue_category as enum ('incomplete_requirements','payment_delay','printing_problem','document_correction','certification_delay','missed_appointment','processing_delay','other');

-- ───────────────────────── Profiles & roles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role app_role not null,
  window_no smallint check (window_no between 1 and 7),
  created_at timestamptz not null default now()
);

create or replace function public.current_app_role()
returns app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.has_role(variadic roles app_role[])
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.current_app_role() = any(roles), false)
$$;

-- ───────────────────────── Configuration ─────────────────────────
create table public.document_types (
  id text primary key,                      -- CTC, COR, TOR, COE, COG, DIP, CERT
  name text not null,
  fee numeric(10,2) not null check (fee >= 0),
  processing_fee numeric(10,2) not null check (processing_fee >= 0),
  automation_eligible boolean not null default false,
  turnaround_days smallint not null check (turnaround_days between 0 and 60),
  pages smallint not null default 1,
  verification_checks text[] not null,
  certification_signatory text not null,
  requires_dry_seal boolean not null default true,
  requirements text[] not null default '{}'
);

create table public.service_windows (
  id smallint primary key check (id between 1 and 7),
  label text not null,
  focus text not null,
  daily_capacity integer not null check (daily_capacity > 0),
  back_office jsonb not null default '[]'
);

create table public.capacity_settings (
  id boolean primary key default true check (id),
  am_capacity integer not null default 30,
  pm_capacity integer not null default 25,
  printers_available smallint not null default 1,
  pages_per_minute smallint not null default 20
);

-- ───────────────────────── Transactions ─────────────────────────
create table public.document_requests (
  id text primary key,                                   -- e.g. RQ-2026-01234
  external_ref text unique,                              -- reference in the existing ODRS
  student_ref text not null,                             -- synthetic / pseudonymous identifier only
  program text not null,
  doc_type text not null references public.document_types(id),
  copies smallint not null default 1 check (copies between 1 and 10),
  purpose text,
  requested_at timestamptz not null default now(),
  appointment_date date,
  appointment_session text check (appointment_session in ('AM','PM')),
  window_no smallint references public.service_windows(id),
  assignee uuid references public.profiles(id),
  stage doc_stage not null default 'received',
  exception doc_exception,
  priority text not null default 'normal' check (priority in ('normal','rush')),
  legacy_record boolean not null default false,
  manual_prepared boolean not null default false,
  expected_release date,
  stage_times jsonb not null default '{}',
  qa_checks jsonb not null default '{}',
  qa_result text not null default 'pending' check (qa_result in ('pending','approved','rejected')),
  qa_reviewer uuid references public.profiles(id),
  qa_reviewed_at timestamptz,
  certified_by uuid references public.profiles(id),
  certified_at timestamptz,
  dry_seal boolean not null default false,
  updated_at timestamptz not null default now()
);
create index on public.document_requests (stage);
create index on public.document_requests (requested_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  request_id text not null references public.document_requests(id),
  amount numeric(10,2) not null check (amount >= 0),
  breakdown jsonb not null,
  method payment_method not null,
  status payment_status not null default 'pending',
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  verified_by uuid references public.profiles(id),
  receipt_no text unique,
  reconciled boolean not null default false,
  failure_reason text
);
-- Duplicate payment prevention: at most one live (pending/verified) payment per request.
create unique index payments_one_live_per_request on public.payments (request_id) where status in ('pending','verified');

create table public.print_jobs (
  id uuid primary key default gen_random_uuid(),
  request_id text not null references public.document_requests(id),
  status print_status not null default 'queued',
  priority text not null default 'normal',
  progress numeric(5,2) not null default 0,
  attempts smallint not null default 0,
  pages smallint not null,
  failure_reason text,
  reprint_authorized_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.qa_rework (
  id bigserial primary key,
  request_id text not null references public.document_requests(id),
  kind text not null check (kind in ('correction','reprint')),
  reason text not null,
  by_user uuid references public.profiles(id),
  at timestamptz not null default now()
);

create table public.claims (
  token text primary key,                                -- random, carries no personal data
  request_id text not null unique references public.document_requests(id),
  status claim_status not null default 'active',
  issued_at timestamptz not null default now(),
  claimed_at timestamptz,
  claimed_by text check (claimed_by in ('self','representative')),
  representative_name text,
  id_verified boolean not null default false,
  released_by uuid references public.profiles(id)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  session text not null check (session in ('AM','PM')),
  kind text not null check (kind in ('appointment','walkin')),
  request_id text references public.document_requests(id),
  status text not null default 'booked' check (status in ('booked','served','no_show','cancelled','rescheduled'))
);
create index on public.appointments (date, session);

create table public.issues (
  id bigserial primary key,
  category issue_category not null,
  window_no smallint references public.service_windows(id),
  request_id text references public.document_requests(id),
  note text not null default '',
  recorded_by uuid references public.profiles(id),
  at timestamptz not null default now()
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  request_id text not null unique references public.document_requests(id),
  rating smallint not null check (rating between 1 and 5),
  speed smallint not null check (speed between 1 and 5),
  clarity smallint not null check (clarity between 1 and 5),
  comment text check (char_length(comment) <= 280),
  at timestamptz not null default now()
);

create table public.audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor uuid,
  role app_role,
  action text not null,
  target text not null,
  detail jsonb
);

-- ───────────────────────── Workflow guard ─────────────────────────
-- Server-side enforcement: stages advance one step at a time and the
-- prerequisites below cannot be bypassed by any client.
create or replace function public.enforce_stage_transition()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ord doc_stage[] := array['received','awaiting_payment','payment_verified','preparation','quality','certification','ready','released']::doc_stage[];
  old_i int := array_position(ord, old.stage);
  new_i int := array_position(ord, new.stage);
  dt public.document_types;
begin
  new.updated_at := now();
  if new.stage = old.stage then return new; end if;
  if old.exception = 'cancelled' or old.stage = 'released' then
    raise exception 'Request % is closed', old.id;
  end if;
  -- Backward move only allowed as QA rejection quality → preparation with an exception
  if new_i < old_i then
    if not (old.stage = 'quality' and new.stage = 'preparation' and new.exception in ('correction','reprint')) then
      raise exception 'Backward transitions are not permitted';
    end if;
    return new;
  end if;
  if new_i <> old_i + 1 then raise exception 'Stages cannot be skipped (% → %)', old.stage, new.stage; end if;
  if old.exception is not null then raise exception 'Resolve exception % first', old.exception; end if;

  select * into dt from public.document_types where id = new.doc_type;

  if new.stage = 'payment_verified' and not exists (
    select 1 from public.payments p where p.request_id = new.id and p.status = 'verified') then
    raise exception 'Payment must be verified by the Cashier''s Office';
  end if;
  if new.stage = 'quality' then
    if dt.automation_eligible and not new.legacy_record then
      if not exists (select 1 from public.print_jobs j where j.request_id = new.id and j.status = 'printed') then
        raise exception 'Automated print job has not completed';
      end if;
    elsif not new.manual_prepared then
      raise exception 'Manual preparation is not complete';
    end if;
  end if;
  if new.stage = 'certification' then
    if new.qa_result <> 'approved' or exists (
      select 1 from unnest(dt.verification_checks) c where coalesce((new.qa_checks ->> c)::boolean, false) = false) then
      raise exception 'All mandatory QA checks must pass';
    end if;
  end if;
  if new.stage = 'ready' then
    if new.certified_at is null then raise exception 'Certification incomplete'; end if;
    if dt.requires_dry_seal and not new.dry_seal then raise exception 'Dry seal required'; end if;
  end if;
  if new.stage = 'released' and not exists (
    select 1 from public.claims c where c.request_id = new.id and c.status = 'used' and c.id_verified) then
    raise exception 'Release requires a verified, used claim token';
  end if;
  new.stage_times := new.stage_times || jsonb_build_object(new.stage::text, now());
  return new;
end $$;

create trigger trg_stage_transition before update on public.document_requests
for each row execute function public.enforce_stage_transition();

-- Generic audit trigger
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log(actor, role, action, target, detail)
  values (auth.uid(), public.current_app_role(), tg_op || ' ' || tg_table_name,
          coalesce((case when tg_op = 'DELETE' then old.id::text else new.id::text end), '?'),
          case when tg_op = 'UPDATE' then jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new)) else to_jsonb(coalesce(new, old)) end);
  return coalesce(new, old);
end $$;

create trigger audit_requests after insert or update on public.document_requests for each row execute function public.audit_row();
create trigger audit_payments after insert or update on public.payments for each row execute function public.audit_row();
create trigger audit_claims after insert or update on public.claims for each row execute function public.audit_row();

-- ───────────────────────── Transactional RPCs ─────────────────────────
create or replace function public.verify_payment(p_payment uuid)
returns public.payments
language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  if not public.has_role('cashier') then raise exception 'Only cashier personnel may verify payments'; end if;
  select * into p from public.payments where id = p_payment for update;
  if not found then raise exception 'Payment not found'; end if;
  if p.status = 'verified' then raise exception 'Payment already verified'; end if;
  if p.status <> 'pending' then raise exception 'Payment is %', p.status; end if;
  update public.payments
     set status = 'verified', verified_at = now(), verified_by = auth.uid(),
         receipt_no = 'OR-SIM-' || to_char(now(), 'YYMMDDHH24MISS') || substr(p.id::text, 1, 4)
   where id = p_payment returning * into p;
  update public.document_requests set stage = 'payment_verified'
   where id = p.request_id and stage = 'awaiting_payment';
  return p;
end $$;

create or replace function public.release_document(p_token text, p_claimed_by text, p_rep text, p_id_verified boolean)
returns public.document_requests
language plpgsql security definer set search_path = public as $$
declare c public.claims; r public.document_requests;
begin
  if not public.has_role('registrar') then raise exception 'Only registrar personnel may release documents'; end if;
  if not p_id_verified then raise exception 'Identity must be verified'; end if;
  if p_claimed_by = 'representative' and coalesce(trim(p_rep), '') = '' then raise exception 'Representative name required'; end if;
  select * into c from public.claims where token = upper(trim(p_token)) for update;
  if not found then raise exception 'Invalid claim token'; end if;
  if c.status <> 'active' then raise exception 'Token already %', c.status; end if;
  update public.claims set status = 'used', claimed_at = now(), claimed_by = p_claimed_by,
         representative_name = p_rep, id_verified = true, released_by = auth.uid()
   where token = c.token;
  update public.document_requests set stage = 'released' where id = c.request_id returning * into r;
  return r;
end $$;

-- ───────────────────────── Row Level Security ─────────────────────────
alter table public.profiles enable row level security;
alter table public.document_types enable row level security;
alter table public.service_windows enable row level security;
alter table public.capacity_settings enable row level security;
alter table public.document_requests enable row level security;
alter table public.payments enable row level security;
alter table public.print_jobs enable row level security;
alter table public.qa_rework enable row level security;
alter table public.claims enable row level security;
alter table public.appointments enable row level security;
alter table public.issues enable row level security;
alter table public.feedback enable row level security;
alter table public.audit_log enable row level security;

create policy "own profile" on public.profiles for select using (id = auth.uid() or public.has_role('supervisor','admin'));

create policy "staff read config" on public.document_types for select using (public.current_app_role() is not null);
create policy "admin writes config" on public.document_types for all using (public.has_role('admin')) with check (public.has_role('admin'));
create policy "staff read windows" on public.service_windows for select using (public.current_app_role() is not null);
create policy "supervisor writes windows" on public.service_windows for update using (public.has_role('supervisor','admin'));
create policy "staff read capacity" on public.capacity_settings for select using (public.current_app_role() is not null);
create policy "supervisor writes capacity" on public.capacity_settings for update using (public.has_role('supervisor','admin'));

create policy "staff read requests" on public.document_requests for select using (public.current_app_role() is not null);
create policy "registrar creates requests" on public.document_requests for insert with check (public.has_role('registrar'));
-- Cashiers have NO update policy: payment-driven stage changes happen only via verify_payment().
create policy "registrar/supervisor update requests" on public.document_requests for update using (public.has_role('registrar','supervisor'));

create policy "staff read payments" on public.payments for select using (public.current_app_role() is not null);
-- No direct UPDATE policy on payments: verification only through verify_payment().
-- Cashiers may only flip the `reconciled` flag on already-verified payments
-- (column-level grant below); status changes go through verify_payment().
create policy "cashier reconciles" on public.payments for update using (public.has_role('cashier') and status = 'verified') with check (public.has_role('cashier') and status = 'verified');
revoke update on public.payments from authenticated;
grant update (reconciled) on public.payments to authenticated;
-- Payments are inserted only by the payment-gateway / ODRS adapters using the service role.

create policy "staff read print jobs" on public.print_jobs for select using (public.current_app_role() is not null);
create policy "registrar manages print" on public.print_jobs for all using (public.has_role('registrar')) with check (public.has_role('registrar'));
create policy "supervisor authorizes reprint" on public.print_jobs for update using (public.has_role('supervisor'));

create policy "staff read rework" on public.qa_rework for select using (public.current_app_role() is not null);
create policy "registrar logs rework" on public.qa_rework for insert with check (public.has_role('registrar'));

create policy "registrar reads claims" on public.claims for select using (public.has_role('registrar','supervisor'));
create policy "registrar issues claims" on public.claims for insert with check (public.has_role('registrar'));

create policy "staff read appointments" on public.appointments for select using (public.current_app_role() is not null);
create policy "staff manage appointments" on public.appointments for all using (public.has_role('registrar','supervisor','admin'));

create policy "staff read issues" on public.issues for select using (public.has_role('registrar','supervisor','admin','cashier'));
create policy "staff record issues" on public.issues for insert with check (public.current_app_role() is not null);

create policy "staff read feedback" on public.feedback for select using (public.current_app_role() is not null);

create policy "supervisor reads audit" on public.audit_log for select using (public.has_role('supervisor','admin'));
-- No insert/update/delete policies on audit_log: rows are written only by SECURITY DEFINER triggers.

revoke all on function public.verify_payment(uuid) from public;
grant execute on function public.verify_payment(uuid) to authenticated;
revoke all on function public.release_document(text, text, text, boolean) from public;
grant execute on function public.release_document(text, text, text, boolean) to authenticated;
