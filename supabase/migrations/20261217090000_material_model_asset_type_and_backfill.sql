-- Add default asset_type to material_models, require/default it for materials,
-- and backfill existing material_models and materials based on material_groups.

alter table public.material_models
  add column if not exists asset_type text;

alter table public.material_models
  drop constraint if exists material_models_asset_type_check;

alter table public.material_models
  add constraint material_models_asset_type_check
  check (asset_type is null or asset_type in ('fixed_asset', 'tool_equipment'));

create index if not exists material_models_asset_type_idx
  on public.material_models (asset_type)
  where asset_type is not null;

create or replace function public.material_model_snapshot(p_model_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', model.id,
    'code', model.code,
    'name', model.name,
    'groupId', model.group_id,
    'assetType', model.asset_type,
    'description', coalesce(model.description, ''),
    'manufacturer', coalesce(model.manufacturer, ''),
    'unit', coalesce(model.unit, ''),
    'unitPriceDefault', model.unit_price_default,
    'requiresInspection', model.requires_inspection,
    'inspectionIntervalValue', model.inspection_interval_value,
    'inspectionIntervalUnit', model.inspection_interval_unit,
    'skipInitialInspection', model.skip_initial_inspection,
    'useGroupSafetyInspectionChecklist', model.use_group_safety_inspection_checklist,
    'specifications', coalesce(group_row.specifications, '[]'::jsonb)
      || coalesce(model.specifications, '[]'::jsonb),
    'safetyInspectionChecklist',
      (case when model.use_group_safety_inspection_checklist
        then coalesce(group_row.safety_inspection_checklist, '[]'::jsonb)
        else '[]'::jsonb
      end)
      || coalesce(model_checklist.checklist, '[]'::jsonb),
    'customSpecifications', '[]'::jsonb,
    'externalCodes', model.external_codes,
    'capturedAt', timezone('utc', now()),
    'images', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', image.id,
        'storagePath', image.storage_path,
        'externalUrl', image.external_url,
        'sortOrder', image.sort_order,
        'isCover', image.is_cover
      ) order by image.sort_order, image.id)
      from public.material_model_images image
      where image.model_id = model.id
    ), '[]'::jsonb)
  )
  from public.material_models model
  left join public.material_groups group_row on group_row.id = model.group_id
  left join public.material_model_safety_checklists model_checklist
    on model_checklist.model_id = model.id
  where model.id = p_model_id
$$;

drop function if exists public.save_material_model_with_safety_inspection_type_configs(
  uuid, text, text, uuid, text, boolean, integer, text, boolean, boolean,
  jsonb, jsonb, jsonb, text[], jsonb, text, text, numeric, jsonb, jsonb
);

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
  p_inspection_configs jsonb,
  p_asset_type text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_model_id uuid;
  v_config jsonb;
  v_asset_type text;
begin
  if pg_catalog.jsonb_typeof(p_inspection_configs) is distinct from 'array' then
    raise exception 'Inspection configs must be a JSON array'
      using errcode = '22023';
  end if;
  v_asset_type := private.normalize_material_asset_type(p_asset_type);

  v_model_id := public.save_material_model_with_safety_checklist(
    p_id, p_code, p_name, p_group_id, p_description, p_requires_inspection,
    p_inspection_interval_value, p_inspection_interval_unit,
    p_skip_initial_inspection, p_use_group_safety_inspection_checklist,
    p_specifications, p_images, p_public_display_settings, p_external_codes,
    p_safety_inspection_checklist, p_manufacturer, p_unit,
    p_unit_price_default
  );

  update public.material_models
  set asset_type = v_asset_type,
      updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  where id = v_model_id;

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
  jsonb, jsonb, jsonb, text[], jsonb, text, text, numeric, jsonb, jsonb, text
) from public, anon;
grant execute on function public.save_material_model_with_safety_inspection_type_configs(
  uuid, text, text, uuid, text, boolean, integer, text, boolean, boolean,
  jsonb, jsonb, jsonb, text[], jsonb, text, text, numeric, jsonb, jsonb, text
) to authenticated;

