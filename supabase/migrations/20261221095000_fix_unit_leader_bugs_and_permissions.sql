-- Fix unit-leader bugs and enforce confirmed permission decisions:
-- 1. Handover save RPC calls save_handover_base (uses `note`) instead of
--    save_handover_grouping_base (which referenced dropped column `sender_condition_note`).
-- 2. Revoke warehouse & receipt permissions from EPS_UNIT_LEADER by default;
--    units do not manage warehouses unless explicitly granted.
-- 3. Restrict material label template creation/edit/toggle to catalog admins
--    while keeping view/select/print available to material viewers.
-- 4. Optimize list_material_qr_tracking to materialize visibility context once
--    per call while preserving handover-linked material read access.

-- 1. Fix save_handover RPC
create or replace function public.save_handover(p_id uuid, p_values jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_groups jsonb;
  saved_id uuid;
  previous_actor text := current_setting('app.materials_handover_actor_party_id', true);
  previous_transition text := current_setting('app.materials_handover_transition', true);
  previous_temp_mapping text := current_setting('app.materials_temp_party_mapping', true);
begin
  if jsonb_typeof(coalesce(p_values->'items', '[]'::jsonb)) is distinct from 'array' then
    raise exception 'Handover items must be an array' using errcode = '22023';
  end if;
  select coalesce(jsonb_object_agg(item.value->>'materialId',
      to_jsonb(nullif(item.value->>'groupId', '')::uuid)), '{}'::jsonb)
  into item_groups
  from jsonb_array_elements(coalesce(p_values->'items', '[]'::jsonb)) item(value)
  where nullif(item.value->>'groupId', '') is not null;
  saved_id := public.save_handover_base(p_id, p_values);
  update public.material_handover_items item
  set sender_group_id = (groups.value #>> '{}')::uuid,
      receiver_group_id = (groups.value #>> '{}')::uuid
  from jsonb_each(item_groups) groups(key, value)
  where item.handover_id = saved_id and item.material_id = groups.key::uuid;
  update public.material_handover_items item
  set sort_order = (selected.ordinality - 1)::integer
  from jsonb_array_elements(coalesce(p_values->'items', '[]'::jsonb))
      with ordinality selected(value, ordinality)
  where item.handover_id = saved_id
    and item.material_id = (selected.value->>'materialId')::uuid;
  update public.material_handover_items item
  set receiver_group_id = sender_group_id
  where item.handover_id = saved_id
    and exists (select 1 from public.material_handovers handover
      where handover.id = saved_id and handover.status = 'draft');
  if exists (
    select 1 from public.material_handover_items item
    join public.materials material on material.id = item.material_id
    where item.handover_id = saved_id
    group by item.sender_group_id
    having count(distinct material.model_id) > 1
  ) then
    raise exception 'A sender group can contain materials from only one model' using errcode = '22023';
  end if;
  perform set_config('app.materials_handover_actor_party_id', coalesce(previous_actor, ''), true);
  perform set_config('app.materials_handover_transition', coalesce(previous_transition, ''), true);
  perform set_config('app.materials_temp_party_mapping', coalesce(previous_temp_mapping, ''), true);
  return saved_id;
end;
$$;
revoke all on function public.save_handover(uuid, jsonb) from public, anon;
grant execute on function public.save_handover(uuid, jsonb) to authenticated;

drop function if exists public.save_handover_grouping_base(uuid, jsonb);

-- 2. Remove default warehouse & receipt grants from EPS_UNIT_LEADER
delete from public.role_permissions rp
using public.roles r
where rp.role_id = r.id
  and r.code = 'EPS_UNIT_LEADER'
  and rp.permission_code in (
    'materials:warehouse:view',
    'materials:warehouse:manage',
    'materials:receipt:view',
    'materials:receipt:manage'
  );

update public.roles
set description = 'Quản lý cao nhất thiết bị, bàn giao và đơn vị trong phạm vi phòng hoặc phân xưởng EPS.',
    updated_at = timezone('utc', now())
where code = 'EPS_UNIT_LEADER';

-- 3. Restrict material label template management to catalog admins
drop policy if exists material_label_templates_manage on public.material_label_templates;
drop policy if exists material_label_templates_insert on public.material_label_templates;
drop policy if exists material_label_templates_update on public.material_label_templates;
drop policy if exists material_label_templates_delete on public.material_label_templates;

create policy material_label_templates_insert
on public.material_label_templates for insert to authenticated
with check (
  public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
);

create policy material_label_templates_update
on public.material_label_templates for update to authenticated
using (
  public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
)
with check (
  public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
);

create policy material_label_templates_delete
on public.material_label_templates for delete to authenticated
using (
  public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
);

drop policy if exists material_label_templates_storage_insert on storage.objects;
create policy material_label_templates_storage_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'material-label-templates'
  and (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
  )
);

drop policy if exists material_label_templates_storage_update on storage.objects;
create policy material_label_templates_storage_update
on storage.objects for update to authenticated
using (
  bucket_id = 'material-label-templates'
  and (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
  )
)
with check (
  bucket_id = 'material-label-templates'
  and (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
  )
);

drop policy if exists material_label_templates_storage_delete on storage.objects;
create policy material_label_templates_storage_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'material-label-templates'
  and (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
  )
);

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
  v_tape_width numeric := nullif(p_payload->>'tapeWidthMm', '')::numeric;
  v_lbx_storage_path text := nullif(btrim(p_payload->>'lbxStoragePath'), '');
  v_lbx_file_name text := nullif(btrim(p_payload->>'lbxFileName'), '');
  v_lbx_file_hash text := nullif(btrim(p_payload->>'lbxFileHash'), '');
  v_lbx_file_size integer := nullif(p_payload->>'lbxFileSize', '')::integer;
  v_lbx_schema jsonb := coalesce(
    p_payload->'lbxSchema',
    '{"version":1,"paperWidthMm":79,"paperHeightMm":24,"orientation":"landscape","objects":[],"mappings":[]}'::jsonb
  );
  v_default boolean := coalesce((p_payload->>'isDefault')::boolean, false);
  v_active boolean := coalesce((p_payload->>'isActive')::boolean, true);
  v_recommended_asset_types text[] := '{}'::text[];
  v_default_asset_types text[] := '{}'::text[];
  v_asset_type text;
  v_recommended_group_ids uuid[] := '{}'::uuid[];
  v_default_group_ids uuid[] := '{}'::uuid[];
  v_has_group_links boolean := (p_payload ? 'recommendedGroupIds') or (p_payload ? 'defaultGroupIds');
  v_has_default_groups boolean := p_payload ? 'defaultGroupIds';
  v_group_id uuid;
begin
  if auth.uid() is null or not (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
  ) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền quản lý mẫu nhãn vật tư.';
  end if;
  if v_name is null then
    raise exception using errcode = '22023', message = 'Tên mẫu nhãn không được để trống.';
  end if;
  if v_width is null or v_height is null or v_width not between 10 and 500 or v_height not between 3.5 and 120 then
    raise exception using errcode = '22023', message = 'Kích thước mẫu nhãn nằm ngoài giới hạn cho phép.';
  end if;
  if v_tape_width is not null and v_tape_width not between 3.5 and 120 then
    raise exception using errcode = '22023', message = 'Khổ băng nhãn không hợp lệ.';
  end if;
  if v_lbx_file_size is not null and v_lbx_file_size < 0 then
    raise exception using errcode = '22023', message = 'Dung lượng file .lbx không hợp lệ.';
  end if;
  if jsonb_typeof(v_lbx_schema) <> 'object' then
    raise exception using errcode = '22023', message = 'Cấu trúc file .lbx không hợp lệ.';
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
        name, description, width_mm, height_mm, tape_width_mm,
        lbx_storage_path, lbx_file_name, lbx_file_hash, lbx_file_size, lbx_schema,
        is_default, is_active,
        recommended_asset_types, default_asset_types, created_by, updated_by
      )
    values
      (
        v_name, nullif(btrim(p_payload->>'description'), ''), v_width, v_height,
        coalesce(v_tape_width, v_height),
        v_lbx_storage_path, v_lbx_file_name, v_lbx_file_hash, v_lbx_file_size, v_lbx_schema,
        v_default and v_active, v_active,
        v_recommended_asset_types, v_default_asset_types, auth.uid(), auth.uid()
      )
    returning * into v_template;
  else
    update public.material_label_templates
    set name = v_name,
        description = nullif(btrim(p_payload->>'description'), ''),
        width_mm = v_width,
        height_mm = v_height,
        tape_width_mm = coalesce(v_tape_width, v_height),
        lbx_storage_path = v_lbx_storage_path,
        lbx_file_name = v_lbx_file_name,
        lbx_file_hash = v_lbx_file_hash,
        lbx_file_size = v_lbx_file_size,
        lbx_schema = v_lbx_schema,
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

