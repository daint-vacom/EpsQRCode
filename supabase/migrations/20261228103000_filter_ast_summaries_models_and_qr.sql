-- Sync Filter AST support into filter summary RPCs, append `last_printed_at`
-- to `private.analytics_materials_base` + `private.pivot_materials_field_meta`
-- for QR tracking header filters.

-- 1) Append `last_printed_at` to private.analytics_materials_base
create or replace view private.analytics_materials_base as
with recursive custodian_ancestors as (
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
custodian_rollup as (
  select distinct on (origin_id)
    origin_id,
    current_id as org_id,
    name as org_name,
    coalesce(nullif(btrim(short_name), ''), nullif(btrim(code), ''), name) as org_short_name,
    case
      when source_type in ('eps_department', 'eps_team', 'eps_employee')
        or type in ('department', 'team', 'person') then 'eps_department'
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
root_groups as (
  select distinct on (origin_id)
    origin_id,
    current_id as root_group_id,
    code as root_group_code,
    name as root_group_name
  from group_ancestors
  order by origin_id, depth desc
)
select
  m.id,
  m.code,
  m.serial_number,
  coalesce(nullif(btrim(m.name_override), ''), model.name) as display_name,
  m.model_id,
  model.code as model_code,
  model.name as model_name,
  model.group_id,
  grp.code as group_code,
  grp.name as group_name,
  rg.root_group_id,
  rg.root_group_code,
  rg.root_group_name,
  coalesce(m.asset_type, model.asset_type) as asset_type,
  m.condition,
  m.status,
  m.is_active,
  m.owner_party_id,
  coalesce(
    m.owner_party_id,
    nullif(m.owner_snapshot ->> 'scopePartyId', '')::uuid
  ) as owner_scope_party_id,
  nullif(btrim(coalesce(oc.name, m.owner_snapshot ->> 'name', '')), '') as owner_name,
  cr.org_id as org_department_id,
  coalesce(
    cr.org_name,
    nullif(btrim(m.owner_snapshot ->> 'name'), '')
  ) as org_department_name,
  coalesce(
    cr.org_kind,
    case
      when m.owner_snapshot ->> 'kind' = 'warehouse' then 'warehouse'
      when m.owner_snapshot ->> 'kind' = 'external' then 'external'
      else 'other'
    end
  ) as org_kind,
  m.borrower_party_id,
  coalesce(
    m.borrower_party_id,
    nullif(m.borrower_snapshot ->> 'scopePartyId', '')::uuid
  ) as borrower_scope_party_id,
  nullif(btrim(coalesce(bc.name, m.borrower_snapshot ->> 'name', '')), '') as borrower_name,
  m.capital_source_id,
  cs.name as capital_source_name,
  coalesce(m.unit_price_override, model.unit_price_default)::double precision as effective_unit_price,
  (coalesce(m.unit_price_override, model.unit_price_default) is not null) as has_unit_price,
  m.placed_into_service_date,
  m.manufactured_date,
  m.expiry_date,
  case
    when m.placed_into_service_date is null then 'missing_date'
    when ((timezone('Asia/Ho_Chi_Minh', now()))::date - m.placed_into_service_date) < 365 then 'lt_1y'
    when ((timezone('Asia/Ho_Chi_Minh', now()))::date - m.placed_into_service_date) < 365 * 3 then '1_3y'
    when ((timezone('Asia/Ho_Chi_Minh', now()))::date - m.placed_into_service_date) < 365 * 5 then '3_5y'
    else 'gt_5y'
  end as age_bucket,
  (coalesce(qr.scan_count, 0) > 0) as is_qr_scanned,
  (lbl.material_id is not null) as is_qr_printed,
  coalesce(qr.scan_count, 0)::integer as qr_scan_count,
  (coalesce(jsonb_array_length(m.linked_codes), 0) > 0) as has_linked_code,
  m.created_at,
  m.updated_at,
  lbl.last_printed_at
from public.materials m
join public.material_models model on model.id = m.model_id
left join public.material_groups grp on grp.id = model.group_id
left join root_groups rg on rg.origin_id = model.group_id
left join public.material_custodians oc on oc.id = m.owner_party_id
left join custodian_rollup cr
  on cr.origin_id = coalesce(
    m.owner_party_id,
    nullif(m.owner_snapshot ->> 'scopePartyId', '')::uuid
  )
left join public.material_custodians bc on bc.id = m.borrower_party_id
left join public.material_capital_sources cs on cs.id = m.capital_source_id
left join public.material_qr_scan_counts qr on qr.material_id = m.id
left join public.material_last_label_templates lbl on lbl.material_id = m.id;

revoke all on private.analytics_materials_base from public, anon, authenticated;

-- 2) Support `lastPrintedAt` in private.pivot_materials_field_meta
create or replace function private.pivot_materials_field_meta(
  p_field text,
  p_time_grain text default null
)
returns table (
  key_expr text,
  label_expr text,
  filter_expr text,
  sort_expr text,
  data_type text,
  can_detail boolean,
  can_dimension boolean,
  can_filter boolean,
  can_sort boolean,
  label_field text
)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_grain text := nullif(btrim(coalesce(p_time_grain, '')), '');
  v_date_col text;
  v_is_timestamptz boolean := false;
begin
  if v_grain is not null and v_grain not in ('day', 'month', 'quarter', 'year') then
    raise exception 'Invalid timeGrain: %', v_grain using errcode = '22023';
  end if;

  if p_field in ('placedIntoServiceDate', 'manufacturedDate', 'expiryDate', 'createdAt', 'updatedAt', 'lastPrintedAt') then
    v_date_col := case p_field
      when 'placedIntoServiceDate' then 'b.placed_into_service_date'
      when 'manufacturedDate' then 'b.manufactured_date'
      when 'expiryDate' then 'b.expiry_date'
      when 'createdAt' then '(b.created_at at time zone ''Asia/Ho_Chi_Minh'')::date'
      when 'updatedAt' then '(b.updated_at at time zone ''Asia/Ho_Chi_Minh'')::date'
      when 'lastPrintedAt' then '(b.last_printed_at at time zone ''Asia/Ho_Chi_Minh'')::date'
    end;
    v_is_timestamptz := p_field in ('createdAt', 'updatedAt', 'lastPrintedAt');

    if v_grain = 'year' then
      return query select
        format('to_char(%s, ''YYYY'')', v_date_col),
        format('to_char(%s, ''YYYY'')', v_date_col),
        case when v_is_timestamptz then format('(%s)', v_date_col) else v_date_col end,
        format('to_char(%s, ''YYYY'')', v_date_col),
        case when v_is_timestamptz then 'datetime' else 'date' end,
        true, true, true, true, null::text;
      return;
    elsif v_grain = 'quarter' then
      return query select
        format('to_char(%s, ''YYYY-"Q"Q'')', v_date_col),
        format('(''Q'' || to_char(%s, ''Q/YYYY''))', v_date_col),
        case when v_is_timestamptz then format('(%s)', v_date_col) else v_date_col end,
        format('to_char(%s, ''YYYY-"Q"Q'')', v_date_col),
        case when v_is_timestamptz then 'datetime' else 'date' end,
        true, true, true, true, null::text;
      return;
    elsif v_grain = 'month' then
      return query select
        format('to_char(%s, ''YYYY-MM'')', v_date_col),
        format('(''T'' || to_char(%s, ''MM/YYYY''))', v_date_col),
        case when v_is_timestamptz then format('(%s)', v_date_col) else v_date_col end,
        format('to_char(%s, ''YYYY-MM'')', v_date_col),
        case when v_is_timestamptz then 'datetime' else 'date' end,
        true, true, true, true, null::text;
      return;
    else
      return query select
        format('to_char(%s, ''YYYY-MM-DD'')', v_date_col),
        format('to_char(%s, ''DD/MM/YYYY'')', v_date_col),
        case when v_is_timestamptz then format('(%s)', v_date_col) else v_date_col end,
        case p_field
          when 'createdAt' then 'b.created_at'
          when 'updatedAt' then 'b.updated_at'
          when 'lastPrintedAt' then 'b.last_printed_at'
          else v_date_col
        end,
        case when v_is_timestamptz then 'datetime' else 'date' end,
        true, true, true, true, null::text;
      return;
    end if;
  end if;

  return query
  select t.key_expr, t.label_expr, t.filter_expr, t.sort_expr, t.data_type, t.can_detail, t.can_dimension, t.can_filter, t.can_sort, t.label_field
  from (
    values
      ('code',              'b.code',                          'b.code',                                  'b.code',                          'b.code',                          'text',    true,  false, true,  true,  null::text),
      ('serialNumber',      'b.serial_number',                 'b.serial_number',                         'b.serial_number',                 'b.serial_number',                 'text',    true,  false, true,  true,  null::text),
      ('displayName',       'b.display_name',                  'b.display_name',                          'b.display_name',                  'b.display_name',                  'text',    true,  false, true,  true,  null::text),
      ('modelId',           'b.model_id::text',                'coalesce(b.model_name, b.model_code)',    'b.model_id',                      'b.model_name',                    'uuid',    true,  true,  true,  true,  'modelName'),
      ('modelName',         'b.model_name',                    'b.model_name',                            'b.model_name',                    'b.model_name',                    'text',    true,  false, true,  true,  null::text),
      ('groupId',           'b.group_id::text',                'coalesce(b.group_name, b.group_code)',    'b.group_id',                      'b.group_name',                    'uuid',    true,  true,  true,  true,  'groupName'),
      ('groupName',         'b.group_name',                    'b.group_name',                            'b.group_name',                    'b.group_name',                    'text',    true,  false, true,  true,  null::text),
      ('rootGroupId',       'b.root_group_id::text',           'coalesce(b.root_group_name, b.root_group_code)', 'b.root_group_id',          'b.root_group_name',               'uuid',    true,  true,  true,  true,  'rootGroupName'),
      ('rootGroupName',     'b.root_group_name',               'b.root_group_name',                       'b.root_group_name',               'b.root_group_name',               'text',    true,  false, true,  true,  null::text),
      ('assetType',         'b.asset_type',                    'b.asset_type',                            'b.asset_type',                    'b.asset_type',                    'enum',    true,  true,  true,  true,  null::text),
      ('condition',         'b.condition',                     'b.condition',                             'b.condition',                     'b.condition',                     'enum',    true,  true,  true,  true,  null::text),
      ('status',            'b.status',                        'b.status',                                'b.status',                        'b.status',                        'enum',    true,  true,  true,  true,  null::text),
      ('isActive',          'b.is_active::text',               'b.is_active::text',                       'b.is_active',                     'b.is_active',                     'boolean', true,  true,  true,  true,  null::text),
      ('ownerPartyId',      'b.owner_party_id::text',          'b.owner_name',                            'b.owner_party_id',                'b.owner_name',                    'uuid',    true,  true,  true,  true,  'ownerName'),
      ('ownerName',         'b.owner_name',                    'b.owner_name',                            'b.owner_name',                    'b.owner_name',                    'text',    true,  false, true,  true,  null::text),
      ('orgDepartmentId',   'b.org_department_id::text',       'b.org_department_name',                   'b.org_department_id',             'b.org_department_name',           'uuid',    true,  true,  true,  true,  'orgDepartmentName'),
      ('orgDepartmentName', 'b.org_department_name',           'b.org_department_name',                   'b.org_department_name',           'b.org_department_name',           'text',    true,  false, true,  true,  null::text),
      ('orgKind',           'b.org_kind',                      'b.org_kind',                              'b.org_kind',                      'b.org_kind',                      'enum',    true,  true,  true,  true,  null::text),
      ('borrowerPartyId',   'b.borrower_party_id::text',       'b.borrower_name',                         'b.borrower_party_id',             'b.borrower_name',                 'uuid',    true,  true,  true,  true,  'borrowerName'),
      ('borrowerName',      'b.borrower_name',                 'b.borrower_name',                         'b.borrower_name',                 'b.borrower_name',                 'text',    true,  false, true,  true,  null::text),
      ('capitalSourceId',   'b.capital_source_id::text',       'b.capital_source_name',                   'b.capital_source_id',             'b.capital_source_name',           'uuid',    true,  true,  true,  true,  'capitalSourceName'),
      ('capitalSourceName', 'b.capital_source_name',           'b.capital_source_name',                   'b.capital_source_name',           'b.capital_source_name',           'text',    true,  false, true,  true,  null::text),
      ('effectiveUnitPrice','b.effective_unit_price',          'b.effective_unit_price',                  'b.effective_unit_price',          'b.effective_unit_price',          'number',  true,  false, true,  true,  null::text),
      ('hasUnitPrice',      'b.has_unit_price::text',          'b.has_unit_price::text',                  'b.has_unit_price',                'b.has_unit_price',                'boolean', true,  true,  true,  true,  null::text),
      ('ageBucket',         'b.age_bucket',                    'b.age_bucket',                            'b.age_bucket',                    'b.age_bucket',                    'enum',    true,  true,  true,  true,  null::text),
      ('isQrScanned',       'b.is_qr_scanned::text',           'b.is_qr_scanned::text',                   'b.is_qr_scanned',                 'b.is_qr_scanned',                 'boolean', true,  true,  true,  true,  null::text),
      ('isQrPrinted',       'b.is_qr_printed::text',           'b.is_qr_printed::text',                   'b.is_qr_printed',                 'b.is_qr_printed',                 'boolean', true,  true,  true,  true,  null::text),
      ('qrScanCount',       'b.qr_scan_count',                 'b.qr_scan_count',                         'b.qr_scan_count',                 'b.qr_scan_count',                 'number',  true,  false, true,  true,  null::text),
      ('hasLinkedCode',     'b.has_linked_code::text',         'b.has_linked_code::text',                 'b.has_linked_code',               'b.has_linked_code',               'boolean', true,  true,  true,  true,  null::text)
  ) as t(field_id, key_expr, label_expr, filter_expr, sort_expr, data_type, can_detail, can_dimension, can_filter, can_sort, label_field)
  where t.field_id = p_field;

  if not found then
    raise exception 'Unknown report field: %', p_field using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.pivot_materials_field_meta(text, text) from public, anon, authenticated;

-- 3) Handover filter summary with optional `p_filter` AST
drop function if exists public.get_handover_filter_summary(text);

