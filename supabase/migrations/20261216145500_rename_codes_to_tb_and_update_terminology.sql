-- Rename auto-generated code prefixes from NVT/MVT/VT to NhomTB/MauTB/TB
-- and standardize database terminology from "vật tư" to "thiết bị".

create or replace function private.generate_material_code_from_model()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_model_code text;
  v_material_code_prefix text;
  v_sequence bigint;
  v_code text;
begin
  if new.code is not null and pg_catalog.length(pg_catalog.btrim(new.code)) > 0 then
    return new;
  end if;

  select pg_catalog.btrim(model.code)
  into v_model_code
  from public.material_models model
  where model.id = new.model_id;

  if v_model_code is null then
    raise exception 'Material model not found' using errcode = 'P0002';
  end if;

  v_material_code_prefix := case
    when pg_catalog.upper(pg_catalog.left(v_model_code, 6)) = 'MAUTB-'
      then 'TB-' || pg_catalog.substr(v_model_code, 7)
    when pg_catalog.upper(pg_catalog.left(v_model_code, 4)) = 'MVT-'
      then 'TB-' || pg_catalog.substr(v_model_code, 5)
    else v_model_code
  end;

  insert into private.material_code_generation_counters (model_id, last_value)
  values (new.model_id, 0)
  on conflict (model_id) do nothing;

  loop
    update private.material_code_generation_counters as counter
    set last_value = counter.last_value + 1,
        updated_at = pg_catalog.timezone('utc', pg_catalog.now())
    where counter.model_id = new.model_id
    returning last_value into v_sequence;

    v_code := v_material_code_prefix || '-' ||
      pg_catalog.lpad(v_sequence::text, greatest(3, pg_catalog.length(v_sequence::text)), '0');

    exit when not exists (
      select 1
      from public.materials material
      where pg_catalog.lower(pg_catalog.btrim(material.code)) =
        pg_catalog.lower(pg_catalog.btrim(v_code))
    ) and not exists (
      select 1
      from private.material_receipt_import_reserved_codes reserved
      where pg_catalog.lower(pg_catalog.btrim(reserved.code)) =
        pg_catalog.lower(pg_catalog.btrim(v_code))
    );
  end loop;

  new.code := v_code;
  return new;
end;
$$;

revoke all on function private.generate_material_code_from_model()
  from public, anon, authenticated;

update public.code_generation_patterns
set pattern = case
  when entity_key = 'material_group' and pattern ~* '^NVT-'
    then 'NhomTB-' || pg_catalog.substr(pattern, 5)
  when entity_key = 'material_model' and pattern ~* '^MVT-'
    then 'MauTB-' || pg_catalog.substr(pattern, 5)
  else pattern
