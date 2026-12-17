-- Support Group -> Model specification overrides without duplication, expose effective
-- specifications on model reads, preserve linkedCodes in material_model_snapshot,
-- and allow editing/removing customSpecifications in save_material_with_public_display_settings.

create or replace function private.merge_material_specifications(
  p_group_specifications jsonb,
  p_model_specifications jsonb
)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  with group_items as (
    select
      item.value as spec,
      item.ordinality as ord
    from pg_catalog.jsonb_array_elements(
      case
        when pg_catalog.jsonb_typeof(p_group_specifications) = 'array'
          then p_group_specifications
        else '[]'::jsonb
      end
    ) with ordinality as item(value, ordinality)
  ),
  model_items as (
    select
      item.value as spec,
      item.ordinality as ord
    from pg_catalog.jsonb_array_elements(
      case
        when pg_catalog.jsonb_typeof(p_model_specifications) = 'array'
          then p_model_specifications
        else '[]'::jsonb
      end
    ) with ordinality as item(value, ordinality)
  ),
  merged as (
    select
      0 as source_rank,
      group_item.ord,
      case
        when model_override.spec is not null then
          group_item.spec || pg_catalog.jsonb_build_object(
            'isPublic', coalesce(model_override.spec -> 'isPublic', group_item.spec -> 'isPublic'),
            'values', coalesce(model_override.spec -> 'values', group_item.spec -> 'values', '[]'::jsonb),
            'valueLabels', coalesce(model_override.spec -> 'valueLabels', group_item.spec -> 'valueLabels', '[]'::jsonb)
          )
        else group_item.spec
      end as spec
    from group_items group_item
    left join lateral (
      select candidate.spec
      from model_items candidate
      where candidate.spec ->> 'id' = group_item.spec ->> 'id'
      order by candidate.ord
      limit 1
    ) model_override on true

    union all

    select
      1 as source_rank,
      model_item.ord,
      model_item.spec
    from model_items model_item
    where not exists (
      select 1
      from group_items group_item
      where group_item.spec ->> 'id' = model_item.spec ->> 'id'
    )
  )
  select coalesce(
    (
      select pg_catalog.jsonb_agg(item.spec order by item.source_rank, item.ord)
      from merged item
    ),
    '[]'::jsonb
  );
$$;

revoke all on function private.merge_material_specifications(jsonb, jsonb)
  from public, anon, authenticated;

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
    'specifications', private.merge_material_specifications(
      group_row.specifications,
      model.specifications
    ),
    'safetyInspectionChecklist',
      (case when model.use_group_safety_inspection_checklist
        then coalesce(group_row.safety_inspection_checklist, '[]'::jsonb)
        else '[]'::jsonb
      end)
      || coalesce(model_checklist.checklist, '[]'::jsonb),
    'customSpecifications', '[]'::jsonb,
    'externalCodes', model.external_codes,
    'linkedCodes', model.linked_codes,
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

revoke all on function public.material_model_snapshot(uuid) from public, anon, authenticated;

create or replace function public.list_material_models_with_inspection_status_page(
  p_after_is_active boolean default null,
  p_after_name text default null,
  p_after_id uuid default null,
  p_page_size integer default 200
)
returns setof jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select to_jsonb(model) || jsonb_build_object(
    'has_active_safety_inspection',
    private.material_model_has_active_inspection(model.id, model.group_id),
    'effective_specifications',
    private.merge_material_specifications(group_row.specifications, model.specifications)
  )
  from public.list_material_models_page(
    p_after_is_active, p_after_name, p_after_id, p_page_size
  ) as model
  left join public.material_groups group_row on group_row.id = model.group_id
  order by model.is_active desc, lower(model.name) collate "vi-x-icu", model.id;
$$;

revoke all on function public.list_material_models_with_inspection_status_page(
  boolean, text, uuid, integer
) from public, anon;
grant execute on function public.list_material_models_with_inspection_status_page(
  boolean, text, uuid, integer
) to authenticated;

