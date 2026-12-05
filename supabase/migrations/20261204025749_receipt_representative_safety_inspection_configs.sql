create or replace function private.validate_material_receipt_representative_inspection_configs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_configs jsonb;
  v_config jsonb;
  v_type_id uuid;
  v_catalog_type_id uuid;
  v_type_name text;
  v_checklist jsonb;
  v_interval_value integer;
  v_interval_unit text;
  v_enabled boolean;
  v_is_new boolean;
  v_removed boolean;
  v_is_complete boolean;
  v_is_enabled_override boolean;
begin
  v_configs := coalesce(new.material_values -> 'inspectionConfigs', '[]'::jsonb);
  if jsonb_typeof(v_configs) is distinct from 'array' then
    raise exception 'Representative inspection configurations must be an array'
      using errcode = '22023';
  end if;

  for v_config in select value from jsonb_array_elements(v_configs) loop
    if jsonb_typeof(v_config) is distinct from 'object'
      or nullif(v_config ->> 'typeId', '') is null then
      raise exception 'Representative inspection configuration is invalid'
        using errcode = '22023';
    end if;

    v_type_id := (v_config ->> 'typeId')::uuid;
    v_removed := coalesce((v_config ->> 'removed')::boolean, false);
    if v_removed then continue; end if;

    v_catalog_type_id := nullif(v_config ->> 'catalogTypeId', '')::uuid;
    v_type_name := coalesce(v_config ->> 'typeName', '');
    v_checklist := case
      when jsonb_typeof(v_config -> 'checklist') = 'null' then null
      else v_config -> 'checklist'
    end;
    v_interval_value := nullif(v_config ->> 'intervalValue', '')::integer;
    v_interval_unit := nullif(v_config ->> 'intervalUnit', '');
    v_enabled := nullif(v_config ->> 'enabled', '')::boolean;
    v_is_new := coalesce((v_config ->> 'isNew')::boolean, false);

    if v_catalog_type_id is null
      or ((v_interval_value is null) <> (v_interval_unit is null))
      or (v_interval_value is not null and v_interval_value < 1)
      or (v_interval_unit is not null
        and v_interval_unit not in ('day', 'month', 'quarter'))
      or (v_checklist is not null and (
        jsonb_typeof(v_checklist) is distinct from 'array'
        or not private.safety_inspection_checklist_is_valid(v_checklist)
      )) then
      raise exception 'Representative inspection configuration is invalid'
        using errcode = '22023';
    end if;
    if nullif(v_config ->> 'startsOn', '') is not null then
      perform (v_config ->> 'startsOn')::date;
    end if;

    v_is_complete := v_enabled is not null
      and length(btrim(v_type_name)) > 0
      and jsonb_typeof(v_checklist) = 'array'
      and jsonb_array_length(v_checklist) > 0
      and private.safety_inspection_checklist_is_valid(v_checklist)
      and v_interval_value is not null
      and v_interval_unit is not null;
    v_is_enabled_override := v_enabled is not null
      and length(btrim(v_type_name)) = 0
      and v_checklist is null
      and v_interval_value is null
      and v_interval_unit is null;

    if (v_is_new and not v_is_complete)
      or (not v_is_complete and not v_is_enabled_override) then
      raise exception 'Representative inspection configuration is incomplete'
        using errcode = '22023';
    end if;
  end loop;

  new.material_values := jsonb_set(
    new.material_values,
    '{inspectionConfigs}',
    v_configs,
    true
  );
  return new;
end;
$$;
revoke all on function private.validate_material_receipt_representative_inspection_configs()
  from public, anon, authenticated;
drop trigger if exists material_receipt_representative_inspection_configs_guard
  on public.material_receipt_representatives;
create trigger material_receipt_representative_inspection_configs_guard
before insert or update of material_values
on public.material_receipt_representatives
for each row
execute function private.validate_material_receipt_representative_inspection_configs();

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
    if not found or not (
      public.can_view_material_current(p_scope_id)
      or exists (
        select 1
        from public.material_receipt_items item
        join public.material_receipts receipt on receipt.id = item.receipt_id
        where item.material_id = p_scope_id
          and item.status = 'active'
          and (
            public.can_view_receipt(receipt.id)
            or public.has_scoped_permission(
              'materials:receipt:manage', receipt.warehouse_id
            )
          )
      )
    ) then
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
revoke all on function public.list_material_safety_inspection_type_configs_for_scope(text, uuid)
  from public, anon;
