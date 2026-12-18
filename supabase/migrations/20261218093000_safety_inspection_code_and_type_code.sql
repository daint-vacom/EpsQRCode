-- Add inspection type code (`code` on root catalog categories) and
-- auto-generated ticket code (`code` on safety inspections: PhieuKD-[TypeCode]-0001 / PhieuKD-Khac-0001).

alter table public.material_safety_inspection_types
  add column if not exists code text;

alter table public.material_safety_inspection_types
  disable trigger material_safety_inspection_types_guard_system;

update public.material_safety_inspection_types
set code = 'Khac'
where catalog_type_id is null
  and is_system = true;

with non_system_roots as (
  select
    id,
    case pg_catalog.btrim(name)
      when 'Kiểm định an toàn' then 'KDAT'
      when 'Kiểm định nội bộ' then 'KDNB'
      when 'Kiểm định ngoài' then 'KDN'
      else 'KD' || pg_catalog.upper(pg_catalog.left(pg_catalog.replace(id::text, '-', ''), 6))
    end as base_code,
    pg_catalog.row_number() over (order by created_at, id) as rn
  from public.material_safety_inspection_types
  where catalog_type_id is null
    and is_system = false
    and nullif(pg_catalog.btrim(code), '') is null
)
update public.material_safety_inspection_types as t
set code = case
  when exists (
    select 1
    from non_system_roots other
    where other.id <> non_system_roots.id
      and pg_catalog.lower(other.base_code) = pg_catalog.lower(non_system_roots.base_code)
      and other.rn < non_system_roots.rn
  ) then non_system_roots.base_code || '_' || non_system_roots.rn::text
  else non_system_roots.base_code
end
from non_system_roots
where t.id = non_system_roots.id;

update public.material_safety_inspection_types
set code = null
where catalog_type_id is not null
  and code is not null;

alter table public.material_safety_inspection_types
  enable trigger material_safety_inspection_types_guard_system;

create or replace function private.normalize_safety_inspection_type_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.catalog_type_id is not null then
    new.code := null;
  elsif not new.is_system and new.code is not null then
    new.code := nullif(pg_catalog.btrim(new.code), '');
  end if;
  return new;
end;
$$;

revoke all on function private.normalize_safety_inspection_type_code()
  from public, anon, authenticated;

drop trigger if exists material_safety_inspection_types_normalize_code
  on public.material_safety_inspection_types;

create trigger material_safety_inspection_types_normalize_code
before insert or update on public.material_safety_inspection_types
for each row execute function private.normalize_safety_inspection_type_code();

alter table public.material_safety_inspection_types
  drop constraint if exists material_safety_inspection_types_root_code_valid;

alter table public.material_safety_inspection_types
  add constraint material_safety_inspection_types_root_code_valid
  check (
    (catalog_type_id is not null and code is null)
    or (
      catalog_type_id is null
      and code is not null
      and pg_catalog.btrim(code) = code
      and code ~ '^[A-Za-z0-9][A-Za-z0-9._-]*$'
    )
  );

drop index if exists public.material_safety_inspection_types_root_code_unique_idx;

create unique index material_safety_inspection_types_root_code_unique_idx
  on public.material_safety_inspection_types (pg_catalog.lower(pg_catalog.btrim(code)))
  where catalog_type_id is null;

create table if not exists private.material_safety_inspection_code_counters (
  prefix_key text primary key,
  last_value bigint not null default 0 check (last_value >= 0)
);

revoke all on table private.material_safety_inspection_code_counters
  from public, anon, authenticated;