create or replace function public.get_handover_filter_summary(
  p_search text default null,
  p_filter jsonb default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(btrim(p_search), '');
  v_ast_sql text := private.compile_filter_ast(
    p_filter,
    '{
      "code": { "expr": "handover.code", "type": "text" },
      "type": { "expr": "handover.type", "type": "enum" },
      "status": { "expr": "handover.status", "type": "enum" },
      "senderPartyId": { "expr": "handover.sender_party_id", "type": "uuid" },
      "recipientPartyId": { "expr": "handover.recipient_party_id", "type": "uuid" },
      "createdAt": { "expr": "(handover.created_at at time zone ''Asia/Ho_Chi_Minh'')::date", "type": "date" },
      "plannedDate": { "expr": "handover.planned_date", "type": "date" },
      "dueDate": { "expr": "handover.due_date", "type": "date" }
    }'::jsonb
  );
  v_result jsonb;
begin
  if auth.uid() is null or not public.has_permission('materials:handover:view') then
    raise exception 'Permission denied to view handovers' using errcode = '42501';
  end if;

  execute format(
    $q$
    select jsonb_build_object(
      'total', count(*)::integer,
      'relatedToMe', count(*) filter (where private.handover_is_related_to_me(handover))::integer,
      'needsAction', count(*) filter (where handover.status in ('draft', 'pending')
        and (handover.created_by = (select auth.uid()) or private.handover_is_waiting_for_me(handover)))::integer,
      'draft', count(*) filter (where handover.status = 'draft')::integer,
      'pending', count(*) filter (where handover.status = 'pending')::integer,
      'completed', count(*) filter (where handover.status = 'completed')::integer,
      'rejected', count(*) filter (where handover.status = 'rejected')::integer,
      'cancelled', count(*) filter (where handover.status = 'cancelled')::integer,
      'transfer', count(*) filter (where handover.type = 'transfer')::integer,
      'loan', count(*) filter (where handover.type = 'loan')::integer,
      'return', count(*) filter (where handover.type = 'return')::integer
    )
    from public.material_handovers handover
    where public.can_view_handover(handover.id)
      and ($1 is null or handover.code ilike '%%' || $1 || '%%')
      and (%s)
    $q$,
    v_ast_sql
  )
  into v_result
  using v_search;

  return v_result;
