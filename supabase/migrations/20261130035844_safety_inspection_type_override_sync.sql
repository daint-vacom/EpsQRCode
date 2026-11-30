create or replace function public.save_material_safety_inspection_type_config(
  p_scope_kind text,
  p_scope_id uuid,
  p_type_id uuid,
  p_name text,
  p_checklist jsonb,
  p_checklist_mode text,
  p_interval_value integer,
  p_interval_unit text,
  p_enabled boolean,
  p_starts_on date,
  p_recalculate boolean default false,
  p_expected_preview_token text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_is_new_type boolean;
  v_previous_starts_on date;
  v_has_parent boolean;
  v_material_id uuid;
  v_material public.materials%rowtype;
  v_effective record;
  v_anchor_date date;
  v_preview jsonb;
  v_preview_item jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_scope_kind not in ('group', 'model', 'material')
    or p_scope_id is null or p_type_id is null
    or p_checklist_mode not in ('replace', 'append')
    or (p_checklist is not null
      and not private.safety_inspection_checklist_is_valid(p_checklist))
    or ((p_interval_value is null) <> (p_interval_unit is null))
    or (p_interval_value is not null and p_interval_value < 1)
    or (p_interval_unit is not null and p_interval_unit not in ('day', 'month', 'quarter')) then
    raise exception 'Invalid safety inspection type configuration'
      using errcode = '22023';
  end if;

  if p_scope_kind = 'group' then
    if not exists (select 1 from public.material_groups where id = p_scope_id)
      or not public.has_permission('material_catalog:material_group:manage') then
      raise exception 'Permission denied to manage safety inspection type'
        using errcode = '42501';
    end if;
  elsif p_scope_kind = 'model' then
    if not exists (select 1 from public.material_models where id = p_scope_id)
      or not public.has_permission('material_catalog:material_model:manage') then
      raise exception 'Permission denied to manage safety inspection type'
        using errcode = '42501';
    end if;
  else
    if not exists (
      select 1 from public.materials material
      where material.id = p_scope_id
        and (
          public.has_scoped_permission('materials:material:manage', material.owner_party_id)
          or (material.borrower_party_id is not null and
              public.has_scoped_permission('materials:material:manage', material.borrower_party_id))
        )
    ) then
      raise exception 'Permission denied to manage safety inspection type'
        using errcode = '42501';
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_type_id::text, 1)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_scope_kind || ':' || p_scope_id::text, 0)
  );
  select not exists (
    select 1 from public.material_safety_inspection_types type_row
    where type_row.id = p_type_id
  ) into v_is_new_type;
  select config.starts_on into v_previous_starts_on
  from public.material_safety_inspection_type_configs config
  where config.scope_kind = p_scope_kind and config.scope_id = p_scope_id
    and config.type_id = p_type_id;
  if p_scope_kind = 'group' then
    with recursive parents(id) as (
      select parent_id from public.material_groups where id = p_scope_id
      union all
      select group_row.parent_id from public.material_groups group_row
      join parents on group_row.id = parents.id where group_row.parent_id is not null
    )
    select exists (
      select 1 from public.material_safety_inspection_type_configs config
      where config.type_id = p_type_id and config.scope_kind = 'group'
        and config.scope_id in (select id from parents)
    ) into v_has_parent;
  elsif p_scope_kind = 'model' then
    with recursive parents(id) as (
      select model.group_id from public.material_models model where model.id = p_scope_id
      union all
      select group_row.parent_id from public.material_groups group_row
      join parents on group_row.id = parents.id where group_row.parent_id is not null
    )
    select exists (
      select 1 from public.material_safety_inspection_type_configs config
      where config.type_id = p_type_id and config.scope_kind = 'group'
        and config.scope_id in (select id from parents)
    ) into v_has_parent;
  else
    with recursive target as (
      select material.model_id, model.group_id
      from public.materials material
      join public.material_models model on model.id = material.model_id
      where material.id = p_scope_id
    ), recursive_parents(id) as (
      select target.group_id from target
      union all
      select group_row.parent_id from public.material_groups group_row
      join recursive_parents parent on group_row.id = parent.id
      where group_row.parent_id is not null
    )
    select exists (
      select 1 from public.material_safety_inspection_type_configs config, target
      where config.type_id = p_type_id and (
        (config.scope_kind = 'model' and config.scope_id = target.model_id)
        or (config.scope_kind = 'group' and config.scope_id in (select id from recursive_parents))
      )
    ) into v_has_parent;
  end if;
  if not v_is_new_type and not v_has_parent and not exists (
    select 1 from public.material_safety_inspection_type_configs config
    where config.type_id = p_type_id and config.scope_kind = p_scope_kind
      and config.scope_id = p_scope_id
  ) then
    raise exception 'Inspection type is not inherited in this scope'
      using errcode = '22023';
  end if;


  if v_is_new_type and nullif(btrim(p_name), '') is null then
    raise exception 'Inspection type name is required' using errcode = '22023';
  end if;
  if v_is_new_type and p_enabled is null then
    raise exception 'A new inspection type must have an enabled state'
      using errcode = '22023';
  end if;
  if v_is_new_type and (
    p_interval_value is null or p_interval_unit is null
    or coalesce(jsonb_array_length(p_checklist), 0) = 0
  ) then
    raise exception 'A new inspection type needs a checklist and interval'
      using errcode = '22023';
  end if;
  if p_recalculate then
    if p_enabled is false or v_is_new_type then
      raise exception 'Recalculation requires an existing enabled inspection type'
        using errcode = '22023';
    end if;
    if nullif(p_expected_preview_token, '') is null then
      raise exception 'Schedule preview is required before recalculation'
        using errcode = '22023';
    end if;
    v_preview := private.preview_material_safety_inspection_due_dates(
      p_scope_kind, p_scope_id, p_type_id, p_interval_value, p_interval_unit
    );
    if v_preview ->> 'token' is distinct from p_expected_preview_token then
      raise exception 'Inspection scope or dates changed after preview; review the preview again'
        using errcode = '40001';
    end if;
  end if;
  if v_is_new_type then
    insert into public.material_safety_inspection_types (id, name)
    values (p_type_id, btrim(p_name));
  end if;

  insert into public.material_safety_inspection_type_configs (
    scope_kind, scope_id, type_id, name_override, checklist, checklist_mode,
    interval_value, interval_unit, enabled, starts_on, updated_at
  ) values (
    p_scope_kind, p_scope_id, p_type_id,
    case when p_name is null then null
      when v_is_new_type then null else btrim(p_name) end,
    p_checklist, p_checklist_mode, p_interval_value, p_interval_unit,
    p_enabled, p_starts_on, timezone('utc', now())
  ) on conflict (scope_kind, scope_id, type_id) do update
    set name_override = excluded.name_override,
        checklist = excluded.checklist,
        checklist_mode = excluded.checklist_mode,
        interval_value = excluded.interval_value,
        interval_unit = excluded.interval_unit,
        enabled = excluded.enabled,
        starts_on = excluded.starts_on,
        updated_at = excluded.updated_at;

  for v_material_id in
    with recursive descendants(group_id) as (
      select p_scope_id where p_scope_kind = 'group'
      union all
      select child.id
      from public.material_groups child
      join descendants parent on child.parent_id = parent.group_id
    )
    select material.id
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.is_active
      and case p_scope_kind
        when 'group' then model.group_id in (select group_id from descendants)
        when 'model' then model.id = p_scope_id
        else material.id = p_scope_id
      end
  loop
    select * into v_effective
    from private.effective_material_safety_inspection_types(v_material_id) config
    where config.type_id = p_type_id and config.enabled
      and config.interval_value is not null and config.interval_unit is not null;
    if found then
      select * into v_material from public.materials where id = v_material_id;
      v_anchor_date := coalesce(
        v_effective.starts_on,
        v_material.placed_into_service_date,
        (v_material.created_at at time zone 'Asia/Ho_Chi_Minh')::date
      );
      insert into public.material_safety_inspection_schedules (
        material_id, type_id, anchor_date, due_date
      ) values (v_material_id, p_type_id, v_anchor_date, v_anchor_date)
      on conflict (material_id, type_id) do nothing;
    end if;
  end loop;
  if p_recalculate then
    for v_preview_item in
      select item.value from jsonb_array_elements(v_preview -> 'items') item(value)
    loop
      update public.material_safety_inspection_schedules
      set anchor_date = (v_preview_item ->> 'anchorDate')::date,
          due_date = (v_preview_item ->> 'newDueDate')::date,
          updated_at = timezone('utc', now())
      where material_id = (v_preview_item ->> 'materialId')::uuid
        and type_id = p_type_id;
    end loop;
  elsif p_scope_kind = 'material' and p_starts_on is not null
    and p_starts_on is distinct from v_previous_starts_on
    and not exists (
      select 1 from public.material_safety_inspections inspection
      where inspection.material_id = p_scope_id
        and inspection.inspection_type_id = p_type_id and inspection.status = 'completed'
    ) then
    update public.material_safety_inspection_schedules schedule
    set anchor_date = p_starts_on, due_date = p_starts_on, updated_at = timezone('utc', now())
    where schedule.material_id = p_scope_id and schedule.type_id = p_type_id;
  end if;
  return p_type_id;
end;
$$;
revoke all on function public.save_material_safety_inspection_type_config(
  text, uuid, uuid, text, jsonb, text, integer, text, boolean, date, boolean, text
) from public, anon;
grant execute on function public.save_material_safety_inspection_type_config(
  text, uuid, uuid, text, jsonb, text, integer, text, boolean, date, boolean, text
) to authenticated;
