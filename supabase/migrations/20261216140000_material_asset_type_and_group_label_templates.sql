-- Separate asset classification (fixed_asset / tool_equipment) from technical
-- material_groups and add two-way recommended QR label template configuration.

alter table public.materials
  add column if not exists asset_type text;

alter table public.materials
  drop constraint if exists materials_asset_type_check;

alter table public.materials
  add constraint materials_asset_type_check
  check (asset_type is null or asset_type in ('fixed_asset', 'tool_equipment'));

create index if not exists materials_asset_type_idx
  on public.materials (asset_type)
  where asset_type is not null;

alter table public.material_label_templates
  add column if not exists recommended_asset_types text[] not null default '{}'::text[],
  add column if not exists default_asset_types text[] not null default '{}'::text[];

alter table public.material_label_templates
  drop constraint if exists material_label_templates_recommended_asset_types_check,
  drop constraint if exists material_label_templates_default_asset_types_check,
  drop constraint if exists material_label_templates_default_subset_recommended_check;

alter table public.material_label_templates
  add constraint material_label_templates_recommended_asset_types_check
    check (recommended_asset_types <@ array['fixed_asset', 'tool_equipment']::text[]),
  add constraint material_label_templates_default_asset_types_check
    check (default_asset_types <@ array['fixed_asset', 'tool_equipment']::text[]),
  add constraint material_label_templates_default_subset_recommended_check
    check (default_asset_types <@ recommended_asset_types);

drop policy if exists material_label_templates_view on public.material_label_templates;
create policy material_label_templates_view on public.material_label_templates
  for select to authenticated
  using (
    public.has_permission('materials:material:view')
    or public.has_permission('material_catalog:material_group:view')
    or public.has_permission('material_catalog:material_group:manage')
  );

create table if not exists public.material_group_label_templates (
  group_id uuid not null references public.material_groups(id) on delete cascade,
  template_id uuid not null references public.material_label_templates(id) on delete cascade,
  is_default boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (group_id, template_id)
);

create unique index if not exists material_group_label_templates_one_default_idx
  on public.material_group_label_templates (group_id)
  where is_default;

create index if not exists material_group_label_templates_template_idx
  on public.material_group_label_templates (template_id);

alter table public.material_group_label_templates enable row level security;

drop policy if exists material_group_label_templates_select on public.material_group_label_templates;
create policy material_group_label_templates_select on public.material_group_label_templates
  for select to authenticated
  using (auth.uid() is not null);

drop policy if exists material_group_label_templates_manage on public.material_group_label_templates;
create policy material_group_label_templates_manage on public.material_group_label_templates
  for all to authenticated
  using (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('materials:material:manage')
  )
  with check (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('materials:material:manage')
  );

revoke all on public.material_group_label_templates from public, anon, authenticated;
grant select, insert, update, delete on public.material_group_label_templates to authenticated;

create or replace function private.normalize_material_asset_type(p_value text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_normalized text := nullif(pg_catalog.btrim(p_value), '');
begin
  if v_normalized is null then
    return null;
  end if;
  if v_normalized not in ('fixed_asset', 'tool_equipment') then
    raise exception 'Invalid material asset type: %', v_normalized
      using errcode = '22023';
  end if;
  return v_normalized;
end;
$$;

revoke all on function private.normalize_material_asset_type(text)
  from public, anon, authenticated;

create or replace function private.normalize_material_asset_type_array(p_values jsonb)
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_result text[] := '{}'::text[];
  v_item text;
begin
  if p_values is null or pg_catalog.jsonb_typeof(p_values) = 'null' then
    return '{}'::text[];
  end if;
  if pg_catalog.jsonb_typeof(p_values) is distinct from 'array' then
    raise exception 'Asset type list must be a JSON array' using errcode = '22023';
  end if;
  for v_item in
    select pg_catalog.btrim(value)
    from pg_catalog.jsonb_array_elements_text(p_values)
  loop
    v_item := private.normalize_material_asset_type(v_item);
    if v_item is not null and not (v_item = any(v_result)) then
      v_result := pg_catalog.array_append(v_result, v_item);
    end if;
  end loop;
  return v_result;
end;
$$;

revoke all on function private.normalize_material_asset_type_array(jsonb)
  from public, anon, authenticated;

create or replace function public.list_material_group_label_templates()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'groupId', link.group_id,
        'templateId', link.template_id,
        'isDefault', link.is_default
      )
      order by link.group_id, link.is_default desc, link.template_id
    )
    from public.material_group_label_templates link
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.list_material_group_label_templates()
  from public, anon;