end;
$$;

revoke all on function public.get_handover_filter_summary(text, jsonb) from public, anon;
grant execute on function public.get_handover_filter_summary(text, jsonb) to authenticated, service_role;

-- 4) Material receipt filter summary with optional `filter` AST
create or replace function public.get_material_receipt_filter_summary(
  p_filters jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(btrim(p_filters->>'search'), '');
  v_warehouse uuid := nullif(p_filters->>'warehouseId', '')::uuid;
  v_ast_sql text := private.compile_filter_ast(
    p_filters -> 'filter',
    '{
      "code": { "expr": "receipt.code", "type": "text" },
      "status": { "expr": "receipt.status", "type": "enum" },
      "warehouseId": { "expr": "receipt.warehouse_id", "type": "uuid" },
      "receivedOn": { "expr": "receipt.received_on", "type": "date" },
      "createdAt": { "expr": "(receipt.created_at at time zone ''Asia/Ho_Chi_Minh'')::date", "type": "date" }
    }'::jsonb
  );
  v_result jsonb;
begin
  if auth.uid() is null or not public.has_permission('materials:receipt:view') then
    raise exception 'Permission denied to view receipts' using errcode = '42501';
  end if;

  execute format(
    $q$
    select jsonb_build_object(
      'total', count(*)::integer,
      'relatedToMe', count(*) filter (where receipt.created_by = (select auth.uid()))::integer,
      'needsAction', count(*) filter (where receipt.created_by = (select auth.uid())
        and receipt.status in ('draft', 'handover'))::integer,
      'draft', count(*) filter (where receipt.status = 'draft')::integer,
      'handover', count(*) filter (where receipt.status = 'handover')::integer,
      'completed', count(*) filter (where receipt.status = 'completed')::integer,
      'cancelled', count(*) filter (where receipt.status = 'cancelled')::integer
    )
    from public.material_receipts receipt
    where public.can_view_receipt(receipt.id)
      and ($1 is null or receipt.warehouse_id = $1)
      and ($2 is null or receipt.code ilike '%%' || $2 || '%%')
      and (%s)
    $q$,
    v_ast_sql
  )
  into v_result
  using v_warehouse, v_search;

  return v_result;
