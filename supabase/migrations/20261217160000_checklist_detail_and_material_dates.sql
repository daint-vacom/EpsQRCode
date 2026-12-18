-- 1. Support optional `detail` ("Nội dung chi tiết") on safety inspection checklist criteria
create or replace function private.safety_inspection_checklist_is_valid(
  p_checklist jsonb
)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_group jsonb;
  v_criterion jsonb;
begin
  if pg_catalog.jsonb_typeof(p_checklist) is distinct from 'array' then
    return false;
  end if;

  for v_group in
    select item.value from pg_catalog.jsonb_array_elements(p_checklist) item(value)
  loop
    if pg_catalog.jsonb_typeof(v_group) is distinct from 'object'
       or coalesce(v_group ->> 'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or nullif(pg_catalog.btrim(v_group ->> 'name'), '') is null then
      return false;
    end if;

    if pg_catalog.jsonb_typeof(v_group -> 'criteria') is distinct from 'array' then
      return false;
    end if;

    if pg_catalog.jsonb_array_length(v_group -> 'criteria') = 0 then
      return false;
    end if;

    for v_criterion in
      select item.value
      from pg_catalog.jsonb_array_elements(v_group -> 'criteria') item(value)
    loop
      if pg_catalog.jsonb_typeof(v_criterion) is distinct from 'object'
         or coalesce(v_criterion ->> 'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         or nullif(pg_catalog.btrim(v_criterion ->> 'content'), '') is null
         or (
           v_criterion ? 'detail'
           and pg_catalog.jsonb_typeof(v_criterion -> 'detail') not in ('string', 'null')
         ) then
        return false;
      end if;
    end loop;
  end loop;

  if exists (
    select item.value ->> 'id'
    from pg_catalog.jsonb_array_elements(p_checklist) item(value)
    group by item.value ->> 'id'
    having pg_catalog.count(*) > 1
  ) or exists (
    select criterion.value ->> 'id'
    from pg_catalog.jsonb_array_elements(p_checklist) item(value)
    cross join lateral pg_catalog.jsonb_array_elements(item.value -> 'criteria') criterion(value)
    group by criterion.value ->> 'id'
    having pg_catalog.count(*) > 1
  ) then
    return false;
  end if;

  return true;
end;
$$;

create or replace function private.safety_inspection_checklist_snapshot(
  p_result jsonb
)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'id', inspection_group.value -> 'id',
      'name', inspection_group.value -> 'name',
      'criteria', coalesce((
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'id', criterion.value -> 'id',
            'content', criterion.value -> 'content',
            'detail', coalesce(criterion.value ->> 'detail', '')
          ) order by criterion.ordinality
        )
        from pg_catalog.jsonb_array_elements(inspection_group.value -> 'criteria')
          with ordinality as criterion(value, ordinality)
      ), '[]'::jsonb)
    ) order by inspection_group.ordinality
  ), '[]'::jsonb)
  from pg_catalog.jsonb_array_elements(p_result)
    with ordinality as inspection_group(value, ordinality)
$$;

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

  insert into public.material_safety_inspections (
    id, material_id, inspection_type_id, inspection_type_name_snapshot,
    inspected_at, inspected_by, inspector_name, checklist_result,
    overall_note, overall_result, status, attachments, created_by
  ) values (
    v_inspection_id, p_material_id, p_inspection_type_id, v_config.name,
    p_inspected_at, v_user_id, btrim(p_inspector_name), v_checklist_result,
    '', null, 'in_progress', '[]'::jsonb, v_user_id
  );
  return v_inspection_id;
end;
$$;

-- 2. Add `manufactured_date` (Ngày sản xuất) and `expiry_date` (Hạn sử dụng) on `public.materials`
alter table public.materials
  add column if not exists manufactured_date date,
  add column if not exists expiry_date date;