create or replace function public.save_material_with_public_display_settings(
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
as $$
declare
  v_id uuid;
  v_snapshot jsonb;
  v_source_snapshot jsonb;
  v_base_specifications jsonb;
  v_existing_custom_specifications jsonb;
  v_custom_specifications jsonb;
  v_incoming_custom_specifications jsonb;
  v_hidden_specification_ids jsonb;
  v_incoming_hidden_specification_ids jsonb;
  v_all_specifications jsonb;
  v_values_for_save jsonb;
  v_incoming_overrides jsonb;
  v_incoming_labels jsonb;
  v_base_overrides jsonb := '{}'::jsonb;
  v_custom_overrides jsonb := '{}'::jsonb;
  v_base_labels jsonb := '{}'::jsonb;
  v_custom_labels jsonb := '{}'::jsonb;
  v_specification jsonb;
  v_existing_custom jsonb;
  v_entry record;
  v_label jsonb;
  v_is_base boolean;
begin
  if auth.uid() is null or not public.has_permission('materials:material:manage') then
    raise exception 'Permission denied to manage materials' using errcode = '42501';
  end if;

  if jsonb_typeof(p_public_display_settings) is distinct from 'object'
      or jsonb_typeof(p_public_display_settings -> 'basicInfo') is distinct from 'boolean'
      or jsonb_typeof(p_public_display_settings -> 'specifications') is distinct from 'boolean' then
    raise exception 'Invalid public material display settings' using errcode = '22023';
  end if;

  if jsonb_typeof(p_public_specification_settings) is distinct from 'object' then
    raise exception 'Invalid public material specification settings' using errcode = '22023';
  end if;

  if p_id is null then
    v_source_snapshot := public.material_model_snapshot(
      nullif(p_values ->> 'modelId', '')::uuid
    );
  else
    select material.model_snapshot into v_source_snapshot
    from public.materials material
    where material.id = p_id;
  end if;
  if v_source_snapshot is null then
    raise exception 'Material model snapshot not found' using errcode = 'P0002';
  end if;

  v_base_specifications := coalesce(v_source_snapshot -> 'specifications', '[]'::jsonb);
  v_existing_custom_specifications := coalesce(v_source_snapshot -> 'customSpecifications', '[]'::jsonb);
  v_incoming_hidden_specification_ids := coalesce(
    p_values -> 'hiddenSpecificationIds',
    v_source_snapshot -> 'hiddenSpecificationIds',
    '[]'::jsonb
  );

  if jsonb_typeof(v_existing_custom_specifications) is distinct from 'array' then
    raise exception 'Invalid custom material specifications' using errcode = '22023';
  end if;

  if p_values ? 'customSpecifications' then
    v_incoming_custom_specifications := coalesce(p_values -> 'customSpecifications', '[]'::jsonb);
    if jsonb_typeof(v_incoming_custom_specifications) is distinct from 'array'
        or not public.material_model_specifications_are_valid(v_incoming_custom_specifications) then
      raise exception 'Invalid custom material specifications' using errcode = '22023';
    end if;

    v_custom_specifications := '[]'::jsonb;
    for v_specification in
      select item.value
      from jsonb_array_elements(v_incoming_custom_specifications) as item(value)
    loop
      if jsonb_typeof(v_specification -> 'id') is distinct from 'string'
          or (v_specification ->> 'id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          or nullif(btrim(v_specification ->> 'name'), '') is null
          or v_specification ->> 'dataType' not in ('text', 'number', 'boolean', 'date', 'color', 'length', 'weight')
          or jsonb_typeof(v_specification -> 'valueLabels') is distinct from 'array'
          or jsonb_array_length(v_specification -> 'valueLabels') not in (
            0,
            jsonb_array_length(v_specification -> 'values')
          ) then
        raise exception 'Invalid custom material specification definition' using errcode = '22023';
      end if;

      for v_label in
        select item.value
        from jsonb_array_elements(v_specification -> 'valueLabels') as item(value)
      loop
        if jsonb_typeof(v_label) is distinct from 'string' then
          raise exception 'Custom specification labels must be text' using errcode = '22023';
        end if;
      end loop;

      if p_id is not null then
        select existing.value into v_existing_custom
        from jsonb_array_elements(v_existing_custom_specifications) as existing(value)
        where existing.value ->> 'id' = v_specification ->> 'id';

        if v_existing_custom is not null
            and v_existing_custom ->> 'dataType' is distinct from v_specification ->> 'dataType' then
          raise exception 'A specification type cannot be changed after creation' using errcode = '22023';
        end if;
        v_existing_custom := null;
      end if;

      if exists (
        select 1
        from jsonb_array_elements(v_base_specifications || v_custom_specifications) as existing(value)
        where existing.value ->> 'id' = v_specification ->> 'id'
      ) then
        raise exception 'Custom material specification ids must be unique' using errcode = '22023';
      end if;

      if exists (
        select 1
        from jsonb_array_elements(v_base_specifications || v_custom_specifications) as existing(value)
        where lower(btrim(existing.value ->> 'name')) = lower(btrim(v_specification ->> 'name'))
      ) then
        raise exception 'Custom material specification names must be unique' using errcode = '22023';
      end if;

      v_custom_specifications := v_custom_specifications || jsonb_build_array(v_specification);
    end loop;
  else
    v_custom_specifications := v_existing_custom_specifications;
  end if;

  v_all_specifications := v_base_specifications || v_custom_specifications;
  if jsonb_typeof(v_incoming_hidden_specification_ids) is distinct from 'array' then
    raise exception 'Invalid hidden material specification ids' using errcode = '22023';
  end if;
  v_hidden_specification_ids := v_incoming_hidden_specification_ids;
  for v_specification in
    select item.value
    from jsonb_array_elements(v_hidden_specification_ids) as item(value)
  loop
    if jsonb_typeof(v_specification) is distinct from 'string'
        or not exists (
          select 1
          from jsonb_array_elements(v_all_specifications) as existing(value)
          where existing.value ->> 'id' = v_specification #>> '{}'
        ) then
      raise exception 'Hidden ids must reference existing material specifications' using errcode = '22023';
    end if;
  end loop;

  v_incoming_overrides := coalesce(p_values -> 'specificationOverrides', '{}'::jsonb);
  v_incoming_labels := coalesce(p_values -> 'specificationOverrideLabels', '{}'::jsonb);
  if jsonb_typeof(v_incoming_overrides) is distinct from 'object'
      or jsonb_typeof(v_incoming_labels) is distinct from 'object' then
    raise exception 'Invalid material specification overrides' using errcode = '22023';
  end if;

  for v_entry in select item.key, item.value from jsonb_each(v_incoming_overrides) as item(key, value)
  loop
    select specification.value into v_specification
    from jsonb_array_elements(v_all_specifications) as specification(value)
    where specification.value ->> 'id' = v_entry.key;
    if v_specification is null
        or not public.material_spec_override_is_valid(v_specification, v_entry.value) then
      raise exception 'Override must use an existing specification and its list rules' using errcode = '22023';
    end if;

    v_is_base := exists (
      select 1
      from jsonb_array_elements(v_base_specifications) as specification(value)
      where specification.value ->> 'id' = v_entry.key
    );
    if v_is_base then
      v_base_overrides := v_base_overrides || jsonb_build_object(v_entry.key, v_entry.value);
    else
      v_custom_overrides := v_custom_overrides || jsonb_build_object(v_entry.key, v_entry.value);
    end if;
  end loop;

  for v_entry in select item.key, item.value from jsonb_each(v_incoming_labels) as item(key, value)
  loop
    if not (v_incoming_overrides ? v_entry.key)
        or jsonb_typeof(v_entry.value) is distinct from 'array'
        or jsonb_array_length(v_entry.value) <> jsonb_array_length(v_incoming_overrides -> v_entry.key) then
      raise exception 'Specification labels must align with overridden values' using errcode = '22023';
    end if;

    select specification.value into v_specification
    from jsonb_array_elements(v_all_specifications) as specification(value)
    where specification.value ->> 'id' = v_entry.key;
    if v_specification is null or v_specification ->> 'dataType' is distinct from 'color' then
      raise exception 'Labels can only be set for color specifications' using errcode = '22023';
    end if;

    for v_label in select item.value from jsonb_array_elements(v_entry.value) as item(value)
    loop
      if jsonb_typeof(v_label) is distinct from 'string' then
        raise exception 'Specification labels must be text' using errcode = '22023';
      end if;
    end loop;

    v_is_base := exists (
      select 1
      from jsonb_array_elements(v_base_specifications) as specification(value)
      where specification.value ->> 'id' = v_entry.key
    );
    if v_is_base then
      v_base_labels := v_base_labels || jsonb_build_object(v_entry.key, v_entry.value);
    else
      v_custom_labels := v_custom_labels || jsonb_build_object(v_entry.key, v_entry.value);
    end if;
  end loop;

  v_values_for_save := jsonb_set(
    jsonb_set(p_values, '{specificationOverrides}', v_base_overrides, true),
    '{specificationOverrideLabels}', v_base_labels, true
  );
  v_id := public.save_material(p_id, p_expected_version, v_values_for_save);

  update public.materials
  set model_snapshot = model_snapshot || jsonb_build_object(
        'customSpecifications', v_custom_specifications,
        'hiddenSpecificationIds', v_hidden_specification_ids
      ),
      specification_overrides = v_base_overrides || v_custom_overrides,
      specification_override_labels = v_base_labels || v_custom_labels
  where id = v_id
  returning model_snapshot into v_snapshot;

  for v_entry in select item.key, item.value from jsonb_each(p_public_specification_settings) as item(key, value)
  loop
    if jsonb_typeof(v_entry.value) is distinct from 'boolean'
        or not exists (
          select 1
          from jsonb_array_elements(
            coalesce(v_snapshot -> 'specifications', '[]'::jsonb)
            || coalesce(v_snapshot -> 'customSpecifications', '[]'::jsonb)
          ) as specification(value)
          where specification.value ->> 'id' = v_entry.key
        ) then
      raise exception 'Invalid public material specification setting' using errcode = '22023';
    end if;
  end loop;

  update public.materials
  set public_display_settings = p_public_display_settings,
      public_specification_settings = p_public_specification_settings
  where id = v_id;

  update public.material_history history
  set to_state = public.material_json(v_id)
  where history.id = (
    select latest.id
    from public.material_history latest
    where latest.material_id = v_id
    order by latest.created_at desc, latest.id desc
    limit 1
  );

  return v_id;
end;
$$;

notify pgrst, 'reload schema';