end,
updated_at = pg_catalog.timezone('utc', pg_catalog.now())
where (entity_key = 'material_group' and pattern ~* '^NVT-')
   or (entity_key = 'material_model' and pattern ~* '^MVT-');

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

  if v_actor_id is null then
    raise exception 'A system administrator is required to rename catalog and equipment codes';
  end if;

  perform pg_catalog.set_config('request.jwt.claim.sub', v_actor_id::text, true);
  perform pg_catalog.set_config(
    'request.jwt.claims',
    pg_catalog.jsonb_build_object('sub', v_actor_id, 'role', 'authenticated')::text,
    true
  );
  perform pg_catalog.set_config('app.materials_temp_party_mapping', 'true', true);

  -- 1. Rename material_groups NVT- -> NhomTB-
  if exists (
    select 1
    from (
      select case
        when pg_catalog.btrim(grp.code) ~* '^NVT-'
          then 'NhomTB-' || pg_catalog.substr(pg_catalog.btrim(grp.code), 5)
        else pg_catalog.btrim(grp.code)
      end as code
      from public.material_groups grp
    ) projected
    group by pg_catalog.lower(projected.code)
    having count(*) > 1
  ) then
    raise exception 'Renaming group codes to NhomTB- would create duplicate codes';
  end if;

  update public.material_groups grp
  set code = 'NhomTB-' || pg_catalog.substr(pg_catalog.btrim(grp.code), 5),
      updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  where pg_catalog.btrim(grp.code) ~* '^NVT-';

  -- 2. Rename material_models MVT- -> MauTB-
  if exists (
    select 1
    from (
      select case
        when pg_catalog.btrim(model.code) ~* '^MVT-'
          then 'MauTB-' || pg_catalog.substr(pg_catalog.btrim(model.code), 5)
        else pg_catalog.btrim(model.code)
      end as code
      from public.material_models model
    ) projected
    group by pg_catalog.lower(projected.code)
    having count(*) > 1
  ) then
    raise exception 'Renaming model codes to MauTB- would create duplicate codes';
  end if;

  update public.material_models model
  set code = 'MauTB-' || pg_catalog.substr(pg_catalog.btrim(model.code), 5),
      updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  where pg_catalog.btrim(model.code) ~* '^MVT-';

  -- 3. Rename materials VT-/MVT- -> TB- and update model_snapshot code MVT- -> MauTB-
  perform 1
  from public.materials material
  where pg_catalog.btrim(material.code) ~* '^(VT|MVT)-'
     or coalesce(material.model_snapshot ->> 'code', '') ~* '^MVT-'
  order by material.id
  for update;

  if exists (
    select 1
    from (
      select case
        when pg_catalog.btrim(material.code) ~* '^VT-'
          then 'TB-' || pg_catalog.substr(pg_catalog.btrim(material.code), 4)
        when pg_catalog.btrim(material.code) ~* '^MVT-'
          then 'TB-' || pg_catalog.substr(pg_catalog.btrim(material.code), 5)
        else pg_catalog.btrim(material.code)
      end as code
      from public.materials material
    ) projected
    group by pg_catalog.lower(projected.code)
    having count(*) > 1
  ) then
    raise exception 'Renaming equipment codes to TB- would create duplicate codes';
  end if;

  create temporary table equipment_code_prefix_renames (
    id uuid primary key,
    before_state jsonb not null
  ) on commit drop;

  insert into equipment_code_prefix_renames (id, before_state)
  select material.id, public.material_json(material.id)
  from public.materials material
  where pg_catalog.btrim(material.code) ~* '^(VT|MVT)-';

  update public.materials material
  set code = case
        when pg_catalog.btrim(material.code) ~* '^VT-'
          then 'TB-' || pg_catalog.substr(pg_catalog.btrim(material.code), 4)
        when pg_catalog.btrim(material.code) ~* '^MVT-'
          then 'TB-' || pg_catalog.substr(pg_catalog.btrim(material.code), 5)
        else material.code
      end,
      model_snapshot = case
        when coalesce(material.model_snapshot ->> 'code', '') ~* '^MVT-'
          then pg_catalog.jsonb_set(
            material.model_snapshot,
            '{code}',
            pg_catalog.to_jsonb(
              'MauTB-' || pg_catalog.substr(pg_catalog.btrim(material.model_snapshot ->> 'code'), 5)
            ),
            true
          )
        else material.model_snapshot
      end,
      version = case
        when pg_catalog.btrim(material.code) ~* '^(VT|MVT)-' then material.version + 1
        else material.version
      end,
      updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  where pg_catalog.btrim(material.code) ~* '^(VT|MVT)-'
     or coalesce(material.model_snapshot ->> 'code', '') ~* '^MVT-';

  insert into public.material_history (
    material_id, actor_user_id, action, note, from_state, to_state
  )
  select renamed.id, v_actor_id, 'updated',
    'Đổi tiền tố mã thiết bị sang TB.',
    renamed.before_state,
    public.material_json(renamed.id)
  from equipment_code_prefix_renames renamed;

  -- 4. Update receipt and handover snapshots containing legacy VT-/MVT- codes
  update public.material_receipt_items item
  set material_snapshot = (
    select
      case
        when coalesce(snap.val -> 'modelSnapshot' ->> 'code', '') ~* '^MVT-'
          then pg_catalog.jsonb_set(
            snap.val,
            '{modelSnapshot,code}',
            pg_catalog.to_jsonb(
              'MauTB-' || pg_catalog.substr(pg_catalog.btrim(snap.val -> 'modelSnapshot' ->> 'code'), 5)
            ),
            true
          )
        else snap.val
      end
    from (
      select case
        when coalesce(item.material_snapshot ->> 'code', '') ~* '^VT-'
          then pg_catalog.jsonb_set(
            item.material_snapshot,
            '{code}',
            pg_catalog.to_jsonb(
              'TB-' || pg_catalog.substr(pg_catalog.btrim(item.material_snapshot ->> 'code'), 4)
            ),
            true
          )
        when coalesce(item.material_snapshot ->> 'code', '') ~* '^MVT-'
          then pg_catalog.jsonb_set(
            item.material_snapshot,
            '{code}',
            pg_catalog.to_jsonb(
              'TB-' || pg_catalog.substr(pg_catalog.btrim(item.material_snapshot ->> 'code'), 5)
            ),
            true
          )
        else item.material_snapshot
      end as val
    ) snap
  ),
  updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  where item.material_snapshot is not null
    and (
      coalesce(item.material_snapshot ->> 'code', '') ~* '^(VT|MVT)-'
      or coalesce(item.material_snapshot -> 'modelSnapshot' ->> 'code', '') ~* '^MVT-'
    );

  update public.material_handover_items item
  set material_snapshot = (
    select
      case
        when coalesce(snap.val -> 'modelSnapshot' ->> 'code', '') ~* '^MVT-'
          then pg_catalog.jsonb_set(
            snap.val,
            '{modelSnapshot,code}',
            pg_catalog.to_jsonb(
              'MauTB-' || pg_catalog.substr(pg_catalog.btrim(snap.val -> 'modelSnapshot' ->> 'code'), 5)
            ),
            true
          )
        else snap.val
      end
    from (
      select case
        when coalesce(item.material_snapshot ->> 'code', '') ~* '^VT-'
          then pg_catalog.jsonb_set(
            item.material_snapshot,
            '{code}',
            pg_catalog.to_jsonb(
              'TB-' || pg_catalog.substr(pg_catalog.btrim(item.material_snapshot ->> 'code'), 4)
            ),
            true
          )
        when coalesce(item.material_snapshot ->> 'code', '') ~* '^MVT-'
          then pg_catalog.jsonb_set(
            item.material_snapshot,
            '{code}',
            pg_catalog.to_jsonb(
              'TB-' || pg_catalog.substr(pg_catalog.btrim(item.material_snapshot ->> 'code'), 5)
            ),
            true
          )
        else item.material_snapshot
      end as val
    ) snap
  )
  where item.material_snapshot is not null
    and (
      coalesce(item.material_snapshot ->> 'code', '') ~* '^(VT|MVT)-'
      or coalesce(item.material_snapshot -> 'modelSnapshot' ->> 'code', '') ~* '^MVT-'
    );
