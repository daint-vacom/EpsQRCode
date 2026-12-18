-- Transition material label templates from in-app Fabric.js designs to
-- Brother P-touch Editor (.lbx) templates with parsed object schemas and
-- dynamic material field mappings.

alter table public.material_label_templates
  drop constraint if exists material_label_templates_width_range,
  drop constraint if exists material_label_templates_height_range;

alter table public.material_label_templates
  add column if not exists lbx_storage_path text,
  add column if not exists lbx_file_name text,
  add column if not exists lbx_file_hash text,
  add column if not exists lbx_file_size integer,
  add column if not exists tape_width_mm numeric(5,2),
  add column if not exists lbx_schema jsonb not null default '{"version":1,"paperWidthMm":79,"paperHeightMm":24,"orientation":"landscape","objects":[],"mappings":[]}'::jsonb;

alter table public.material_label_templates
  drop constraint if exists material_label_templates_lbx_file_size_check,
  drop constraint if exists material_label_templates_tape_width_range,
  drop constraint if exists material_label_templates_lbx_schema_object_check;

alter table public.material_label_templates
  add constraint material_label_templates_width_range
    check (width_mm between 10 and 500),
  add constraint material_label_templates_height_range
    check (height_mm between 3.5 and 120),
  add constraint material_label_templates_lbx_file_size_check
    check (lbx_file_size is null or lbx_file_size >= 0),
  add constraint material_label_templates_tape_width_range
    check (tape_width_mm is null or tape_width_mm between 3.5 and 120),
  add constraint material_label_templates_lbx_schema_object_check
    check (jsonb_typeof(lbx_schema) = 'object');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'material-label-templates',
  'material-label-templates',
  false,
  10485760,
  array[
    'application/octet-stream',
    'application/zip',
    'application/x-zip-compressed',
    'application/vnd.brother.lbx'
  ]
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists material_label_templates_storage_select on storage.objects;
create policy material_label_templates_storage_select
on storage.objects for select to authenticated
using (
  bucket_id = 'material-label-templates'
  and (
    public.has_permission('materials:material:view')
    or public.has_permission('materials:material:manage')
    or public.has_permission('material_catalog:material_group:view')
    or public.has_permission('material_catalog:material_group:manage')
  )
);

drop policy if exists material_label_templates_storage_insert on storage.objects;
create policy material_label_templates_storage_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'material-label-templates'
  and public.has_permission('materials:material:manage')
);

drop policy if exists material_label_templates_storage_update on storage.objects;
create policy material_label_templates_storage_update
on storage.objects for update to authenticated
using (
  bucket_id = 'material-label-templates'
  and public.has_permission('materials:material:manage')
)
with check (
  bucket_id = 'material-label-templates'
  and public.has_permission('materials:material:manage')
);

drop policy if exists material_label_templates_storage_delete on storage.objects;
create policy material_label_templates_storage_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'material-label-templates'
  and public.has_permission('materials:material:manage')
);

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
    'tapeWidthMm', p_template.tape_width_mm,
    'lbxStoragePath', p_template.lbx_storage_path,
    'lbxFileName', p_template.lbx_file_name,
    'lbxFileHash', p_template.lbx_file_hash,
    'lbxFileSize', p_template.lbx_file_size,
    'lbxSchema', p_template.lbx_schema,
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
  from public, anon;
grant execute on function private.material_label_template_json(public.material_label_templates)
  to authenticated;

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
  if auth.uid() is null or not public.has_permission('materials:material:manage') then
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

alter table public.material_label_templates
  drop column if exists design;

notify pgrst, 'reload schema';
