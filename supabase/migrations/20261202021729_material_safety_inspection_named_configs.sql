-- Separate a configured inspection identity from its shared catalog category.
-- Existing IDs remain valid and inspection history is preserved.
alter table public.material_safety_inspection_types
  add column catalog_type_id uuid
    references public.material_safety_inspection_types(id) on delete restrict;

alter table public.material_safety_inspection_type_configs
  add column catalog_type_id uuid
    references public.material_safety_inspection_types(id) on delete restrict;

create or replace function private.validate_material_safety_inspection_catalog_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.catalog_type_id is not null and not exists (
    select 1
    from public.material_safety_inspection_types category
    where category.id = new.catalog_type_id
      and category.catalog_type_id is null
  ) then
    raise exception 'Inspection category must reference a catalog entry'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function private.validate_material_safety_inspection_catalog_category()
  from public, anon, authenticated;

create trigger material_safety_inspection_types_validate_category
before insert or update on public.material_safety_inspection_types
for each row execute function private.validate_material_safety_inspection_catalog_category();

create trigger material_safety_inspection_type_configs_validate_category
before insert or update on public.material_safety_inspection_type_configs
for each row execute function private.validate_material_safety_inspection_catalog_category();

-- Catalog CRUD remains limited to root category rows. Variants are created
-- only through the scope-save RPC below.
drop policy material_safety_inspection_types_select_with_permission
  on public.material_safety_inspection_types;
create policy material_safety_inspection_types_select_with_permission
on public.material_safety_inspection_types for select to authenticated
using (
  (catalog_type_id is null and (
    public.has_permission('materials:material:view')
    or public.has_permission('materials:material:manage')
    or public.has_permission('material_catalog:material_group:view')
    or public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:view')
    or public.has_permission('material_catalog:material_model:manage')
    or public.has_permission('materials:receipt:view')
    or public.has_permission('materials:receipt:manage')
  ))
  or exists (
    select 1
    from public.material_safety_inspection_type_configs config
    where config.type_id = id
  )
);

drop policy material_safety_inspection_types_insert_with_permission
  on public.material_safety_inspection_types;
create policy material_safety_inspection_types_insert_with_permission
on public.material_safety_inspection_types for insert to authenticated
with check (
  catalog_type_id is null and (
    public.has_permission('materials:material:manage')
    or public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
    or public.has_permission('materials:receipt:manage')
  )
);

drop policy material_safety_inspection_types_update_with_permission
  on public.material_safety_inspection_types;
create policy material_safety_inspection_types_update_with_permission
on public.material_safety_inspection_types for update to authenticated
using (
  catalog_type_id is null and (
    public.has_permission('materials:material:manage')
    or public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
    or public.has_permission('materials:receipt:manage')
  )
)
with check (
  catalog_type_id is null and (
    public.has_permission('materials:material:manage')
    or public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
    or public.has_permission('materials:receipt:manage')
  )
);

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

-- A custom name is an independent field and must not switch checklist or
-- interval inheritance on by itself.
create or replace function private.sync_material_safety_inspection_type_config_override_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_overridden := (
    new.checklist is not null
    or new.interval_value is not null
    or new.interval_unit is not null
    or new.enabled is not null
  );
  return new;
end;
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
  where type_row.archived_at is null;
  return v_result;
end;
$$;
revoke all on function public.list_material_safety_inspection_type_configs_for_scope(text, uuid)
  from public, anon;
grant execute on function public.list_material_safety_inspection_type_configs_for_scope(text, uuid)
  to authenticated;

