begin;
create table if not exists public.waybill_settings (
  environment text primary key check (environment in ('preview','production')),
  settings jsonb not null
);
create table if not exists public.order_waybills (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  courier text not null check (courier in ('speedy','econt')),
  state text not null check (state in ('creating','issued','cancelling','cancelled','rejected')),
  shipment text,
  parcels text[],
  created_at timestamptz not null default now(),
  created_by uuid not null,
  check (state not in ('issued','cancelling','cancelled') or shipment is not null)
);
-- A timeout leaves the reservation in place until the carrier confirms the outcome.
create unique index if not exists one_active_waybill_per_order
  on public.order_waybills(order_id) where state in ('creating','issued','cancelling');
alter table public.waybill_settings enable row level security;
alter table public.order_waybills enable row level security;
revoke all on public.waybill_settings, public.order_waybills from public, anon, authenticated;
grant select,insert,update on public.waybill_settings, public.order_waybills to service_role;
notify pgrst, 'reload schema';
commit;