grant execute on function public.list_material_group_label_templates()
  to authenticated;

drop function if exists public.save_material_group_with_safety_inspection_configs(
  text, uuid, text, text, uuid, text, jsonb, jsonb, jsonb
);

create or replace function public.save_material_group_with_safety_inspection_configs(
  p_operation text,
  p_group_id uuid,
  p_code text,
  p_name text,
  p_parent_id uuid,
  p_description text,
  p_specifications jsonb,
  p_safety_inspection_checklist jsonb,
  p_inspection_configs jsonb,
  p_recommended_label_template_ids uuid[] default null,
  p_default_label_template_id uuid default null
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
  v_template_ids uuid[];
  v_template_id uuid;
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

  if p_recommended_label_template_ids is not null or p_default_label_template_id is not null then
    select coalesce(pg_catalog.array_agg(distinct id) filter (where id is not null), '{}'::uuid[])
    into v_template_ids
    from unnest(
      coalesce(p_recommended_label_template_ids, '{}'::uuid[])
      || case
        when p_default_label_template_id is not null then array[p_default_label_template_id]
        else '{}'::uuid[]
      end
    ) as entry(id);

    if exists (
      select 1
      from unnest(v_template_ids) as selected(id)
      where not exists (
        select 1 from public.material_label_templates template
        where template.id = selected.id
      )
    ) then
      raise exception 'A recommended label template does not exist' using errcode = '22023';
    end if;

    delete from public.material_group_label_templates
    where group_id = p_group_id
      and not (template_id = any(v_template_ids));

    update public.material_group_label_templates
    set is_default = false
    where group_id = p_group_id
      and is_default
      and template_id is distinct from p_default_label_template_id;

    foreach v_template_id in array v_template_ids loop
      insert into public.material_group_label_templates (group_id, template_id, is_default)
      values (p_group_id, v_template_id, v_template_id is not distinct from p_default_label_template_id)
      on conflict (group_id, template_id) do update
      set is_default = excluded.is_default;
    end loop;
  end if;

  return p_group_id;
end;
$$;

revoke all on function public.save_material_group_with_safety_inspection_configs(
  text, uuid, text, text, uuid, text, jsonb, jsonb, jsonb, uuid[], uuid
) from public, anon;
grant execute on function public.save_material_group_with_safety_inspection_configs(
  text, uuid, text, text, uuid, text, jsonb, jsonb, jsonb, uuid[], uuid
) to authenticated;

create or replace function private.material_label_template_json(
  p_template public.material_label_templates
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'id', p_template.id,
    'name', p_template.name,
    'description', p_template.description,
    'widthMm', p_template.width_mm,
    'heightMm', p_template.height_mm,
    'design', p_template.design,
    'isDefault', p_template.is_default,
    'isActive', p_template.is_active,
    'recommendedAssetTypes', coalesce(pg_catalog.to_jsonb(p_template.recommended_asset_types), '[]'::jsonb),
    'defaultAssetTypes', coalesce(pg_catalog.to_jsonb(p_template.default_asset_types), '[]'::jsonb),
    'recommendedGroupIds', coalesce((
      select pg_catalog.jsonb_agg(link.group_id order by link.group_id)
      from public.material_group_label_templates link
      where link.template_id = p_template.id
    ), '[]'::jsonb),
    'defaultGroupIds', coalesce((
      select pg_catalog.jsonb_agg(link.group_id order by link.group_id)
      from public.material_group_label_templates link
      where link.template_id = p_template.id and link.is_default
    ), '[]'::jsonb),
    'createdAt', p_template.created_at,
    'updatedAt', p_template.updated_at
  );
$$;

revoke all on function private.material_label_template_json(public.material_label_templates)
  from public, anon, authenticated;

create or replace function public.list_material_label_templates()
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null or not (
    public.has_permission('materials:material:view')
    or public.has_permission('material_catalog:material_group:view')
    or public.has_permission('material_catalog:material_group:manage')
  ) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền xem mẫu nhãn vật tư.';
  end if;

  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(
        private.material_label_template_json(template)
        order by template.is_active desc, template.is_default desc,
          lower(template.name) collate "vi-x-icu", template.id
      )
      from public.material_label_templates template
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.save_material_label_template(
  p_id uuid,
  p_payload jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_template public.material_label_templates%rowtype;
  v_name text := nullif(btrim(p_payload->>'name'), '');
  v_width numeric := (p_payload->>'widthMm')::numeric;
  v_height numeric := (p_payload->>'heightMm')::numeric;
  v_default boolean := coalesce((p_payload->>'isDefault')::boolean, false);
  v_active boolean := coalesce((p_payload->>'isActive')::boolean, true);
  v_design jsonb := coalesce(p_payload->'design', '{"version":1,"objects":[]}'::jsonb);
  v_recommended_asset_types text[] := '{}'::text[];
  v_default_asset_types text[] := '{}'::text[];
  v_asset_type text;
  v_recommended_group_ids uuid[] := '{}'::uuid[];
  v_default_group_ids uuid[] := '{}'::uuid[];
  v_has_group_links boolean := (p_payload ? 'recommendedGroupIds') or (p_payload ? 'defaultGroupIds');
  v_has_default_groups boolean := p_payload ? 'defaultGroupIds';
  v_group_id uuid;
begin
  if auth.uid() is null or not public.has_permission('materials:material:manage') then
    raise exception using errcode = '42501', message = 'Bạn không có quyền quản lý mẫu nhãn vật tư.';
  end if;
  if v_name is null then
    raise exception using errcode = '22023', message = 'Tên mẫu nhãn không được để trống.';
  end if;
  if v_width not between 20 and 200 or v_height not between 10 and 120 then
    raise exception using errcode = '22023', message = 'Kích thước mẫu nhãn nằm ngoài giới hạn cho phép.';
  end if;
  if jsonb_typeof(v_design) <> 'object' then
    raise exception using errcode = '22023', message = 'Bố cục mẫu nhãn không hợp lệ.';
  end if;

  if p_payload ? 'recommendedAssetTypes' then
    v_recommended_asset_types := private.normalize_material_asset_type_array(p_payload->'recommendedAssetTypes');
  elsif p_id is not null then
    select coalesce(template.recommended_asset_types, '{}'::text[])
    into v_recommended_asset_types
    from public.material_label_templates template
    where template.id = p_id;
  end if;

  if p_payload ? 'defaultAssetTypes' then
    v_default_asset_types := private.normalize_material_asset_type_array(p_payload->'defaultAssetTypes');
  elsif p_id is not null then
    select coalesce(template.default_asset_types, '{}'::text[])
    into v_default_asset_types
    from public.material_label_templates template
    where template.id = p_id;
  end if;

  if not v_active then
    v_default_asset_types := '{}'::text[];
  else
    foreach v_asset_type in array v_default_asset_types loop
      if not (v_asset_type = any(v_recommended_asset_types)) then
        v_recommended_asset_types := array_append(v_recommended_asset_types, v_asset_type);
      end if;
      update public.material_label_templates
      set default_asset_types = array_remove(default_asset_types, v_asset_type),
          updated_by = auth.uid(),
          updated_at = timezone('utc', now())
      where id is distinct from p_id
        and v_asset_type = any(default_asset_types);
    end loop;
  end if;

  if v_default and v_active then
    update public.material_label_templates
    set is_default = false, updated_by = auth.uid(), updated_at = timezone('utc', now())
    where is_default and is_active and id is distinct from p_id;
  end if;

  if p_id is null then
    insert into public.material_label_templates
      (
        name, description, width_mm, height_mm, design, is_default, is_active,
        recommended_asset_types, default_asset_types, created_by, updated_by
      )
    values
      (
        v_name, nullif(btrim(p_payload->>'description'), ''), v_width, v_height,
        v_design, v_default and v_active, v_active,
        v_recommended_asset_types, v_default_asset_types, auth.uid(), auth.uid()
      )
    returning * into v_template;
  else
    update public.material_label_templates
    set name = v_name,
        description = nullif(btrim(p_payload->>'description'), ''),
        width_mm = v_width,
        height_mm = v_height,
        design = v_design,
        is_default = v_default and v_active,
        is_active = v_active,
        recommended_asset_types = v_recommended_asset_types,
        default_asset_types = v_default_asset_types,
        updated_by = auth.uid(),
        updated_at = timezone('utc', now())
    where id = p_id
    returning * into v_template;
    if not found then
      raise exception using errcode = 'P0002', message = 'Không tìm thấy mẫu nhãn.';
    end if;
  end if;

  if v_has_group_links then
    if jsonb_typeof(coalesce(p_payload->'recommendedGroupIds', '[]'::jsonb)) is distinct from 'array'
      or jsonb_typeof(coalesce(p_payload->'defaultGroupIds', '[]'::jsonb)) is distinct from 'array' then
      raise exception using errcode = '22023', message = 'Danh sách nhóm khuyên dùng không hợp lệ.';
    end if;

    select coalesce(array_agg(distinct value::uuid), '{}'::uuid[])
    into v_default_group_ids
    from jsonb_array_elements_text(coalesce(p_payload->'defaultGroupIds', '[]'::jsonb));

    select coalesce(array_agg(distinct id), '{}'::uuid[])
    into v_recommended_group_ids
    from (
      select value::uuid as id
      from jsonb_array_elements_text(coalesce(p_payload->'recommendedGroupIds', '[]'::jsonb))
      union
      select unnest(v_default_group_ids) as id
    ) combined;

    if exists (
      select 1 from unnest(v_recommended_group_ids) selected(id)
      where not exists (select 1 from public.material_groups grp where grp.id = selected.id)
    ) then
      raise exception using errcode = '22023', message = 'Nhóm vật tư khuyên dùng không tồn tại.';
    end if;

    delete from public.material_group_label_templates
    where template_id = v_template.id
      and not (group_id = any(v_recommended_group_ids));

    if cardinality(v_default_group_ids) > 0 then
      update public.material_group_label_templates
      set is_default = false
      where group_id = any(v_default_group_ids)
        and template_id is distinct from v_template.id
        and is_default;
    end if;

    foreach v_group_id in array v_recommended_group_ids loop
      insert into public.material_group_label_templates (group_id, template_id, is_default)
      values (v_group_id, v_template.id, v_group_id = any(v_default_group_ids))
      on conflict (group_id, template_id) do update
      set is_default = case
        when v_group_id = any(v_default_group_ids) then true
        when v_has_default_groups then false
        else public.material_group_label_templates.is_default
      end;
    end loop;
  end if;

  if not exists (
    select 1 from public.material_label_templates
    where is_active and is_default
  ) then
    update public.material_label_templates
    set is_default = true, updated_by = auth.uid(), updated_at = timezone('utc', now())
    where id = (
      select id from public.material_label_templates
      where is_active
      order by updated_at desc, id
      limit 1
    );
  end if;

  select * into v_template from public.material_label_templates where id = v_template.id;
  return private.material_label_template_json(v_template);
end;
$$;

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

alter function public.get_material_public_detail(uuid)
  rename to get_material_public_detail_with_model_images;

revoke all on function public.get_material_public_detail_with_model_images(uuid)
  from public, anon, authenticated;

create or replace function public.get_material_public_detail(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
  v_asset_type text;
begin
  v_result := public.get_material_public_detail_with_model_images(p_id);
  if v_result is not null
    and pg_catalog.jsonb_typeof(v_result -> 'basicInfo') = 'object' then
    select material.asset_type
    into v_asset_type
    from public.materials material
    where material.id = p_id;
    v_result := pg_catalog.jsonb_set(
      v_result,
      '{basicInfo,assetType}',
      pg_catalog.to_jsonb(v_asset_type),
      true
    );
  end if;
  return v_result;
end;
$function$;

revoke all on function public.get_material_public_detail(uuid)
  from public;
grant execute on function public.get_material_public_detail(uuid)
  to anon, authenticated;

create or replace function private.filtered_materials(p_filters jsonb)
returns setof public.materials
language sql
stable
as $$
  with visibility_context as materialized (
    select * from private.current_material_visibility_context()
  ), excluded_ids as materialized (
    select entry.id::uuid
    from jsonb_array_elements_text(coalesce(nullif(p_filters->'excludedMaterialIds', 'null'::jsonb), '[]'::jsonb)) as entry(id)
  ), filters as (
    select
      nullif(p_filters->>'ownerPartyId', '')::uuid as owner_id,
      nullif(p_filters->>'ownerCatalogId', '') as owner_catalog,
      nullif(p_filters->>'ownerScopePartyId', '')::uuid as owner_scope,
      nullif(p_filters->>'borrowerScopePartyId', '')::uuid as borrower_scope,
      nullif(btrim(p_filters->>'ownerName'), '') as owner_name,
      nullif(btrim(p_filters->>'borrowerName'), '') as borrower_name,
      nullif(p_filters->>'scanState', '') as scan_state,
      nullif(p_filters->>'assetType', '') as asset_type,
      p_filters->'modelIds' as model_ids,
      p_filters->'statuses' as statuses,
      p_filters->'scanStates' as scan_states,
      p_filters->'assetTypes' as asset_types,
      nullif(p_filters->>'groupKey', '') as group_key,
      coalesce((p_filters->'groupBy'->>'owner')::boolean, true) as by_owner,
      coalesce((p_filters->'groupBy'->>'condition')::boolean, false) as by_condition
  ), receipt_scope as materialized (
    select exists (
      select 1
      from public.material_receipts receipt
      where receipt.id = nullif(p_filters->>'receiptId', '')::uuid
        and exists (
          select 1
          from public.material_custodians party
          where party.is_active and party.type <> 'warehouse'
            and private.can_request_material_receipt(receipt.id, party.id)
        )
    ) as can_request
  )
  select material.*
  from public.materials material
  cross join visibility_context visibility
  cross join filters f
  cross join receipt_scope request_scope
  where (
      visibility.can_view_all
      or coalesce(
        material.owner_party_id,
        nullif(material.owner_snapshot->>'scopePartyId', '')::uuid
      ) = any(visibility.visible_party_ids)
      or (
        material.status = 'loaned'
        and coalesce(
          material.borrower_party_id,
          nullif(material.borrower_snapshot->>'scopePartyId', '')::uuid
        ) = any(visibility.visible_party_ids)
      )
      or (
        request_scope.can_request
        and material.is_active
        and material.status = 'available'
        and material.borrower_party_id is null
        and material.active_loan_handover_id is null
        and material.reserved_handover_id is null
        and exists (
          select 1
          from public.material_receipt_items item
          join public.material_receipts receipt on receipt.id = item.receipt_id
          where item.receipt_id = nullif(p_filters->>'receiptId', '')::uuid
            and item.material_id = material.id
            and item.status = 'active'
            and receipt.status = 'handover'
            and receipt.warehouse_id = material.owner_party_id
        )
      )
    )
    and (nullif(p_filters->>'id', '') is null or material.id = (p_filters->>'id')::uuid)
    and not exists (select 1 from excluded_ids excluded where excluded.id = material.id)
    and (not coalesce((p_filters->>'excludeReserved')::boolean, false)
      or material.reserved_handover_id is null
      or material.reserved_handover_id = nullif(p_filters->>'allowReservedByHandoverId', '')::uuid)
    and (nullif(p_filters->>'modelId', '') is null or material.model_id = (p_filters->>'modelId')::uuid)
    and (
      f.model_ids is null
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(f.model_ids) = 'array' then f.model_ids
            else '[]'::jsonb
          end
        ) as selected_model(model_id)
        where material.model_id = selected_model.model_id::uuid
      )
    )
    and (nullif(p_filters->>'groupId', '') is null or material.model_snapshot->>'groupId' = p_filters->>'groupId')
    and (
      p_filters->'groupIds' is null
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(p_filters->'groupIds') = 'array'
              then p_filters->'groupIds'
            else '[]'::jsonb
          end
        ) as selected_group(group_id)
        where material.model_snapshot->>'groupId' = selected_group.group_id
      )
    )
    and (f.owner_id is null or material.owner_party_id = f.owner_id
      or material.owner_snapshot->>'departmentId' = f.owner_id::text
      or material.owner_snapshot->>'teamId' = f.owner_id::text
      or material.owner_snapshot->>'employeeId' = f.owner_id::text)
    and (f.owner_scope is null or (material.owner_party_id is null
      and material.owner_snapshot->>'kind' = 'other'
      and nullif(material.owner_snapshot->>'scopePartyId', '')::uuid = f.owner_scope
      and (f.owner_name is null or lower(btrim(material.owner_snapshot->>'name')) = lower(f.owner_name))))
    and (f.owner_catalog is null
      or material.owner_snapshot->>'sourceId' = f.owner_catalog
      or material.owner_snapshot->>'departmentSourceId' = f.owner_catalog
      or material.owner_snapshot->>'teamSourceId' = f.owner_catalog
      or material.owner_snapshot->>'employeeSourceId' = f.owner_catalog
      or material.owner_snapshot->>'externalOrganizationId' = f.owner_catalog
      or material.owner_snapshot->>'warehouseId' = f.owner_catalog)
    and (nullif(p_filters->>'borrowerPartyId', '') is null
      or material.borrower_party_id = (p_filters->>'borrowerPartyId')::uuid)
    and (f.borrower_scope is null or (material.borrower_party_id is null
      and material.borrower_snapshot->>'type' = 'other'
      and nullif(material.borrower_snapshot->>'scopePartyId', '')::uuid = f.borrower_scope
      and (f.borrower_name is null or lower(btrim(material.borrower_snapshot->>'name')) = lower(f.borrower_name))))
    and (nullif(p_filters->>'status', '') is null or material.status = p_filters->>'status')
    and (
      f.statuses is null
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(f.statuses) = 'array' then f.statuses
            else '[]'::jsonb
          end
        ) as selected_status(status)
        where material.status::text = selected_status.status
      )
    )
    and (nullif(p_filters->>'condition', '') is null or material.condition = p_filters->>'condition')
    and (
      f.asset_type is null
      or (f.asset_type = 'unassigned' and material.asset_type is null)
      or material.asset_type = f.asset_type
    )
    and (
      f.asset_types is null
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(f.asset_types) = 'array' then f.asset_types
            else '[]'::jsonb
          end
        ) as selected_asset(asset_type)
        where (selected_asset.asset_type = 'unassigned' and material.asset_type is null)
          or material.asset_type = selected_asset.asset_type
      )
    )
    and (nullif(p_filters->>'search', '') is null or concat_ws(' ', material.code, material.serial_number,
      material.name_override, material.model_snapshot->>'name') ilike '%' || btrim(p_filters->>'search') || '%')
    and (nullif(p_filters->>'updatedFrom', '') is null or material.updated_at >= (p_filters->>'updatedFrom')::timestamptz)
    and (nullif(p_filters->>'updatedTo', '') is null or material.updated_at < (p_filters->>'updatedTo')::timestamptz + interval '1 day')
    and (nullif(p_filters->>'isActive', '') is null or material.is_active = (p_filters->>'isActive')::boolean)
    and (nullif(p_filters->>'ownerKind', '') is null or material.owner_snapshot->>'kind' = p_filters->>'ownerKind')
    and (
      f.scan_states is null
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(f.scan_states) = 'array' then f.scan_states
            else '[]'::jsonb
          end
        ) as selected_scan(scan_state)
        where (selected_scan.scan_state = 'scanned' and exists (
          select 1 from public.material_qr_scan_counts scan
          where scan.material_id = material.id and scan.scan_count > 0
        ))
        or (selected_scan.scan_state = 'not_scanned' and not exists (
          select 1 from public.material_qr_scan_counts scan
          where scan.material_id = material.id and scan.scan_count > 0
        ))
      )
    )
    and (
      f.scan_state is null
      or (f.scan_state = 'scanned' and exists (
        select 1 from public.material_qr_scan_counts scan
        where scan.material_id = material.id and scan.scan_count > 0
      ))
      or (f.scan_state = 'not_scanned' and not exists (
        select 1 from public.material_qr_scan_counts scan
        where scan.material_id = material.id and scan.scan_count > 0
      ))
    )
    and (nullif(p_filters->>'receiptId', '') is null or exists (
      select 1
      from public.material_receipt_items item
      join public.material_receipts receipt on receipt.id = item.receipt_id
      where item.receipt_id = (p_filters->>'receiptId')::uuid
        and item.material_id = material.id
        and item.status = 'active'
        and receipt.status = 'handover'
        and receipt.warehouse_id = material.owner_party_id
        and (public.can_view_receipt(receipt.id) or request_scope.can_request)
    ))
    and (p_filters->>'ownerKind' = 'warehouse' or material.owner_snapshot->>'kind' is distinct from 'warehouse')
    and (f.group_key is null or private.material_group_key(
      material.model_id, material.owner_party_id, material.owner_snapshot,
      material.condition, f.by_owner, f.by_condition
    ) = f.group_key);
