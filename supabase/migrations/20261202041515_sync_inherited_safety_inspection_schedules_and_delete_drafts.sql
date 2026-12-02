create or replace function private.sync_inherited_material_safety_inspection_schedules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_material record;
  v_config record;
  v_anchor_date date;
  v_latest_completed_date date;
  v_due_date date;
begin
  if new.is_removed
    or (new.scope_kind = 'material' and new.is_overridden) then
    return new;
  end if;

  for v_material in
    with recursive descendants(group_id) as (
      select new.scope_id where new.scope_kind = 'group'
      union all
      select child.id
      from public.material_groups child
      join descendants parent on child.parent_id = parent.group_id
    )
    select material.id, material.model_id, material.placed_into_service_date,
      material.created_at
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.is_active
      and case new.scope_kind
        when 'group' then model.group_id in (
          select group_id from descendants
        )
        when 'model' then model.id = new.scope_id
        else material.id = new.scope_id
      end
      and not exists (
        select 1
        from public.material_safety_inspection_type_configs override_config
        where override_config.type_id = new.type_id
          and override_config.is_overridden
          and not override_config.is_removed
          and (
            (new.scope_kind = 'group' and (
              (override_config.scope_kind = 'group'
                and override_config.scope_id in (
                  select group_id from descendants
                )
                and override_config.scope_id <> new.scope_id)
              or (override_config.scope_kind = 'model'
                and override_config.scope_id = material.model_id)
              or (override_config.scope_kind = 'material'
                and override_config.scope_id = material.id)
            ))
            or (new.scope_kind = 'model'
              and override_config.scope_kind = 'material'
              and override_config.scope_id = material.id)
          )
      )
  loop
    select * into v_config
    from private.effective_material_safety_inspection_types(v_material.id) config
    where config.type_id = new.type_id
      and config.enabled
      and config.interval_value is not null
      and config.interval_unit is not null;
    if not found then
      continue;
    end if;

    select schedule.anchor_date into v_anchor_date
    from public.material_safety_inspection_schedules schedule
    where schedule.material_id = v_material.id
      and schedule.type_id = new.type_id;
    if not found then
      continue;
    end if;

    select (inspection.inspected_at at time zone 'Asia/Ho_Chi_Minh')::date
    into v_latest_completed_date
    from public.material_safety_inspections inspection
    where inspection.material_id = v_material.id
      and inspection.inspection_type_id = new.type_id
      and inspection.status = 'completed'
    order by inspection.inspected_at desc, inspection.id desc
    limit 1;

    v_anchor_date := coalesce(
      v_latest_completed_date,
      v_anchor_date,
      v_config.starts_on,
      v_material.placed_into_service_date,
      (v_material.created_at at time zone 'Asia/Ho_Chi_Minh')::date
    );
    v_due_date := private.add_safety_inspection_interval(
      v_anchor_date,
      v_config.interval_value,
      v_config.interval_unit
    );

    update public.material_safety_inspection_schedules schedule
    set anchor_date = v_anchor_date,
        due_date = v_due_date,
        updated_at = timezone('utc', now())
    where schedule.material_id = v_material.id
      and schedule.type_id = new.type_id;
  end loop;

  return new;
end;
$$;
revoke all on function private.sync_inherited_material_safety_inspection_schedules()
  from public, anon, authenticated;

drop trigger if exists material_safety_inspection_type_config_sync_schedules
  on public.material_safety_inspection_type_configs;
create trigger material_safety_inspection_type_config_sync_schedules
after insert or update of interval_value, interval_unit, enabled, starts_on,
  is_overridden, is_removed
on public.material_safety_inspection_type_configs
for each row
execute function private.sync_inherited_material_safety_inspection_schedules();

grant delete on public.material_safety_inspections to authenticated;
drop policy if exists material_safety_inspections_delete_in_progress_with_permission
  on public.material_safety_inspections;
create policy material_safety_inspections_delete_in_progress_with_permission
on public.material_safety_inspections for delete to authenticated
using (
  status = 'in_progress'
  and exists (
    select 1
    from public.materials material
    where material.id = material_id
      and (
        public.has_scoped_permission('materials:material:manage', material.owner_party_id)
        or (material.borrower_party_id is not null and
            public.has_scoped_permission('materials:material:manage', material.borrower_party_id))
      )
  )
);

notify pgrst, 'reload schema';