create or replace function private.resolve_safety_inspection_ticket_prefix(
  p_material_id uuid,
  p_inspection_type_id uuid
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with recursive target as (
    select material.id as material_id, material.model_id, model.group_id
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.id = p_material_id
  ), group_chain(id, distance) as (
    select target.group_id, 0
    from target
    where target.group_id is not null
    union all
    select parent.id, child_chain.distance + 1
    from public.material_groups child
    join group_chain child_chain on child.id = child_chain.id
    join public.material_groups parent on parent.id = child.parent_id
  ), scoped as (
    select config.catalog_type_id, (100 - group_chain.distance) as priority
    from group_chain
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'group'
      and config.scope_id = group_chain.id
      and config.type_id = p_inspection_type_id
      and config.catalog_type_id is not null
    union all
    select config.catalog_type_id, 200 as priority
    from target
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'model'
      and config.scope_id = target.model_id
      and config.type_id = p_inspection_type_id
      and config.catalog_type_id is not null
    union all
    select config.catalog_type_id, 300 as priority
    from target
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'material'
      and config.scope_id = target.material_id
      and config.type_id = p_inspection_type_id
      and config.catalog_type_id is not null
  ), resolved_type as (
    select coalesce(
      (select scoped.catalog_type_id from scoped order by scoped.priority desc limit 1),
      type_row.catalog_type_id,
      type_row.id
    ) as catalog_id
    from public.material_safety_inspection_types type_row
    where type_row.id = p_inspection_type_id
  )
  select case
    when catalog_row.is_system then 'Khac'
    when nullif(pg_catalog.btrim(catalog_row.code), '') is null then 'Khac'
    else pg_catalog.btrim(catalog_row.code)
  end
  from resolved_type
  left join public.material_safety_inspection_types catalog_row
    on catalog_row.id = resolved_type.catalog_id;
$$;

revoke all on function private.resolve_safety_inspection_ticket_prefix(uuid, uuid)
  from public, anon, authenticated;

create or replace function private.generate_material_safety_inspection_code(
  p_material_id uuid,
  p_inspection_type_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type_code text;
  v_prefix text;
  v_prefix_key text;
  v_seq bigint;
  v_candidate text;
begin
  v_type_code := coalesce(
    nullif(
      pg_catalog.btrim(
        private.resolve_safety_inspection_ticket_prefix(
          p_material_id,
          p_inspection_type_id
        )
      ),
      ''
    ),
    'Khac'
  );
  v_prefix := 'PhieuKD-' || v_type_code || '-';
  v_prefix_key := pg_catalog.lower(v_prefix);

  loop
    insert into private.material_safety_inspection_code_counters (
      prefix_key, last_value
    ) values (
      v_prefix_key, 1
    )
    on conflict (prefix_key) do update
      set last_value = private.material_safety_inspection_code_counters.last_value + 1
    returning last_value into v_seq;

    v_candidate := v_prefix || case
      when v_seq < 10000 then pg_catalog.lpad(v_seq::text, 4, '0')
      else v_seq::text
    end;

    exit when not exists (
      select 1
      from public.material_safety_inspections inspection
      where pg_catalog.lower(pg_catalog.btrim(inspection.code)) = pg_catalog.lower(v_candidate)
    );
  end loop;

  return v_candidate;
end;
$$;

revoke all on function private.generate_material_safety_inspection_code(uuid, uuid)
  from public, anon, authenticated;

alter table public.material_safety_inspections
  add column if not exists code text;

alter table public.material_safety_inspections
  disable trigger material_safety_inspections_guard_update;

do $$
declare
  v_row record;
begin
  for v_row in
    select id, material_id, inspection_type_id
    from public.material_safety_inspections
    where nullif(pg_catalog.btrim(code), '') is null
    order by created_at asc, id asc
  loop
    update public.material_safety_inspections
    set code = private.generate_material_safety_inspection_code(
      v_row.material_id,
      v_row.inspection_type_id
    )
    where id = v_row.id;
  end loop;
end $$;

alter table public.material_safety_inspections
  enable trigger material_safety_inspections_guard_update;

create or replace function private.guard_material_safety_inspection_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'in_progress' then
    raise exception 'Only in-progress safety inspections can be updated'
      using errcode = '55000';
  end if;

  if new.id is distinct from old.id
     or new.code is distinct from old.code
     or new.material_id is distinct from old.material_id
     or new.inspected_by is distinct from old.inspected_by
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Safety inspection identity fields cannot be changed'
      using errcode = '55000';
  end if;

  if private.safety_inspection_checklist_snapshot(new.checklist_result)
      is distinct from private.safety_inspection_checklist_snapshot(old.checklist_result) then
    raise exception 'Safety inspection checklist snapshots cannot be changed'
      using errcode = '55000';
  end if;

  if new.status = 'completed' and exists (
    select 1
    from pg_catalog.jsonb_array_elements(new.checklist_result) as inspection_group(value)
    cross join lateral pg_catalog.jsonb_array_elements(
      inspection_group.value -> 'criteria'
    ) as criterion(value)
    where pg_catalog.jsonb_typeof(criterion.value -> 'passed') is distinct from 'boolean'
  ) then
    raise exception 'Every safety inspection checklist item must be assessed'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

alter table public.material_safety_inspections
  alter column code set not null;

alter table public.material_safety_inspections
  drop constraint if exists material_safety_inspections_code_not_blank;

alter table public.material_safety_inspections
  add constraint material_safety_inspections_code_not_blank
  check (pg_catalog.length(pg_catalog.btrim(code)) > 0);

drop index if exists public.material_safety_inspections_code_unique_idx;

create unique index material_safety_inspections_code_unique_idx
  on public.material_safety_inspections (pg_catalog.lower(pg_catalog.btrim(code)));

create or replace function private.assign_material_safety_inspection_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if nullif(pg_catalog.btrim(new.code), '') is null then
    new.code := private.generate_material_safety_inspection_code(
      new.material_id,
      new.inspection_type_id
    );
  else
    new.code := pg_catalog.btrim(new.code);
  end if;
  return new;
end;
$$;

revoke all on function private.assign_material_safety_inspection_code()
  from public, anon, authenticated;

drop trigger if exists material_safety_inspections_assign_code
  on public.material_safety_inspections;

create trigger material_safety_inspections_assign_code
before insert on public.material_safety_inspections
for each row execute function private.assign_material_safety_inspection_code();

create or replace function public.start_material_safety_inspection_draft(
  p_material_id uuid,
  p_inspection_type_id uuid,
  p_inspector_name text,
  p_inspected_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_config record;
  v_existing_id uuid;
  v_inspection_id uuid := gen_random_uuid();
  v_inspection_code text;
  v_checklist_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if nullif(btrim(p_inspector_name), '') is null or p_inspected_at is null then
    raise exception 'Inspector name and inspection date are required'
      using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.materials material
    where material.id = p_material_id
      and material.is_active
      and (
        public.has_scoped_permission('materials:material:manage', material.owner_party_id)
        or (material.borrower_party_id is not null and
            public.has_scoped_permission('materials:material:manage', material.borrower_party_id))
      )
  ) then
    raise exception 'Permission denied to manage material safety inspections'
      using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock_shared(
    pg_catalog.hashtextextended(p_inspection_type_id::text, 1)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_material_id::text || ':' || p_inspection_type_id::text, 0)
  );
  select * into v_config
  from private.effective_material_safety_inspection_types(p_material_id) config
  where config.type_id = p_inspection_type_id and config.enabled
    and config.interval_value is not null and config.interval_unit is not null;
  if not found then
    raise exception 'Inspection type is not enabled for this material'
      using errcode = '22023';
  end if;
  if coalesce(jsonb_array_length(v_config.checklist), 0) = 0 then
    raise exception 'Inspection type has no checklist'
      using errcode = '22023';
  end if;
  select inspection.id into v_existing_id
  from public.material_safety_inspections inspection
  where inspection.material_id = p_material_id
    and inspection.inspection_type_id = p_inspection_type_id
    and inspection.status = 'in_progress'
  order by inspection.created_at, inspection.id
  limit 1;
  if v_existing_id is not null then
    return v_existing_id;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', checklist_group.value -> 'id',
    'name', checklist_group.value -> 'name',
    'criteria', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', criterion.value -> 'id',
        'content', criterion.value -> 'content',
        'detail', coalesce(criterion.value ->> 'detail', ''),
        'passed', null,
        'note', ''
      ) order by criterion.ordinality), '[]'::jsonb)
      from jsonb_array_elements(checklist_group.value -> 'criteria')
        with ordinality as criterion(value, ordinality)
    )
  ) order by checklist_group.ordinality), '[]'::jsonb)
  into v_checklist_result
  from jsonb_array_elements(v_config.checklist)
    with ordinality as checklist_group(value, ordinality);

  v_inspection_code := private.generate_material_safety_inspection_code(
    p_material_id,
    p_inspection_type_id
  );

  insert into public.material_safety_inspections (
    id, code, material_id, inspection_type_id, inspection_type_name_snapshot,
    inspected_at, inspected_by, inspector_name, checklist_result,
    overall_note, overall_result, status, attachments, created_by
  ) values (
    v_inspection_id, v_inspection_code, p_material_id, p_inspection_type_id, v_config.name,
    p_inspected_at, v_user_id, btrim(p_inspector_name), v_checklist_result,
    '', null, 'in_progress', '[]'::jsonb, v_user_id
  );
  return v_inspection_id;