end;
$$;

-- 5) Safety inspection filter summary with optional `p_filter` AST
drop function if exists public.get_safety_inspection_filter_summary(text);
drop function if exists public.get_safety_inspection_filter_summary(text, uuid);

create or replace function public.get_safety_inspection_filter_summary(
  p_search text default null,
  p_inspection_type_id uuid default null,
  p_filter jsonb default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_search text := nullif(btrim(p_search), '');
  v_ast_sql text := private.compile_filter_ast(
    p_filter,
    '{
      "code": { "expr": "inspection.code", "type": "text" },
      "inspectedAt": { "expr": "(inspection.inspected_at at time zone ''Asia/Ho_Chi_Minh'')::date", "type": "date" },
      "materialCode": { "expr": "material.code", "type": "text" },
      "materialName": { "expr": "coalesce(nullif(pg_catalog.btrim(material.name_override), ''''), nullif(material.model_snapshot ->> ''name'', ''''), material.code)", "type": "text" },
      "inspectionTypeId": { "expr": "inspection.inspection_type_id", "type": "uuid" },
      "inspectionTypeName": { "expr": "inspection.inspection_type_name_snapshot", "type": "text" },
      "inspectorName": { "expr": "inspection.inspector_name", "type": "text" },
      "status": { "expr": "inspection.status", "type": "enum" },
      "overallResult": { "expr": "inspection.overall_result", "type": "enum", "nullToken": "none" }
    }'::jsonb
  );
  v_result jsonb;
