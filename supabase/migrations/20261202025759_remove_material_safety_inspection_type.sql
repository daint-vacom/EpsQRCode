-- A removed row acts as a scope-local tombstone. Descendant scopes with a
-- more specific configuration can still reintroduce the type.
alter table public.material_safety_inspection_type_configs
  add column is_removed boolean not null default false;

create or replace function private.clear_removed_material_safety_inspection_type_config()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.catalog_type_id is not null
    or new.name_override is not null
    or new.checklist is not null
    or new.interval_value is not null
    or new.interval_unit is not null
    or new.enabled is not null
    or new.starts_on is not null then
    new.is_removed := false;
  end if;
  return new;
end;
$$;
revoke all on function private.clear_removed_material_safety_inspection_type_config()
  from public, anon, authenticated;
create trigger material_safety_inspection_type_configs_clear_removed
before insert or update on public.material_safety_inspection_type_configs
for each row execute function private.clear_removed_material_safety_inspection_type_config();

create or replace function private.is_safety_inspection_type_removed_for_scope(
  p_scope_kind text, p_scope_id uuid, p_type_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
  v_model_id uuid;
  v_removed boolean;
begin
  if p_scope_kind is null or p_scope_kind not in ('group', 'model', 'material')
    or p_scope_id is null or p_type_id is null then
    return false;
  end if;

  if p_scope_kind = 'group' then
    v_group_id := p_scope_id;
    if not exists (select 1 from public.material_groups where id = p_scope_id) then
      return false;
    end if;
  elsif p_scope_kind = 'model' then
    select model.group_id into v_group_id
    from public.material_models model where model.id = p_scope_id;
    if not found then return false; end if;
    v_model_id := p_scope_id;
  else
    select material.model_id, model.group_id
      into v_model_id, v_group_id
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.id = p_scope_id;
    if not found then return false; end if;
  end if;

  with recursive group_chain(id, distance) as (
    select v_group_id, 0 where v_group_id is not null
    union all
    select parent.id, child_chain.distance + 1
    from public.material_groups child
    join group_chain child_chain on child.id = child_chain.id
    join public.material_groups parent on parent.id = child.parent_id
  ), scoped as (
    select config.is_removed, 100 - group_chain.distance as priority
    from group_chain
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'group' and config.scope_id = group_chain.id
    where config.type_id = p_type_id
    union all
    select config.is_removed, 200 as priority
    from public.material_safety_inspection_type_configs config
    where p_scope_kind in ('model', 'material')
      and config.scope_kind = 'model'
      and config.scope_id = v_model_id and config.type_id = p_type_id
    union all
    select config.is_removed, 300 as priority
    from public.material_safety_inspection_type_configs config
    where p_scope_kind = 'material'
      and config.scope_kind = 'material'
      and config.scope_id = p_scope_id and config.type_id = p_type_id
  )
  select scoped.is_removed into v_removed
  from scoped order by scoped.priority desc limit 1;

  return coalesce(v_removed, false);
end;
$$;
revoke all on function private.is_safety_inspection_type_removed_for_scope(text, uuid, uuid)
  from public, anon, authenticated;

create or replace function private.remove_material_safety_inspection_type_config(
  p_scope_kind text, p_scope_id uuid, p_type_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scope_has_type boolean := false;
  v_group_id uuid;
  v_model_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_scope_kind is null or p_scope_kind not in ('group', 'model', 'material')
    or p_scope_id is null or p_type_id is null then
    raise exception 'Invalid safety inspection configuration scope'
      using errcode = '22023';
  end if;

  if p_scope_kind = 'group' then
    if not exists (select 1 from public.material_groups where id = p_scope_id)
      or not public.has_permission('material_catalog:material_group:manage') then
      raise exception 'Permission denied to manage safety inspection type'
        using errcode = '42501';
    end if;
    v_group_id := p_scope_id;
  elsif p_scope_kind = 'model' then
    select model.group_id into v_group_id
    from public.material_models model where model.id = p_scope_id;
    if not found
      or not public.has_permission('material_catalog:material_model:manage') then
      raise exception 'Permission denied to manage safety inspection type'
        using errcode = '42501';
    end if;
    v_model_id := p_scope_id;
  else
    select material.model_id, model.group_id
      into v_model_id, v_group_id
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.id = p_scope_id
      and (
        public.has_scoped_permission('materials:material:manage', material.owner_party_id)
        or (material.borrower_party_id is not null and
          public.has_scoped_permission('materials:material:manage', material.borrower_party_id))
      );
    if not found then
      raise exception 'Permission denied to manage safety inspection type'
        using errcode = '42501';
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_type_id::text, 1)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_scope_kind || ':' || p_scope_id::text, 0)
  );

  if p_scope_kind = 'group' then
    with recursive group_chain(id) as (
      select p_scope_id
      union all
      select parent.parent_id
      from public.material_groups parent
      join group_chain child on parent.id = child.id
      where parent.parent_id is not null
    )
    select exists (
      select 1 from public.material_safety_inspection_type_configs config
      where config.type_id = p_type_id and config.scope_kind = 'group'
        and config.scope_id in (select id from group_chain)
    ) into v_scope_has_type;
  elsif p_scope_kind = 'model' then
    with recursive group_chain(id) as (
      select v_group_id where v_group_id is not null
      union all
      select parent.parent_id
      from public.material_groups parent
      join group_chain child on parent.id = child.id
      where parent.parent_id is not null
    )
    select exists (
      select 1 from public.material_safety_inspection_type_configs config
      where config.type_id = p_type_id and (
        (config.scope_kind = 'model' and config.scope_id = p_scope_id)
        or (config.scope_kind = 'group'
          and config.scope_id in (select id from group_chain))
      )
    ) into v_scope_has_type;
  else
    with recursive group_chain(id) as (
      select v_group_id where v_group_id is not null
      union all
      select parent.parent_id
      from public.material_groups parent
      join group_chain child on parent.id = child.id
      where parent.parent_id is not null
    )
    select exists (
      select 1 from public.material_safety_inspection_type_configs config
      where config.type_id = p_type_id and (
        (config.scope_kind = 'material' and config.scope_id = p_scope_id)
        or (config.scope_kind = 'model' and config.scope_id = v_model_id)
        or (config.scope_kind = 'group'
          and config.scope_id in (select id from group_chain))
      )
    ) into v_scope_has_type;
  end if;

  if not v_scope_has_type then
    raise exception 'Inspection type is not configured in this scope'
      using errcode = '22023';
  end if;

  insert into public.material_safety_inspection_type_configs (
    scope_kind, scope_id, type_id, catalog_type_id, name_override,
    checklist, checklist_mode, interval_value, interval_unit, enabled,
    starts_on, is_removed, is_overridden, updated_at
  ) values (
    p_scope_kind, p_scope_id, p_type_id, null, null, null, 'replace',
    null, null, null, null, true, false, timezone('utc', now())
  ) on conflict (scope_kind, scope_id, type_id) do update
    set catalog_type_id = null, name_override = null, checklist = null,
        checklist_mode = 'replace', interval_value = null, interval_unit = null,
        enabled = null, starts_on = null, is_removed = true,
        is_overridden = false, updated_at = timezone('utc', now());
