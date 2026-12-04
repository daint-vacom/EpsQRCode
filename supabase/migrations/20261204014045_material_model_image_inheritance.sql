alter table public.materials
  add column use_model_images boolean not null default true;

create or replace function public.material_json(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'id', material.id, 'code', material.code, 'modelId', material.model_id,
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
    'ownerSnapshot', material.owner_snapshot, 'borrowerPartyId', material.borrower_party_id,
    'borrowerSnapshot', nullif(material.borrower_snapshot, '{}'::jsonb),
    'condition', material.condition, 'note', material.note, 'status', material.status,
    'isActive', material.is_active, 'activeLoanHandoverId', material.active_loan_handover_id,
    'reservedHandoverId', material.reserved_handover_id,
    'reservationStatus', material.reservation_status, 'version', material.version,
    'createdAt', material.created_at, 'updatedAt', material.updated_at,
    'publicDisplaySettings', material.public_display_settings,
    'placedIntoServiceDate', material.placed_into_service_date,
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

alter function public.get_material(uuid) rename to get_material_base;
revoke all on function public.get_material_base(uuid)
  from public, anon, authenticated;

create function public.get_material(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_material jsonb;
  v_model_images jsonb;
begin
  v_material := public.get_material_base(p_id);
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', image.id,
    'storagePath', image.storage_path,
    'externalUrl', image.external_url,
    'sortOrder', image.sort_order,
    'isCover', image.is_cover
  ) order by image.sort_order, image.id), '[]'::jsonb)
  into v_model_images
  from public.materials material
  join public.material_model_images image
    on image.model_id = material.model_id
  where material.id = p_id;
  return jsonb_set(v_material, '{modelImages}', v_model_images, true);
end;
$function$;
revoke all on function public.get_material(uuid)
  from public, anon, authenticated;
grant execute on function public.get_material(uuid)
  to authenticated;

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
begin
  if jsonb_typeof(p_values -> 'unit') is distinct from 'string' then
    raise exception 'Material unit must be text' using errcode = '22023';
  end if;
  v_material_id := public.save_material_with_inspection_settings_base(
    p_id,
    p_expected_version,
    p_values,
    p_public_display_settings,
    p_public_specification_settings
  );
  update public.materials material
  set model_snapshot = jsonb_set(
        material.model_snapshot,
        '{unit}',
        to_jsonb(btrim(p_values ->> 'unit')),
        true
      ),
      use_model_images = coalesce(
        (p_values ->> 'useModelImages')::boolean,
        material.use_model_images
      )
  where material.id = v_material_id;
  update public.material_history history
  set to_state = public.material_json(v_material_id)
  where history.id = (
    select latest.id
    from public.material_history latest
    where latest.material_id = v_material_id
    order by latest.created_at desc, latest.id desc
    limit 1
  );
  return v_material_id;
end;
$function$;
revoke all on function public.save_material_with_inspection_settings(
  uuid, integer, jsonb, jsonb, jsonb
) from public, anon;
grant execute on function public.save_material_with_inspection_settings(
  uuid, integer, jsonb, jsonb, jsonb
) to authenticated;

alter function public.get_material_public_detail(uuid)
  rename to get_material_public_detail_base;
revoke all on function public.get_material_public_detail_base(uuid)
  from public, anon, authenticated;

create function public.get_material_public_detail(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
  v_use_model_images boolean;
  v_images jsonb;
begin
  v_result := public.get_material_public_detail_base(p_id);
  if v_result is null
      or v_result -> 'basicInfo' is null
      or v_result -> 'basicInfo' = 'null'::jsonb then
    return v_result;
  end if;

  select material.use_model_images
  into v_use_model_images
  from public.materials material
  where material.id = p_id;

  with own_images as (
    select
      image.id,
      image.storage_bucket,
      image.storage_path,
      image.external_url,
      image.sort_order,
      image.is_cover
    from public.material_images image
    where image.material_id = p_id
      and image.storage_bucket is distinct from 'material-model-images'
  ),
  own_cover as (
    select coalesce(bool_or(image.is_cover), false) as has_cover
    from own_images image
  ),
  display_images as (
    select
      image.id,
      image.storage_bucket,
      image.storage_path,
      image.external_url,
      image.sort_order,
      image.is_cover,
      0 as source_order
    from own_images image
    union all
    select
      image.id,
      'material-model-images'::text as storage_bucket,
      image.storage_path,
      image.external_url,
      image.sort_order,
      image.is_cover and not own_cover.has_cover as is_cover,
      1 as source_order
    from public.materials material
    join public.material_model_images image
      on image.model_id = material.model_id
    cross join own_cover
    where material.id = p_id
      and coalesce(v_use_model_images, false)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', image.id,
    'storageBucket', image.storage_bucket,
    'storagePath', image.storage_path,
    'externalUrl', image.external_url,
    'sortOrder', image.sort_order,
    'isCover', image.is_cover
  ) order by image.is_cover desc, image.source_order, image.sort_order, image.id), '[]'::jsonb)
  into v_images
  from display_images image;

  return jsonb_set(v_result, '{basicInfo,images}', v_images, true);
end;
$function$;
revoke all on function public.get_material_public_detail(uuid)
  from public, anon, authenticated;
grant execute on function public.get_material_public_detail(uuid)
  to anon, authenticated;

notify pgrst, 'reload schema';