begin
  if v_actor_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  execute format(
    $q$
    with visibility_context as materialized (
      select * from private.current_material_visibility_context()
    ), visible_inspections as materialized (
      select inspection.inspection_type_id, inspection.inspection_type_name_snapshot,
        inspection.inspected_at, inspection.id, inspection.created_by,
        inspection.status, inspection.overall_result,
        (
          $2 is null
          or inspection.code ilike '%%' || $2 || '%%'
          or material.code ilike '%%' || $2 || '%%'
          or material.name_override ilike '%%' || $2 || '%%'
          or material.model_snapshot ->> 'name' ilike '%%' || $2 || '%%'
          or inspection.inspector_name ilike '%%' || $2 || '%%'
          or inspection.inspection_type_name_snapshot ilike '%%' || $2 || '%%'
        ) as matches_search,
        (%s) as matches_ast
      from public.material_safety_inspections inspection
      join public.materials material on material.id = inspection.material_id
      cross join visibility_context visibility
      where (
        visibility.can_view_all
        or coalesce(material.owner_party_id, nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids)
        or (material.status = 'loaned' and coalesce(material.borrower_party_id,
          nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids))
      )
    ), inspection_types as (
      select distinct on (inspection_type_id)
        inspection_type_id as id, inspection_type_name_snapshot as name
      from visible_inspections
      order by inspection_type_id, inspected_at desc, id desc
    )
    select jsonb_build_object(
      'inspectionTypes', coalesce((select jsonb_agg(jsonb_build_object('id', type.id, 'name', type.name)
        order by lower(type.name) collate "vi-x-icu", type.id) from inspection_types type), '[]'::jsonb),
      'total', count(*)::integer,
      'relatedToMe', count(*) filter (where created_by = $1)::integer,
      'needsAction', count(*) filter (where created_by = $1 and status = 'in_progress')::integer,
      'inProgress', count(*) filter (where status = 'in_progress')::integer,
      'completed', count(*) filter (where status = 'completed')::integer,
      'passed', count(*) filter (where overall_result = 'passed')::integer,
      'failed', count(*) filter (where overall_result = 'failed')::integer,
      'noResult', count(*) filter (where overall_result is null)::integer
    )
    from visible_inspections
    where matches_search
      and matches_ast
      and ($3 is null or inspection_type_id = $3)
    $q$,
    v_ast_sql
  )
  into v_result
  using v_actor_id, v_search, p_inspection_type_id;

  return v_result;
