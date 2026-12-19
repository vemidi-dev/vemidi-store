-- Global announcements: atomic checkout acknowledgement and immutable order snapshot.
-- Uses the existing site_content and orders tables; does not activate any announcement.
-- Run after the current checkout/coupon/quantity-pricing migrations. Safe to re-run.
begin;
create or replace function public.create_store_order_with_announcement(
  p_customer jsonb, p_delivery jsonb, p_items jsonb, p_note text,
  p_idempotency_key uuid, p_attribution jsonb default null,
  p_coupon_code text default null, p_announcement_revision text default null,
  p_announcement_key text default 'announcements.live'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_settings jsonb;
  v_order_id uuid;
  v_now timestamptz;
  v_active boolean := false;
  v_required boolean := false;
begin
  if p_idempotency_key is null then raise exception 'invalid_idempotency_key'; end if;
  if p_announcement_key not in ('announcements.live', 'announcements.preview') then raise exception 'invalid_announcement_key'; end if;
  -- Serialize retries before reading settings; a successful earlier request keeps its snapshot.
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 7821));
  select order_id into v_order_id from public.store_order_requests where idempotency_key = p_idempotency_key;
  if v_order_id is not null then return v_order_id; end if;
  -- Admin writes take an exclusive row lock. Use the same row for the full order transaction.
  insert into public.site_content(key,value,label,section,sort_order,is_multiline)
    values(p_announcement_key,'','Съобщения','Съобщения',0,false) on conflict(key) do nothing;
  select nullif(value,'')::jsonb into v_settings from public.site_content where key = p_announcement_key for share;
  v_now := clock_timestamp();
  if v_settings is not null then
    v_active := coalesce((v_settings->>'enabled')::boolean,false)
      and coalesce(v_settings->>'shortText','') <> ''
      and (nullif(v_settings->>'startsAt','') is null or (v_settings->>'startsAt')::timestamptz <= v_now)
      and (nullif(v_settings->>'endsAt','') is null or (v_settings->>'endsAt')::timestamptz > v_now);
    v_required := v_active and coalesce((v_settings->>'requireAcceptance')::boolean,false);
  end if;
  if v_required and coalesce(p_announcement_revision,'') <> coalesce(v_settings->>'revision','') then
    raise exception 'announcement_acceptance_required';
  end if;
  v_order_id := public.create_store_order(
    p_customer => p_customer, p_delivery => p_delivery, p_items => p_items,
    p_note => p_note, p_idempotency_key => p_idempotency_key,
    p_attribution => p_attribution, p_coupon_code => p_coupon_code
  );
  if v_required then
    update public.orders set raw_payload = coalesce(raw_payload,'{}'::jsonb) || jsonb_build_object(
      'announcementAcceptance', jsonb_build_object(
        'revision', v_settings->>'revision',
        'text', coalesce(nullif(trim(v_settings->>'details'),''),v_settings->>'shortText'),
        'acceptedAt', v_now
      )
    ) where id = v_order_id;
  end if;
  return v_order_id;
end;
$$;
revoke all on function public.create_store_order_with_announcement(jsonb,jsonb,jsonb,text,uuid,jsonb,text,text,text) from public,anon,authenticated;
grant execute on function public.create_store_order_with_announcement(jsonb,jsonb,jsonb,text,uuid,jsonb,text,text,text) to service_role;
create or replace function public.site_announcement_checkout_ready() returns boolean language sql set search_path = '' as $$ select true $$;
revoke all on function public.site_announcement_checkout_ready() from public,anon,authenticated;
grant execute on function public.site_announcement_checkout_ready() to service_role;
notify pgrst, 'reload schema';
commit;