$$;

revoke all on function private.filtered_materials(jsonb) from public, anon, authenticated;

create or replace function public.list_materials_grouped(p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page integer := greatest(coalesce((p_filters->>'groupPage')::integer, 1), 1);
  v_size integer := least(greatest(coalesce((p_filters->>'groupPageSize')::integer, 25), 1), 100);
  v_by_owner boolean := coalesce((p_filters->'groupBy'->>'owner')::boolean, true);
  v_by_condition boolean := coalesce((p_filters->'groupBy'->>'condition')::boolean, false);
begin
  if auth.uid() is null or not public.has_permission('materials:material:view') then
    raise exception 'Permission denied to view materials' using errcode = '42501';
  end if;

  return (
    with filtered as materialized (
      select
        id, model_id, model_snapshot, owner_party_id, owner_snapshot,
        borrower_party_id, borrower_snapshot, code, serial_number,
        is_active, condition, status, asset_type
      from private.filtered_materials(p_filters - 'groupKey')
    ), receipt_candidates as materialized (
      select material.id as material_id, receipt.id as receipt_id, receipt.code, receipt.created_at
      from filtered material
      join public.material_receipt_items item
        on item.material_id = material.id and item.status = 'active'
      join public.material_receipts receipt
        on receipt.id = item.receipt_id
        and receipt.status = 'handover'
        and receipt.warehouse_id = material.owner_party_id
      where p_filters->>'ownerKind' = 'warehouse'
        and material.status = 'available'
        and public.has_permission('materials:receipt:view')
    ), visible_receipts as materialized (
      select receipt_id
      from (select distinct receipt_id from receipt_candidates) distinct_receipts
      where public.can_view_receipt(receipt_id)
    ), receipt_codes as (
      select distinct on (candidate.material_id) candidate.material_id, candidate.code
      from receipt_candidates candidate
      join visible_receipts visible using (receipt_id)
      order by candidate.material_id, candidate.created_at desc, candidate.receipt_id
    ), projected as (
      select
        private.material_group_key(
          material.model_id, material.owner_party_id, material.owner_snapshot,
          material.condition, v_by_owner, v_by_condition
        ) as group_key,
        material.model_id,
        nullif(btrim(material.model_snapshot->>'name'), '') as model_name,
        nullif(btrim(material.owner_snapshot->>'name'), '') as owner_name,
        nullif(btrim(material.code), '') as material_code,
        nullif(btrim(material.serial_number), '') as serial_number,
        nullif(btrim(material.model_snapshot->>'groupId'), '') as material_group_id,
        nullif(btrim(receipt_codes.code), '') as receipt_code,
        case when material.status = 'loaned'
          then coalesce(
            nullif(btrim(material.borrower_snapshot->>'name'), ''),
            borrower.name, material.borrower_party_id::text
          )
          else nullif(btrim(material.owner_snapshot->>'name'), '')
        end as holder,
        material.is_active::text as is_active,
        material.condition,
        material.status,
        material.asset_type
      from filtered material
      left join public.material_custodians borrower on borrower.id = material.borrower_party_id
      left join receipt_codes on receipt_codes.material_id = material.id
    ), grouped as (
      select
        group_key, model_id, count(*) as quantity,
        min(case status when 'available' then 0 when 'loaned' then 1 else 2 end) as status_order,
        private.material_group_common(count(*), count(model_name), min(model_name), max(model_name)) as model_name,
        private.material_group_common(count(*), count(owner_name), min(owner_name), max(owner_name)) as owner_name,
        private.material_group_common(count(*), count(condition), min(condition), max(condition)) as condition,
        jsonb_build_object(
          'ownerName', private.material_group_common(count(*), count(owner_name), min(owner_name), max(owner_name)),
          'condition', private.material_group_common(count(*), count(condition), min(condition), max(condition)),
          'status', private.material_group_common(count(*), count(status), min(status), max(status)),
          'availability', private.material_group_common(count(*), count(is_active), min(is_active), max(is_active)),
          'code', private.material_group_common(count(*), count(material_code), min(material_code), max(material_code)),
          'serialNumber', private.material_group_common(count(*), count(serial_number), min(serial_number), max(serial_number)),
          'groupId', private.material_group_common(count(*), count(material_group_id), min(material_group_id), max(material_group_id)),
          'receiptCode', private.material_group_common(count(*), count(receipt_code), min(receipt_code), max(receipt_code)),
          'holder', private.material_group_common(count(*), count(holder), min(holder), max(holder)),
          'assetType', private.material_group_common(count(*), count(asset_type), min(asset_type), max(asset_type))
        ) as common
      from projected
      group by group_key, model_id
    ), named as (
      select grouped.*, coalesce(nullif(btrim(model.name), ''), grouped.model_name, '—') as display_name, model.code as model_code
      from grouped
      left join public.material_models model on model.id = grouped.model_id
    ), paged as (
      select *
      from named
      order by status_order, lower(display_name) collate "vi-x-icu",
        lower(owner_name) collate "vi-x-icu", group_key
      offset (v_page::bigint - 1) * v_size limit v_size
    )
    select jsonb_build_object(
      'items', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'groupKey', group_key, 'modelId', model_id, 'modelName', display_name,
            'modelCode', model_code,
            'modelImage', (
              select jsonb_build_object('storagePath', image.storage_path, 'externalUrl', image.external_url)
              from public.material_model_images image
              where image.model_id = paged.model_id and image.is_cover
              order by image.sort_order, image.id
              limit 1
            ),
            'ownerName', owner_name,
            'condition', case when condition <> '…' then condition end,
            'quantity', quantity, 'common', common
          )
          order by status_order, lower(display_name) collate "vi-x-icu",
            lower(owner_name) collate "vi-x-icu", group_key
        )
        from paged
      ), '[]'::jsonb),
      'total', (select count(*) from grouped),
      'page', v_page,
      'pageSize', v_size
    )
  );
