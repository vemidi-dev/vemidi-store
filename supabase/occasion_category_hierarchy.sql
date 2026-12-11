-- Enable two-level hierarchies for product, occasion and material categories.
-- Apply in Supabase SQL Editor before using occasion subcategories.
begin;

create or replace function public.validate_category_hierarchy()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_parent public.categories%rowtype;
begin
  if tg_op = 'UPDATE' and exists (
    select 1 from public.categories where parent_id = new.id
  ) and (
    new.parent_id is not null or exists (
      select 1 from public.categories
      where parent_id = new.id and category_type <> new.category_type
    )
  ) then
    raise exception 'category_with_children_must_remain_top_level_category'
      using errcode = '23514';
  end if;

  if new.parent_id is null then
    return new;
  end if;

  if new.parent_id = new.id then
    raise exception 'category_cannot_be_its_own_parent' using errcode = '23514';
  end if;

  select * into v_parent from public.categories where id = new.parent_id;
  if not found then
    raise exception 'category_parent_not_found' using errcode = '23503';
  end if;

  if v_parent.category_type <> new.category_type then
    raise exception 'category_parent_must_match_category_type' using errcode = '23514';
  end if;

  if v_parent.parent_id is not null then
    raise exception 'category_hierarchy_supports_two_levels_only' using errcode = '23514';
  end if;

  new.show_on_home := false;
  return new;
end;
$$;

commit;
