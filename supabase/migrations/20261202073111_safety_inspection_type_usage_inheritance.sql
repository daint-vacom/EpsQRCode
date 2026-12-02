-- Inherited model/material configurations now store only their enabled state.
-- Their name, checklist, and interval continue to resolve from the owning scope.

drop trigger if exists sync_material_safety_inspection_type_config_override_flag
  on public.material_safety_inspection_type_configs;
drop function if exists private.sync_material_safety_inspection_type_config_override_flag();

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
    starts_on, is_removed, updated_at
  ) values (
    p_scope_kind, p_scope_id, p_type_id, null, null, null, 'replace',
    null, null, null, null, true, timezone('utc', now())
  ) on conflict (scope_kind, scope_id, type_id) do update
    set catalog_type_id = null, name_override = null, checklist = null,
        checklist_mode = 'replace', interval_value = null, interval_unit = null,
        enabled = null, starts_on = null, is_removed = true,
        updated_at = timezone('utc', now());
end;
$$;

create or replace function public.save_material_safety_inspection_type_config(
  p_scope_kind text,
  p_scope_id uuid,
  p_type_id uuid,
  p_name text,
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
  v_user_id uuid := (select auth.uid());
  v_is_new_type boolean;
  v_previous_starts_on date;
  v_has_parent boolean;
  v_material_id uuid;
  v_material public.materials%rowtype;
  v_effective record;
  v_anchor_date date;
  v_preview jsonb;
  v_preview_item jsonb;
  v_scope_owns_type boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_scope_kind not in ('group', 'model', 'material')
    or p_scope_id is null or p_type_id is null
    or p_checklist_mode not in ('replace', 'append')
    or (p_checklist is not null
      and not private.safety_inspection_checklist_is_valid(p_checklist))
    or ((p_interval_value is null) <> (p_interval_unit is null))
    or (p_interval_value is not null and p_interval_value < 1)
    or (p_interval_unit is not null and p_interval_unit not in ('day', 'month', 'quarter')) then
    raise exception 'Invalid safety inspection type configuration'
      using errcode = '22023';
  end if;

  if p_scope_kind = 'group' then
    if not exists (select 1 from public.material_groups where id = p_scope_id)
      or not public.has_permission('material_catalog:material_group:manage') then
      raise exception 'Permission denied to manage safety inspection type'
        using errcode = '42501';
    end if;
  elsif p_scope_kind = 'model' then
    if not exists (select 1 from public.material_models where id = p_scope_id)
      or not public.has_permission('material_catalog:material_model:manage') then
      raise exception 'Permission denied to manage safety inspection type'
        using errcode = '42501';
    end if;
  else
    if not exists (
      select 1 from public.materials material
      where material.id = p_scope_id
        and (
          public.has_scoped_permission('materials:material:manage', material.owner_party_id)
          or (material.borrower_party_id is not null and
              public.has_scoped_permission('materials:material:manage', material.borrower_party_id))
        )
    ) then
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
  select not exists (
    select 1 from public.material_safety_inspection_types type_row
    where type_row.id = p_type_id
  ) into v_is_new_type;
  select config.starts_on into v_previous_starts_on
  from public.material_safety_inspection_type_configs config
  where config.scope_kind = p_scope_kind and config.scope_id = p_scope_id
    and config.type_id = p_type_id;
  if p_scope_kind = 'group' then
    with recursive parents(id) as (
      select parent_id from public.material_groups where id = p_scope_id
      union all
      select group_row.parent_id from public.material_groups group_row
      join parents on group_row.id = parents.id where group_row.parent_id is not null
    )
    select exists (
      select 1 from public.material_safety_inspection_type_configs config
      where config.type_id = p_type_id and config.scope_kind = 'group'
        and config.scope_id in (select id from parents)
    ) into v_has_parent;
  elsif p_scope_kind = 'model' then
    with recursive parents(id) as (
      select model.group_id from public.material_models model where model.id = p_scope_id
      union all
      select group_row.parent_id from public.material_groups group_row
      join parents on group_row.id = parents.id where group_row.parent_id is not null
    )
    select exists (
      select 1 from public.material_safety_inspection_type_configs config
      where config.type_id = p_type_id and config.scope_kind = 'group'
        and config.scope_id in (select id from parents)
    ) into v_has_parent;
  else
    with recursive target as (
      select material.model_id, model.group_id
      from public.materials material
      join public.material_models model on model.id = material.model_id
      where material.id = p_scope_id
    ), recursive_parents(id) as (
      select target.group_id from target
      union all
      select group_row.parent_id from public.material_groups group_row
      join recursive_parents parent on group_row.id = parent.id
      where group_row.parent_id is not null
    )
    select exists (
      select 1 from public.material_safety_inspection_type_configs config, target
      where config.type_id = p_type_id and (
        (config.scope_kind = 'model' and config.scope_id = target.model_id)
        or (config.scope_kind = 'group' and config.scope_id in (select id from recursive_parents))
      )
    ) into v_has_parent;
  end if;
  if v_is_new_type then
    raise exception 'Inspection type must be created in the inspection type catalog'
      using errcode = '22023';
  end if;
  if not v_has_parent and not exists (
    select 1 from public.material_safety_inspection_type_configs config
    where config.type_id = p_type_id and config.scope_kind = p_scope_kind
      and config.scope_id = p_scope_id
  ) and not exists (
    select 1 from public.material_safety_inspection_types type_row
    where type_row.id = p_type_id and type_row.archived_at is null
  ) then
    raise exception 'Inspection type is not available in this scope'
      using errcode = '22023';
  end if;


  select exists (
    select 1 from public.material_safety_inspection_type_configs config
    where config.scope_kind = p_scope_kind and config.scope_id = p_scope_id
      and config.type_id = p_type_id
      and (config.name_override is not null or config.checklist is not null
        or config.interval_value is not null or config.interval_unit is not null)
  ) into v_scope_owns_type;

  if v_has_parent and not v_scope_owns_type and (
    p_checklist is not null or p_interval_value is not null or p_interval_unit is not null
  ) then
    raise exception 'Inherited inspection content cannot be overridden'
      using errcode = '22023';
  end if;
  if p_recalculate then
    if p_enabled is false or v_is_new_type then
      raise exception 'Recalculation requires an existing enabled inspection type'
        using errcode = '22023';
    end if;
    if nullif(p_expected_preview_token, '') is null then
      raise exception 'Schedule preview is required before recalculation'
        using errcode = '22023';
    end if;
    v_preview := private.preview_material_safety_inspection_due_dates(
      p_scope_kind, p_scope_id, p_type_id, p_interval_value, p_interval_unit
    );
    if v_preview ->> 'token' is distinct from p_expected_preview_token then
      raise exception 'Inspection scope or dates changed after preview; review the preview again'
        using errcode = '40001';
    end if;
  end if;


  insert into public.material_safety_inspection_type_configs (
    scope_kind, scope_id, type_id, name_override, checklist, checklist_mode,
    interval_value, interval_unit, enabled, starts_on, updated_at
  ) values (
    p_scope_kind, p_scope_id, p_type_id,
    null,
    p_checklist, p_checklist_mode, p_interval_value, p_interval_unit,
    p_enabled, p_starts_on, timezone('utc', now())
  ) on conflict (scope_kind, scope_id, type_id) do update
    set name_override = excluded.name_override,
        checklist = excluded.checklist,
        checklist_mode = excluded.checklist_mode,
        interval_value = excluded.interval_value,
        interval_unit = excluded.interval_unit,
        enabled = excluded.enabled,
        starts_on = excluded.starts_on,
        updated_at = excluded.updated_at;

  for v_material_id in
    with recursive descendants(group_id) as (
      select p_scope_id where p_scope_kind = 'group'
      union all
      select child.id
      from public.material_groups child
      join descendants parent on child.parent_id = parent.group_id
    )
    select material.id
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.is_active
      and case p_scope_kind
        when 'group' then model.group_id in (select group_id from descendants)
        when 'model' then model.id = p_scope_id
        else material.id = p_scope_id
      end
  loop
    select * into v_effective
    from private.effective_material_safety_inspection_types(v_material_id) config
    where config.type_id = p_type_id and config.enabled
      and config.interval_value is not null and config.interval_unit is not null;
    if found then
      select * into v_material from public.materials where id = v_material_id;
      v_anchor_date := coalesce(
        v_effective.starts_on,
        v_material.placed_into_service_date,
        (v_material.created_at at time zone 'Asia/Ho_Chi_Minh')::date
      );
      insert into public.material_safety_inspection_schedules (
        material_id, type_id, anchor_date, due_date
      ) values (v_material_id, p_type_id, v_anchor_date, v_anchor_date)
      on conflict (material_id, type_id) do nothing;
    end if;
  end loop;
  if p_recalculate then
    for v_preview_item in
      select item.value from jsonb_array_elements(v_preview -> 'items') item(value)
    loop
      update public.material_safety_inspection_schedules
      set anchor_date = (v_preview_item ->> 'anchorDate')::date,
          due_date = (v_preview_item ->> 'newDueDate')::date,
          updated_at = timezone('utc', now())
      where material_id = (v_preview_item ->> 'materialId')::uuid
        and type_id = p_type_id;
    end loop;
  elsif p_scope_kind = 'material' and p_starts_on is not null
    and p_starts_on is distinct from v_previous_starts_on
    and not exists (
      select 1 from public.material_safety_inspections inspection
      where inspection.material_id = p_scope_id
        and inspection.inspection_type_id = p_type_id and inspection.status = 'completed'
    ) then
    update public.material_safety_inspection_schedules schedule
    set anchor_date = p_starts_on, due_date = p_starts_on, updated_at = timezone('utc', now())
    where schedule.material_id = p_scope_id and schedule.type_id = p_type_id;
  end if;
  return p_type_id;
end;
$$;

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
  v_scope_owns_type boolean;
  v_type_catalog_type_id uuid;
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
  select exists (
    select 1 from public.material_safety_inspection_type_configs config
    where config.scope_kind = p_scope_kind and config.scope_id = p_scope_id
      and config.type_id = p_type_id
      and (config.name_override is not null or config.checklist is not null
        or config.interval_value is not null or config.interval_unit is not null)
  ) into v_scope_owns_type;
  select type_row.catalog_type_id into v_type_catalog_type_id
  from public.material_safety_inspection_types type_row
  where type_row.id = p_type_id;

  if not v_is_new_type and not v_scope_owns_type and (
    nullif(pg_catalog.btrim(p_type_name), '') is not null
    or (v_type_catalog_type_id is not null
      and p_catalog_type_id is distinct from v_type_catalog_type_id)
  ) then
    raise exception 'Inherited inspection type metadata cannot be changed'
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
      where config.type_id = type_ids.type_id and (config.name_override is not null or config.checklist is not null or config.interval_value is not null or config.interval_unit is not null)
      order by config.priority desc limit 1),
    (select config.scope_id from scoped config
      where config.type_id = type_ids.type_id and (config.name_override is not null or config.checklist is not null or config.interval_value is not null or config.interval_unit is not null)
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
      where config.type_id = type_ids.type_id
        and (config.name_override is not null or config.checklist is not null
          or config.interval_value is not null or config.interval_unit is not null)
      order by config.priority desc limit 1),
    'sourceId', (select config.scope_id from scoped config
      where config.type_id = type_ids.type_id
        and (config.name_override is not null or config.checklist is not null
          or config.interval_value is not null or config.interval_unit is not null)
      order by config.priority desc limit 1),
    'hasParent', exists (select 1 from scoped parent_config
      where parent_config.type_id = type_ids.type_id
        and (parent_config.scope_kind <> p_scope_kind
          or parent_config.scope_id <> p_scope_id)),
    'directConfig', (select jsonb_build_object(
      'catalogTypeId', direct.catalog_type_id,
      'nameOverride', direct.name_override,
      'checklist', direct.checklist,
      'intervalValue', direct.interval_value,
      'intervalUnit', direct.interval_unit,
      'enabled', direct.enabled,
      'startsOn', direct.starts_on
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

create or replace function private.sync_inherited_material_safety_inspection_schedules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_material record;
  v_config record;
  v_anchor_date date;
  v_latest_completed_date date;
  v_due_date date;
begin
  if new.is_removed
    or (new.scope_kind = 'material' and (
      new.name_override is not null or new.checklist is not null
      or new.interval_value is not null or new.interval_unit is not null
    )) then
    return new;
  end if;

  for v_material in
    with recursive descendants(group_id) as (
      select new.scope_id where new.scope_kind = 'group'
      union all
      select child.id
      from public.material_groups child
      join descendants parent on child.parent_id = parent.group_id
    )
    select material.id, material.model_id, material.placed_into_service_date,
      material.created_at
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.is_active
      and case new.scope_kind
        when 'group' then model.group_id in (
          select group_id from descendants
        )
        when 'model' then model.id = new.scope_id
        else material.id = new.scope_id
      end
      and not exists (
        select 1
        from public.material_safety_inspection_type_configs override_config
        where override_config.type_id = new.type_id
          and (override_config.name_override is not null or override_config.checklist is not null or override_config.interval_value is not null or override_config.interval_unit is not null)
          and not override_config.is_removed
          and (
            (new.scope_kind = 'group' and (
              (override_config.scope_kind = 'group'
                and override_config.scope_id in (
                  select group_id from descendants
                )
                and override_config.scope_id <> new.scope_id)
              or (override_config.scope_kind = 'model'
                and override_config.scope_id = material.model_id)
              or (override_config.scope_kind = 'material'
                and override_config.scope_id = material.id)
            ))
            or (new.scope_kind = 'model'
              and override_config.scope_kind = 'material'
              and override_config.scope_id = material.id)
          )
      )
  loop
    select * into v_config
    from private.effective_material_safety_inspection_types(v_material.id) config
    where config.type_id = new.type_id
      and config.enabled
      and config.interval_value is not null
      and config.interval_unit is not null;
    if not found then
      continue;
    end if;

    select schedule.anchor_date into v_anchor_date
    from public.material_safety_inspection_schedules schedule
    where schedule.material_id = v_material.id
      and schedule.type_id = new.type_id;
    if not found then
      continue;
    end if;

    select (inspection.inspected_at at time zone 'Asia/Ho_Chi_Minh')::date
    into v_latest_completed_date
    from public.material_safety_inspections inspection
    where inspection.material_id = v_material.id
      and inspection.inspection_type_id = new.type_id
      and inspection.status = 'completed'
    order by inspection.inspected_at desc, inspection.id desc
    limit 1;

    v_anchor_date := coalesce(
      v_latest_completed_date,
      v_anchor_date,
      v_config.starts_on,
      v_material.placed_into_service_date,
      (v_material.created_at at time zone 'Asia/Ho_Chi_Minh')::date
    );
    v_due_date := private.add_safety_inspection_interval(
      v_anchor_date,
      v_config.interval_value,
      v_config.interval_unit
    );

    update public.material_safety_inspection_schedules schedule
    set anchor_date = v_anchor_date,
        due_date = v_due_date,
        updated_at = timezone('utc', now())
    where schedule.material_id = v_material.id
      and schedule.type_id = new.type_id;
  end loop;

  return new;
end;
$$;

drop trigger if exists material_safety_inspection_type_config_sync_schedules
  on public.material_safety_inspection_type_configs;
create trigger material_safety_inspection_type_config_sync_schedules
after insert or update of interval_value, interval_unit, enabled, starts_on,
  name_override, checklist, is_removed
on public.material_safety_inspection_type_configs
for each row
execute function private.sync_inherited_material_safety_inspection_schedules();

alter table public.material_safety_inspection_type_configs
  drop column is_overridden;

notify pgrst, 'reload schema';
