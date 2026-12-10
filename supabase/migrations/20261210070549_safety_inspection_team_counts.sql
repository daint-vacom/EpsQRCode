create or replace function public.get_material_safety_inspection_report(
  p_start_date date,
  p_end_date date,
  p_group_id uuid default null,
  p_model_id uuid default null,
  p_eps_department_id uuid default null,
  p_eps_team_id uuid default null,
  p_eps_employee_id uuid default null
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
  v_is_eps_account boolean;
  v_has_all_eps_scope boolean;
  v_has_eps_org_scope boolean;
  v_organization_breakdown text;
begin
  if (select auth.uid()) is null
    or not public.has_permission('materials:material:view') then
    raise exception 'Permission denied to view material safety inspection reports'
      using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null
    or p_start_date > p_end_date
    or p_end_date >= date '9999-12-31' then
    raise exception 'Invalid safety inspection report date range'
      using errcode = '22023';
  end if;

  select exists (
    select 1 from private.current_account_eps_employee()
  )
  into v_is_eps_account;

  select
    coalesce(pg_catalog.bool_or(role_permission.scope = 'all'), false),
    coalesce(
      pg_catalog.bool_or(role_permission.scope in ('team', 'department', 'all')),
      false
    )
  into v_has_all_eps_scope, v_has_eps_org_scope
  from public.user_roles assignment
  join public.roles role_record
    on role_record.id = assignment.role_id
   and role_record.is_active
  join public.role_permissions role_permission
    on role_permission.role_id = role_record.id
   and role_permission.permission_code = 'materials:material:view'
  join public.permission_definitions definition
    on definition.code = role_permission.permission_code
   and definition.is_active
  where assignment.user_id = (select auth.uid());

  v_organization_breakdown := case
    when v_is_eps_account
      and v_has_eps_org_scope
      and (
        not v_has_all_eps_scope
        or p_eps_department_id is not null
        or p_eps_team_id is not null
        or p_eps_employee_id is not null
      ) then 'team'
    else 'unit'
  end;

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
      source_unit.type as source_party_type,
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
      and (
        source_unit.source_type in ('eps_department', 'eps_team')
        or source_unit.type = 'external'
      )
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
  ), report_units as materialized (
    select
      department.id as unit_id,
      department.code as unit_code,
      department.name as unit_name,
      department.short_name as unit_short_name,
      department.source_type as unit_source_type
    from public.material_custodians department
    cross join visibility_context visibility
    where department.is_active
      and department.source_type = 'eps_department'
      and (
        visibility.can_view_all
        or department.id = any(visibility.visible_party_ids)
        or exists (
          select 1
          from public.material_custodians team
          where team.parent_id = department.id
            and team.source_type = 'eps_team'
            and team.is_active
            and team.id = any(visibility.visible_party_ids)
        )
      )
      and (
        p_eps_department_id is null
        or department.id = p_eps_department_id
      )
      and (
        p_eps_team_id is null
        or exists (
          select 1
          from visible_materials filtered_material
          where filtered_material.unit_id = department.id
            and filtered_material.team_id = p_eps_team_id
        )
      )
      and (
        p_eps_employee_id is null
        or exists (
          select 1
          from visible_materials filtered_material
          where filtered_material.unit_id = department.id
            and filtered_material.employee_id = p_eps_employee_id
        )
      )
    union
    select
      department.id as unit_id,
      department.code as unit_code,
      department.name as unit_name,
      department.short_name as unit_short_name,
      department.source_type as unit_source_type
    from visible_materials material
    join public.material_custodians department on department.id = material.unit_id
    where department.is_active
      and department.source_type = 'eps_department'
  ), report_teams as materialized (
    select distinct
      material.team_id,
      team.code as team_code,
      team.name as team_name,
      team.short_name as team_short_name,
      unit.unit_id,
      unit.unit_name,
      unit.unit_short_name
    from visible_materials material
    join report_units unit on unit.unit_id = material.unit_id
    left join public.material_custodians team
      on team.id = material.team_id
     and team.source_type = 'eps_team'
    where material.source_party_type in ('department', 'team')
  ), period_activity as (
    select inspection.material_id, true as is_completed, false as is_due,
      false as is_in_progress, null::date as due_date
    from public.material_safety_inspections inspection
    join visible_materials material on material.id = inspection.material_id
    join report_models model on model.model_id = material.model_id
    where inspection.status = 'completed'
      and inspection.inspected_at >=
        (p_start_date::timestamp at time zone 'Asia/Ho_Chi_Minh')
      and inspection.inspected_at <
        ((p_end_date + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
    group by inspection.material_id
    union all
    select schedule.material_id, false as is_completed, true as is_due,
      pg_catalog.bool_or(exists (
        select 1
        from public.material_safety_inspections active
        where active.material_id = schedule.material_id
          and active.inspection_type_id = schedule.type_id
          and active.status = 'in_progress'
      )) as is_in_progress,
      pg_catalog.min(schedule.due_date) as due_date
    from public.material_safety_inspection_schedules schedule
    join visible_materials material on material.id = schedule.material_id
    join public.materials scheduled_material
      on scheduled_material.id = schedule.material_id
     and scheduled_material.is_active
    join report_models model on model.model_id = material.model_id
    where schedule.due_date between p_start_date and p_end_date
    group by schedule.material_id
  ), period_materials as (
    select
      period_activity.material_id,
      pg_catalog.bool_or(period_activity.is_completed) as is_completed,
      pg_catalog.bool_or(period_activity.is_due) as is_due,
      pg_catalog.bool_or(period_activity.is_in_progress) as is_in_progress,
      pg_catalog.min(period_activity.due_date)
        filter (where period_activity.is_due) as nearest_due_date
    from period_activity
    group by period_activity.material_id
  ), inspection_counts as (
    select
      model.group_id,
      model.group_code,
      model.group_name,
      model.model_id,
      model.model_code,
      model.model_name,
      model.model_unit,
      unit.unit_id,
      unit.unit_code,
      unit.unit_name,
      unit.unit_short_name,
      unit.unit_source_type,
      pg_catalog.count(distinct material.id)::integer as material_count,
      (pg_catalog.count(distinct material.id)
        filter (where period.is_completed))::integer as completed_material_count,
      (pg_catalog.count(distinct material.id)
        filter (where period.is_due))::integer as due_material_count,
      (pg_catalog.count(distinct material.id)
        filter (where period.is_in_progress and not period.is_completed))::integer as in_progress_material_count,
      (pg_catalog.count(distinct material.id)
        filter (where period.is_due and not period.is_in_progress and not period.is_completed))::integer as not_inspected_material_count
    from period_materials period
    join visible_materials material on material.id = period.material_id
    join report_models model on model.model_id = material.model_id
    join report_units unit on unit.unit_id = material.unit_id
    group by
      model.group_id,
      model.group_code,
      model.group_name,
      model.model_id,
      model.model_code,
      model.model_name,
      model.model_unit,
      unit.unit_id,
      unit.unit_code,
      unit.unit_name,
      unit.unit_short_name,
      unit.unit_source_type
  ), organization_counts as (
    select
      unit.unit_id,
      unit.unit_code,
      unit.unit_name,
      unit.unit_short_name,
      unit.unit_source_type,
      coalesce(counts.material_count, 0)::integer as material_count,
      coalesce(counts.completed_material_count, 0)::integer as completed_material_count,
      coalesce(counts.in_progress_material_count, 0)::integer as in_progress_material_count,
      coalesce(counts.not_inspected_material_count, 0)::integer as not_inspected_material_count,
      counts.nearest_due_date
    from report_units unit
    left join (
      select
        material.unit_id,
        pg_catalog.count(distinct period.material_id)::integer as material_count,
        (pg_catalog.count(distinct period.material_id)
          filter (where period.is_completed))::integer as completed_material_count,
        (pg_catalog.count(distinct period.material_id)
          filter (where period.is_in_progress and not period.is_completed))::integer as in_progress_material_count,
        (pg_catalog.count(distinct period.material_id)
          filter (where period.is_due and not period.is_in_progress and not period.is_completed))::integer as not_inspected_material_count,
        pg_catalog.min(period.nearest_due_date)
          filter (where not period.is_completed) as nearest_due_date
      from period_materials period
      join visible_materials material on material.id = period.material_id
      where material.source_party_type in ('department', 'team')
      group by material.unit_id
    ) counts on counts.unit_id = unit.unit_id
    union all
    select
      null::uuid as unit_id,
      null::text as unit_code,
      null::text as unit_name,
      null::text as unit_short_name,
      'external'::text as unit_source_type,
      pg_catalog.count(distinct period.material_id)::integer as material_count,
      (pg_catalog.count(distinct period.material_id)
        filter (where period.is_completed))::integer as completed_material_count,
      (pg_catalog.count(distinct period.material_id)
        filter (where period.is_in_progress and not period.is_completed))::integer as in_progress_material_count,
      (pg_catalog.count(distinct period.material_id)
        filter (where period.is_due and not period.is_in_progress and not period.is_completed))::integer as not_inspected_material_count,
      pg_catalog.min(period.nearest_due_date)
        filter (where not period.is_completed) as nearest_due_date
    from period_materials period
    join visible_materials material on material.id = period.material_id
    where material.source_party_type = 'external'
  ), team_activity_counts as (
    select
      material.team_id,
      material.unit_id,
      pg_catalog.count(distinct period.material_id)::integer as material_count,
      (pg_catalog.count(distinct period.material_id)
        filter (where period.is_completed))::integer as completed_material_count,
      (pg_catalog.count(distinct period.material_id)
        filter (where period.is_in_progress and not period.is_completed))::integer as in_progress_material_count,
      (pg_catalog.count(distinct period.material_id)
        filter (where period.is_due and not period.is_in_progress and not period.is_completed))::integer as not_inspected_material_count,
      pg_catalog.min(period.nearest_due_date)
        filter (where not period.is_completed) as nearest_due_date
    from period_materials period
    join visible_materials material on material.id = period.material_id
    where material.source_party_type in ('department', 'team')
    group by material.team_id, material.unit_id
  ), team_counts as (
    select
      team.team_id,
      team.team_code,
      team.team_name,
      team.team_short_name,
      team.unit_id,
      team.unit_name,
      team.unit_short_name,
      coalesce(counts.material_count, 0)::integer as material_count,
      coalesce(counts.completed_material_count, 0)::integer as completed_material_count,
      coalesce(counts.in_progress_material_count, 0)::integer as in_progress_material_count,
      coalesce(counts.not_inspected_material_count, 0)::integer as not_inspected_material_count,
      counts.nearest_due_date
    from report_teams team
    left join team_activity_counts counts
      on counts.team_id is not distinct from team.team_id
     and counts.unit_id = team.unit_id
  )
  select pg_catalog.jsonb_build_object(
    'organizationBreakdown', v_organization_breakdown,
    'items', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'groupId', group_id,
            'groupCode', group_code,
            'groupName', group_name,
            'modelId', model_id,
            'modelCode', model_code,
            'modelName', model_name,
            'modelUnit', model_unit,
            'unitId', unit_id,
            'unitCode', unit_code,
            'unitName', unit_name,
            'unitShortName', unit_short_name,
            'unitSourceType', unit_source_type,
            'materialCount', material_count,
            'completedMaterialCount', completed_material_count,
            'dueMaterialCount', due_material_count
          ) order by
            lower(group_name) collate "vi-x-icu",
            lower(model_name) collate "vi-x-icu",
            case unit_source_type when 'eps_department' then 0 else 1 end,
            lower(unit_name) collate "vi-x-icu",
            unit_id
        )
        from inspection_counts
      ),
      '[]'::jsonb
    ),
    'models', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'groupId', group_id,
            'groupCode', group_code,
            'groupName', group_name,
            'modelId', model_id,
            'modelCode', model_code,
            'modelName', model_name,
            'modelUnit', model_unit
          ) order by
            lower(group_name) collate "vi-x-icu",
            lower(model_name) collate "vi-x-icu",
            model_id
        )
        from report_models
        where exists (
          select 1
          from inspection_counts report_count
          where report_count.model_id = report_models.model_id
            and report_count.material_count > 0
        )
      ),
      '[]'::jsonb
    ),
    'units', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'unitId', unit_id,
            'unitCode', unit_code,
            'unitName', unit_name,
            'unitShortName', unit_short_name,
            'unitSourceType', unit_source_type
          ) order by
            case unit_source_type when 'eps_department' then 0 else 1 end,
            lower(unit_name) collate "vi-x-icu",
            unit_id
        )
        from report_units
      ),
      '[]'::jsonb
    ),
    'organizationCounts', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'unitId', unit_id,
            'unitCode', unit_code,
            'unitName', unit_name,
            'unitShortName', unit_short_name,
            'unitSourceType', unit_source_type,
            'materialCount', material_count,
            'completedMaterialCount', completed_material_count,
            'inProgressMaterialCount', in_progress_material_count,
            'notInspectedMaterialCount', not_inspected_material_count,
            'nearestDueDate', nearest_due_date
          ) order by
            case unit_source_type when 'eps_department' then 0 else 1 end,
            lower(coalesce(unit_name, '')) collate "vi-x-icu",
            unit_id nulls last
        )
        from organization_counts
      ),
      '[]'::jsonb
    ),
    'teamCounts', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'teamId', team_id,
            'teamCode', team_code,
            'teamName', team_name,
            'teamShortName', team_short_name,
            'unitId', unit_id,
            'unitName', unit_name,
            'unitShortName', unit_short_name,
            'materialCount', material_count,
            'completedMaterialCount', completed_material_count,
            'inProgressMaterialCount', in_progress_material_count,
            'notInspectedMaterialCount', not_inspected_material_count,
            'nearestDueDate', nearest_due_date
          ) order by
            lower(unit_name) collate "vi-x-icu",
            lower(coalesce(team_name, '')) collate "vi-x-icu",
            team_id nulls last
        )
        from team_counts
      ),
      '[]'::jsonb
    ),
    'totalMaterials', coalesce(
      (select pg_catalog.sum(material_count) from inspection_counts),
      0
    )::integer,
    'completedMaterials', coalesce(
      (select pg_catalog.sum(completed_material_count) from inspection_counts),
      0
    )::integer,
    'dueMaterials', coalesce(
      (select pg_catalog.sum(due_material_count) from inspection_counts),
      0
    )::integer,
    'inProgressMaterials', coalesce(
      (select pg_catalog.sum(in_progress_material_count) from inspection_counts),
      0
    )::integer,
    'notInspectedMaterials', coalesce(
      (select pg_catalog.sum(not_inspected_material_count) from inspection_counts),
      0
    )::integer
  )
  into v_result;

  return v_result;
end;
$function$;

revoke all on function public.get_material_safety_inspection_report(
  date, date, uuid, uuid, uuid, uuid, uuid
) from public, anon;
grant execute on function public.get_material_safety_inspection_report(
  date, date, uuid, uuid, uuid, uuid, uuid
) to authenticated;