create or replace function public.save_material_group_with_safety_inspection_configs(
  p_operation text,
  p_group_id uuid,
  p_code text,
  p_name text,
  p_parent_id uuid,
  p_description text,
  p_specifications jsonb,
  p_safety_inspection_checklist jsonb,
  p_inspection_configs jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_config jsonb;
  v_affected_rows integer;
begin
  if v_user_id is null
    or not public.has_permission('material_catalog:material_group:manage') then
    raise exception 'Permission denied to save material group'
      using errcode = '42501';
  end if;

  if p_operation is null or p_operation not in ('create', 'update')
    or p_group_id is null
    or nullif(pg_catalog.btrim(p_name), '') is null
    or (p_operation = 'update' and nullif(pg_catalog.btrim(p_code), '') is null)
    or pg_catalog.jsonb_typeof(p_specifications) is distinct from 'array'
    or not coalesce(public.material_model_specifications_are_valid(p_specifications), false)
    or not coalesce(private.safety_inspection_checklist_is_valid(p_safety_inspection_checklist), false)
    or pg_catalog.jsonb_typeof(p_inspection_configs) is distinct from 'array' then
    raise exception 'Invalid material group data' using errcode = '22023';
  end if;

  if p_operation = 'create' then
    insert into public.material_groups (
      id, code, name, parent_id, description, specifications,
      safety_inspection_checklist
    ) values (
      p_group_id, nullif(pg_catalog.btrim(p_code), ''), pg_catalog.btrim(p_name),
      p_parent_id, nullif(pg_catalog.btrim(p_description), ''), p_specifications,
      p_safety_inspection_checklist
    );
  else
    update public.material_groups
    set code = pg_catalog.btrim(p_code),
        name = pg_catalog.btrim(p_name),
        parent_id = p_parent_id,
        description = nullif(pg_catalog.btrim(p_description), ''),
        specifications = p_specifications,
        safety_inspection_checklist = p_safety_inspection_checklist
    where id = p_group_id;
    get diagnostics v_affected_rows = row_count;
    if v_affected_rows = 0 then
      raise exception 'Material group not found' using errcode = 'P0002';
    end if;
  end if;

  for v_config in
    select item.value from pg_catalog.jsonb_array_elements(p_inspection_configs) item(value)
  loop
    if pg_catalog.jsonb_typeof(v_config) <> 'object' then
      raise exception 'Invalid safety inspection type configuration'
        using errcode = '22023';
    end if;
    perform public.save_material_safety_inspection_type_config_with_catalog(
      'group',
      p_group_id,
      (v_config ->> 'typeId')::uuid,
      nullif(v_config ->> 'catalogTypeId', '')::uuid,
      nullif(pg_catalog.btrim(v_config ->> 'typeName'), ''),
      case
        when v_config -> 'checklist' is null
          or pg_catalog.jsonb_typeof(v_config -> 'checklist') = 'null' then null
        else v_config -> 'checklist'
      end,
      coalesce(v_config ->> 'checklistMode', 'replace'),
      nullif(v_config ->> 'intervalValue', '')::integer,
      nullif(v_config ->> 'intervalUnit', ''),
      nullif(v_config ->> 'enabled', '')::boolean,
      nullif(v_config ->> 'startsOn', '')::date,
      coalesce((v_config ->> 'recalculate')::boolean, false),
      nullif(v_config ->> 'expectedPreviewToken', '')
    );
  end loop;
  return p_group_id;
end;
$$;
revoke all on function public.save_material_group_with_safety_inspection_configs(
  text, uuid, text, text, uuid, text, jsonb, jsonb, jsonb
) from public, anon;
grant execute on function public.save_material_group_with_safety_inspection_configs(
  text, uuid, text, text, uuid, text, jsonb, jsonb, jsonb
) to authenticated;

create or replace function public.save_material_model_with_safety_inspection_type_configs(
  p_id uuid,
  p_code text,
  p_name text,
  p_group_id uuid,
  p_description text,
  p_requires_inspection boolean,
  p_inspection_interval_value integer,
  p_inspection_interval_unit text,
  p_skip_initial_inspection boolean,
  p_use_group_safety_inspection_checklist boolean,
  p_specifications jsonb,
  p_images jsonb,
  p_public_display_settings jsonb,
  p_external_codes text[],
  p_safety_inspection_checklist jsonb,
  p_manufacturer text,
  p_unit text,
  p_unit_price_default numeric,
  p_linked_codes jsonb,
  p_inspection_configs jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_model_id uuid;
  v_config jsonb;
begin
  if pg_catalog.jsonb_typeof(p_inspection_configs) is distinct from 'array' then
    raise exception 'Inspection configs must be a JSON array'
      using errcode = '22023';
  end if;
  v_model_id := public.save_material_model_with_safety_checklist(
    p_id, p_code, p_name, p_group_id, p_description, p_requires_inspection,
    p_inspection_interval_value, p_inspection_interval_unit,
    p_skip_initial_inspection, p_use_group_safety_inspection_checklist,
    p_specifications, p_images, p_public_display_settings, p_external_codes,
    p_safety_inspection_checklist, p_manufacturer, p_unit,
    p_unit_price_default
  );
  perform public.set_material_model_linked_codes(v_model_id, p_linked_codes);
  for v_config in
    select item.value
    from pg_catalog.jsonb_array_elements(p_inspection_configs) item(value)
  loop
    if pg_catalog.jsonb_typeof(v_config) is distinct from 'object' then
      raise exception 'Invalid safety inspection type configuration'
        using errcode = '22023';
    end if;
    perform public.save_material_safety_inspection_type_config_with_catalog(
      'model',
      v_model_id,
      (v_config ->> 'typeId')::uuid,
      nullif(v_config ->> 'catalogTypeId', '')::uuid,
      nullif(pg_catalog.btrim(v_config ->> 'typeName'), ''),
      case
        when v_config -> 'checklist' is null
          or pg_catalog.jsonb_typeof(v_config -> 'checklist') = 'null' then null
        else v_config -> 'checklist'
      end,
      coalesce(v_config ->> 'checklistMode', 'replace'),
      nullif(v_config ->> 'intervalValue', '')::integer,
      nullif(v_config ->> 'intervalUnit', ''),
      nullif(v_config ->> 'enabled', '')::boolean,
      nullif(v_config ->> 'startsOn', '')::date,
      coalesce((v_config ->> 'recalculate')::boolean, false),
      nullif(v_config ->> 'expectedPreviewToken', '')
    );
  end loop;
  return v_model_id;
end;
$$;
revoke all on function public.save_material_model_with_safety_inspection_type_configs(
  uuid, text, text, uuid, text, boolean, integer, text, boolean, boolean,
  jsonb, jsonb, jsonb, text[], jsonb, text, text, numeric, jsonb, jsonb
) from public, anon;
grant execute on function public.save_material_model_with_safety_inspection_type_configs(
  uuid, text, text, uuid, text, boolean, integer, text, boolean, boolean,
  jsonb, jsonb, jsonb, text[], jsonb, text, text, numeric, jsonb, jsonb
) to authenticated;

create or replace function public.save_material_with_safety_inspection_type_configs(
  p_id uuid,
  p_expected_version integer,
  p_values jsonb,
  p_public_display_settings jsonb,
  p_public_specification_settings jsonb,
  p_linked_codes jsonb,
  p_inspection_configs jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_material_id uuid;
  v_config jsonb;
begin
  if pg_catalog.jsonb_typeof(p_inspection_configs) is distinct from 'array' then
    raise exception 'Inspection configs must be a JSON array'
      using errcode = '22023';
  end if;
  v_material_id := public.save_material_with_inspection_settings(
    p_id,
    p_expected_version,
    p_values,
    p_public_display_settings,
    p_public_specification_settings
  );
  perform public.set_material_linked_codes(v_material_id, p_linked_codes);
  for v_config in
    select item.value
    from pg_catalog.jsonb_array_elements(p_inspection_configs) item(value)
  loop
    if pg_catalog.jsonb_typeof(v_config) is distinct from 'object' then
      raise exception 'Invalid safety inspection type configuration'
        using errcode = '22023';
    end if;
    perform public.save_material_safety_inspection_type_config_with_catalog(
      'material',
      v_material_id,
      (v_config ->> 'typeId')::uuid,
      nullif(v_config ->> 'catalogTypeId', '')::uuid,
      nullif(pg_catalog.btrim(v_config ->> 'typeName'), ''),
      case
        when v_config -> 'checklist' is null
          or pg_catalog.jsonb_typeof(v_config -> 'checklist') = 'null' then null
        else v_config -> 'checklist'
      end,
      coalesce(v_config ->> 'checklistMode', 'replace'),
      nullif(v_config ->> 'intervalValue', '')::integer,
      nullif(v_config ->> 'intervalUnit', ''),
      nullif(v_config ->> 'enabled', '')::boolean,
      nullif(v_config ->> 'startsOn', '')::date,
      coalesce((v_config ->> 'recalculate')::boolean, false),
      nullif(v_config ->> 'expectedPreviewToken', '')
    );
  end loop;
  return v_material_id;
end;
$$;
revoke all on function public.save_material_with_safety_inspection_type_configs(
  uuid, integer, jsonb, jsonb, jsonb, jsonb, jsonb
) from public, anon;
grant execute on function public.save_material_with_safety_inspection_type_configs(
  uuid, integer, jsonb, jsonb, jsonb, jsonb, jsonb
) to authenticated;

notify pgrst, 'reload schema';
