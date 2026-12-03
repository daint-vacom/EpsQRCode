update public.materials
set public_display_settings = public_display_settings
  || jsonb_build_object('safetyInspection', false)
where not (public_display_settings ? 'safetyInspection');

update public.material_models
set public_display_settings = public_display_settings
  || jsonb_build_object('safetyInspection', false)
where not (public_display_settings ? 'safetyInspection');

alter table public.materials
  alter column public_display_settings set default
    '{"basicInfo": false, "specifications": false, "safetyInspection": false}'::jsonb,
  drop constraint materials_public_display_settings_valid,
  add constraint materials_public_display_settings_valid check (
    jsonb_typeof(public_display_settings) = 'object'
    and jsonb_typeof(public_display_settings -> 'basicInfo') = 'boolean'
    and jsonb_typeof(public_display_settings -> 'specifications') = 'boolean'
    and jsonb_typeof(public_display_settings -> 'safetyInspection') = 'boolean'
  );

alter table public.material_models
  alter column public_display_settings set default
    '{"basicInfo": false, "specifications": false, "safetyInspection": false}'::jsonb,
  drop constraint material_models_public_display_settings_valid,
  add constraint material_models_public_display_settings_valid check (
    jsonb_typeof(public_display_settings) = 'object'
    and jsonb_typeof(public_display_settings -> 'basicInfo') = 'boolean'
    and jsonb_typeof(public_display_settings -> 'specifications') = 'boolean'
    and jsonb_typeof(public_display_settings -> 'safetyInspection') = 'boolean'
  );

create or replace function public.get_material_public_detail(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  select jsonb_build_object(
    'basicInfo', case when material.public_display_settings ->> 'basicInfo' = 'true' then
      jsonb_build_object(
        'code', material.code,
        'name', coalesce(nullif(btrim(material.name_override), ''), material.model_snapshot ->> 'name'),
        'description', coalesce(nullif(btrim(material.description_override), ''), material.model_snapshot ->> 'description', ''),
        'condition', material.condition,
        'status', material.status,
        'note', material.note,
        'groupName', (
          select material_group.name
          from public.material_groups material_group
          where material_group.id = nullif(material.model_snapshot ->> 'groupId', '')::uuid
        ),
        'ownerName', nullif(material.owner_snapshot ->> 'name', ''),
        'representativeName', nullif(material.owner_snapshot ->> 'representativeName', ''),
        'images', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', image.id,
            'storageBucket', image.storage_bucket,
            'storagePath', image.storage_path,
            'externalUrl', image.external_url,
            'sortOrder', image.sort_order,
            'isCover', image.is_cover
          ) order by image.sort_order, image.id)
          from public.material_images image
          where image.material_id = material.id
        ), '[]'::jsonb),
        'lastPrintedLabel', (
          select jsonb_build_object(
            'widthMm', preference.template_snapshot -> 'widthMm',
            'heightMm', preference.template_snapshot -> 'heightMm',
            'previewSvg', preference.preview_svg
          )
          from public.material_last_label_templates preference
          where preference.material_id = material.id
            and preference.preview_svg is not null
            and preference.template_snapshot ? 'widthMm'
            and preference.template_snapshot ? 'heightMm'
        )
      )
      else null end,
    'specifications', case
      when material.public_display_settings ->> 'specifications' = 'true' then
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', specification.value -> 'id',
          'name', specification.value -> 'name',
          'dataType', specification.value -> 'dataType',
          'isList', specification.value -> 'isList',
          'values', coalesce(
            material.specification_overrides -> (specification.value ->> 'id'),
            specification.value -> 'values', '[]'::jsonb
          ),
          'valueLabels', coalesce(
            material.specification_override_labels -> (specification.value ->> 'id'),
            specification.value -> 'valueLabels', '[]'::jsonb
          )
        ) order by specification.ordinality)
        from jsonb_array_elements(
          coalesce(material.model_snapshot -> 'specifications', '[]'::jsonb)
          || coalesce(material.model_snapshot -> 'customSpecifications', '[]'::jsonb)
        ) with ordinality as specification(value, ordinality)
        where coalesce(
          material.public_specification_settings ->> (specification.value ->> 'id'),
          specification.value ->> 'isPublic'
        ) = 'true'
          and not (coalesce(material.model_snapshot -> 'hiddenSpecificationIds', '[]'::jsonb) ? (specification.value ->> 'id'))
      ), '[]'::jsonb)
      else null end,
    'safetyInspection', case
      when material.public_display_settings ->> 'safetyInspection' = 'true' then
        jsonb_build_object(
          'schedules', coalesce((
            select jsonb_agg(jsonb_build_object(
              'typeId', config.type_id,
              'typeName', config.name,
              'enabled', config.enabled,
              'intervalValue', config.interval_value,
              'intervalUnit', config.interval_unit,
              'nextDueDate', case when config.enabled then schedule.due_date else null end,
              'daysRemaining', case
                when config.enabled and schedule.due_date is not null
                  then schedule.due_date - v_today
                else null
              end,
              'status', case
                when not config.enabled then 'disabled'
                when active.id is not null then 'in_progress'
                when schedule.due_date is null then 'not_scheduled'
                when schedule.due_date <= v_today then 'due'
                else 'upcoming'
              end
            ) order by config.name, config.type_id)
            from private.effective_material_safety_inspection_types(material.id) config
            left join public.material_safety_inspection_schedules schedule
              on schedule.material_id = material.id
              and schedule.type_id = config.type_id
            left join lateral (
              select inspection.id
              from public.material_safety_inspections inspection
              where inspection.material_id = material.id
                and inspection.inspection_type_id = config.type_id
                and inspection.status = 'in_progress'
              order by inspection.created_at, inspection.id
              limit 1
            ) active on true
          ), '[]'::jsonb),
          'history', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', inspection.id,
              'typeName', inspection.inspection_type_name_snapshot,
              'inspectedAt', inspection.inspected_at,
              'result', inspection.overall_result
            ) order by inspection.inspected_at desc, inspection.id desc)
            from public.material_safety_inspections inspection
            where inspection.material_id = material.id
              and inspection.status = 'completed'
          ), '[]'::jsonb)
        )
      else null end
  ) into v_result
  from public.materials material
  where material.id = p_id
    and material.is_active
    and (
      material.public_display_settings ->> 'basicInfo' = 'true'
      or material.public_display_settings ->> 'specifications' = 'true'
      or material.public_display_settings ->> 'safetyInspection' = 'true'
    );

  return v_result;
end;
$$;

revoke all on function public.get_material_public_detail(uuid)
  from public, anon, authenticated;
grant execute on function public.get_material_public_detail(uuid)
  to anon, authenticated;

notify pgrst, 'reload schema';