create or replace function public.create_material_models_bulk(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_row_number integer := 0;
  v_model_id uuid;
  v_code text;
  v_error text;
  v_external_codes text[];
  v_asset_type text;
  v_results jsonb := '[]'::jsonb;
begin
  if auth.uid() is null
    or not public.has_permission('material_catalog:material_model:manage') then
    raise exception 'Permission denied to manage material models'
      using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Items must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'A batch can contain at most 100 material models'
      using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_row_number := v_row_number + 1;
    v_code := coalesce(v_item->>'code', '');
    begin
      v_external_codes := case
        when jsonb_typeof(v_item->'externalCodes') = 'array'
          then array(select jsonb_array_elements_text(v_item->'externalCodes'))
        else '{}'::text[]
      end;
      v_asset_type := private.normalize_material_asset_type(v_item ->> 'assetType');
      v_model_id := public.save_material_model_with_safety_checklist(
        null,
        nullif(btrim(v_item->>'code'), ''),
        coalesce(v_item->>'name', ''),
        nullif(v_item->>'groupId', '')::uuid,
        nullif(btrim(v_item->>'description'), ''),
        coalesce((v_item->>'requiresInspection')::boolean, false),
        coalesce((v_item->>'inspectionIntervalValue')::integer, 1),
        coalesce(nullif(v_item->>'inspectionIntervalUnit', ''), 'month'),
        coalesce((v_item->>'skipInitialInspection')::boolean, false),
        coalesce((v_item->>'useGroupSafetyInspectionChecklist')::boolean, true),
        coalesce(v_item->'specifications', '[]'::jsonb),
        '[]'::jsonb,
        coalesce(v_item->'publicDisplaySettings', '{"basicInfo": true, "specifications": true}'::jsonb),
        v_external_codes,
        coalesce(v_item->'safetyInspectionChecklist', '[]'::jsonb),
        nullif(btrim(v_item->>'manufacturer'), ''),
        nullif(btrim(v_item->>'unit'), ''),
        nullif(v_item->>'unitPriceDefault', '')::numeric
      );
      if v_asset_type is not null then
        update public.material_models
        set asset_type = v_asset_type,
            updated_at = pg_catalog.timezone('utc', pg_catalog.now())
        where id = v_model_id;
      end if;
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'rowNumber', v_row_number,
        'code', v_code,
        'success', true,
        'id', v_model_id,
        'error', null
      ));
    exception when others then
      get stacked diagnostics v_error = message_text;
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'rowNumber', v_row_number,
        'code', v_code,
        'success', false,
        'id', null,
        'error', v_error
      ));
    end;
  end loop;
  return v_results;
end;
$$;

revoke all on function public.create_material_models_bulk(jsonb) from public, anon;
grant execute on function public.create_material_models_bulk(jsonb) to authenticated;

create or replace function public.save_material_with_inspection_settings(
  p_id uuid,
  p_expected_version integer,
  p_values jsonb,
  p_public_display_settings jsonb,
  p_public_specification_settings jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_material_id uuid;
  v_asset_type text;
  v_has_asset_type boolean := p_values ? 'assetType';
begin
  if v_has_asset_type then
    v_asset_type := private.normalize_material_asset_type(p_values ->> 'assetType');
    if v_asset_type is null then
      raise exception 'Material asset type is required' using errcode = '22023';
    end if;
  end if;

  v_material_id := public.save_material_with_inspection_settings_with_unit_images(
    p_id,
    p_expected_version,
    p_values,
    p_public_display_settings,
    p_public_specification_settings
  );

  if not v_has_asset_type then
    select coalesce(material.asset_type, model.asset_type)
    into v_asset_type
    from public.materials material
    left join public.material_models model on model.id = material.model_id
    where material.id = v_material_id;
  end if;

  if v_has_asset_type or v_asset_type is not null then
    update public.materials material
    set asset_type = v_asset_type
    where material.id = v_material_id
      and material.asset_type is distinct from v_asset_type;

    if found then
      update public.material_history history
      set to_state = public.material_json(v_material_id)
      where history.id = (
        select latest.id
        from public.material_history latest
        where latest.material_id = v_material_id
        order by latest.created_at desc, latest.id desc
        limit 1
      );
    end if;
  end if;

  return v_material_id;
end;
$function$;

revoke all on function public.save_material_with_inspection_settings(
  uuid, integer, jsonb, jsonb, jsonb
) from public, anon;
grant execute on function public.save_material_with_inspection_settings(
  uuid, integer, jsonb, jsonb, jsonb
) to authenticated;

create or replace function public.create_materials_bulk(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_row_number integer := 0;
  v_id uuid;
  v_code text;
  v_error text;
  v_capital_source_id uuid;
  v_asset_type text;
  v_results jsonb := '[]'::jsonb;
begin
  if auth.uid() is null
    or not public.has_permission('materials:material:manage') then
    raise exception 'Permission denied to manage materials'
      using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Items must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'A batch can contain at most 100 materials'
      using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_row_number := v_row_number + 1;
    v_code := coalesce(v_item->>'code', '');
    begin
      v_capital_source_id := nullif(v_item->>'capitalSourceId', '')::uuid;
      if v_capital_source_id is not null and not exists (
        select 1 from public.material_capital_sources source
        where source.id = v_capital_source_id and source.is_active
      ) then
        raise exception 'Invalid material capital source' using errcode = '22023';
      end if;
      if nullif(v_item->>'unitPriceOverride', '') is not null
        and (v_item->>'unitPriceOverride')::numeric < 0 then
        raise exception 'Material unit price must be nonnegative' using errcode = '22023';
      end if;
      if v_item ? 'isActive' and jsonb_typeof(v_item->'isActive') is distinct from 'boolean' then
        raise exception 'Invalid material availability' using errcode = '22023';
      end if;
      v_asset_type := private.normalize_material_asset_type(v_item ->> 'assetType');
      if v_asset_type is null and nullif(v_item->>'modelId', '') is not null then
        select model.asset_type
        into v_asset_type
        from public.material_models model
        where model.id = (v_item->>'modelId')::uuid;
      end if;

      v_id := public.save_material(null, null, v_item);
      update public.materials
      set placed_into_service_date = nullif(v_item->>'placedIntoServiceDate', '')::date,
          capital_source_id = v_capital_source_id,
          unit_price_override = nullif(v_item->>'unitPriceOverride', '')::numeric,
          is_active = coalesce((v_item->>'isActive')::boolean, true),
          asset_type = v_asset_type
      where id = v_id;
      perform public.set_material_linked_codes(
        v_id,
        coalesce(v_item->'linkedCodes', '[]'::jsonb)
      );
      update public.material_history history
      set to_state = public.material_json(v_id)
      where history.id = (
        select latest.id from public.material_history latest
        where latest.material_id = v_id
        order by latest.created_at desc, latest.id desc limit 1
      );
      select material.code into v_code
      from public.materials material
      where material.id = v_id;

      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'rowNumber', v_row_number,
        'code', v_code,
        'success', true,
        'id', v_id,
        'error', null
      ));
    exception when others then
      get stacked diagnostics v_error = message_text;
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'rowNumber', v_row_number,
        'code', v_code,
        'success', false,
        'id', null,
        'error', v_error
      ));
    end;
  end loop;
  return v_results;