create or replace function public.material_json(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'id', material.id,
    'code', material.code,
    'assetType', material.asset_type,
    'modelId', material.model_id,
    'modelSnapshot', jsonb_set(
      material.model_snapshot,
      '{linkedCodes}',
      coalesce(model_config.snapshot -> 'linkedCodes', '[]'::jsonb),
      true
    ),
    'modelImage', (
      select jsonb_build_object(
        'storagePath', image.storage_path,
        'externalUrl', image.external_url
      )
      from public.material_model_images image
      where image.model_id = material.model_id and image.is_cover
      order by image.sort_order, image.id
      limit 1
    ),
    'useModelImages', material.use_model_images,
    'modelSafetyInspectionConfig', jsonb_build_object(
      'requiresInspection', model_config.snapshot -> 'requiresInspection',
      'inspectionIntervalValue', model_config.snapshot -> 'inspectionIntervalValue',
      'inspectionIntervalUnit', model_config.snapshot -> 'inspectionIntervalUnit',
      'skipInitialInspection', model_config.snapshot -> 'skipInitialInspection',
      'safetyInspectionChecklist', coalesce(
        model_config.snapshot -> 'safetyInspectionChecklist', '[]'::jsonb
      )
    ),
    'inspectionSettingsOverrideEnabled', material.inspection_settings_override_enabled,
    'requiresInspectionOverride', material.requires_inspection_override,
    'inspectionIntervalValueOverride', material.inspection_interval_value_override,
    'inspectionIntervalUnitOverride', material.inspection_interval_unit_override,
    'safetyInspectionChecklistOverrideEnabled', material.safety_inspection_checklist_override_enabled,
    'safetyInspectionChecklistOverride', case
      when material.safety_inspection_checklist_override_enabled
        then coalesce(material_checklist.checklist, '[]'::jsonb)
      else null
    end,
    'nameOverride', material.name_override,
    'descriptionOverride', material.description_override,
    'images', coalesce((select jsonb_agg(jsonb_build_object(
      'id', image.id, 'storageBucket', image.storage_bucket,
      'storagePath', image.storage_path, 'externalUrl', image.external_url,
      'sortOrder', image.sort_order, 'isCover', image.is_cover
    ) order by image.sort_order, image.id)
      from public.material_images image where image.material_id = material.id), '[]'::jsonb),
    'specificationOverrides', material.specification_overrides,
    'specificationOverrideLabels', material.specification_override_labels,
    'publicSpecificationSettings', material.public_specification_settings,
    'serialNumber', material.serial_number,
    'linkedCodes', material.linked_codes,
    'ownerPartyId', material.owner_party_id,
    'ownerSnapshot', material.owner_snapshot,
    'borrowerPartyId', material.borrower_party_id,
    'borrowerSnapshot', nullif(material.borrower_snapshot, '{}'::jsonb),
    'condition', material.condition,
    'note', material.note,
    'status', material.status,
    'isActive', material.is_active,
    'activeLoanHandoverId', material.active_loan_handover_id,
    'reservedHandoverId', material.reserved_handover_id,
    'reservationStatus', material.reservation_status,
    'version', material.version,
    'createdAt', material.created_at,
    'updatedAt', material.updated_at,
    'publicDisplaySettings', material.public_display_settings,
    'placedIntoServiceDate', material.placed_into_service_date,
    'manufacturedDate', material.manufactured_date,
    'expiryDate', material.expiry_date,
    'capitalSourceId', material.capital_source_id,
    'capitalSourceName', capital_source.name,
    'unitPriceOverride', material.unit_price_override
  )
  from public.materials material
  left join lateral (
    select public.material_model_snapshot(material.model_id) as snapshot
  ) model_config on true
  left join public.material_safety_checklists material_checklist
    on material_checklist.material_id = material.id
  left join public.material_capital_sources capital_source
    on capital_source.id = material.capital_source_id
  where material.id = p_id
$function$;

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
  v_has_manufactured_date boolean := p_values ? 'manufacturedDate';
  v_has_expiry_date boolean := p_values ? 'expiryDate';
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

  if v_has_asset_type or v_asset_type is not null or v_has_manufactured_date or v_has_expiry_date then
    update public.materials material
    set asset_type = coalesce(v_asset_type, material.asset_type),
        manufactured_date = case
          when v_has_manufactured_date
            then nullif(p_values ->> 'manufacturedDate', '')::date
          else material.manufactured_date
        end,
        expiry_date = case
          when v_has_expiry_date
            then nullif(p_values ->> 'expiryDate', '')::date
          else material.expiry_date
        end
    where material.id = v_material_id
      and (
        material.asset_type is distinct from coalesce(v_asset_type, material.asset_type)
        or (v_has_manufactured_date and material.manufactured_date is distinct from nullif(p_values ->> 'manufacturedDate', '')::date)
        or (v_has_expiry_date and material.expiry_date is distinct from nullif(p_values ->> 'expiryDate', '')::date)
      );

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
          manufactured_date = nullif(v_item->>'manufacturedDate', '')::date,
          expiry_date = nullif(v_item->>'expiryDate', '')::date,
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

notify pgrst, 'reload schema';
