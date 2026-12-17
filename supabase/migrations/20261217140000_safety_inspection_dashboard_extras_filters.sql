drop function if exists public.get_safety_inspection_dashboard_extras(date, date, integer, uuid);

create or replace function public.get_safety_inspection_dashboard_extras(
  p_start_date date,
  p_end_date date,
  p_year integer,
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
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (timezone('Asia/Ho_Chi_Minh', now()))::date;
  v_year integer := coalesce(p_year, extract(year from v_today)::integer);
  v_year_start date := make_date(v_year, 1, 1);
  v_year_end date := make_date(v_year, 12, 31);
  v_group_ids uuid[];
  v_result jsonb;
begin
  if v_uid is null or not (select public.has_permission('materials:material:view')) then
    raise exception 'Permission denied to view safety inspection dashboard' using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then
    raise exception 'Invalid date range' using errcode = '22023';
  end if;

  if p_group_id is not null then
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

  with recursive visibility_context as materialized (
    select * from private.current_material_visibility_context()
  ),
  dept_scope as (
    select c.id
    from public.material_custodians c
    where p_eps_department_id is not null and c.id = p_eps_department_id
    union all
    select child.id
    from public.material_custodians child
    join dept_scope ds on child.parent_id = ds.id
  ),
  dept_scope_ids as materialized (
    select array_agg(id) as ids from dept_scope
  ),
  custodian_ancestors as (
    select
      c.id as origin_id,
      c.id as current_id,
      c.parent_id,
      c.source_type,
      c.name,
      c.short_name,
      c.code,
      0 as depth
    from public.material_custodians c
    union all
    select
      ca.origin_id,
      p.id as current_id,
      p.parent_id,
      p.source_type,
      p.name,
      p.short_name,
      p.code,
      ca.depth + 1
    from custodian_ancestors ca
    join public.material_custodians p on p.id = ca.parent_id
    where ca.depth < 6
  ),
  custodian_rollup as materialized (
    select distinct on (origin_id)
      origin_id,
      name as unit_name,
      coalesce(nullif(btrim(short_name), ''), nullif(btrim(code), ''), name) as unit_short_name
    from custodian_ancestors
    order by
      origin_id,
      case when source_type = 'eps_department' then 0 else 1 end,
      depth asc
  ),
  group_ancestors as (
    select
      g.id as origin_id,
      g.id as current_id,
      g.parent_id,
      g.code,
      g.name,
      0 as depth
    from public.material_groups g
    union all
    select
      ga.origin_id,
      p.id as current_id,
      p.parent_id,
      p.code,
      p.name,
      ga.depth + 1
    from group_ancestors ga
    join public.material_groups p on p.id = ga.parent_id
    where ga.depth < 8
  ),
  root_groups as materialized (
    select distinct on (origin_id)
      origin_id,
      current_id as root_group_id,
      code as root_group_code,
      name as root_group_name
    from group_ancestors
    order by origin_id, depth desc
  ),
  visible_materials as materialized (
    select
      m.id,
      m.code,
      coalesce(nullif(btrim(m.name_override), ''), nullif(m.model_snapshot ->> 'name', ''), m.code) as material_name,
      model.group_id,
      coalesce(
        case when m.status = 'loaned' then m.borrower_party_id end,
        m.owner_party_id,
        nullif(
          case when m.status = 'loaned' then m.borrower_snapshot ->> 'scopePartyId' else m.owner_snapshot ->> 'scopePartyId' end,
          ''
        )::uuid
      ) as effective_party_id,
      coalesce(
        case when m.status = 'loaned' then nullif(btrim(m.borrower_snapshot ->> 'name'), '') end,
        nullif(btrim(m.owner_snapshot ->> 'name'), ''),
        '—'
      ) as fallback_unit_name
    from public.materials m
    join public.material_models model on model.id = m.model_id
    cross join visibility_context vis
    cross join dept_scope_ids ds
    cross join lateral (
      select case when m.status = 'loaned' then m.borrower_snapshot else m.owner_snapshot end as assignment_snapshot
    ) assignment
    left join public.material_custodians source_unit
      on source_unit.id = coalesce(
        case when m.status = 'loaned' then m.borrower_party_id end,
        m.owner_party_id,
        nullif(assignment.assignment_snapshot ->> 'scopePartyId', '')::uuid
      )
    where m.is_active
      and m.owner_snapshot ->> 'kind' is distinct from 'warehouse'
      and (
        vis.can_view_all
        or coalesce(m.owner_party_id, nullif(m.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(vis.visible_party_ids)
        or (
          m.status = 'loaned'
          and coalesce(m.borrower_party_id, nullif(m.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(vis.visible_party_ids)
        )
      )
      and (v_group_ids is null or model.group_id = any(v_group_ids))
      and (p_model_id is null or m.model_id = p_model_id)
      and (
        p_eps_department_id is null
        or coalesce(
          case when m.status = 'loaned' then m.borrower_party_id end,
          m.owner_party_id,
          nullif(m.owner_snapshot ->> 'scopePartyId', '')::uuid
        ) = any(ds.ids)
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
        or nullif(assignment.assignment_snapshot ->> 'employeeId', '')::uuid = p_eps_employee_id
      )
  ),
  period_inspections as materialized (
    select
      i.id,
      i.material_id,
      i.inspection_type_id,
      i.status,
      i.overall_result,
      (i.inspected_at at time zone 'Asia/Ho_Chi_Minh')::date as inspected_date_vn
    from public.material_safety_inspections i
    join visible_materials vm on vm.id = i.material_id
    where (
      i.status = 'completed'
      and (i.inspected_at at time zone 'Asia/Ho_Chi_Minh')::date between p_start_date and p_end_date
    )
    or i.status = 'in_progress'
  ),
  latest_completed_per_material_type as materialized (
    select distinct on (material_id, inspection_type_id)
      material_id,
      inspection_type_id,
      overall_result,
      inspected_date_vn
    from period_inspections
    where status = 'completed'
    order by material_id, inspection_type_id, inspected_date_vn desc, id desc
  ),
  active_schedules as materialized (
    select
      s.material_id,
      s.type_id as inspection_type_id,
      t.name as inspection_type_name,
      s.due_date,
      (s.due_date - v_today)::integer as days_delta,
      (
        select i.id
        from public.material_safety_inspections i
        where i.material_id = s.material_id
          and i.inspection_type_id = s.type_id
          and i.status = 'in_progress'
        order by i.inspected_at desc, i.id desc
        limit 1
      ) as active_inspection_id
    from public.material_safety_inspection_schedules s
    join visible_materials vm on vm.id = s.material_id
    join public.material_safety_inspection_types t on t.id = s.type_id
    where exists (
      select 1
      from private.effective_material_safety_inspection_types(s.material_id) cfg
      where cfg.type_id = s.type_id and cfg.enabled
    )
  ),
  period_material_type_universe as materialized (
    select
      coalesce(lc.material_id, sch.material_id) as material_id,
      coalesce(lc.inspection_type_id, sch.inspection_type_id) as inspection_type_id,
      t.name as inspection_type_name,
      (lc.material_id is not null) as is_completed,
      lc.overall_result,
      (sch.active_inspection_id is not null) as is_in_progress,
      (sch.due_date is not null and sch.due_date < v_today and lc.material_id is null) as is_overdue,
      (sch.due_date is not null and sch.due_date between v_today and (v_today + 30) and lc.material_id is null) as is_upcoming_30d
    from latest_completed_per_material_type lc
    full outer join (
      select *
      from active_schedules
      where due_date between p_start_date and p_end_date
        or due_date < v_today
        or active_inspection_id is not null
    ) sch
      on sch.material_id = lc.material_id
      and sch.inspection_type_id = lc.inspection_type_id
    join public.material_safety_inspection_types t
      on t.id = coalesce(lc.inspection_type_id, sch.inspection_type_id)
  ),
  material_period_status as materialized (
    select
      u.material_id,
      bool_or(u.is_completed) as has_completed,
      bool_or(u.overall_result = 'failed') as has_failed,
      bool_or(u.overall_result = 'passed') as has_passed,
      bool_or(u.is_in_progress) as has_in_progress,
      bool_or(u.is_overdue) as has_overdue,
      bool_or(u.is_upcoming_30d) as has_upcoming_30d
    from period_material_type_universe u
    group by u.material_id
  ),
  summary_counts as (
    select
      count(*) filter (where has_completed and not has_failed)::integer as passed_materials,
      count(*) filter (where has_completed and has_failed)::integer as failed_materials,
      count(*) filter (where not has_completed and not has_in_progress and has_overdue)::integer as overdue_materials,
      count(*) filter (where not has_completed and not has_in_progress and not has_overdue and has_upcoming_30d)::integer as upcoming_30d_materials
    from material_period_status
  ),
  year_months as (
    select generate_series(1, 12)::integer as month_num
  ),
  year_completed as (
    select
      extract(month from (i.inspected_at at time zone 'Asia/Ho_Chi_Minh'))::integer as month_num,
      count(distinct i.material_id)::integer as completed_count
    from public.material_safety_inspections i
    join visible_materials vm on vm.id = i.material_id
    where i.status = 'completed'
      and (i.inspected_at at time zone 'Asia/Ho_Chi_Minh')::date between v_year_start and v_year_end
    group by 1
  ),
  year_schedules_by_month as (
    select
      extract(month from s.due_date)::integer as month_num,
      count(distinct s.material_id) filter (where s.active_inspection_id is not null)::integer as in_progress_count,
      count(distinct s.material_id) filter (where s.active_inspection_id is null)::integer as not_inspected_count
    from active_schedules s
    where s.due_date between v_year_start and v_year_end
    group by 1
  ),
  type_breakdown as (
    select
      u.inspection_type_id as type_id,
      u.inspection_type_name as type_name,
      count(distinct u.material_id)::integer as total_count,
      count(distinct u.material_id) filter (where u.is_completed)::integer as completed_count,
      count(distinct u.material_id) filter (where u.is_completed and u.overall_result = 'passed')::integer as passed_count,
      count(distinct u.material_id) filter (where u.is_completed and u.overall_result = 'failed')::integer as failed_count,
      count(distinct u.material_id) filter (where u.is_overdue)::integer as overdue_count
    from period_material_type_universe u
    group by u.inspection_type_id, u.inspection_type_name
    order by count(distinct u.material_id) desc, u.inspection_type_name asc
  ),
  group_breakdown as (
    select
      rg.root_group_id as group_id,
      rg.root_group_code as group_code,
      rg.root_group_name as group_name,
      count(distinct mps.material_id)::integer as total_count,
      count(distinct mps.material_id) filter (where mps.has_completed)::integer as completed_count,
      count(distinct mps.material_id) filter (where not mps.has_completed and mps.has_overdue)::integer as overdue_count
    from material_period_status mps
    join visible_materials vm on vm.id = mps.material_id
    join root_groups rg on rg.origin_id = vm.group_id
    group by rg.root_group_id, rg.root_group_code, rg.root_group_name
    order by
      (count(distinct mps.material_id) filter (where mps.has_completed))::numeric
        / nullif(count(distinct mps.material_id), 0)::numeric asc,
      count(distinct mps.material_id) desc
    limit 6
  ),
  urgent_schedules as (
    select
      s.material_id,
      vm.code as material_code,
      vm.material_name,
      s.inspection_type_id,
      s.inspection_type_name,
      coalesce(cr.unit_short_name, vm.fallback_unit_name) as unit_short_name,
      s.due_date,
      s.days_delta,
      s.active_inspection_id
    from active_schedules s
    join visible_materials vm on vm.id = s.material_id
    left join custodian_rollup cr on cr.origin_id = vm.effective_party_id
    where s.due_date <= (v_today + 30)
    order by s.due_date asc, vm.code asc
    limit 6
  )
  select jsonb_build_object(
    'passedMaterials', coalesce(sc.passed_materials, 0),
    'failedMaterials', coalesce(sc.failed_materials, 0),
    'overdueMaterials', coalesce(sc.overdue_materials, 0),
    'upcoming30DaysMaterials', coalesce(sc.upcoming_30d_materials, 0),
    'monthlyPlan', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'month', ym.month_num,
          'completed', coalesce(yc.completed_count, 0),
          'inProgress', coalesce(ys.in_progress_count, 0),
          'notInspected', coalesce(ys.not_inspected_count, 0)
        )
        order by ym.month_num
      )
      from year_months ym
      left join year_completed yc on yc.month_num = ym.month_num
      left join year_schedules_by_month ys on ys.month_num = ym.month_num
    ), '[]'::jsonb),
    'inspectionTypeBreakdown', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'typeId', tb.type_id,
          'typeName', tb.type_name,
          'totalCount', tb.total_count,
          'completedCount', tb.completed_count,
          'passedCount', tb.passed_count,
          'failedCount', tb.failed_count,
          'overdueCount', tb.overdue_count
        )
        order by tb.total_count desc, tb.type_name asc
      )
      from type_breakdown tb
    ), '[]'::jsonb),
    'groupBreakdown', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'groupId', gb.group_id,
          'groupCode', gb.group_code,
          'groupName', gb.group_name,
          'totalCount', gb.total_count,
          'completedCount', gb.completed_count,
          'overdueCount', gb.overdue_count
        )
        order by
          (gb.completed_count::numeric / nullif(gb.total_count, 0)::numeric) asc,
          gb.total_count desc
      )
      from group_breakdown gb
    ), '[]'::jsonb),
    'urgentSchedules', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'materialId', us.material_id,
          'materialCode', us.material_code,
          'materialName', us.material_name,
          'inspectionTypeId', us.inspection_type_id,
          'inspectionTypeName', us.inspection_type_name,
          'unitShortName', us.unit_short_name,
          'dueDate', us.due_date,
          'daysDelta', us.days_delta,
          'activeInspectionId', us.active_inspection_id
        )
        order by us.due_date asc, us.material_code asc
      )
      from urgent_schedules us
    ), '[]'::jsonb)
  )
  into v_result
  from summary_counts sc;

  return v_result;
end;
$$;

revoke all on function public.get_safety_inspection_dashboard_extras(date, date, integer, uuid, uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.get_safety_inspection_dashboard_extras(date, date, integer, uuid, uuid, uuid, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
