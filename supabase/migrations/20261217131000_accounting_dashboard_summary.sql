create or replace function public.get_accounting_dashboard_summary(
  p_start_date date,
  p_end_date date,
  p_asset_type text default null,
  p_capital_source_id uuid default null,
  p_eps_department_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_can_view_materials boolean := coalesce((select public.has_permission('materials:material:view')), false);
  v_can_view_receipts boolean := coalesce((select public.has_permission('materials:receipt:view')), false);
  v_today date := (timezone('Asia/Ho_Chi_Minh', now()))::date;
  v_asset_type text := nullif(btrim(p_asset_type), '');
  v_result jsonb;
begin
  if v_uid is null or (not v_can_view_materials and not v_can_view_receipts) then
    raise exception 'Permission denied to view accounting dashboard' using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then
    raise exception 'Invalid date range' using errcode = '22023';
  end if;

  if v_asset_type is not null and v_asset_type not in ('fixed_asset', 'tool_equipment', 'unassigned') then
    raise exception 'Invalid asset type filter' using errcode = '22023';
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
      c.type,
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
      p.type,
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
      current_id as org_id,
      name as org_name,
      coalesce(nullif(btrim(short_name), ''), nullif(btrim(code), ''), name) as org_short_name,
      case
        when source_type in ('eps_department', 'eps_team', 'eps_employee') or type in ('department', 'team', 'person') then 'eps_department'
        when source_type = 'warehouse' or type = 'warehouse' then 'warehouse'
        when source_type = 'external_organization' or type = 'external' then 'external'
        else 'other'
      end as org_kind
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
  scoped_materials as materialized (
    select
      m.id,
      m.is_active,
      m.condition,
      coalesce(m.asset_type, model.asset_type) as effective_asset_type,
      coalesce(m.unit_price_override, model.unit_price_default) as effective_unit_price,
      m.capital_source_id,
      m.placed_into_service_date,
      m.linked_codes,
      m.owner_party_id,
      m.owner_snapshot,
      model.group_id,
      coalesce(qr.scan_count, 0) > 0 as is_qr_scanned,
      (lbl.material_id is not null) as is_qr_printed
    from public.materials m
    join public.material_models model on model.id = m.model_id
    cross join visibility_context vis
    cross join dept_scope_ids ds
    left join public.material_qr_scan_counts qr on qr.material_id = m.id
    left join public.material_last_label_templates lbl on lbl.material_id = m.id
    where v_can_view_materials
      and (
        vis.can_view_all
        or coalesce(m.owner_party_id, nullif(m.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(vis.visible_party_ids)
        or (
          m.status = 'loaned'
          and coalesce(m.borrower_party_id, nullif(m.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(vis.visible_party_ids)
        )
      )
      and (
        v_asset_type is null
        or (v_asset_type = 'unassigned' and coalesce(m.asset_type, model.asset_type) is null)
        or coalesce(m.asset_type, model.asset_type) = v_asset_type
      )
      and (p_capital_source_id is null or m.capital_source_id = p_capital_source_id)
      and (
        p_eps_department_id is null
        or coalesce(m.owner_party_id, nullif(m.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(ds.ids)
      )
  ),
  active_materials as materialized (
    select * from scoped_materials where is_active
  ),
  valuation_agg as (
    select
      count(*) filter (where is_active)::integer as active_count,
      count(*) filter (where not is_active)::integer as inactive_count,
      count(*) filter (where is_active and condition = 'damaged')::integer as damaged_count,
      count(*) filter (where is_active and effective_unit_price is not null)::integer as priced_count,
      count(*) filter (where is_active and effective_unit_price is null)::integer as missing_price_count,
      coalesce(sum(effective_unit_price) filter (where is_active), 0)::double precision as total_original_value,
      count(*) filter (where is_active and effective_asset_type = 'fixed_asset')::integer as fixed_asset_count,
      coalesce(sum(effective_unit_price) filter (where is_active and effective_asset_type = 'fixed_asset'), 0)::double precision as fixed_asset_value,
      count(*) filter (where is_active and effective_asset_type = 'tool_equipment')::integer as tool_equipment_count,
      coalesce(sum(effective_unit_price) filter (where is_active and effective_asset_type = 'tool_equipment'), 0)::double precision as tool_equipment_value,
      count(*) filter (where is_active and effective_asset_type is null)::integer as unassigned_asset_count,
      coalesce(sum(effective_unit_price) filter (where is_active and effective_asset_type is null), 0)::double precision as unassigned_asset_value,
      coalesce(sum(effective_unit_price) filter (where is_active and condition = 'damaged'), 0)::double precision as damaged_original_value,
      coalesce(sum(effective_unit_price) filter (where not is_active), 0)::double precision as inactive_original_value
    from scoped_materials
  ),
  capital_source_agg as (
    select
      am.capital_source_id,
      cs.code as source_code,
      coalesce(cs.name, 'Chưa gắn nguồn vốn') as source_name,
      coalesce(cs.sort_order, 999999) as sort_order,
      count(*)::integer as material_count,
      coalesce(sum(am.effective_unit_price), 0)::double precision as total_value
    from active_materials am
    left join public.material_capital_sources cs on cs.id = am.capital_source_id
    group by am.capital_source_id, cs.code, cs.name, cs.sort_order
    order by coalesce(sum(am.effective_unit_price), 0) desc, count(*) desc, coalesce(cs.sort_order, 999999) asc
  ),
  org_agg as (
    select
      coalesce(cr.org_id::text, 'other:' || lower(coalesce(nullif(btrim(am.owner_snapshot ->> 'name'), ''), 'unknown'))) as org_key,
      coalesce(cr.org_kind, case
        when am.owner_snapshot ->> 'kind' = 'warehouse' then 'warehouse'
        when am.owner_snapshot ->> 'kind' = 'external' then 'external'
        else 'other'
      end) as org_kind,
      coalesce(cr.org_name, nullif(btrim(am.owner_snapshot ->> 'name'), ''), 'Đơn vị khác') as org_name,
      coalesce(cr.org_short_name, nullif(btrim(am.owner_snapshot ->> 'name'), ''), 'Khác') as org_short_name,
      count(*) filter (where am.effective_asset_type = 'fixed_asset')::integer as fixed_asset_count,
      count(*) filter (where am.effective_asset_type = 'tool_equipment')::integer as tool_equipment_count,
      count(*) filter (where am.effective_asset_type is null)::integer as unassigned_count,
      count(*) filter (where am.condition = 'damaged')::integer as damaged_count,
      coalesce(sum(am.effective_unit_price), 0)::double precision as total_value,
      count(*) filter (where am.is_qr_scanned)::integer as qr_scanned_count
    from active_materials am
    left join custodian_rollup cr
      on cr.origin_id = coalesce(
        am.owner_party_id,
        nullif(am.owner_snapshot ->> 'scopePartyId', '')::uuid
      )
    group by 1, 2, 3, 4
    order by coalesce(sum(am.effective_unit_price), 0) desc, count(*) desc, org_name asc
    limit 12
  ),
  group_agg as (
    select
      rg.root_group_id as group_id,
      rg.root_group_code as group_code,
      rg.root_group_name as group_name,
      count(*)::integer as material_count,
      coalesce(sum(am.effective_unit_price), 0)::double precision as total_value
    from active_materials am
    join root_groups rg on rg.origin_id = am.group_id
    group by rg.root_group_id, rg.root_group_code, rg.root_group_name
    order by coalesce(sum(am.effective_unit_price), 0) desc, count(*) desc, rg.root_group_name asc
    limit 8
  ),
  age_bucket_seed(bucket, sort_order) as (
    values
      ('lt_1y', 1),
      ('1_3y', 2),
      ('3_5y', 3),
      ('gt_5y', 4),
      ('missing_date', 5)
  ),
  age_bucket_agg as (
    select
      case
        when am.placed_into_service_date is null then 'missing_date'
        when (v_today - am.placed_into_service_date) < 365 then 'lt_1y'
        when (v_today - am.placed_into_service_date) < 365 * 3 then '1_3y'
        when (v_today - am.placed_into_service_date) < 365 * 5 then '3_5y'
        else 'gt_5y'
      end as bucket,
      count(*)::integer as material_count,
      coalesce(sum(am.effective_unit_price), 0)::double precision as total_value
    from active_materials am
    group by 1
  ),
  warehouse_stock_agg as (
    select
      c.id as warehouse_id,
      c.code as warehouse_code,
      c.name as warehouse_name,
      count(am.id)::integer as material_count,
      coalesce(sum(am.effective_unit_price), 0)::double precision as total_value
    from public.material_warehouses w
    join public.material_custodians c on c.id = w.custodian_id
    left join active_materials am
      on am.owner_party_id = w.custodian_id
      and am.owner_snapshot ->> 'kind' = 'warehouse'
    where v_can_view_materials
    group by c.id, c.code, c.name
    having count(am.id) > 0
    order by count(am.id) desc, c.name asc
  ),
  data_quality_agg as (
    select
      count(*)::integer as total_active,
      count(*) filter (where is_qr_printed)::integer as qr_printed_count,
      count(*) filter (where is_qr_scanned)::integer as qr_scanned_count,
      count(*) filter (where effective_asset_type is null)::integer as missing_asset_type_count,
      count(*) filter (where effective_unit_price is null)::integer as missing_unit_price_count,
      count(*) filter (where capital_source_id is null)::integer as missing_capital_source_count,
      count(*) filter (where placed_into_service_date is null)::integer as missing_placed_date_count,
      count(*) filter (where coalesce(jsonb_array_length(linked_codes), 0) = 0)::integer as missing_linked_code_count
    from active_materials
  ),
  visible_receipts as materialized (
    select
      r.id,
      r.code,
      r.status,
      r.warehouse_id,
      r.received_on,
      c.name as warehouse_name
    from public.material_receipts r
    join public.material_custodians c on c.id = r.warehouse_id
    where v_can_view_receipts
      and public.can_view_receipt(r.id)
      and r.status <> 'cancelled'
  ),
  period_receipt_items as materialized (
    select
      vr.id as receipt_id,
      vr.received_on,
      ri.id as receipt_item_id,
      ri.material_id,
      coalesce(m.asset_type, model.asset_type) as effective_asset_type,
      coalesce(m.unit_price_override, model.unit_price_default, 0)::numeric as effective_unit_price,
      exists (
        select 1
        from public.material_handover_items hi
        join public.material_handovers h
          on h.id = hi.handover_id
          and h.receipt_id = vr.id
          and h.status = 'completed'
        where ri.material_id is not null
          and hi.material_id = ri.material_id
          and hi.receiver_outcome = 'received'
      ) as is_allocated
    from visible_receipts vr
    join public.material_receipt_items ri
      on ri.receipt_id = vr.id and ri.status = 'active'
    join public.material_receipt_lines rl on rl.id = ri.line_id
    left join public.materials m on m.id = ri.material_id
    left join public.material_models model on model.id = coalesce(m.model_id, rl.model_id)
    where vr.received_on between p_start_date and p_end_date
      and (
        v_asset_type is null
        or (v_asset_type = 'unassigned' and coalesce(m.asset_type, model.asset_type) is null)
        or coalesce(m.asset_type, model.asset_type) = v_asset_type
      )
      and (p_capital_source_id is null or m.capital_source_id = p_capital_source_id)
  ),
  month_series as (
    select generate_series(
      date_trunc('month', p_start_date)::date,
      date_trunc('month', p_end_date)::date,
      interval '1 month'
    )::date as month_start
  ),
  monthly_receipts_agg as (
    select
      date_trunc('month', received_on)::date as month_start,
      count(*) filter (where effective_asset_type = 'fixed_asset')::integer as fixed_asset_count,
      count(*) filter (where effective_asset_type = 'tool_equipment')::integer as tool_equipment_count,
      count(*) filter (where effective_asset_type is null)::integer as unassigned_count,
      coalesce(sum(effective_unit_price), 0)::double precision as total_value
    from period_receipt_items
    group by 1
  ),
  receipts_period_summary as (
    select
      count(distinct receipt_id)::integer as receipt_count,
      count(*)::integer as total_items,
      coalesce(sum(effective_unit_price), 0)::double precision as total_value,
      count(*) filter (where is_allocated)::integer as allocated_items,
      count(*) filter (where not is_allocated)::integer as pending_allocation_items
    from period_receipt_items
  ),
  open_receipts_progress as (
    select
      vr.id,
      vr.code,
      vr.status,
      vr.warehouse_name,
      vr.received_on,
      count(ri.id)::integer as total_items,
      count(distinct ri.material_id) filter (
        where exists (
          select 1
          from public.material_handover_items hi
          join public.material_handovers h
            on h.id = hi.handover_id
            and h.receipt_id = vr.id
            and h.status = 'completed'
          where ri.material_id is not null
            and hi.material_id = ri.material_id
            and hi.receiver_outcome = 'received'
        )
      )::integer as received_items
    from visible_receipts vr
    left join public.material_receipt_items ri
      on ri.receipt_id = vr.id and ri.status = 'active'
    where vr.status in ('draft', 'handover')
    group by vr.id, vr.code, vr.status, vr.warehouse_name, vr.received_on
    having count(ri.id) > 0
      and count(ri.id) > count(distinct ri.material_id) filter (
        where exists (
          select 1
          from public.material_handover_items hi
          join public.material_handovers h
            on h.id = hi.handover_id
            and h.receipt_id = vr.id
            and h.status = 'completed'
          where ri.material_id is not null
            and hi.material_id = ri.material_id
            and hi.receiver_outcome = 'received'
        )
      )
    order by vr.received_on asc, vr.code asc
    limit 6
  )
  select jsonb_build_object(
    'permissions', jsonb_build_object(
      'canViewMaterials', v_can_view_materials,
      'canViewReceipts', v_can_view_receipts
    ),
    'valuation', jsonb_build_object(
      'activeMaterialCount', v.active_count,
      'inactiveMaterialCount', v.inactive_count,
      'damagedMaterialCount', v.damaged_count,
      'pricedMaterialCount', v.priced_count,
      'missingPriceMaterialCount', v.missing_price_count,
      'totalOriginalValue', v.total_original_value,
      'fixedAssetCount', v.fixed_asset_count,
      'fixedAssetValue', v.fixed_asset_value,
      'toolEquipmentCount', v.tool_equipment_count,
      'toolEquipmentValue', v.tool_equipment_value,
      'unassignedAssetCount', v.unassigned_asset_count,
      'unassignedAssetValue', v.unassigned_asset_value,
      'damagedOriginalValue', v.damaged_original_value,
      'inactiveOriginalValue', v.inactive_original_value
    ),
    'receiptsInPeriod', case
      when v_can_view_receipts then jsonb_build_object(
        'receiptCount', rp.receipt_count,
        'totalItems', rp.total_items,
        'totalValue', rp.total_value,
        'allocatedItems', rp.allocated_items,
        'pendingAllocationItems', rp.pending_allocation_items
      )
      else null
    end,
    'monthlyReceipts', case
      when v_can_view_receipts then coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'month', to_char(ms.month_start, 'YYYY-MM'),
            'fixedAssetCount', coalesce(mr.fixed_asset_count, 0),
            'toolEquipmentCount', coalesce(mr.tool_equipment_count, 0),
            'unassignedCount', coalesce(mr.unassigned_count, 0),
            'totalValue', coalesce(mr.total_value, 0)
          )
          order by ms.month_start
        )
        from month_series ms
        left join monthly_receipts_agg mr on mr.month_start = ms.month_start
      ), '[]'::jsonb)
      else '[]'::jsonb
    end,
    'capitalSourceBreakdown', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'capitalSourceId', cs.capital_source_id,
          'code', cs.source_code,
          'name', cs.source_name,
          'materialCount', cs.material_count,
          'totalValue', cs.total_value
        )
        order by cs.total_value desc, cs.material_count desc, cs.sort_order asc
      )
      from capital_source_agg cs
    ), '[]'::jsonb),
    'organizationBreakdown', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'orgKey', o.org_key,
          'orgKind', o.org_kind,
          'name', o.org_name,
          'shortName', o.org_short_name,
          'fixedAssetCount', o.fixed_asset_count,
          'toolEquipmentCount', o.tool_equipment_count,
          'unassignedCount', o.unassigned_count,
          'damagedCount', o.damaged_count,
          'totalValue', o.total_value,
          'qrScannedCount', o.qr_scanned_count
        )
        order by o.total_value desc, (o.fixed_asset_count + o.tool_equipment_count + o.unassigned_count) desc, o.org_name asc
      )
      from org_agg o
    ), '[]'::jsonb),
    'groupBreakdown', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'groupId', g.group_id,
          'groupCode', g.group_code,
          'groupName', g.group_name,
          'materialCount', g.material_count,
          'totalValue', g.total_value
        )
        order by g.total_value desc, g.material_count desc, g.group_name asc
      )
      from group_agg g
    ), '[]'::jsonb),
    'ageBuckets', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'bucket', s.bucket,
          'materialCount', coalesce(a.material_count, 0),
          'totalValue', coalesce(a.total_value, 0)
        )
        order by s.sort_order asc
      )
      from age_bucket_seed s
      left join age_bucket_agg a on a.bucket = s.bucket
    ), '[]'::jsonb),
    'warehouseStock', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'warehouseId', ws.warehouse_id,
          'warehouseCode', ws.warehouse_code,
          'warehouseName', ws.warehouse_name,
          'materialCount', ws.material_count,
          'totalValue', ws.total_value
        )
        order by ws.material_count desc, ws.warehouse_name asc
      )
      from warehouse_stock_agg ws
    ), '[]'::jsonb),
    'pendingAllocationReceipts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'code', r.code,
          'status', r.status,
          'warehouseName', r.warehouse_name,
          'receivedOn', r.received_on,
          'totalItems', r.total_items,
          'receivedItems', r.received_items,
          'pendingAllocationItems', greatest(0, r.total_items - r.received_items)
        )
        order by r.received_on asc, r.code asc
      )
      from open_receipts_progress r
    ), '[]'::jsonb),
    'dataQuality', jsonb_build_object(
      'totalActive', dq.total_active,
      'qrPrintedCount', dq.qr_printed_count,
      'qrScannedCount', dq.qr_scanned_count,
      'missingAssetTypeCount', dq.missing_asset_type_count,
      'missingUnitPriceCount', dq.missing_unit_price_count,
      'missingCapitalSourceCount', dq.missing_capital_source_count,
      'missingPlacedIntoServiceDateCount', dq.missing_placed_date_count,
      'missingLinkedCodeCount', dq.missing_linked_code_count
    )
  )
  into v_result
  from valuation_agg v
  cross join data_quality_agg dq
  cross join receipts_period_summary rp;

  return v_result;
end;
$$;

revoke all on function public.get_accounting_dashboard_summary(date, date, text, uuid, uuid) from public, anon;
grant execute on function public.get_accounting_dashboard_summary(date, date, text, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