end;
$$;
revoke all on function private.remove_material_safety_inspection_type_config(text, uuid, uuid)
  from public, anon, authenticated;

create or replace function public.save_material_safety_inspection_type_config_with_catalog(
  p_scope_kind text,
  p_scope_id uuid,
  p_type_id uuid,
  p_catalog_type_id uuid,
  p_type_name text,
  p_checklist jsonb,
  p_checklist_mode text,
  p_interval_value integer,
  p_interval_unit text,
  p_enabled boolean,
  p_starts_on date,
  p_recalculate boolean default false,
  p_expected_preview_token text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_new_type boolean;
  v_catalog_archived_at timestamptz;
  v_type_archived_at timestamptz;
  v_scope_has_type boolean := false;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_checklist_mode = 'remove' then
    perform private.remove_material_safety_inspection_type_config(
      p_scope_kind, p_scope_id, p_type_id
    );
    return p_type_id;
  end if;
  if p_type_id is null or p_catalog_type_id is null then
    raise exception 'Inspection category is required' using errcode = '22023';
  end if;

  select category.archived_at into v_catalog_archived_at
  from public.material_safety_inspection_types category
  where category.id = p_catalog_type_id
    and category.catalog_type_id is null;
  if not found then
    raise exception 'Inspection category is not available in the catalog'
      using errcode = '22023';
  end if;

  select not exists (
    select 1 from public.material_safety_inspection_types type_row
    where type_row.id = p_type_id
  ) into v_is_new_type;

  if v_is_new_type then
    if p_type_id = p_catalog_type_id then
      raise exception 'A configured inspection needs its own identity'
        using errcode = '22023';
    end if;
    if v_catalog_archived_at is not null then
      raise exception 'Archived inspection categories cannot be added'
        using errcode = '22023';
    end if;
    if p_enabled is null or p_interval_value is null
      or p_interval_unit is null
      or coalesce(jsonb_array_length(p_checklist), 0) = 0 then
      raise exception 'A new inspection needs a checklist and interval'
        using errcode = '22023';
    end if;
    insert into public.material_safety_inspection_types (
      id, name, catalog_type_id
    ) values (
      p_type_id, 'Kiểm định mới', p_catalog_type_id
    );
  else
    select type_row.archived_at into v_type_archived_at
    from public.material_safety_inspection_types type_row
    where type_row.id = p_type_id;
    if v_type_archived_at is not null then
      raise exception 'Archived inspection types cannot be configured'
        using errcode = '22023';
    end if;

    if p_scope_kind = 'group' then
      with recursive group_chain(id) as (
        select p_scope_id
        union all
        select group_row.parent_id
        from public.material_groups group_row
        join group_chain on group_row.id = group_chain.id
        where group_row.parent_id is not null
      )
      select exists (
        select 1 from public.material_safety_inspection_type_configs config
        where config.type_id = p_type_id
          and config.scope_kind = 'group'
          and config.scope_id in (select id from group_chain)
      ) into v_scope_has_type;
    elsif p_scope_kind = 'model' then
      with recursive group_chain(id) as (
        select model.group_id
        from public.material_models model
        where model.id = p_scope_id
        union all
        select group_row.parent_id
        from public.material_groups group_row
        join group_chain on group_row.id = group_chain.id
        where group_row.parent_id is not null
      )
      select exists (
        select 1 from public.material_safety_inspection_type_configs config
        where config.type_id = p_type_id and (
          (config.scope_kind = 'model' and config.scope_id = p_scope_id)
          or (config.scope_kind = 'group'
            and config.scope_id in (select id from group_chain))
        )
      ) into v_scope_has_type;
    elsif p_scope_kind = 'material' then
      with recursive material_scope as (
        select material.model_id, model.group_id
        from public.materials material
        join public.material_models model on model.id = material.model_id
        where material.id = p_scope_id
      ), group_chain(id) as (
        select material_scope.group_id from material_scope
        union all
        select group_row.parent_id
        from public.material_groups group_row
        join group_chain on group_row.id = group_chain.id
        where group_row.parent_id is not null
      )
      select exists (
        select 1
        from public.material_safety_inspection_type_configs config,
          material_scope
        where config.type_id = p_type_id and (
          (config.scope_kind = 'material' and config.scope_id = p_scope_id)
          or (config.scope_kind = 'model'
            and config.scope_id = material_scope.model_id)
          or (config.scope_kind = 'group'
            and config.scope_id in (select id from group_chain))
        )
      ) into v_scope_has_type;
    end if;

    if not v_scope_has_type then
      raise exception 'Inspection type is not inherited in this scope'
        using errcode = '22023';
    end if;
  end if;

  if p_recalculate and v_is_new_type then
    raise exception 'A new inspection type cannot recalculate schedules'
      using errcode = '22023';
  end if;

  perform public.save_material_safety_inspection_type_config(
    p_scope_kind,
    p_scope_id,
    p_type_id,
    null,
    p_checklist,
    p_checklist_mode,
    p_interval_value,
    p_interval_unit,
    p_enabled,
    p_starts_on,
    p_recalculate,
    p_expected_preview_token
  );

  update public.material_safety_inspection_type_configs
  set catalog_type_id = p_catalog_type_id,
      name_override = nullif(pg_catalog.btrim(p_type_name), '')
  where scope_kind = p_scope_kind
    and scope_id = p_scope_id
    and type_id = p_type_id;

  return p_type_id;
end;
$$;

revoke all on function public.save_material_safety_inspection_type_config_with_catalog(
  text, uuid, uuid, uuid, text, jsonb, text, integer, text, boolean, date,
  boolean, text
) from public, anon;
grant execute on function public.save_material_safety_inspection_type_config_with_catalog(
  text, uuid, uuid, uuid, text, jsonb, text, integer, text, boolean, date,
  boolean, text
) to authenticated;

create or replace function private.effective_material_safety_inspection_types(
  p_material_id uuid
)
returns table (
  type_id uuid,
  name text,
  checklist jsonb,
  interval_value integer,
  interval_unit text,
  enabled boolean,
  starts_on date,
  source_kind text,
  source_id uuid
)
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
  ), group_chain(id, priority) as (
    select target.group_id, 0 from target where target.group_id is not null
    union all
    select parent.id, group_chain.priority - 1
    from group_chain
    join public.material_groups child on child.id = group_chain.id
    join public.material_groups parent on parent.id = child.parent_id
  ), scoped as (
    select config.*, group_chain.priority
    from group_chain
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'group' and config.scope_id = group_chain.id
    union all
    select config.*, 2 as priority
    from target
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'model' and config.scope_id = target.model_id
    union all
    select config.*, 3 as priority
    from target
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'material' and config.scope_id = target.material_id
  ), type_ids as (
    select distinct scoped.type_id from scoped
  )
  select type_ids.type_id,
    coalesce((select config.name_override from scoped config
      where config.type_id = type_ids.type_id and config.name_override is not null
      order by config.priority desc limit 1), type_row.name),
    (select case
        when config.checklist_mode = 'append' and config.scope_kind = 'model' then
          coalesce((select parent_config.checklist from scoped parent_config
            where parent_config.type_id = config.type_id
              and parent_config.scope_kind = 'group'
              and parent_config.checklist is not null
            order by parent_config.priority desc limit 1), '[]'::jsonb)
          || config.checklist
        else config.checklist
      end from scoped config
      where config.type_id = type_ids.type_id and config.checklist is not null
      order by config.priority desc limit 1),
    (select config.interval_value from scoped config
      where config.type_id = type_ids.type_id and config.interval_value is not null
      order by config.priority desc limit 1),
    (select config.interval_unit from scoped config
      where config.type_id = type_ids.type_id and config.interval_unit is not null
      order by config.priority desc limit 1),
    coalesce((select config.enabled from scoped config
      where config.type_id = type_ids.type_id and config.enabled is not null
      order by config.priority desc limit 1), false),
    (select config.starts_on from scoped config
      where config.type_id = type_ids.type_id
        and config.scope_kind = 'material' and config.starts_on is not null
      order by config.priority desc limit 1),
    (select config.scope_kind from scoped config
      where config.type_id = type_ids.type_id and config.is_overridden
      order by config.priority desc limit 1),
    (select config.scope_id from scoped config
      where config.type_id = type_ids.type_id and config.is_overridden
      order by config.priority desc limit 1)
  from type_ids
  join public.material_safety_inspection_types type_row
    on type_row.id = type_ids.type_id
  where type_row.archived_at is null
    and not private.is_safety_inspection_type_removed_for_scope(
      'material', p_material_id, type_ids.type_id
    )