end;
$$;

revoke all on function public.create_materials_bulk(jsonb) from public, anon;
grant execute on function public.create_materials_bulk(jsonb) to authenticated;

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
  v_asset_type text;
  v_has_asset_type boolean := false;
begin
  perform private.apply_material_receipt_representative_with_inspection_configs(
    p_representative_id,
    p_material_id
  );
  select
    representative.material_values ? 'assetType',
    private.normalize_material_asset_type(representative.material_values ->> 'assetType')
  into v_has_asset_type, v_asset_type
  from public.material_receipt_representatives representative
  where representative.id = p_representative_id;

  if not v_has_asset_type or v_asset_type is null then
    select model.asset_type
    into v_asset_type
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.id = p_material_id;
  end if;

  if v_asset_type is not null then
    update public.materials material
    set asset_type = v_asset_type
    where material.id = p_material_id;
  end if;
end;
$$;

revoke all on function private.apply_material_receipt_representative(uuid, uuid)
  from public, anon, authenticated;

do $$
declare
  v_actor_id uuid;
begin
  select assignment.user_id
  into v_actor_id
  from public.user_roles assignment
  join public.roles role on role.id = assignment.role_id
  where role.is_active and role.is_system and role.grant_all_permissions
  order by assignment.user_id
  limit 1;

  if v_actor_id is not null then
    perform pg_catalog.set_config('request.jwt.claim.sub', v_actor_id::text, true);
    perform pg_catalog.set_config(
      'request.jwt.claims',
      pg_catalog.jsonb_build_object('sub', v_actor_id, 'role', 'authenticated')::text,
      true
    );
    perform pg_catalog.set_config('app.materials_temp_party_mapping', 'true', true);
  end if;

  with recursive fixed_asset_groups as (
    select grp.id
    from public.material_groups grp
    where pg_catalog.lower(pg_catalog.btrim(grp.name)) = 'tài sản cố định'
    union all
    select child.id
    from public.material_groups child
    join fixed_asset_groups parent on parent.id = child.parent_id
  )
  update public.material_models model
  set asset_type = case
        when exists (
          select 1 from fixed_asset_groups fag where fag.id = model.group_id
        ) then 'fixed_asset'
        else 'tool_equipment'
      end,
      updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  where model.asset_type is null;

  with recursive fixed_asset_groups as (
    select grp.id
    from public.material_groups grp
    where pg_catalog.lower(pg_catalog.btrim(grp.name)) = 'tài sản cố định'
    union all
    select child.id
    from public.material_groups child
    join fixed_asset_groups parent on parent.id = child.parent_id
  )
  update public.materials material
  set asset_type = case
        when exists (
          select 1
          from fixed_asset_groups fag
          where fag.id = coalesce(
            model.group_id,
            nullif(pg_catalog.btrim(material.model_snapshot ->> 'groupId'), '')::uuid
          )
        ) then 'fixed_asset'
        else 'tool_equipment'
      end,
      updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  from public.material_models model
  where model.id = material.model_id
    and material.asset_type is null;
end;
$$;

notify pgrst, 'reload schema';