end;
$$;

create or replace function private.list_material_safety_inspections(
  p_filters jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page integer := greatest(coalesce(nullif(p_filters ->> 'page', '')::integer, 1), 1);
  v_page_size integer := least(greatest(coalesce(nullif(p_filters ->> 'pageSize', '')::integer, 25), 1), 100);
  v_search text := nullif(pg_catalog.btrim(p_filters ->> 'search'), '');
  v_type_id uuid := nullif(p_filters ->> 'inspectionTypeId', '')::uuid;
  v_status text := nullif(p_filters ->> 'status', '');
  v_overall_result text := nullif(p_filters ->> 'overallResult', '');
  v_result jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  with visibility_context as materialized (
    select * from private.current_material_visibility_context()
  ), filtered as (
    select
      inspection.id,
      inspection.code,
      inspection.material_id,
      inspection.inspection_type_id,
      inspection.inspection_type_name_snapshot,
      inspection.inspected_at,
      inspection.inspector_name,
      inspection.status,
      inspection.overall_result,
      material.code as material_code,
      coalesce(
        nullif(pg_catalog.btrim(material.name_override), ''),
        nullif(material.model_snapshot ->> 'name', ''),
        material.code
      ) as material_name
    from public.material_safety_inspections inspection
    join public.materials material on material.id = inspection.material_id
    cross join visibility_context visibility
    where (
      visibility.can_view_all
      or coalesce(material.owner_party_id, nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids)
      or (material.status = 'loaned' and coalesce(material.borrower_party_id,
        nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids))
    )
      and (v_type_id is null or inspection.inspection_type_id = v_type_id)
      and case coalesce(p_filters->>'relationship', '')
        when 'relatedToMe' then inspection.created_by = (select auth.uid())
        when 'needsAction' then inspection.created_by = (select auth.uid()) and inspection.status = 'in_progress'
        else true
      end
      and (v_status is null or inspection.status = v_status)
      and (
        v_overall_result is null
        or (v_overall_result = 'none' and inspection.overall_result is null)
        or inspection.overall_result = v_overall_result
      )
      and (
        v_search is null
        or inspection.code ilike '%' || v_search || '%'
        or material.code ilike '%' || v_search || '%'
        or material.name_override ilike '%' || v_search || '%'
        or material.model_snapshot ->> 'name' ilike '%' || v_search || '%'
        or inspection.inspector_name ilike '%' || v_search || '%'
        or inspection.inspection_type_name_snapshot ilike '%' || v_search || '%'
      )
  ), page_items as (
    select *
    from filtered
    order by inspected_at desc, id desc
    offset (v_page - 1) * v_page_size
    limit v_page_size
  )
  select pg_catalog.jsonb_build_object(
    'items', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', id,
        'code', code,
        'materialId', material_id,
        'inspectionTypeId', inspection_type_id,
        'inspectionTypeName', inspection_type_name_snapshot,
        'materialCode', material_code,
        'materialName', material_name,
        'inspectedAt', inspected_at,
        'inspectorName', inspector_name,
        'status', status,
        'overallResult', overall_result
      ) order by inspected_at desc, id desc)
      from page_items
    ), '[]'::jsonb),
    'total', (select pg_catalog.count(*) from filtered),
    'page', v_page,
    'pageSize', v_page_size
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.get_safety_inspection_filter_summary(
  p_search text, p_inspection_type_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_search text := nullif(btrim(p_search), '');
begin
  if v_actor_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  return (
    with visibility_context as materialized (
      select * from private.current_material_visibility_context()
    ), visible_inspections as materialized (
      select inspection.inspection_type_id, inspection.inspection_type_name_snapshot,
        inspection.inspected_at, inspection.id, inspection.created_by,
        inspection.status, inspection.overall_result,
        (
          v_search is null
          or inspection.code ilike '%' || v_search || '%'
          or material.code ilike '%' || v_search || '%'
          or material.name_override ilike '%' || v_search || '%'
          or material.model_snapshot ->> 'name' ilike '%' || v_search || '%'
          or inspection.inspector_name ilike '%' || v_search || '%'
          or inspection.inspection_type_name_snapshot ilike '%' || v_search || '%'
        ) as matches_search
      from public.material_safety_inspections inspection
      join public.materials material on material.id = inspection.material_id
      cross join visibility_context visibility
      where (
      visibility.can_view_all
      or coalesce(material.owner_party_id, nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids)
      or (material.status = 'loaned' and coalesce(material.borrower_party_id,
        nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids))
    )
    ), inspection_types as (
      select distinct on (inspection_type_id)
        inspection_type_id as id, inspection_type_name_snapshot as name
      from visible_inspections
      order by inspection_type_id, inspected_at desc, id desc
    )
    select jsonb_build_object(
      'inspectionTypes', coalesce((select jsonb_agg(jsonb_build_object('id', type.id, 'name', type.name)
        order by lower(type.name) collate "vi-x-icu", type.id) from inspection_types type), '[]'::jsonb),
      'total', count(*)::integer,
      'relatedToMe', count(*) filter (where created_by = v_actor_id)::integer,
      'needsAction', count(*) filter (where created_by = v_actor_id and status = 'in_progress')::integer,
      'inProgress', count(*) filter (where status = 'in_progress')::integer,
      'completed', count(*) filter (where status = 'completed')::integer,
      'passed', count(*) filter (where overall_result = 'passed')::integer,
      'failed', count(*) filter (where overall_result = 'failed')::integer,
      'noResult', count(*) filter (where overall_result is null)::integer
    )
    from visible_inspections
    where matches_search
      and (p_inspection_type_id is null or inspection_type_id = p_inspection_type_id)
  );
end;
$$;
