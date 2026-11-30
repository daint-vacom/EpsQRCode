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
    p_id,
    p_code,
    p_name,
    p_group_id,
    p_description,
    p_requires_inspection,
    p_inspection_interval_value,
    p_inspection_interval_unit,
    p_skip_initial_inspection,
    p_use_group_safety_inspection_checklist,
    p_specifications,
    p_images,
    p_public_display_settings,
    p_external_codes,
    p_safety_inspection_checklist,
    p_manufacturer,
    p_unit,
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

    perform public.save_material_safety_inspection_type_config(
      'model',
      v_model_id,
      (v_config ->> 'typeId')::uuid,
      nullif(pg_catalog.btrim(v_config ->> 'name'), ''),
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

    perform public.save_material_safety_inspection_type_config(
      'material',
      v_material_id,
      (v_config ->> 'typeId')::uuid,
      nullif(pg_catalog.btrim(v_config ->> 'name'), ''),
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
