-- Give inspection types a shared code/name catalog and make templates carry the
-- complete settings applied to a type: interval plus checklist content.

alter table public.material_safety_inspection_types
  add column code text,
  add column updated_at timestamptz not null default timezone('utc', now());

update public.material_safety_inspection_types
set code = 'LEGACY-' || upper(replace(id::text, '-', ''))
where code is null;

alter table public.material_safety_inspection_types
  alter column code set not null,
  add constraint material_safety_inspection_types_code_not_blank
    check (length(btrim(code)) > 0);

update public.material_safety_inspection_type_configs
set name_override = null
where name_override is not null;

create unique index material_safety_inspection_types_code_unique_idx
  on public.material_safety_inspection_types (lower(btrim(code)));

create trigger material_safety_inspection_types_updated_at
before update on public.material_safety_inspection_types
for each row execute function public.set_epsqrcode_updated_at();

drop policy material_safety_inspection_types_select_with_permission
  on public.material_safety_inspection_types;
create policy material_safety_inspection_types_select_with_permission
on public.material_safety_inspection_types for select to authenticated
using (
  exists (
    select 1 from public.material_safety_inspection_type_configs config
    where config.type_id = id
  )
  or public.has_permission('materials:material:view')
  or public.has_permission('materials:material:manage')
  or public.has_permission('material_catalog:material_group:view')
  or public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:view')
  or public.has_permission('material_catalog:material_model:manage')
  or public.has_permission('materials:receipt:view')
  or public.has_permission('materials:receipt:manage')
);

grant select, insert, update
  on public.material_safety_inspection_types to authenticated;

create policy material_safety_inspection_types_insert_with_permission
on public.material_safety_inspection_types for insert to authenticated
with check (
  public.has_permission('materials:material:manage')
  or public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
  or public.has_permission('materials:receipt:manage')
);

create policy material_safety_inspection_types_update_with_permission
on public.material_safety_inspection_types for update to authenticated
using (
  public.has_permission('materials:material:manage')
  or public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
  or public.has_permission('materials:receipt:manage')
)
with check (
  public.has_permission('materials:material:manage')
  or public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
  or public.has_permission('materials:receipt:manage')
);

alter table public.material_safety_inspection_checklist_templates
  rename to material_safety_inspection_templates;

alter table public.material_safety_inspection_templates
  rename column name to legacy_name;

alter table public.material_safety_inspection_templates
  rename column description to legacy_description;

alter table public.material_safety_inspection_templates
  alter column legacy_name drop not null,
  drop constraint material_safety_inspection_checklist_templates_name_check;

drop index public.material_safety_inspection_checklist_templates_name_idx;

alter table public.material_safety_inspection_templates
  add column inspection_type_id uuid,
  add column interval_value integer,
  add column interval_unit text,
  add column is_legacy_incomplete boolean not null default false,
  add constraint material_safety_inspection_templates_type_fkey
    foreign key (inspection_type_id)
    references public.material_safety_inspection_types(id) on delete restrict,
  add constraint material_safety_inspection_templates_interval_value_valid
    check (interval_value is null or interval_value > 0),
  add constraint material_safety_inspection_templates_interval_unit_valid
    check (interval_unit is null or interval_unit in ('day', 'month', 'quarter'));

update public.material_safety_inspection_templates
set is_legacy_incomplete = true
where inspection_type_id is null or interval_value is null or interval_unit is null;

alter table public.material_safety_inspection_templates
  add constraint material_safety_inspection_templates_complete_unless_legacy
    check (
      (
        is_legacy_incomplete
        and inspection_type_id is null
        and interval_value is null
        and interval_unit is null
      )
      or (
        not is_legacy_incomplete
        and inspection_type_id is not null
        and interval_value is not null
        and interval_unit is not null
      )
    );

create index material_safety_inspection_templates_type_idx
  on public.material_safety_inspection_templates
    (inspection_type_id, updated_at desc, id);

-- Configuration creation must reference an existing catalog entry. The scope
-- RPC still handles inheritance, preview tokens, and schedule updates.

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
  if v_is_new_type then
    raise exception 'Inspection type must be created in the inspection type catalog'
      using errcode = '22023';
  end if;
  if not v_has_parent and not exists (
    select 1 from public.material_safety_inspection_type_configs config
    where config.type_id = p_type_id and config.scope_kind = p_scope_kind
      and config.scope_id = p_scope_id
  ) and not exists (
    select 1 from public.material_safety_inspection_types type_row
    where type_row.id = p_type_id and type_row.archived_at is null
  ) then
    raise exception 'Inspection type is not available in this scope'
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


  insert into public.material_safety_inspection_type_configs (
    scope_kind, scope_id, type_id, name_override, checklist, checklist_mode,
    interval_value, interval_unit, enabled, starts_on, updated_at
  ) values (
    p_scope_kind, p_scope_id, p_type_id,
    null,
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