end;
$$;

revoke all on function public.list_materials_grouped(jsonb) from public, anon;
grant execute on function public.list_materials_grouped(jsonb) to authenticated;

alter function public.save_material_with_inspection_settings(
  uuid, integer, jsonb, jsonb, jsonb
) rename to save_material_with_inspection_settings_with_unit_images;

revoke all on function public.save_material_with_inspection_settings_with_unit_images(
  uuid, integer, jsonb, jsonb, jsonb
) from public, anon, authenticated;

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
begin
  if p_values ? 'assetType' then
    v_asset_type := private.normalize_material_asset_type(p_values ->> 'assetType');
  end if;

  v_material_id := public.save_material_with_inspection_settings_with_unit_images(
    p_id,
    p_expected_version,
    p_values,
    p_public_display_settings,
    p_public_specification_settings
  );

  if p_values ? 'assetType' then
    update public.materials material
    set asset_type = v_asset_type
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

create or replace function private.validate_material_receipt_representative_asset_type()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset_type text;
begin
  if new.material_values ? 'assetType' then
    v_asset_type := private.normalize_material_asset_type(new.material_values ->> 'assetType');
    new.material_values := pg_catalog.jsonb_set(
      new.material_values,
      '{assetType}',
      pg_catalog.to_jsonb(v_asset_type),
      true
    );
  end if;
  return new;
end;
$$;

revoke all on function private.validate_material_receipt_representative_asset_type()
  from public, anon, authenticated;

drop trigger if exists material_receipt_representative_asset_type_guard
  on public.material_receipt_representatives;
create trigger material_receipt_representative_asset_type_guard
before insert or update of material_values on public.material_receipt_representatives
for each row execute function private.validate_material_receipt_representative_asset_type();

alter function private.apply_material_receipt_representative(uuid, uuid)
  rename to apply_material_receipt_representative_with_inspection_configs;
revoke all on function private.apply_material_receipt_representative_with_inspection_configs(uuid, uuid)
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

  if v_has_asset_type then
    update public.materials material
    set asset_type = v_asset_type
    where material.id = p_material_id;
  end if;
end;
$$;

revoke all on function private.apply_material_receipt_representative(uuid, uuid)
  from public, anon, authenticated;

notify pgrst, 'reload schema';