$$;

create or replace function public.list_material_safety_inspection_type_configs_for_scope(
  p_scope_kind text,
  p_scope_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_group_id uuid;
  v_model_id uuid;
begin
  if (select auth.uid()) is null or p_scope_id is null
    or p_scope_kind not in ('group', 'model', 'material') then
    raise exception 'Invalid safety inspection configuration scope'
      using errcode = '22023';
  end if;
  if p_scope_kind = 'group' then
    if not exists (select 1 from public.material_groups where id = p_scope_id)
      or not (public.has_permission('material_catalog:material_group:view')
        or public.has_permission('material_catalog:material_group:manage')) then
      raise exception 'Permission denied to view safety inspection configuration'
        using errcode = '42501';
    end if;
    v_group_id := p_scope_id;
  elsif p_scope_kind = 'model' then
    select model.group_id into v_group_id
    from public.material_models model where model.id = p_scope_id;
    if not found or not (
      public.has_permission('material_catalog:material_model:view')
      or public.has_permission('material_catalog:material_model:manage')
      or public.has_permission('materials:receipt:view')
      or public.has_permission('materials:receipt:manage')
    ) then
      raise exception 'Permission denied to view safety inspection configuration'
        using errcode = '42501';
    end if;
    v_model_id := p_scope_id;
  else
    select material.model_id, model.group_id into v_model_id, v_group_id
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.id = p_scope_id;
    if not found or not public.can_view_material_current(p_scope_id) then
      raise exception 'Permission denied to view safety inspection configuration'
        using errcode = '42501';
    end if;
  end if;

  with recursive group_chain(id, distance) as (
    select v_group_id, 0 where v_group_id is not null
    union all
    select parent.id, child_chain.distance + 1
    from public.material_groups child
    join group_chain child_chain on child.id = child_chain.id
    join public.material_groups parent on parent.id = child.parent_id
  ), scoped as (
    select config.*, (100 - group_chain.distance) as priority
    from group_chain
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'group' and config.scope_id = group_chain.id
    union all
    select config.*, 200 as priority
    from public.material_safety_inspection_type_configs config
    where p_scope_kind in ('model', 'material')
      and config.scope_kind = 'model' and config.scope_id = v_model_id
    union all
    select config.*, 300 as priority
    from public.material_safety_inspection_type_configs config
    where p_scope_kind = 'material'
      and config.scope_kind = 'material' and config.scope_id = p_scope_id
  ), type_ids as (
    select distinct scoped.type_id from scoped
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'typeId', type_ids.type_id,
    'catalogTypeId', coalesce(
      (select config.catalog_type_id from scoped config
        where config.type_id = type_ids.type_id
          and config.catalog_type_id is not null
        order by config.priority desc limit 1),
      type_row.catalog_type_id,
      type_row.id
    ),
    'typeName', coalesce((select config.name_override from scoped config
      where config.type_id = type_ids.type_id and config.name_override is not null
      order by config.priority desc limit 1), type_row.name),
    'checklist', (select case
        when config.checklist_mode = 'append' and config.scope_kind = 'model' then
          coalesce((select parent_config.checklist from scoped parent_config
            where parent_config.type_id = config.type_id
              and parent_config.scope_kind = 'group'
              and parent_config.checklist is not null
            order by parent_config.priority desc limit 1), '[]'::jsonb)
          || config.checklist
        else config.checklist end
      from scoped config
      where config.type_id = type_ids.type_id and config.checklist is not null
      order by config.priority desc limit 1),
    'intervalValue', (select config.interval_value from scoped config
      where config.type_id = type_ids.type_id and config.interval_value is not null
      order by config.priority desc limit 1),
    'intervalUnit', (select config.interval_unit from scoped config
      where config.type_id = type_ids.type_id and config.interval_unit is not null
      order by config.priority desc limit 1),
    'enabled', coalesce((select config.enabled from scoped config
      where config.type_id = type_ids.type_id and config.enabled is not null
      order by config.priority desc limit 1), false),
    'startsOn', (select config.starts_on from scoped config
      where config.type_id = type_ids.type_id and config.starts_on is not null
      order by config.priority desc limit 1),
    'sourceKind', (select config.scope_kind from scoped config
      where config.type_id = type_ids.type_id and config.is_overridden
      order by config.priority desc limit 1),
    'sourceId', (select config.scope_id from scoped config
      where config.type_id = type_ids.type_id and config.is_overridden
      order by config.priority desc limit 1),
    'hasParent', exists (select 1 from scoped parent_config
      where parent_config.type_id = type_ids.type_id
        and (parent_config.scope_kind <> p_scope_kind
          or parent_config.scope_id <> p_scope_id)),
    'directConfig', (select jsonb_build_object(
      'catalogTypeId', direct.catalog_type_id,
      'nameOverride', direct.name_override,
      'checklist', direct.checklist,
      'checklistMode', direct.checklist_mode,
      'intervalValue', direct.interval_value,
      'intervalUnit', direct.interval_unit,
      'enabled', direct.enabled,
      'startsOn', direct.starts_on,
      'isOverridden', direct.is_overridden
    ) from public.material_safety_inspection_type_configs direct
      where direct.scope_kind = p_scope_kind
        and direct.scope_id = p_scope_id and direct.type_id = type_ids.type_id)
  ) order by type_row.name, type_ids.type_id), '[]'::jsonb)
  into v_result
  from type_ids
  join public.material_safety_inspection_types type_row on type_row.id = type_ids.type_id
  where type_row.archived_at is null
    and not private.is_safety_inspection_type_removed_for_scope(
      p_scope_kind, p_scope_id, type_ids.type_id
    );
  return v_result;
