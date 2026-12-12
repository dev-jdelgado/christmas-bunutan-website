-- Christmas Bunutan database schema
create extension if not exists pgcrypto;

create table if not exists public.bunutan_events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  budget text not null default '500',
  draw_generated boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.bunutan_participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.bunutan_events(id) on delete cascade,
  name text not null,
  drawn_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists bunutan_participant_unique_name
on public.bunutan_participants(event_id, lower(name));

create table if not exists public.bunutan_exclusions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.bunutan_events(id) on delete cascade,
  giver_name text not null,
  recipient_name text not null,
  created_at timestamptz not null default now(),
  constraint bunutan_exclusion_not_self check (giver_name <> recipient_name),
  constraint bunutan_exclusion_unique unique(event_id, giver_name, recipient_name)
);

create table if not exists public.bunutan_assignments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.bunutan_events(id) on delete cascade,
  giver_name text not null,
  recipient_name text not null,
  created_at timestamptz not null default now(),
  constraint bunutan_assignment_unique_giver unique(event_id, giver_name),
  constraint bunutan_assignment_unique_recipient unique(event_id, recipient_name),
  constraint bunutan_assignment_not_self check (giver_name <> recipient_name)
);

create index if not exists bunutan_participants_event_idx on public.bunutan_participants(event_id);
create index if not exists bunutan_exclusions_event_idx on public.bunutan_exclusions(event_id);
create index if not exists bunutan_assignments_event_idx on public.bunutan_assignments(event_id);

-- All browser access goes through the Edge Function. Never expose assignments through the anon key.
alter table public.bunutan_events enable row level security;
alter table public.bunutan_participants enable row level security;
alter table public.bunutan_exclusions enable row level security;
alter table public.bunutan_assignments enable row level security;

revoke all on public.bunutan_events from anon, authenticated;
revoke all on public.bunutan_participants from anon, authenticated;
revoke all on public.bunutan_exclusions from anon, authenticated;
revoke all on public.bunutan_assignments from anon, authenticated;

-- Atomic one-time draw claim. Only the Edge Function's service role can execute this.
create or replace function public.claim_bunutan_result(p_event_id uuid, p_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recipient text;
  v_updated integer;
begin
  update public.bunutan_participants
  set drawn_at = now()
  where event_id = p_event_id
    and lower(name) = lower(trim(p_name))
    and drawn_at is null;

  get diagnostics v_updated = row_count;

  if v_updated <> 1 then
    raise exception 'This participant has already drawn or the name is invalid.';
  end if;

  select recipient_name into v_recipient
  from public.bunutan_assignments
  where event_id = p_event_id
    and lower(giver_name) = lower(trim(p_name));

  if v_recipient is null then
    raise exception 'The draw has not been generated for this event.';
  end if;

  return v_recipient;
end;
$$;

revoke all on function public.claim_bunutan_result(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_bunutan_result(uuid, text) to service_role;
