create or replace function public.get_material_safety_inspection_report_export(
  p_start_date date,
  p_end_date date,
  p_group_id uuid default null,
  p_model_id uuid default null,
  p_eps_department_id uuid default null,
  p_eps_team_id uuid default null,
  p_eps_employee_id uuid default null,
  p_page integer default 1,
  p_page_size integer default 250
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_group_ids uuid[];
  v_model_group_id uuid;
  v_result jsonb;
begin
  if (select auth.uid()) is null
    or not public.has_permission('materials:material:view') then
    raise exception 'Permission denied to export material safety inspection reports'
      using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null
    or p_start_date > p_end_date
    or p_end_date >= date '9999-12-31' then
    raise exception 'Invalid safety inspection report date range'
      using errcode = '22023';
  end if;

  if p_page is null or p_page < 1
    or p_page_size is null or p_page_size < 1 or p_page_size > 500 then
    raise exception 'Invalid safety inspection report export page'
      using errcode = '22023';
  end if;

  if p_group_id is not null then
    if not exists (
      select 1 from public.material_groups group_row
      where group_row.id = p_group_id
    ) then
      raise exception 'Material group not found' using errcode = '22023';
    end if;

    with recursive group_scope(id) as (
      select p_group_id
      union
      select child.id
      from public.material_groups child
      join group_scope parent on child.parent_id = parent.id
    )
    select pg_catalog.array_agg(group_scope.id)
    into v_group_ids
    from group_scope;
  end if;

  if p_model_id is not null then
    select model.group_id into v_model_group_id
    from public.material_models model
    where model.id = p_model_id;

    if not found
      or (v_group_ids is not null and not (v_model_group_id = any(v_group_ids))) then
      raise exception 'Material model is outside the selected group'
        using errcode = '22023';
    end if;
  end if;

  with visibility_context as materialized (
    select * from private.current_material_visibility_context()
  ), visible_materials as materialized (
    select
      material.id,
      material.model_id,
      case source_unit.source_type
        when 'eps_team' then source_unit.parent_id
        when 'eps_department' then source_unit.id
      end as unit_id,
      coalesce(
        nullif(assignment.assignment_snapshot ->> 'teamId', '')::uuid,
        case when source_unit.source_type = 'eps_team' then source_unit.id end
      ) as team_id,
      nullif(assignment.assignment_snapshot ->> 'employeeId', '')::uuid
        as employee_id
    from public.materials material
    cross join visibility_context visibility
    cross join lateral (
      select case when material.status = 'loaned'
        then material.borrower_snapshot
        else material.owner_snapshot
      end as assignment_snapshot
    ) assignment
    join public.material_custodians source_unit
      on source_unit.id = case when material.status = 'loaned'
        then coalesce(material.borrower_party_id,
          nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid)
        else coalesce(material.owner_party_id,
          nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid)
      end
    where source_unit.is_active
      and source_unit.source_type in ('eps_department', 'eps_team')
      and (
        visibility.can_view_all
        or coalesce(
          material.owner_party_id,
          nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid
        ) = any(visibility.visible_party_ids)
        or (
          material.status = 'loaned'
          and coalesce(
            material.borrower_party_id,
            nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid
          ) = any(visibility.visible_party_ids)
        )
      )
      and (
        p_eps_department_id is null
        or case source_unit.source_type
          when 'eps_team' then source_unit.parent_id
          when 'eps_department' then source_unit.id
        end = p_eps_department_id
      )
      and (
        p_eps_team_id is null
        or coalesce(
          nullif(assignment.assignment_snapshot ->> 'teamId', '')::uuid,
          case when source_unit.source_type = 'eps_team' then source_unit.id end
        ) = p_eps_team_id
      )
      and (
        p_eps_employee_id is null
        or nullif(assignment.assignment_snapshot ->> 'employeeId', '')::uuid
          = p_eps_employee_id
      )
  ), report_models as materialized (
    select
      group_row.id as group_id,
      group_row.code as group_code,
      group_row.name as group_name,
      model.id as model_id,
      model.code as model_code,
      model.name as model_name,
      model.unit as model_unit
    from public.material_models model
    join public.material_groups group_row on group_row.id = model.group_id
    where model.is_active
      and (v_group_ids is null or model.group_id = any(v_group_ids))
      and (p_model_id is null or model.id = p_model_id)
  ), period_activity as (
    select
      inspection.material_id,
      true as is_completed,
      false as is_due,
      false as is_in_progress
    from public.material_safety_inspections inspection
    join visible_materials visible on visible.id = inspection.material_id
    join report_models model on model.model_id = visible.model_id
    where inspection.status = 'completed'
      and inspection.inspected_at >=
        (p_start_date::timestamp at time zone 'Asia/Ho_Chi_Minh')
      and inspection.inspected_at <
        ((p_end_date + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
    group by inspection.material_id
    union all
    select
      schedule.material_id,
      false as is_completed,
      true as is_due,
      pg_catalog.bool_or(exists (
        select 1
        from public.material_safety_inspections active
        where active.material_id = schedule.material_id
          and active.inspection_type_id = schedule.type_id
          and active.status = 'in_progress'
      )) as is_in_progress
    from public.material_safety_inspection_schedules schedule
    join visible_materials visible on visible.id = schedule.material_id
    join public.materials scheduled_material
      on scheduled_material.id = schedule.material_id
     and scheduled_material.is_active
    join report_models model on model.model_id = visible.model_id
    where schedule.due_date between p_start_date and p_end_date
    group by schedule.material_id
  ), period_materials as materialized (
    select
      activity.material_id,
      pg_catalog.bool_or(activity.is_completed) as is_completed,
      pg_catalog.bool_or(activity.is_due) as is_due,
      pg_catalog.bool_or(activity.is_in_progress) as is_in_progress
    from period_activity activity
    group by activity.material_id
  ), export_rows as materialized (
    select
      group_row.id as group_id,
      group_row.code as group_code,
      group_row.name as group_name,
      model.id as model_id,
      model.code as model_code,
      model.name as model_name,
      model.unit as model_unit,
      material.id as material_id,
      material.code as material_code,
      coalesce(
        nullif(material.name_override, ''),
        nullif(material.model_snapshot ->> 'name', ''),
        model.name
      ) as material_name,
      coalesce(material.description_override,
        material.model_snapshot ->> 'description', '') as description,
      material.serial_number,
      coalesce(material.model_snapshot ->> 'manufacturer', '') as manufacturer,
      coalesce(material.model_snapshot -> 'specifications', '[]'::jsonb)
        as model_specifications,
      coalesce(material.specification_overrides, '{}'::jsonb)
        as specification_overrides,
      coalesce(material.specification_override_labels, '{}'::jsonb)
        as specification_override_labels,
      case when material.status = 'loaned'
        then material.borrower_snapshot
        else material.owner_snapshot
      end as owner_snapshot,
      material.note,
      unit.id as unit_id,
      unit.code as unit_code,
      unit.name as unit_name,
      unit.short_name as unit_short_name,
      period.is_completed,
      period.is_due,
      period.is_in_progress,
      latest.inspected_at,
      latest.inspection_type_name_snapshot as inspection_type_name,
      latest.inspector_name,
      latest.overall_result,
      latest.overall_note,
      due.next_due_date
    from period_materials period
    join visible_materials visible on visible.id = period.material_id
    join public.materials material on material.id = period.material_id
    join report_models model on model.model_id = visible.model_id
    join public.material_groups group_row on group_row.id = model.group_id
    join public.material_custodians unit on unit.id = visible.unit_id
    left join lateral (
      select
        inspection.inspected_at,
        inspection.inspection_type_name_snapshot,
        inspection.inspector_name,
        inspection.overall_result,
        inspection.overall_note
      from public.material_safety_inspections inspection
      where inspection.material_id = material.id
        and inspection.status = 'completed'
        and inspection.inspected_at >=
          (p_start_date::timestamp at time zone 'Asia/Ho_Chi_Minh')
        and inspection.inspected_at <
          ((p_end_date + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
      order by inspection.inspected_at desc, inspection.id desc
      limit 1
    ) latest on true
    left join lateral (
      select min(schedule.due_date) as next_due_date
      from public.material_safety_inspection_schedules schedule
      where schedule.material_id = material.id
    ) due on true
  ), paged_rows as (
    select
      export_rows.*,
      pg_catalog.row_number() over (
        order by
          lower(group_name) collate "vi-x-icu",
          lower(model_name) collate "vi-x-icu",
          material_code,
          material_id
      ) as row_order
    from export_rows
    order by
      lower(group_name) collate "vi-x-icu",
      lower(model_name) collate "vi-x-icu",
      material_code,
      material_id
    offset ((p_page - 1) * p_page_size)
    limit p_page_size
  )
  select pg_catalog.jsonb_build_object(
    'items', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'id', material_id,
            'groupId', group_id,
            'groupCode', group_code,
            'groupName', group_name,
            'modelId', model_id,
            'modelCode', model_code,
            'modelName', model_name,
            'modelUnit', model_unit,
            'materialCode', material_code,
            'materialName', material_name,
            'description', description,
            'serialNumber', serial_number,
            'manufacturer', manufacturer,
            'modelSpecifications', model_specifications,
            'specificationOverrides', specification_overrides,
            'specificationOverrideLabels', specification_override_labels,
            'ownerSnapshot', owner_snapshot,
            'note', note,
            'unitId', unit_id,
            'unitCode', unit_code,
            'unitName', unit_name,
            'unitShortName', unit_short_name,
            'isCompleted', is_completed,
            'isDue', is_due,
            'isInProgress', is_in_progress,
            'inspectedAt', inspected_at,
            'inspectionTypeName', inspection_type_name,
            'inspectorName', inspector_name,
            'overallResult', overall_result,
            'overallNote', overall_note,
            'nextDueDate', next_due_date
          ) order by row_order
        )
        from paged_rows
      ),
      '[]'::jsonb
    ),
    'total', (select count(*)::integer from export_rows),
    'page', p_page,
    'pageSize', p_page_size
  )
  into v_result;

  return v_result;
end;
$function$;

revoke all on function public.get_material_safety_inspection_report_export(
  date, date, uuid, uuid, uuid, uuid, uuid, integer, integer
) from public, anon;
grant execute on function public.get_material_safety_inspection_report_export(
  date, date, uuid, uuid, uuid, uuid, uuid, integer, integer
) to authenticated;