end;
$$;
revoke all on function public.list_material_safety_inspection_type_configs_for_scope(text, uuid)
  from public, anon;
grant execute on function public.list_material_safety_inspection_type_configs_for_scope(text, uuid)
  to authenticated;

-- Keep the material-model filter aligned with its effective inspection types.
create or replace function private.material_model_has_active_inspection(p_model_id uuid, p_group_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  with recursive group_chain(id, priority) as (
    select p_group_id, 0 where p_group_id is not null
    union all
    select parent.id, group_chain.priority - 1
    from group_chain
    join public.material_groups child on child.id = group_chain.id
    join public.material_groups parent on parent.id = child.parent_id
  ), scoped as (
    select config.type_id, config.enabled, config.interval_value, config.interval_unit, 1 as priority
    from public.material_safety_inspection_type_configs config
    where config.scope_kind = 'model' and config.scope_id = p_model_id
    union all
    select config.type_id, config.enabled, config.interval_value, config.interval_unit, group_chain.priority
    from group_chain
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'group' and config.scope_id = group_chain.id
  )
  select exists (
    select 1
    from scoped
    join public.material_safety_inspection_types type on type.id = scoped.type_id
    where type.archived_at is null
      and not private.is_safety_inspection_type_removed_for_scope(
        'model', p_model_id, scoped.type_id
      )
    group by scoped.type_id
    having (array_agg(scoped.enabled order by scoped.priority desc)
        filter (where scoped.enabled is not null))[1] is true
      and bool_or(scoped.interval_value is not null and scoped.interval_unit is not null)
  );
$$;
revoke all on function private.material_model_has_active_inspection(uuid, uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
