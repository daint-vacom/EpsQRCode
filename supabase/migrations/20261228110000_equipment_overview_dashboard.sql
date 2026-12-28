create or replace function public.get_equipment_overview_dashboard(
  p_year integer default null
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
  v_current_year integer := extract(year from v_today)::integer;
  v_selected_year integer := coalesce(p_year, v_current_year);
  v_max_month integer := case
    when coalesce(p_year, v_current_year) < v_current_year then 12
    when coalesce(p_year, v_current_year) = v_current_year then extract(month from v_today)::integer
    else 0
  end;
  v_result jsonb;
begin
  if v_uid is null or not coalesce((select public.has_permission('materials:material:view')), false) then
    raise exception 'Permission denied to view equipment overview dashboard' using errcode = '42501';
  end if;

  if v_selected_year < 2000 or v_selected_year > v_current_year + 1 then
    v_selected_year := v_current_year;
  end if;

  with recursive visibility_context as materialized (
    select * from private.current_material_visibility_context()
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
  eps_department_rollup as materialized (
    select distinct on (origin_id)
      origin_id,
      current_id as department_id,
      name as department_name,
      coalesce(nullif(btrim(short_name), ''), nullif(btrim(code), ''), name) as department_short_name
    from custodian_ancestors
    where source_type = 'eps_department'
    order by origin_id, depth asc
  ),
  active_materials as materialized (
    select
      m.id,
      m.code,
      coalesce(nullif(btrim(m.name_override), ''), nullif(m.model_snapshot ->> 'name', ''), m.code) as material_name,
      m.status,
      m.condition,
      m.owner_party_id,
      m.owner_snapshot,
      case
        when m.owner_snapshot ->> 'kind' = 'eps' then 'eps'
        when m.owner_snapshot ->> 'kind' = 'warehouse' then 'warehouse'
        when m.owner_snapshot ->> 'kind' = 'external' then 'external'
        else 'other'
      end as owner_bucket,
      coalesce(
        m.placed_into_service_date,
        (timezone('Asia/Ho_Chi_Minh', m.created_at))::date
      ) as effective_date,
      extract(
        year from coalesce(
          m.placed_into_service_date,
          (timezone('Asia/Ho_Chi_Minh', m.created_at))::date
        )
      )::integer as effective_year,
      extract(
        month from coalesce(
          m.placed_into_service_date,
          (timezone('Asia/Ho_Chi_Minh', m.created_at))::date
        )
      )::integer as effective_month,
      coalesce(
        m.owner_party_id,
        nullif(m.owner_snapshot ->> 'scopePartyId', '')::uuid
      ) as scope_party_id,
      nullif(m.owner_snapshot ->> 'departmentId', '')::uuid as snapshot_department_id,
      nullif(btrim(m.owner_snapshot ->> 'departmentName'), '') as snapshot_department_name,
      nullif(btrim(m.owner_snapshot ->> 'name'), '') as snapshot_owner_name
    from public.materials m
    cross join visibility_context vis
    where m.is_active
      and (
        vis.can_view_all
        or coalesce(m.owner_party_id, nullif(m.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(vis.visible_party_ids)
        or (
          m.status = 'loaned'
          and coalesce(m.borrower_party_id, nullif(m.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(vis.visible_party_ids)
        )
      )
  ),
  -- Non-warehouse active schedules & in-progress inspections
  non_warehouse_schedules as materialized (
    select
      s.material_id,
      s.type_id as inspection_type_id,
      t.name as inspection_type_name,
      s.due_date,
      (s.due_date - v_today)::integer as days_delta,
      in_prog.id as active_inspection_id
    from public.material_safety_inspection_schedules s
    join active_materials am
      on am.id = s.material_id
      and am.owner_bucket <> 'warehouse'
    join public.material_safety_inspection_types t on t.id = s.type_id
    left join lateral (
      select i.id
      from public.material_safety_inspections i
      where i.material_id = s.material_id
        and i.inspection_type_id = s.type_id
        and i.status = 'in_progress'
      order by i.inspected_at desc, i.id desc
      limit 1
    ) in_prog on true
    where exists (
      select 1
      from private.effective_material_safety_inspection_types(s.material_id) cfg
      where cfg.type_id = s.type_id and cfg.enabled
    )
  ),
  material_inspection_state as materialized (
    select
      material_id,
      bool_or(active_inspection_id is not null) as has_in_progress,
      bool_or(active_inspection_id is null and due_date < v_today) as has_overdue,
      bool_or(active_inspection_id is null and due_date = v_today) as has_due_today,
      bool_or(active_inspection_id is null and due_date > v_today and due_date <= (v_today + 30)) as has_upcoming_30d
    from non_warehouse_schedules
    group by material_id
  ),
  material_inspection_bucket as materialized (
    select
      material_id,
      case
        when has_in_progress then 'in_progress'
        when has_overdue then 'overdue'
        when has_due_today then 'due_today'
        when has_upcoming_30d then 'upcoming_30d'
        else null
      end as bucket
    from material_inspection_state
  ),
  totals_agg as (
    select
      count(*)::integer as total_count,
      count(*) filter (where owner_bucket = 'eps')::integer as eps_count,
      count(*) filter (where owner_bucket = 'warehouse')::integer as warehouse_count,
      count(*) filter (where owner_bucket = 'warehouse' and status = 'available')::integer as warehouse_available_count,
      count(*) filter (where owner_bucket = 'warehouse' and status = 'loaned')::integer as warehouse_loaned_count,
      count(*) filter (where owner_bucket = 'external')::integer as external_count,
      count(*) filter (where owner_bucket = 'other')::integer as other_count,
      count(*) filter (where status = 'loaned')::integer as loaned_count,
      count(*) filter (where condition = 'damaged')::integer as damaged_count,
      count(*) filter (where condition = 'damaged' and owner_bucket = 'eps')::integer as damaged_eps_count,
      count(*) filter (where condition = 'damaged' and owner_bucket = 'warehouse')::integer as damaged_warehouse_count,
      count(*) filter (where condition = 'damaged' and owner_bucket = 'external')::integer as damaged_external_count,
      count(*) filter (where condition = 'damaged' and owner_bucket = 'other')::integer as damaged_other_count,
      count(*) filter (where condition = 'damaged' and status = 'available')::integer as damaged_available_count,
      count(*) filter (where condition = 'damaged' and status = 'loaned')::integer as damaged_loaned_count
    from active_materials
  ),
  year_bounds as (
    select
      least(
        v_current_year,
        greatest(
          v_current_year - 9,
          coalesce((select min(effective_year) from active_materials where effective_year >= 2000), v_current_year)
        )
      ) as start_year,
      greatest(v_current_year, v_selected_year) as end_year
  ),
  year_series as (
    select generate_series(yb.start_year, yb.end_year)::integer as year_num
    from year_bounds yb
  ),
  yearly_new as (
    select
      least(greatest(am.effective_year, yb.start_year), yb.end_year) as year_num,
      count(*) filter (where am.owner_bucket = 'eps')::integer as new_eps,
      count(*) filter (where am.owner_bucket = 'warehouse')::integer as new_warehouse,
      count(*) filter (where am.owner_bucket = 'external')::integer as new_external,
      count(*) filter (where am.owner_bucket = 'other')::integer as new_other,
      count(*)::integer as new_total
    from active_materials am
    cross join year_bounds yb
    group by 1
  ),
  yearly_growth as (
    select
      ys.year_num,
      coalesce(yn.new_eps, 0) as new_eps,
      coalesce(yn.new_warehouse, 0) as new_warehouse,
      coalesce(yn.new_external, 0) as new_external,
      coalesce(yn.new_other, 0) as new_other,
      coalesce(yn.new_total, 0) as new_total,
      sum(coalesce(yn.new_eps, 0)) over (order by ys.year_num)::integer as eps_count,
      sum(coalesce(yn.new_warehouse, 0)) over (order by ys.year_num)::integer as warehouse_count,
      sum(coalesce(yn.new_external, 0)) over (order by ys.year_num)::integer as external_count,
      sum(coalesce(yn.new_other, 0)) over (order by ys.year_num)::integer as other_count,
      sum(coalesce(yn.new_total, 0)) over (order by ys.year_num)::integer as total_count
    from year_series ys
    left join yearly_new yn on yn.year_num = ys.year_num
    order by ys.year_num asc
  ),
  prior_years_totals as (
    select
      count(*) filter (where owner_bucket = 'eps')::integer as base_eps,
      count(*) filter (where owner_bucket = 'warehouse')::integer as base_warehouse,
      count(*) filter (where owner_bucket = 'external')::integer as base_external,
      count(*) filter (where owner_bucket = 'other')::integer as base_other,
      count(*)::integer as base_total
    from active_materials
    where effective_year < v_selected_year
  ),
  month_series as (
    select generate_series(1, v_max_month)::integer as month_num
    where v_max_month >= 1
  ),
  monthly_new as (
    select
      am.effective_month as month_num,
      count(*) filter (where am.owner_bucket = 'eps')::integer as new_eps,
      count(*) filter (where am.owner_bucket = 'warehouse')::integer as new_warehouse,
      count(*) filter (where am.owner_bucket = 'external')::integer as new_external,
      count(*) filter (where am.owner_bucket = 'other')::integer as new_other,
      count(*)::integer as new_total
    from active_materials am
    where am.effective_year = v_selected_year
      and am.effective_month between 1 and v_max_month
    group by 1
  ),
  monthly_growth as (
    select
      ms.month_num,
      coalesce(mn.new_eps, 0) as new_eps,
      coalesce(mn.new_warehouse, 0) as new_warehouse,
      coalesce(mn.new_external, 0) as new_external,
      coalesce(mn.new_other, 0) as new_other,
      coalesce(mn.new_total, 0) as new_total,
      (py.base_eps + sum(coalesce(mn.new_eps, 0)) over (order by ms.month_num))::integer as eps_count,
      (py.base_warehouse + sum(coalesce(mn.new_warehouse, 0)) over (order by ms.month_num))::integer as warehouse_count,
      (py.base_external + sum(coalesce(mn.new_external, 0)) over (order by ms.month_num))::integer as external_count,
      (py.base_other + sum(coalesce(mn.new_other, 0)) over (order by ms.month_num))::integer as other_count,
      (py.base_total + sum(coalesce(mn.new_total, 0)) over (order by ms.month_num))::integer as total_count
    from month_series ms
    cross join prior_years_totals py
    left join monthly_new mn on mn.month_num = ms.month_num
    order by ms.month_num asc
  ),
  eps_org_rows as (
    select
      'eps:' || coalesce(edr.department_id::text, am.snapshot_department_id::text, 'unassigned') as org_key,
      'eps_department'::text as org_kind,
      coalesce(edr.department_id, am.snapshot_department_id) as department_id,
      coalesce(edr.department_name, am.snapshot_department_name, 'Đơn vị EPS chưa phân loại') as org_name,
      coalesce(edr.department_short_name, am.snapshot_department_name, 'EPS chưa PL') as org_short_name,
      0 as group_rank,
      count(*)::integer as total_count,
      count(*) filter (where am.condition = 'good')::integer as good_count,
      count(*) filter (where am.condition = 'damaged')::integer as damaged_count,
      count(*) filter (where am.status = 'loaned')::integer as loaned_count,
      count(*) filter (where mib.bucket in ('overdue', 'due_today'))::integer as due_inspection_count
    from active_materials am
    left join eps_department_rollup edr on edr.origin_id = am.scope_party_id
    left join material_inspection_bucket mib on mib.material_id = am.id
    where am.owner_bucket = 'eps'
    group by 1, 2, 3, 4, 5
  ),
  non_eps_bars as (
    select
      'warehouse'::text as org_key,
      'warehouse'::text as org_kind,
      null::uuid as department_id,
      'Thiết bị kho'::text as org_name,
      'Thiết bị kho'::text as org_short_name,
      1 as group_rank,
      count(*)::integer as total_count,
      count(*) filter (where am.condition = 'good')::integer as good_count,
      count(*) filter (where am.condition = 'damaged')::integer as damaged_count,
      count(*) filter (where am.status = 'loaned')::integer as loaned_count,
      0::integer as due_inspection_count
    from active_materials am
    where am.owner_bucket = 'warehouse'
    having count(*) > 0
    union all
    select
      'external'::text as org_key,
      'external'::text as org_kind,
      null::uuid as department_id,
      'Đơn vị ngoài'::text as org_name,
      'Đơn vị ngoài'::text as org_short_name,
      2 as group_rank,
      count(*)::integer as total_count,
      count(*) filter (where am.condition = 'good')::integer as good_count,
      count(*) filter (where am.condition = 'damaged')::integer as damaged_count,
      count(*) filter (where am.status = 'loaned')::integer as loaned_count,
      count(*) filter (where mib.bucket in ('overdue', 'due_today'))::integer as due_inspection_count
    from active_materials am
    left join material_inspection_bucket mib on mib.material_id = am.id
    where am.owner_bucket = 'external'
    having count(*) > 0
    union all
    select
      'other'::text as org_key,
      'other'::text as org_kind,
      null::uuid as department_id,
      'Chưa phân loại'::text as org_name,
      'Khác'::text as org_short_name,
      3 as group_rank,
      count(*)::integer as total_count,
      count(*) filter (where am.condition = 'good')::integer as good_count,
      count(*) filter (where am.condition = 'damaged')::integer as damaged_count,
      count(*) filter (where am.status = 'loaned')::integer as loaned_count,
      count(*) filter (where mib.bucket in ('overdue', 'due_today'))::integer as due_inspection_count
    from active_materials am
    left join material_inspection_bucket mib on mib.material_id = am.id
    where am.owner_bucket = 'other'
    having count(*) > 0
  ),
  organization_rows as (
    select * from eps_org_rows
    union all
    select * from non_eps_bars
  ),
  inspection_counts as (
    select
      count(*) filter (where bucket = 'overdue')::integer as overdue_count,
      count(*) filter (where bucket = 'due_today')::integer as due_today_count,
      count(*) filter (where bucket in ('overdue', 'due_today'))::integer as due_total_count,
      count(*) filter (where bucket = 'upcoming_30d')::integer as upcoming_30d_count,
      count(*) filter (where bucket = 'in_progress')::integer as in_progress_count
    from material_inspection_bucket
  ),
  urgent_inspections as (
    select
      am.id as material_id,
      am.code as material_code,
      am.material_name,
      nws.inspection_type_id,
      nws.inspection_type_name,
      nws.due_date,
      nws.days_delta,
      case
        when nws.active_inspection_id is not null then 'in_progress'
        when nws.due_date < v_today then 'overdue'
        when nws.due_date = v_today then 'due_today'
        else 'upcoming_30d'
      end as status,
      case
        when am.owner_bucket = 'eps' then coalesce(edr.department_short_name, am.snapshot_department_name, am.snapshot_owner_name, 'EPS')
        when am.owner_bucket = 'external' then coalesce(am.snapshot_owner_name, 'Đơn vị ngoài')
        else coalesce(am.snapshot_owner_name, '—')
      end as owner_label
    from non_warehouse_schedules nws
    join active_materials am on am.id = nws.material_id
    left join eps_department_rollup edr on edr.origin_id = am.scope_party_id
    where nws.active_inspection_id is not null
      or nws.due_date <= (v_today + 30)
    order by
      case
        when nws.due_date < v_today and nws.active_inspection_id is null then 0
        when nws.due_date = v_today and nws.active_inspection_id is null then 1
        when nws.active_inspection_id is not null then 2
        else 3
      end asc,
      nws.due_date asc,
      am.code asc
    limit 8
  ),
  warehouse_rows as (
    select
      c.id as warehouse_id,
      c.code as warehouse_code,
      c.name as warehouse_name,
      count(am.id)::integer as total_count,
      count(am.id) filter (where am.status = 'available')::integer as available_count,
      count(am.id) filter (where am.status = 'loaned')::integer as loaned_count,
      count(am.id) filter (where am.condition = 'damaged')::integer as damaged_count
    from public.material_warehouses w
    join public.material_custodians c on c.id = w.custodian_id
    join active_materials am
      on am.owner_bucket = 'warehouse'
      and am.owner_party_id = w.custodian_id
    group by c.id, c.code, c.name
    order by count(am.id) desc, lower(c.name) collate "vi-x-icu" asc, c.id asc
  )
  select jsonb_build_object(
    'selectedYear', v_selected_year,
    'currentYear', v_current_year,
    'availableYears', coalesce((
      select jsonb_agg(ys.year_num order by ys.year_num desc)
      from year_series ys
    ), jsonb_build_array(v_current_year)),
    'totals', jsonb_build_object(
      'totalCount', t.total_count,
      'epsCount', t.eps_count,
      'warehouseCount', t.warehouse_count,
      'externalCount', t.external_count,
      'otherCount', t.other_count,
      'loanedCount', t.loaned_count
    ),
    'yearlyGrowth', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'label', yg.year_num::text,
          'year', yg.year_num,
          'epsCount', yg.eps_count,
          'warehouseCount', yg.warehouse_count,
          'externalCount', yg.external_count,
          'otherCount', yg.other_count,
          'totalCount', yg.total_count,
          'newEpsCount', yg.new_eps,
          'newWarehouseCount', yg.new_warehouse,
          'newExternalCount', yg.new_external,
          'newOtherCount', yg.new_other,
          'newTotalCount', yg.new_total
        )
        order by yg.year_num asc
      )
      from yearly_growth yg
    ), '[]'::jsonb),
    'monthlyGrowth', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'label', 'T' || mg.month_num::text,
          'month', mg.month_num,
          'epsCount', mg.eps_count,
          'warehouseCount', mg.warehouse_count,
          'externalCount', mg.external_count,
          'otherCount', mg.other_count,
          'totalCount', mg.total_count,
          'newEpsCount', mg.new_eps,
          'newWarehouseCount', mg.new_warehouse,
          'newExternalCount', mg.new_external,
          'newOtherCount', mg.new_other,
          'newTotalCount', mg.new_total
        )
        order by mg.month_num asc
      )
      from monthly_growth mg
    ), '[]'::jsonb),
    'organizationBreakdown', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'orgKey', o.org_key,
          'orgKind', o.org_kind,
          'departmentId', o.department_id,
          'name', o.org_name,
          'shortName', o.org_short_name,
          'totalCount', o.total_count,
          'goodCount', o.good_count,
          'damagedCount', o.damaged_count,
          'loanedCount', o.loaned_count,
          'dueInspectionCount', o.due_inspection_count
        )
        order by o.group_rank asc, o.total_count desc, lower(o.org_name) collate "vi-x-icu" asc, o.org_key asc
      )
      from organization_rows o
    ), '[]'::jsonb),
    'inspectionSummary', jsonb_build_object(
      'overdueCount', ic.overdue_count,
      'dueTodayCount', ic.due_today_count,
      'dueTotalCount', ic.due_total_count,
      'upcoming30dCount', ic.upcoming_30d_count,
      'inProgressCount', ic.in_progress_count
    ),
    'urgentInspections', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'materialId', ui.material_id,
          'materialCode', ui.material_code,
          'materialName', ui.material_name,
          'inspectionTypeId', ui.inspection_type_id,
          'inspectionTypeName', ui.inspection_type_name,
          'dueDate', ui.due_date,
          'daysDelta', ui.days_delta,
          'status', ui.status,
          'ownerLabel', ui.owner_label
        )
      )
      from urgent_inspections ui
    ), '[]'::jsonb),
    'warehouseSummary', jsonb_build_object(
      'totalCount', t.warehouse_count,
      'availableCount', t.warehouse_available_count,
      'loanedCount', t.warehouse_loaned_count,
      'damagedCount', t.damaged_warehouse_count,
      'warehouses', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'warehouseId', wr.warehouse_id,
            'warehouseCode', wr.warehouse_code,
            'warehouseName', wr.warehouse_name,
            'totalCount', wr.total_count,
            'availableCount', wr.available_count,
            'loanedCount', wr.loaned_count,
            'damagedCount', wr.damaged_count
          )
          order by wr.total_count desc, lower(wr.warehouse_name) collate "vi-x-icu" asc, wr.warehouse_id asc
        )
        from warehouse_rows wr
      ), '[]'::jsonb)
    ),
    'damagedSummary', jsonb_build_object(
      'totalCount', t.damaged_count,
      'epsCount', t.damaged_eps_count,
      'warehouseCount', t.damaged_warehouse_count,
      'externalCount', t.damaged_external_count,
      'otherCount', t.damaged_other_count,
      'availableCount', t.damaged_available_count,
      'loanedCount', t.damaged_loaned_count
    )
  ) into v_result
  from totals_agg t
  cross join inspection_counts ic;

  return v_result;
end;
$$;

revoke all on function public.get_equipment_overview_dashboard(integer) from public, anon;
grant execute on function public.get_equipment_overview_dashboard(integer) to authenticated;