end;
$$;

-- 5. Standardize permission catalog labels from "vật tư" to "thiết bị"
update public.permission_modules
set name = case code
      when 'material_catalog' then 'Quản lý danh mục thiết bị'
      when 'materials' then 'Thiết bị'
      else name
    end,
    description = case code
      when 'material_catalog' then 'Quản lý các danh mục thiết bị dùng chung.'
      when 'materials' then 'Quản lý tài sản và bàn giao thiết bị.'
      else description
    end
where code in ('material_catalog', 'materials');

update public.permission_definitions
set name = case code
      when 'material_catalog:material_group:view' then 'Xem nhóm thiết bị'
      when 'material_catalog:material_group:manage' then 'Thêm, sửa, xóa nhóm thiết bị'
      when 'material_catalog:material_model:view' then 'Xem mẫu thiết bị'
      when 'material_catalog:material_model:manage' then 'Thêm, sửa, xóa mẫu thiết bị'
      when 'materials:material:view' then 'Xem thiết bị'
      when 'materials:material:manage' then 'Quản lý thiết bị'
      else name
    end
where code in (
  'material_catalog:material_group:view',
  'material_catalog:material_group:manage',
  'material_catalog:material_model:view',
  'material_catalog:material_model:manage',
  'materials:material:view',
  'materials:material:manage'
);

notify pgrst, 'reload schema';
