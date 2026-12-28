begin;

create table if not exists public.order_admin_notes (
  order_id uuid not null references public.orders(id) on delete cascade,
  admin_id uuid not null references public.admin_users(user_id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  primary key (order_id, admin_id)
);

alter table public.order_admin_notes enable row level security;
revoke all on public.order_admin_notes from public, anon, authenticated;
grant select, insert, update, delete on public.order_admin_notes to authenticated;

drop policy if exists own_admin_notes on public.order_admin_notes;
create policy own_admin_notes on public.order_admin_notes for all to authenticated
using (admin_id = auth.uid() and public.is_admin(auth.uid()))
with check (admin_id = auth.uid() and public.is_admin(auth.uid()));

notify pgrst, 'reload schema';
commit;
