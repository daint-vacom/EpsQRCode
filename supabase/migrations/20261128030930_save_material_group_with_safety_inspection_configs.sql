create or replace function public.save_material_group_with_safety_inspection_configs(
  p_operation text,
  p_group_id uuid,
  p_code text,
  p_name text,
  p_parent_id uuid,
  p_description text,
  p_specifications jsonb,
  p_safety_inspection_checklist jsonb,
  p_inspection_configs jsonb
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
begin
  if v_user_id is null
    or not public.has_permission('material_catalog:material_group:manage') then
    raise exception 'Permission denied to save material group'
      using errcode = '42501';
  end if;

  if p_operation is null
    or p_operation not in ('create', 'update')
    or p_group_id is null
    or nullif(pg_catalog.btrim(p_name), '') is null
    or (p_operation = 'update' and nullif(pg_catalog.btrim(p_code), '') is null)
    or pg_catalog.jsonb_typeof(p_specifications) is distinct from 'array'
    or not coalesce(public.material_model_specifications_are_valid(p_specifications), false)
    or not coalesce(private.safety_inspection_checklist_is_valid(p_safety_inspection_checklist), false)
    or pg_catalog.jsonb_typeof(p_inspection_configs) is distinct from 'array' then
    raise exception 'Invalid material group data'
      using errcode = '22023';
  end if;

  if p_operation = 'create' then
    insert into public.material_groups (
      id,
      code,
      name,
      parent_id,
      description,
      specifications,
      safety_inspection_checklist
    ) values (
      p_group_id,
      nullif(pg_catalog.btrim(p_code), ''),
      pg_catalog.btrim(p_name),
      p_parent_id,
      nullif(pg_catalog.btrim(p_description), ''),
      p_specifications,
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
      raise exception 'Material group not found'
        using errcode = 'P0002';
    end if;
  end if;

  for v_config in
    select item.value from pg_catalog.jsonb_array_elements(p_inspection_configs) item(value)
  loop
    if pg_catalog.jsonb_typeof(v_config) <> 'object' then
      raise exception 'Invalid safety inspection type configuration'
        using errcode = '22023';
    end if;

    perform public.save_material_safety_inspection_type_config(
      'group',
      p_group_id,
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

  return p_group_id;
end;
$$;

revoke all on function public.save_material_group_with_safety_inspection_configs(
  text, uuid, text, text, uuid, text, jsonb, jsonb, jsonb
) from public, anon;
grant execute on function public.save_material_group_with_safety_inspection_configs(
  text, uuid, text, text, uuid, text, jsonb, jsonb, jsonb
) to authenticated;
