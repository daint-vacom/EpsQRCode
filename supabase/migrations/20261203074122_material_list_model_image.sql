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
