-- Additive wishlist feature for existing Christmas Bunutan events.
-- This migration does not alter, delete, or recreate existing draws or assignments.

create table if not exists public.bunutan_wishlist_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.bunutan_events(id) on delete cascade,
  participant_id uuid not null references public.bunutan_participants(id) on delete cascade,
  gift_name text not null check (char_length(trim(gift_name)) between 1 and 100),
  created_at timestamptz not null default now()
);

create unique index if not exists bunutan_wishlist_item_unique
  on public.bunutan_wishlist_items (participant_id, lower(trim(gift_name)));

create index if not exists bunutan_wishlist_event_participant_idx
  on public.bunutan_wishlist_items (event_id, participant_id);

alter table public.bunutan_wishlist_items enable row level security;
revoke all on public.bunutan_wishlist_items from anon, authenticated;
grant all privileges on public.bunutan_wishlist_items to service_role;
grant usage on schema public to service_role;

notify pgrst, 'reload schema';