grant execute on function public.list_material_safety_inspection_type_configs_for_scope(text, uuid)
  to authenticated;

create or replace function private.apply_material_receipt_representative_inspection_configs(
  p_representative_id uuid,
  p_material_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_representative public.material_receipt_representatives%rowtype;
  v_material_model_id uuid;
  v_config jsonb;
  v_type_id uuid;
  v_catalog_type_id uuid;
  v_type_catalog_type_id uuid;
  v_type_archived_at timestamptz;
  v_catalog_archived_at timestamptz;
  v_type_name text;
  v_checklist jsonb;
  v_interval_value integer;
  v_interval_unit text;
  v_enabled boolean;
  v_starts_on date;
  v_is_new boolean;
  v_removed boolean;
  v_type_exists boolean;
  v_scope_owns_type boolean;
begin
  select representative.* into v_representative
  from public.material_receipt_representatives representative
  where representative.id = p_representative_id;
  if not found then return; end if;

  select material.model_id into v_material_model_id
  from public.materials material
  where material.id = p_material_id;
  if not found then return; end if;
  if v_representative.model_id is distinct from v_material_model_id then
    raise exception 'Receipt representative model does not match material'
      using errcode = '22023';
  end if;

  for v_config in
    select value
    from jsonb_array_elements(
      coalesce(v_representative.material_values -> 'inspectionConfigs', '[]'::jsonb)
    )
  loop
    v_type_id := (v_config ->> 'typeId')::uuid;
    v_removed := coalesce((v_config ->> 'removed')::boolean, false);
    if v_removed then
      if not exists (
        select 1
        from private.effective_material_safety_inspection_types(p_material_id) config
        where config.type_id = v_type_id
      ) then
        raise exception 'Inspection type is not configured for this material'
          using errcode = '22023';
      end if;
      insert into public.material_safety_inspection_type_configs (
        scope_kind, scope_id, type_id, catalog_type_id, name_override,
        checklist, checklist_mode, interval_value, interval_unit, enabled,
        starts_on, is_removed, updated_at
      ) values (
        'material', p_material_id, v_type_id, null, null, null, 'replace',
        null, null, null, null, true, timezone('utc', now())
      )
      on conflict (scope_kind, scope_id, type_id) do update
        set catalog_type_id = null, name_override = null, checklist = null,
            checklist_mode = 'replace', interval_value = null,
            interval_unit = null, enabled = null, starts_on = null,
            is_removed = true, updated_at = timezone('utc', now());
      continue;
    end if;

    v_catalog_type_id := nullif(v_config ->> 'catalogTypeId', '')::uuid;
    v_type_name := coalesce(v_config ->> 'typeName', '');
    v_checklist := case
      when jsonb_typeof(v_config -> 'checklist') = 'null' then null
      else v_config -> 'checklist'
    end;
    v_interval_value := nullif(v_config ->> 'intervalValue', '')::integer;
    v_interval_unit := nullif(v_config ->> 'intervalUnit', '');
    v_enabled := nullif(v_config ->> 'enabled', '')::boolean;
    v_starts_on := nullif(v_config ->> 'startsOn', '')::date;
    v_is_new := coalesce((v_config ->> 'isNew')::boolean, false);

    select category.archived_at into v_catalog_archived_at
    from public.material_safety_inspection_types category
    where category.id = v_catalog_type_id
      and category.catalog_type_id is null;
    if not found then
      raise exception 'Inspection category is not available in the catalog'
        using errcode = '22023';
    end if;

    select type_row.catalog_type_id, type_row.archived_at
      into v_type_catalog_type_id, v_type_archived_at
    from public.material_safety_inspection_types type_row
    where type_row.id = v_type_id;
    v_type_exists := found;
    if not v_type_exists then
      if not v_is_new or v_type_id = v_catalog_type_id
        or v_catalog_archived_at is not null then
        raise exception 'Inspection type is not available for this receipt'
          using errcode = '22023';
      end if;
      insert into public.material_safety_inspection_types (
        id, name, catalog_type_id
      ) values (v_type_id, 'Kiểm định mới', v_catalog_type_id);
      v_type_catalog_type_id := v_catalog_type_id;
    else
      if v_type_archived_at is not null
        or (v_type_catalog_type_id is not null
          and v_type_catalog_type_id is distinct from v_catalog_type_id)
        or (v_type_catalog_type_id is null and v_type_id is distinct from v_catalog_type_id) then
        raise exception 'Inspection type does not match its catalog category'
          using errcode = '22023';
      end if;
    end if;

    if not v_is_new and not exists (
      select 1
      from private.effective_material_safety_inspection_types(p_material_id) config
      where config.type_id = v_type_id
    ) then
      raise exception 'Inspection type is not configured for this material'
        using errcode = '22023';
    end if;

    select exists (
      select 1 from public.material_safety_inspection_type_configs config
      where config.scope_kind = 'material' and config.scope_id = p_material_id
        and config.type_id = v_type_id and not config.is_removed
        and (config.name_override is not null or config.checklist is not null
          or config.interval_value is not null or config.interval_unit is not null)
    ) into v_scope_owns_type;
    if not v_is_new and not v_scope_owns_type and (
      nullif(btrim(v_type_name), '') is not null
      or (v_type_catalog_type_id is not null
        and v_catalog_type_id is distinct from v_type_catalog_type_id)
    ) then
      raise exception 'Inherited inspection type metadata cannot be changed'
        using errcode = '22023';
    end if;

    insert into public.material_safety_inspection_type_configs (
      scope_kind, scope_id, type_id, catalog_type_id, name_override,
      checklist, checklist_mode, interval_value, interval_unit, enabled,
      starts_on, is_removed, updated_at
    ) values (
      'material', p_material_id, v_type_id, v_catalog_type_id,
      nullif(btrim(v_type_name), ''), v_checklist, 'replace',
      v_interval_value, v_interval_unit, v_enabled, v_starts_on,
      false, timezone('utc', now())
    )
    on conflict (scope_kind, scope_id, type_id) do update
      set catalog_type_id = excluded.catalog_type_id,
          name_override = excluded.name_override,
          checklist = excluded.checklist,
          checklist_mode = excluded.checklist_mode,
          interval_value = excluded.interval_value,
          interval_unit = excluded.interval_unit,
          enabled = excluded.enabled,
          starts_on = excluded.starts_on,
          is_removed = false,
          updated_at = excluded.updated_at;
  end loop;

  perform private.initialize_material_safety_inspection_schedules(p_material_id);
end;
$$;
revoke all on function private.apply_material_receipt_representative_inspection_configs(uuid, uuid)
  from public, anon, authenticated;

create or replace function private.apply_material_receipt_representative(
  p_representative_id uuid,
  p_material_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unit text;
begin
  perform private.apply_material_receipt_representative_base(
    p_representative_id,
    p_material_id
  );
  select coalesce(representative.material_values ->> 'unit', '')
    into v_unit
  from public.material_receipt_representatives representative
  where representative.id = p_representative_id;
  update public.materials material
  set model_snapshot = jsonb_set(
    material.model_snapshot,
    '{unit}',
    to_jsonb(coalesce(v_unit, '')),
    true
  )
  where material.id = p_material_id;

  perform private.apply_material_receipt_representative_inspection_configs(
    p_representative_id,
    p_material_id
  );
end;
$$;
revoke all on function private.apply_material_receipt_representative(uuid, uuid)
  from public, anon, authenticated;

create or replace function private.create_material_receipt_representative()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_warehouse_id uuid;
  v_unit text;
begin
  select receipt.warehouse_id into v_warehouse_id
  from public.material_receipts receipt
  where receipt.id = new.receipt_id;
  select coalesce(model.unit, '') into v_unit
  from public.material_models model
  where model.id = new.model_id;
  insert into public.material_receipt_representatives(
    receipt_id, line_id, model_id, material_values
  )
  values (
    new.receipt_id, new.id, new.model_id,
    jsonb_build_object(
      'code', 'REPRESENTATIVE', 'modelId', new.model_id,
      'ownerPartyId', v_warehouse_id,
      'unit', coalesce(v_unit, ''),
      'specificationOverrides', new.specification_overrides,
      'specificationOverrideLabels', new.specification_override_labels,
      'inspectionConfigs', '[]'::jsonb
    )
  )
  on conflict (line_id) do nothing;
  return new;
end;
$$;
revoke all on function private.create_material_receipt_representative()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