revoke all on function public.save_material_label_template(uuid, jsonb)
  from public, anon;
grant execute on function public.save_material_label_template(uuid, jsonb)
  to authenticated;

-- 4. Materialize visibility context once in list_material_qr_tracking
create or replace function public.list_material_qr_tracking(p_material_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
    or not public.has_permission('materials:material:view') then
    raise exception using errcode = '42501',
      message = 'Bạn không có quyền xem theo dõi mã QR.';
  end if;

  return coalesce((
    with visibility_context as materialized (
      select * from private.current_material_visibility_context()
    ),
    requested as (
      select requested_ids.material_id, min(requested_ids.ordinality) as ordinality
      from unnest(coalesce(p_material_ids, '{}'::uuid[]))
        with ordinality as requested_ids(material_id, ordinality)
      group by requested_ids.material_id
    )
    select jsonb_agg(jsonb_build_object(
      'materialId', material.id,
      'scanCount', coalesce(scan_counts.scan_count, 0),
      'lastPrintedAt', print_preferences.last_printed_at
    ) order by requested.ordinality)
    from requested
    join public.materials material
      on material.id = requested.material_id
    cross join visibility_context visibility
    left join public.material_qr_scan_counts scan_counts
      on scan_counts.material_id = material.id
    left join public.material_last_label_templates print_preferences
      on print_preferences.material_id = material.id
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
      or exists (
        select 1
        from public.material_handover_items handover_item
        where handover_item.material_id = material.id
          and public.can_view_handover(handover_item.handover_id)
      )
    )
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.list_material_qr_tracking(uuid[]) from public, anon;
grant execute on function public.list_material_qr_tracking(uuid[]) to authenticated;

notify pgrst, 'reload schema';