end;
$$;

revoke all on function public.get_safety_inspection_filter_summary(text, uuid, jsonb) from public, anon;
grant execute on function public.get_safety_inspection_filter_summary(text, uuid, jsonb) to authenticated, service_role;

-- 6) Warehouse stock summary with optional `reportFilter`
create or replace function public.get_warehouse_stock_summary(p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(pg_catalog.btrim(p_filters ->> 'search'), '');
  v_warehouse_id uuid := nullif(p_filters ->> 'warehouseId', '')::uuid;
  v_receipt_id uuid := nullif(p_filters ->> 'receiptId', '')::uuid;
begin
  if (select auth.uid()) is null or not public.has_permission('materials:material:view') then
    raise exception 'Permission denied to view materials' using errcode = '42501';
  end if;

  return (
    with visibility_context as materialized (
      select * from private.current_material_visibility_context()
    ), report_filter_match as materialized (
      select private.pivot_materials_matching_ids(p_filters -> 'reportFilter') as matching_ids
    ), stock_base as materialized (
      select material.owner_party_id as warehouse_id,
        material.model_snapshot ->> 'groupId' as group_id
      from public.materials as material
      cross join visibility_context as visibility
      cross join report_filter_match
      where material.owner_snapshot ->> 'kind' = 'warehouse'
        and material.owner_party_id is not null
        and material.status = 'available'
        and (visibility.can_view_all or material.owner_party_id = any(visibility.visible_party_ids))
        and (coalesce(p_filters ->> 'mode', 'warehouse') <> 'receipt' or v_receipt_id is not null)
        and (v_receipt_id is null or exists (
          select 1
          from public.material_receipt_items as item
          join public.material_receipts as receipt on receipt.id = item.receipt_id
          where item.material_id = material.id
            and item.receipt_id = v_receipt_id
            and item.status = 'active'
            and receipt.status = 'handover'
            and receipt.warehouse_id = material.owner_party_id
            and public.can_view_receipt(receipt.id)
        ))
        and (v_search is null or pg_catalog.concat_ws(' ', material.code,
          material.serial_number, material.name_override,
          material.model_snapshot ->> 'name') ilike '%' || v_search || '%')
        and (
          report_filter_match.matching_ids is null
          or material.id = any(report_filter_match.matching_ids)
        )
    ), chip_filtered as materialized (
      select stock_base.* from stock_base
      where p_filters -> 'groupIds' is null
        or exists (
          select 1 from pg_catalog.jsonb_array_elements_text(
            case when pg_catalog.jsonb_typeof(p_filters -> 'groupIds') = 'array'
              then p_filters -> 'groupIds' else '[]'::jsonb end
          ) as selected_group(group_id)
          where stock_base.group_id = selected_group.group_id
        )
    ), warehouse_counts as (
      select warehouse_id, pg_catalog.count(*)::integer as item_count
      from chip_filtered group by warehouse_id
    ), group_filtered as materialized (
      select stock_base.* from stock_base
      where v_warehouse_id is null or stock_base.warehouse_id = v_warehouse_id
    ), group_counts as (
      select group_id, pg_catalog.count(*)::integer as item_count
      from group_filtered where group_id is not null group by group_id
    )
    select pg_catalog.jsonb_build_object(
      'total', (select pg_catalog.count(*)::integer from chip_filtered),
      'warehouses', coalesce((select pg_catalog.jsonb_object_agg(warehouse_id::text, item_count)
        from warehouse_counts), '{}'::jsonb),
      'groupTotal', (select pg_catalog.count(*)::integer from group_filtered),
      'groupCounts', coalesce((select pg_catalog.jsonb_object_agg(group_id, item_count)
        from group_counts), '{}'::jsonb)
    )
  );
end;
$$;

-- 7) QR tracking filter summary with optional `reportFilter`
create or replace function public.get_material_qr_tracking_filter_summary(p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(btrim(p_filters->>'search'), '');
  v_status text := nullif(p_filters->>'status', '');
  v_owner uuid := nullif(p_filters->>'ownerPartyId', '')::uuid;
  v_base jsonb;
begin
  v_base := public.get_material_filter_summary(p_filters);

  return v_base || (
    with visibility_context as materialized (
      select * from private.current_material_visibility_context()
    ), report_filter_match as materialized (
      select private.pivot_materials_matching_ids(p_filters -> 'reportFilter') as matching_ids
    ),
    qr_filtered as materialized (
      select coalesce(scan.scan_count, 0) as scan_count
      from public.materials material
      cross join visibility_context visibility
      cross join report_filter_match
      left join public.material_qr_scan_counts scan
        on scan.material_id = material.id
      where (
          visibility.can_view_all
          or coalesce(
            material.owner_party_id,
            nullif(material.owner_snapshot->>'scopePartyId', '')::uuid
          ) = any(visibility.visible_party_ids)
          or (
            material.status = 'loaned'
            and coalesce(
              material.borrower_party_id,
              nullif(material.borrower_snapshot->>'scopePartyId', '')::uuid
            ) = any(visibility.visible_party_ids)
          )
        )
        and (v_status is null or material.status = v_status)
        and (nullif(p_filters->>'ownerKind', '') is null or material.owner_snapshot->>'kind' = p_filters->>'ownerKind')
        and (p_filters->>'ownerKind' = 'warehouse' or material.owner_snapshot->>'kind' is distinct from 'warehouse')
        and (
          v_search is null
          or concat_ws(' ', material.code, material.serial_number,
            material.name_override, material.model_snapshot->>'name')
            ilike '%' || v_search || '%'
        )
        and (
          v_owner is null
          or material.owner_party_id = v_owner
          or material.owner_snapshot->>'departmentId' = v_owner::text
          or material.owner_snapshot->>'teamId' = v_owner::text
          or material.owner_snapshot->>'employeeId' = v_owner::text
        )
        and (
          p_filters->'groupIds' is null
          or exists (
            select 1
            from jsonb_array_elements_text(
              case
                when jsonb_typeof(p_filters->'groupIds') = 'array'
                  then p_filters->'groupIds'
                else '[]'::jsonb
              end
            ) as selected_group(group_id)
            where material.model_snapshot->>'groupId' = selected_group.group_id
          )
        )
        and (
          report_filter_match.matching_ids is null
          or material.id = any(report_filter_match.matching_ids)
        )
    )
    select jsonb_build_object(
      'qrTotal', count(*)::integer,
      'qrScanned', count(*) filter (where qr_filtered.scan_count > 0)::integer,
      'qrNotScanned', count(*) filter (where qr_filtered.scan_count = 0)::integer
    )
    from qr_filtered
  );
end;
$$;
