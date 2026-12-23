-- Development-only temporary Supabase persistence for EpsQRCode.
-- Provides metadata-driven multi-dimensional Pivot / Group / Detail reporting
-- starting with the `materials` dataset. All queries enforce server-side
-- whitelist compilation and materialize visibility scope once per request.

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
  m.updated_at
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

-- Helpful indexes for common ad-hoc filter columns
create index if not exists idx_materials_placed_into_service_date
  on public.materials (placed_into_service_date)
  where placed_into_service_date is not null;

create index if not exists idx_materials_capital_source_id
  on public.materials (capital_source_id)
  where capital_source_id is not null;

create index if not exists idx_materials_updated_at
  on public.materials (updated_at);

-- Internal whitelist metadata resolver for materials fields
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

  if p_field in ('placedIntoServiceDate', 'manufacturedDate', 'expiryDate', 'createdAt', 'updatedAt') then
    v_date_col := case p_field
      when 'placedIntoServiceDate' then 'b.placed_into_service_date'
      when 'manufacturedDate' then 'b.manufactured_date'
      when 'expiryDate' then 'b.expiry_date'
      when 'createdAt' then '(b.created_at at time zone ''Asia/Ho_Chi_Minh'')::date'
      when 'updatedAt' then '(b.updated_at at time zone ''Asia/Ho_Chi_Minh'')::date'
    end;
    v_is_timestamptz := p_field in ('createdAt', 'updatedAt');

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
          else v_date_col
        end,
        case when v_is_timestamptz then 'datetime' else 'date' end,
        true, true, true, true, null::text;
      return;
    end if;
  end if;

  return query
  select *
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

-- Internal whitelist metadata resolver for materials measures
create or replace function private.pivot_materials_measure_expr(p_measure text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  return case p_measure
    when 'materialCount'         then 'count(*)::integer'
    when 'activeCount'           then 'count(*) filter (where b.is_active)::integer'
    when 'inactiveCount'         then 'count(*) filter (where not b.is_active)::integer'
    when 'damagedCount'          then 'count(*) filter (where b.condition = ''damaged'')::integer'
    when 'loanedCount'           then 'count(*) filter (where b.status = ''loaned'')::integer'
    when 'totalValue'            then 'coalesce(sum(b.effective_unit_price), 0)::double precision'
    when 'avgUnitPrice'          then 'avg(b.effective_unit_price)::double precision'
    when 'minUnitPrice'          then 'min(b.effective_unit_price)::double precision'
    when 'maxUnitPrice'          then 'max(b.effective_unit_price)::double precision'
    when 'totalQrScans'          then 'coalesce(sum(b.qr_scan_count), 0)::integer'
    when 'qrScannedCount'        then 'count(*) filter (where b.is_qr_scanned)::integer'
    when 'qrPrintedCount'        then 'count(*) filter (where b.is_qr_printed)::integer'
    when 'missingPriceCount'     then 'count(*) filter (where b.effective_unit_price is null)::integer'
    when 'missingAssetTypeCount' then 'count(*) filter (where b.asset_type is null)::integer'
    else null
  end;
end;
$$;

revoke all on function private.pivot_materials_measure_expr(text) from public, anon, authenticated;

-- Safe UUID tree expansion helper (material_groups / material_custodians)
create or replace function private.pivot_expand_tree_ids(
  p_field text,
  p_ids uuid[]
)
returns uuid[]
language plpgsql
stable
set search_path = ''
as $$
declare
  v_result uuid[];
begin
  if p_ids is null or cardinality(p_ids) = 0 then
    return '{}'::uuid[];
  end if;

  if p_field = 'groupId' then
    with recursive tree as (
      select g.id from public.material_groups g where g.id = any(p_ids)
      union
      select child.id from public.material_groups child join tree on child.parent_id = tree.id
    )
    select coalesce(array_agg(id), '{}'::uuid[]) into v_result from tree;
    return v_result;
  elsif p_field = 'orgDepartmentId' then
    with recursive tree as (
      select c.id from public.material_custodians c where c.id = any(p_ids)
      union
      select child.id from public.material_custodians child join tree on child.parent_id = tree.id
    )
    select coalesce(array_agg(id), '{}'::uuid[]) into v_result from tree;
    return v_result;
  end if;

  return p_ids;
end;
$$;

revoke all on function private.pivot_expand_tree_ids(text, uuid[]) from public, anon, authenticated;

-- Compile a single Notion-style filter leaf rule safely using whitelist + %L literals
create or replace function private.pivot_materials_compile_rule(p_rule jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_field text := nullif(btrim(coalesce(p_rule ->> 'field', '')), '');
  v_op text := nullif(btrim(coalesce(p_rule ->> 'op', '')), '');
  v_val jsonb := p_rule -> 'value';
  v_include_desc boolean := coalesce((p_rule ->> 'includeDescendants')::boolean, false);
  v_meta record;
  v_expr text;
  v_text text;
  v_num double precision;
  v_num2 double precision;
  v_bool boolean;
  v_date date;
  v_date2 date;
  v_uuid uuid;
  v_uuids uuid[];
  v_arr_vals text[];
  v_has_unassigned boolean := false;
  v_clean_vals text[];
begin
  if v_field is null or v_op is null then
    raise exception 'Filter rule requires field and op' using errcode = '22023';
  end if;

  select * into v_meta from private.pivot_materials_field_meta(v_field, null);
  if not found or not v_meta.can_filter then
    raise exception 'Field % is not filterable', v_field using errcode = '22023';
  end if;

  v_expr := v_meta.filter_expr;

  if v_op = 'isEmpty' then
    if v_meta.data_type = 'text' then
      return format('(%s is null or btrim(%s) = '''')', v_expr, v_expr);
    else
      return format('(%s is null)', v_expr);
    end if;
  elsif v_op = 'isNotEmpty' then
    if v_meta.data_type = 'text' then
      return format('(%s is not null and btrim(%s) <> '''')', v_expr, v_expr);
    else
      return format('(%s is not null)', v_expr);
    end if;
  end if;

  if v_val is null or jsonb_typeof(v_val) = 'null' then
    raise exception 'Filter value required for field % and op %', v_field, v_op using errcode = '22023';
  end if;

  -- TEXT
  if v_meta.data_type = 'text' then
    if v_op in ('in', 'notIn') then
      if jsonb_typeof(v_val) <> 'array' then
        raise exception 'Array value required for op %', v_op using errcode = '22023';
      end if;
      select coalesce(array_agg(elem), '{}'::text[])
      into v_arr_vals
      from jsonb_array_elements_text(v_val) elem;
      if cardinality(v_arr_vals) = 0 then return 'true'; end if;
      if v_op = 'in' then
        return format('(%s = any(%L::text[]))', v_expr, v_arr_vals);
      else
        return format('(%s is null or not (%s = any(%L::text[])))', v_expr, v_expr, v_arr_vals);
      end if;
    end if;

    v_text := v_val #>> '{}';
    return case v_op
      when 'eq' then format('(lower(coalesce(%s, '''')) = lower(%L))', v_expr, v_text)
      when 'neq' then format('(lower(coalesce(%s, '''')) <> lower(%L))', v_expr, v_text)
      when 'contains' then format('(coalesce(%s, '''') ilike %L)', v_expr, '%' || replace(replace(replace(v_text, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      when 'notContains' then format('(coalesce(%s, '''') not ilike %L)', v_expr, '%' || replace(replace(replace(v_text, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      when 'startsWith' then format('(coalesce(%s, '''') ilike %L)', v_expr, replace(replace(replace(v_text, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      else null
    end;

  -- ENUM (handles 'unassigned' -> NULL for assetType)
  elsif v_meta.data_type = 'enum' then
    if v_op in ('in', 'notIn') then
      if jsonb_typeof(v_val) <> 'array' then
        raise exception 'Array value required for op %', v_op using errcode = '22023';
      end if;
      select coalesce(array_agg(elem), '{}'::text[])
      into v_arr_vals
      from jsonb_array_elements_text(v_val) elem;
      if cardinality(v_arr_vals) = 0 then return 'true'; end if;

      if v_field = 'assetType' then
        v_has_unassigned := 'unassigned' = any(v_arr_vals);
        select coalesce(array_agg(x), '{}'::text[])
        into v_clean_vals
        from unnest(v_arr_vals) x
        where x <> 'unassigned';

        if v_op = 'in' then
          if v_has_unassigned and cardinality(v_clean_vals) > 0 then
            return format('(%s is null or %s = any(%L::text[]))', v_expr, v_expr, v_clean_vals);
          elsif v_has_unassigned then
            return format('(%s is null)', v_expr);
          else
            return format('(%s = any(%L::text[]))', v_expr, v_clean_vals);
          end if;
        else
          if v_has_unassigned and cardinality(v_clean_vals) > 0 then
            return format('(%s is not null and not (%s = any(%L::text[])))', v_expr, v_expr, v_clean_vals);
          elsif v_has_unassigned then
            return format('(%s is not null)', v_expr);
          else
            return format('(%s is null or not (%s = any(%L::text[])))', v_expr, v_expr, v_clean_vals);
          end if;
        end if;
      end if;

      if v_op = 'in' then
        return format('(%s = any(%L::text[]))', v_expr, v_arr_vals);
      else
        return format('(%s is null or not (%s = any(%L::text[])))', v_expr, v_expr, v_arr_vals);
      end if;
    elsif v_op in ('eq', 'neq') then
      v_text := v_val #>> '{}';
      if v_field = 'assetType' and v_text = 'unassigned' then
        return case when v_op = 'eq' then format('(%s is null)', v_expr) else format('(%s is not null)', v_expr) end;
      end if;
      return case v_op
        when 'eq' then format('(%s = %L)', v_expr, v_text)
        when 'neq' then format('(%s is null or %s <> %L)', v_expr, v_expr, v_text)
      end;
    end if;

  -- UUID (supports includeDescendants on groupId / orgDepartmentId)
  elsif v_meta.data_type = 'uuid' then
    if v_op in ('in', 'notIn') then
      if jsonb_typeof(v_val) <> 'array' then
        raise exception 'Array value required for op %', v_op using errcode = '22023';
      end if;
      select coalesce(array_agg(elem::uuid), '{}'::uuid[])
      into v_uuids
      from jsonb_array_elements_text(v_val) elem
      where nullif(btrim(elem), '') is not null;
      if cardinality(v_uuids) = 0 then return 'true'; end if;
      if v_include_desc and v_field in ('groupId', 'orgDepartmentId') then
        v_uuids := private.pivot_expand_tree_ids(v_field, v_uuids);
      end if;
      if v_op = 'in' then
        return format('(%s = any(%L::uuid[]))', v_expr, v_uuids);
      else
        return format('(%s is null or not (%s = any(%L::uuid[])))', v_expr, v_expr, v_uuids);
      end if;
    elsif v_op in ('eq', 'neq') then
      v_uuid := (v_val #>> '{}')::uuid;
      if v_include_desc and v_field in ('groupId', 'orgDepartmentId') then
        v_uuids := private.pivot_expand_tree_ids(v_field, array[v_uuid]);
        if v_op = 'eq' then
          return format('(%s = any(%L::uuid[]))', v_expr, v_uuids);
        else
          return format('(%s is null or not (%s = any(%L::uuid[])))', v_expr, v_expr, v_uuids);
        end if;
      end if;
      return case v_op
        when 'eq' then format('(%s = %L::uuid)', v_expr, v_uuid)
        when 'neq' then format('(%s is null or %s <> %L::uuid)', v_expr, v_expr, v_uuid)
      end;
    end if;

  -- BOOLEAN
  elsif v_meta.data_type = 'boolean' then
    v_bool := (v_val #>> '{}')::boolean;
    return case v_op
      when 'eq' then format('(%s = %L::boolean)', v_expr, v_bool)
      when 'neq' then format('(%s is distinct from %L::boolean)', v_expr, v_bool)
      else null
    end;

  -- NUMBER
  elsif v_meta.data_type = 'number' then
    if v_op = 'between' then
      if jsonb_typeof(v_val) <> 'array' or jsonb_array_length(v_val) <> 2 then
        raise exception 'between requires [min, max]' using errcode = '22023';
      end if;
      v_num := nullif(btrim(coalesce(v_val ->> 0, '')), '')::double precision;
      v_num2 := nullif(btrim(coalesce(v_val ->> 1, '')), '')::double precision;
      if v_num is not null and v_num2 is not null then
        return format('(%s between %L::double precision and %L::double precision)', v_expr, v_num, v_num2);
      elsif v_num is not null then
        return format('(%s >= %L::double precision)', v_expr, v_num);
      elsif v_num2 is not null then
        return format('(%s <= %L::double precision)', v_expr, v_num2);
      else
        return 'true';
      end if;
    end if;
    v_num := (v_val #>> '{}')::double precision;
    return case v_op
      when 'eq' then format('(%s = %L::double precision)', v_expr, v_num)
      when 'neq' then format('(%s is distinct from %L::double precision)', v_expr, v_num)
      when 'gt' then format('(%s > %L::double precision)', v_expr, v_num)
      when 'gte' then format('(%s >= %L::double precision)', v_expr, v_num)
      when 'lt' then format('(%s < %L::double precision)', v_expr, v_num)
      when 'lte' then format('(%s <= %L::double precision)', v_expr, v_num)
      else null
    end;

  -- DATE & DATETIME (date comparison in Asia/Ho_Chi_Minh calendar day)
  elsif v_meta.data_type in ('date', 'datetime') then
    if v_op = 'between' then
      if jsonb_typeof(v_val) <> 'array' or jsonb_array_length(v_val) <> 2 then
        raise exception 'between requires [from, to]' using errcode = '22023';
      end if;
      v_date := nullif(btrim(coalesce(v_val ->> 0, '')), '')::date;
      v_date2 := nullif(btrim(coalesce(v_val ->> 1, '')), '')::date;
      if v_date is not null and v_date2 is not null then
        return format('(%s between %L::date and %L::date)', v_expr, v_date, v_date2);
      elsif v_date is not null then
        return format('(%s >= %L::date)', v_expr, v_date);
      elsif v_date2 is not null then
        return format('(%s <= %L::date)', v_expr, v_date2);
      else
        return 'true';
      end if;
    end if;
    v_date := (v_val #>> '{}')::date;
    return case v_op
      when 'eq' then format('(%s = %L::date)', v_expr, v_date)
      when 'neq' then format('(%s is distinct from %L::date)', v_expr, v_date)
      when 'before' then format('(%s < %L::date)', v_expr, v_date)
      when 'after' then format('(%s > %L::date)', v_expr, v_date)
      when 'gte' then format('(%s >= %L::date)', v_expr, v_date)
      when 'lte' then format('(%s <= %L::date)', v_expr, v_date)
      else null
    end;
  end if;

  raise exception 'Unsupported operator % for field %', v_op, v_field using errcode = '22023';
end;
$$;

revoke all on function private.pivot_materials_compile_rule(jsonb) from public, anon, authenticated;

-- Compile recursive Notion-style filter tree (max depth 2, max 20 leaf rules)
create or replace function private.pivot_materials_compile_filter(
  p_filter jsonb,
  p_depth integer default 0,
  p_counter integer[] default array[0]
)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_conj text;
  v_rules jsonb;
  v_item jsonb;
  v_parts text[] := '{}'::text[];
  v_part text;
begin
  if p_filter is null or jsonb_typeof(p_filter) = 'null' then
    return 'true';
  end if;

  if p_depth > 2 then
    raise exception 'Filter nesting depth exceeded (max 2)' using errcode = '22023';
  end if;

  v_conj := lower(coalesce(nullif(btrim(p_filter ->> 'conjunction'), ''), 'and'));
  if v_conj not in ('and', 'or') then
    raise exception 'Invalid filter conjunction: %', v_conj using errcode = '22023';
  end if;

  v_rules := p_filter -> 'rules';
  if v_rules is null or jsonb_typeof(v_rules) <> 'array' or jsonb_array_length(v_rules) = 0 then
    return 'true';
  end if;

  for v_item in select value from jsonb_array_elements(v_rules)
  loop
    if v_item ? 'rules' then
      v_part := private.pivot_materials_compile_filter(v_item, p_depth + 1, p_counter);
    else
      p_counter[1] := p_counter[1] + 1;
      if p_counter[1] > 20 then
        raise exception 'Too many filter rules (max 20)' using errcode = '22023';
      end if;
      v_part := private.pivot_materials_compile_rule(v_item);
    end if;

    if v_part is null then
      raise exception 'Invalid filter rule: %', v_item using errcode = '22023';
    end if;
    if v_part <> 'true' then
      v_parts := array_append(v_parts, v_part);
    end if;
  end loop;

  if cardinality(v_parts) = 0 then
    return 'true';
  end if;

  return '(' || array_to_string(v_parts, ' ' || v_conj || ' ') || ')';
end;
$$;

revoke all on function private.pivot_materials_compile_filter(jsonb, integer, integer[]) from public, anon, authenticated;

-- Public RPC: Report catalog metadata (filtered by caller permissions)
create or replace function public.get_report_catalog(p_dataset text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_can_view_materials boolean := coalesce((select public.has_permission('materials:material:view')), false);
  v_datasets jsonb := '[]'::jsonb;
  v_materials_dataset jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if (p_dataset is null or p_dataset = 'materials') and v_can_view_materials then
    v_materials_dataset := jsonb_build_object(
      'id', 'materials',
      'labelKey', 'reports.pivot.datasets.materials',
      'defaultMode', 'pivot',
      'limits', jsonb_build_object(
        'maxRowDimensions', 3,
        'maxColumnPivotValues', 20,
        'maxMeasures', 6,
        'maxSortRules', 4,
        'maxFilterRules', 20,
        'defaultPageSize', 50,
        'maxPageSize', 200,
        'maxGroups', 500
      ),
      'fields', jsonb_build_array(
        jsonb_build_object('id', 'code', 'labelKey', 'reports.pivot.materials.fields.code', 'groupKey', 'identity', 'dataType', 'text',
          'capabilities', jsonb_build_object('detail', true, 'dimension', false, 'columnPivot', false, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('contains', 'notContains', 'eq', 'neq', 'startsWith', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'displayName', 'labelKey', 'reports.pivot.materials.fields.displayName', 'groupKey', 'identity', 'dataType', 'text',
          'capabilities', jsonb_build_object('detail', true, 'dimension', false, 'columnPivot', false, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('contains', 'notContains', 'eq', 'neq', 'startsWith', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'serialNumber', 'labelKey', 'reports.pivot.materials.fields.serialNumber', 'groupKey', 'identity', 'dataType', 'text',
          'capabilities', jsonb_build_object('detail', true, 'dimension', false, 'columnPivot', false, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('contains', 'notContains', 'eq', 'neq', 'startsWith', 'isEmpty', 'isNotEmpty')),

        jsonb_build_object('id', 'rootGroupId', 'labelField', 'rootGroupName', 'labelKey', 'reports.pivot.materials.fields.rootGroup', 'groupKey', 'classification', 'dataType', 'uuid', 'selector', 'materialGroup',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'groupId', 'labelField', 'groupName', 'labelKey', 'reports.pivot.materials.fields.group', 'groupKey', 'classification', 'dataType', 'uuid', 'selector', 'materialGroup', 'supportsDescendants', true,
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'modelId', 'labelField', 'modelName', 'labelKey', 'reports.pivot.materials.fields.model', 'groupKey', 'classification', 'dataType', 'uuid', 'selector', 'materialModel',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'assetType', 'labelKey', 'reports.pivot.materials.fields.assetType', 'groupKey', 'classification', 'dataType', 'enum',
          'options', jsonb_build_array(
            jsonb_build_object('value', 'fixed_asset', 'labelKey', 'project.materials.assetType.fixed_asset'),
            jsonb_build_object('value', 'tool_equipment', 'labelKey', 'project.materials.assetType.tool_equipment'),
            jsonb_build_object('value', 'unassigned', 'labelKey', 'project.materials.assetType.unassigned')
          ),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'condition', 'labelKey', 'reports.pivot.materials.fields.condition', 'groupKey', 'classification', 'dataType', 'enum',
          'options', jsonb_build_array(
            jsonb_build_object('value', 'good', 'labelKey', 'project.materials.condition.good'),
            jsonb_build_object('value', 'damaged', 'labelKey', 'project.materials.condition.damaged')
          ),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn')),
        jsonb_build_object('id', 'status', 'labelKey', 'reports.pivot.materials.fields.status', 'groupKey', 'classification', 'dataType', 'enum',
          'options', jsonb_build_array(
            jsonb_build_object('value', 'available', 'labelKey', 'project.materials.status.available'),
            jsonb_build_object('value', 'loaned', 'labelKey', 'project.materials.status.loaned')
          ),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn')),
        jsonb_build_object('id', 'isActive', 'labelKey', 'reports.pivot.materials.fields.isActive', 'groupKey', 'classification', 'dataType', 'boolean',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq')),

        jsonb_build_object('id', 'orgDepartmentId', 'labelField', 'orgDepartmentName', 'labelKey', 'reports.pivot.materials.fields.orgDepartment', 'groupKey', 'custody', 'dataType', 'uuid', 'selector', 'epsDepartment', 'supportsDescendants', true,
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'ownerPartyId', 'labelField', 'ownerName', 'labelKey', 'reports.pivot.materials.fields.ownerParty', 'groupKey', 'custody', 'dataType', 'uuid', 'selector', 'custodian',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'orgKind', 'labelKey', 'reports.pivot.materials.fields.orgKind', 'groupKey', 'custody', 'dataType', 'enum',
          'options', jsonb_build_array(
            jsonb_build_object('value', 'eps_department', 'labelKey', 'reports.pivot.materials.orgKind.eps_department'),
            jsonb_build_object('value', 'warehouse', 'labelKey', 'reports.pivot.materials.orgKind.warehouse'),
            jsonb_build_object('value', 'external', 'labelKey', 'reports.pivot.materials.orgKind.external'),
            jsonb_build_object('value', 'other', 'labelKey', 'reports.pivot.materials.orgKind.other')
          ),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn')),
        jsonb_build_object('id', 'borrowerPartyId', 'labelField', 'borrowerName', 'labelKey', 'reports.pivot.materials.fields.borrowerParty', 'groupKey', 'custody', 'dataType', 'uuid', 'selector', 'custodian',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn', 'isEmpty', 'isNotEmpty')),

        jsonb_build_object('id', 'capitalSourceId', 'labelField', 'capitalSourceName', 'labelKey', 'reports.pivot.materials.fields.capitalSource', 'groupKey', 'finance', 'dataType', 'uuid', 'selector', 'capitalSource',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'effectiveUnitPrice', 'labelKey', 'reports.pivot.materials.fields.effectiveUnitPrice', 'groupKey', 'finance', 'dataType', 'number', 'format', 'currency',
          'capabilities', jsonb_build_object('detail', true, 'dimension', false, 'columnPivot', false, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'hasUnitPrice', 'labelKey', 'reports.pivot.materials.fields.hasUnitPrice', 'groupKey', 'finance', 'dataType', 'boolean',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq')),

        jsonb_build_object('id', 'placedIntoServiceDate', 'labelKey', 'reports.pivot.materials.fields.placedIntoServiceDate', 'groupKey', 'dates', 'dataType', 'date',
          'timeGrains', jsonb_build_array('day', 'month', 'quarter', 'year'),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'before', 'after', 'between', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'ageBucket', 'labelKey', 'reports.pivot.materials.fields.ageBucket', 'groupKey', 'dates', 'dataType', 'enum',
          'options', jsonb_build_array(
            jsonb_build_object('value', 'lt_1y', 'labelKey', 'reports.pivot.materials.ageBucket.lt_1y'),
            jsonb_build_object('value', '1_3y', 'labelKey', 'reports.pivot.materials.ageBucket.1_3y'),
            jsonb_build_object('value', '3_5y', 'labelKey', 'reports.pivot.materials.ageBucket.3_5y'),
            jsonb_build_object('value', 'gt_5y', 'labelKey', 'reports.pivot.materials.ageBucket.gt_5y'),
            jsonb_build_object('value', 'missing_date', 'labelKey', 'reports.pivot.materials.ageBucket.missing_date')
          ),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'in', 'notIn')),
        jsonb_build_object('id', 'manufacturedDate', 'labelKey', 'reports.pivot.materials.fields.manufacturedDate', 'groupKey', 'dates', 'dataType', 'date',
          'timeGrains', jsonb_build_array('day', 'month', 'quarter', 'year'),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'before', 'after', 'between', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'expiryDate', 'labelKey', 'reports.pivot.materials.fields.expiryDate', 'groupKey', 'dates', 'dataType', 'date',
          'timeGrains', jsonb_build_array('day', 'month', 'quarter', 'year'),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'before', 'after', 'between', 'isEmpty', 'isNotEmpty')),
        jsonb_build_object('id', 'createdAt', 'labelKey', 'reports.pivot.materials.fields.createdAt', 'groupKey', 'dates', 'dataType', 'datetime',
          'timeGrains', jsonb_build_array('day', 'month', 'quarter', 'year'),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'before', 'after', 'between')),
        jsonb_build_object('id', 'updatedAt', 'labelKey', 'reports.pivot.materials.fields.updatedAt', 'groupKey', 'dates', 'dataType', 'datetime',
          'timeGrains', jsonb_build_array('day', 'month', 'quarter', 'year'),
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'before', 'after', 'between')),

        jsonb_build_object('id', 'isQrScanned', 'labelKey', 'reports.pivot.materials.fields.isQrScanned', 'groupKey', 'qr', 'dataType', 'boolean',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq')),
        jsonb_build_object('id', 'isQrPrinted', 'labelKey', 'reports.pivot.materials.fields.isQrPrinted', 'groupKey', 'qr', 'dataType', 'boolean',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq')),
        jsonb_build_object('id', 'qrScanCount', 'labelKey', 'reports.pivot.materials.fields.qrScanCount', 'groupKey', 'qr', 'dataType', 'number', 'format', 'number',
          'capabilities', jsonb_build_object('detail', true, 'dimension', false, 'columnPivot', false, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between')),
        jsonb_build_object('id', 'hasLinkedCode', 'labelKey', 'reports.pivot.materials.fields.hasLinkedCode', 'groupKey', 'qr', 'dataType', 'boolean',
          'capabilities', jsonb_build_object('detail', true, 'dimension', true, 'columnPivot', true, 'filter', true, 'sort', true),
          'operators', jsonb_build_array('eq', 'neq'))
      ),
      'measures', jsonb_build_array(
        jsonb_build_object('id', 'materialCount', 'labelKey', 'reports.pivot.materials.measures.materialCount', 'format', 'number', 'default', true),
        jsonb_build_object('id', 'totalValue', 'labelKey', 'reports.pivot.materials.measures.totalValue', 'format', 'currency', 'default', true),
        jsonb_build_object('id', 'activeCount', 'labelKey', 'reports.pivot.materials.measures.activeCount', 'format', 'number'),
        jsonb_build_object('id', 'inactiveCount', 'labelKey', 'reports.pivot.materials.measures.inactiveCount', 'format', 'number'),
        jsonb_build_object('id', 'damagedCount', 'labelKey', 'reports.pivot.materials.measures.damagedCount', 'format', 'number'),
        jsonb_build_object('id', 'loanedCount', 'labelKey', 'reports.pivot.materials.measures.loanedCount', 'format', 'number'),
        jsonb_build_object('id', 'avgUnitPrice', 'labelKey', 'reports.pivot.materials.measures.avgUnitPrice', 'format', 'currency'),
        jsonb_build_object('id', 'minUnitPrice', 'labelKey', 'reports.pivot.materials.measures.minUnitPrice', 'format', 'currency'),
        jsonb_build_object('id', 'maxUnitPrice', 'labelKey', 'reports.pivot.materials.measures.maxUnitPrice', 'format', 'currency'),
        jsonb_build_object('id', 'qrScannedCount', 'labelKey', 'reports.pivot.materials.measures.qrScannedCount', 'format', 'number'),
        jsonb_build_object('id', 'qrPrintedCount', 'labelKey', 'reports.pivot.materials.measures.qrPrintedCount', 'format', 'number'),
        jsonb_build_object('id', 'totalQrScans', 'labelKey', 'reports.pivot.materials.measures.totalQrScans', 'format', 'number'),
        jsonb_build_object('id', 'missingPriceCount', 'labelKey', 'reports.pivot.materials.measures.missingPriceCount', 'format', 'number'),
        jsonb_build_object('id', 'missingAssetTypeCount', 'labelKey', 'reports.pivot.materials.measures.missingAssetTypeCount', 'format', 'number')
      )
    );
    v_datasets := v_datasets || jsonb_build_array(v_materials_dataset);
  end if;

  return jsonb_build_object(
    'version', 1,
    'datasets', v_datasets
  );
end;
$$;

grant execute on function public.get_report_catalog(text) to authenticated;

-- Public RPC: Execute whitelisted multi-dimensional Detail / Group / Pivot report query
create or replace function public.run_report_query(p_query jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set statement_timeout = '8s'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_dataset text := nullif(btrim(coalesce(p_query ->> 'dataset', '')), '');
  v_mode text := lower(nullif(btrim(coalesce(p_query ->> 'mode', '')), ''));
  v_include_totals boolean := coalesce((p_query -> 'options' ->> 'includeTotals')::boolean, true);
  v_include_null_bucket boolean := coalesce((p_query -> 'options' ->> 'includeNullBucket')::boolean, true);
  v_page integer := greatest(1, coalesce((p_query -> 'pagination' ->> 'page')::integer, 1));
  v_page_size integer := greatest(1, least(200, coalesce((p_query -> 'pagination' ->> 'pageSize')::integer, 50)));
  v_max_groups integer := 500;
  v_max_pivot_cols integer := 20;
  v_where_sql text;
  v_base_cte text;
  v_meta record;
  v_col_id text;
  v_col_json jsonb := '[]'::jsonb;
  v_select_parts text[] := '{}'::text[];
  v_group_parts text[] := '{}'::text[];
  v_order_parts text[] := '{}'::text[];
  v_measure_select_parts text[] := '{}'::text[];
  v_measure_ids text[] := '{}'::text[];
  v_measure_id text;
  v_measure_expr text;
  v_measures_json jsonb := '[]'::jsonb;
  v_row_dims jsonb := coalesce(p_query -> 'rowDimensions', '[]'::jsonb);
  v_row_dim_meta jsonb := '[]'::jsonb;
  v_row_dim_select text[] := '{}'::text[];
  v_row_dim_key_cols text[] := '{}'::text[];
  v_row_dim_json_pairs text[] := '{}'::text[];
  v_row_dim_group text[] := '{}'::text[];
  v_dim_item jsonb;
  v_dim_field text;
  v_dim_grain text;
  v_dim_idx integer := 0;
  v_col_dim jsonb := p_query -> 'columnDimension';
  v_col_dim_field text;
  v_col_dim_grain text;
  v_col_dim_meta record;
  v_sort_arr jsonb := coalesce(p_query -> 'sort', '[]'::jsonb);
  v_sort_item jsonb;
  v_sort_field text;
  v_sort_target text;
  v_sort_dir text;
  v_sort_idx integer := 0;
  v_rows_json jsonb;
  v_totals_json jsonb;
  v_total_count integer;
  v_truncated boolean := false;
  v_col_truncated boolean := false;
  v_pivot_columns_json jsonb := '[]'::jsonb;
  v_col_totals_json jsonb := '{}'::jsonb;
  v_grand_totals_json jsonb := '{}'::jsonb;
  v_primary_measure_expr text;
  v_sql text;
  v_offset integer;
  v_measure_json_pairs text[] := '{}'::text[];
  v_pivot_dim_key_expr text;
  v_pivot_dim_label_expr text;
  v_kept_keys text[] := '{}'::text[];
  v_all_col_count integer := 0;
  v_format text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if v_dataset is distinct from 'materials' then
    raise exception 'Unsupported dataset: %', coalesce(v_dataset, '') using errcode = '22023';
  end if;

  if not coalesce((select public.has_permission('materials:material:view')), false) then
    raise exception 'Permission denied to view materials report' using errcode = '42501';
  end if;

  if v_mode not in ('detail', 'group', 'pivot') then
    raise exception 'Unsupported mode: %', coalesce(v_mode, '') using errcode = '22023';
  end if;

  v_where_sql := private.pivot_materials_compile_filter(p_query -> 'filter', 0, array[0]);

  -- Materialize visibility context ONCE per request before user filters / aggregation
  v_base_cte := format($cte$
    with visibility_context as materialized (
      select * from private.current_material_visibility_context()
    ),
    scoped as materialized (
      select b.*
      from private.analytics_materials_base b
      cross join visibility_context vis
      where (
        vis.can_view_all
        or b.owner_scope_party_id = any(vis.visible_party_ids)
        or (b.status = 'loaned' and b.borrower_scope_party_id = any(vis.visible_party_ids))
      )
      and %s
    )
  $cte$, v_where_sql);

  -- ============================================================
  -- MODE 1: DETAIL (flat table with user-chosen visible columns)
  -- ============================================================
  if v_mode = 'detail' then
    if p_query -> 'columns' is null or jsonb_typeof(p_query -> 'columns') <> 'array' or jsonb_array_length(p_query -> 'columns') = 0 then
      v_col_id := null;
      select jsonb_build_array('code', 'displayName', 'orgDepartmentId', 'rootGroupId', 'assetType', 'condition', 'status', 'effectiveUnitPrice', 'placedIntoServiceDate')
      into v_row_dims;
    else
      v_row_dims := p_query -> 'columns';
    end if;

    v_select_parts := array_append(v_select_parts, '''id'', b.id');
    for v_dim_field in select value from jsonb_array_elements_text(v_row_dims)
    loop
      select * into v_meta from private.pivot_materials_field_meta(v_dim_field, null);
      if not found or not v_meta.can_detail then
        raise exception 'Field % cannot be displayed in detail mode', v_dim_field using errcode = '22023';
      end if;

      v_select_parts := array_append(v_select_parts, format('%L, %s', v_dim_field,
        case
          when v_dim_field in ('placedIntoServiceDate', 'manufacturedDate', 'expiryDate') then format('b.%s', case v_dim_field when 'placedIntoServiceDate' then 'placed_into_service_date' when 'manufacturedDate' then 'manufactured_date' else 'expiry_date' end)
          when v_dim_field = 'createdAt' then 'b.created_at'
          when v_dim_field = 'updatedAt' then 'b.updated_at'
          when v_dim_field = 'isActive' then 'b.is_active'
          when v_dim_field = 'hasUnitPrice' then 'b.has_unit_price'
          when v_dim_field = 'isQrScanned' then 'b.is_qr_scanned'
          when v_dim_field = 'isQrPrinted' then 'b.is_qr_printed'
          when v_dim_field = 'hasLinkedCode' then 'b.has_linked_code'
          else v_meta.key_expr
        end
      ));
      if v_meta.label_field is not null then
        v_select_parts := array_append(v_select_parts, format('%L, %s', v_meta.label_field, v_meta.label_expr));
      end if;

      v_col_json := v_col_json || jsonb_build_array(
        jsonb_strip_nulls(jsonb_build_object(
          'id', v_dim_field,
          'labelField', v_meta.label_field,
          'role', 'field',
          'dataType', v_meta.data_type
        ))
      );
    end loop;

    if jsonb_typeof(v_sort_arr) = 'array' then
      for v_sort_item in select value from jsonb_array_elements(v_sort_arr)
      loop
        v_sort_idx := v_sort_idx + 1;
        if v_sort_idx > 4 then exit; end if;
        v_sort_field := nullif(btrim(coalesce(v_sort_item ->> 'field', '')), '');
        v_sort_dir := case when lower(coalesce(v_sort_item ->> 'dir', 'asc')) = 'desc' then 'desc' else 'asc' end;
        select * into v_meta from private.pivot_materials_field_meta(v_sort_field, null);
        if found and v_meta.can_sort then
          v_order_parts := array_append(v_order_parts, format('%s %s nulls last', v_meta.sort_expr, v_sort_dir));
        end if;
      end loop;
    end if;
    v_order_parts := array_append(v_order_parts, 'b.code asc, b.id asc');

    v_offset := (v_page - 1) * v_page_size;

    execute v_base_cte || ' select count(*)::integer from scoped' into v_total_count;

    v_sql := v_base_cte || format(
      ' select coalesce(jsonb_agg(row_obj), ''[]''::jsonb) from (select jsonb_build_object(%s) as row_obj from scoped b order by %s limit %s offset %s) s',
      array_to_string(v_select_parts, ', '),
      array_to_string(v_order_parts, ', '),
      v_page_size,
      v_offset
    );
    execute v_sql into v_rows_json;

    return jsonb_build_object(
      'dataset', v_dataset,
      'mode', v_mode,
      'columns', v_col_json,
      'rows', coalesce(v_rows_json, '[]'::jsonb),
      'totals', null,
      'pagination', jsonb_build_object('page', v_page, 'pageSize', v_page_size, 'total', coalesce(v_total_count, 0)),
      'meta', jsonb_build_object(
        'truncated', false,
        'columnPivotTruncated', false,
        'executedAt', timezone('utc', now())
      )
    );
  end if;

  -- ============================================================
  -- Shared validation for GROUP and PIVOT modes
  -- ============================================================
  if jsonb_typeof(v_row_dims) <> 'array' or jsonb_array_length(v_row_dims) = 0 then
    raise exception 'At least one rowDimension is required' using errcode = '22023';
  end if;
  if jsonb_array_length(v_row_dims) > 3 then
    raise exception 'Maximum 3 rowDimensions allowed' using errcode = '22023';
  end if;

  if p_query -> 'measures' is null or jsonb_typeof(p_query -> 'measures') <> 'array' or jsonb_array_length(p_query -> 'measures') = 0 then
    raise exception 'At least one measure is required' using errcode = '22023';
  end if;
  if jsonb_array_length(p_query -> 'measures') > 6 then
    raise exception 'Maximum 6 measures allowed' using errcode = '22023';
  end if;

  -- Build row dimension expressions
  for v_dim_item in select value from jsonb_array_elements(v_row_dims)
  loop
    v_dim_idx := v_dim_idx + 1;
    v_dim_field := nullif(btrim(coalesce(v_dim_item ->> 'field', '')), '');
    v_dim_grain := nullif(btrim(coalesce(v_dim_item ->> 'timeGrain', '')), '');
    select * into v_meta from private.pivot_materials_field_meta(v_dim_field, v_dim_grain);
    if not found or not v_meta.can_dimension then
      raise exception 'Field % cannot be used as a dimension', v_dim_field using errcode = '22023';
    end if;

    v_row_dim_select := array_append(
      v_row_dim_select,
      format('coalesce((%s), ''__null__'') as d%s_key, coalesce((%s), ''__null__'') as d%s_label', v_meta.key_expr, v_dim_idx, v_meta.label_expr, v_dim_idx)
    );
    v_row_dim_group := array_append(
      v_row_dim_group,
      format('coalesce((%s), ''__null__''), coalesce((%s), ''__null__'')', v_meta.key_expr, v_meta.label_expr)
    );
    v_row_dim_key_cols := array_append(v_row_dim_key_cols, format('d%s_key', v_dim_idx));
    v_row_dim_json_pairs := array_append(v_row_dim_json_pairs, format('%L, g.d%s_key', v_dim_field, v_dim_idx));
    if v_meta.label_field is not null then
      v_row_dim_json_pairs := array_append(v_row_dim_json_pairs, format('%L, g.d%s_label', v_meta.label_field, v_dim_idx));
    end if;

    v_row_dim_meta := v_row_dim_meta || jsonb_build_array(
      jsonb_strip_nulls(jsonb_build_object(
        'id', v_dim_field,
        'labelField', v_meta.label_field,
        'timeGrain', v_dim_grain,
        'role', 'dimension',
        'dataType', v_meta.data_type
      ))
    );
  end loop;

  -- Build measure expressions
  for v_measure_id in select value from jsonb_array_elements_text(p_query -> 'measures')
  loop
    v_measure_expr := private.pivot_materials_measure_expr(v_measure_id);
    if v_measure_expr is null then
      raise exception 'Unknown measure: %', v_measure_id using errcode = '22023';
    end if;
    if v_measure_id = any(v_measure_ids) then
      continue;
    end if;
    v_measure_ids := array_append(v_measure_ids, v_measure_id);
    v_measure_select_parts := array_append(v_measure_select_parts, format('%s as m_%s', v_measure_expr, array_length(v_measure_ids, 1)));
    v_measure_json_pairs := array_append(v_measure_json_pairs, format('%L, m_%s', v_measure_id, array_length(v_measure_ids, 1)));

    v_format := case
      when v_measure_id in ('totalValue', 'avgUnitPrice', 'minUnitPrice', 'maxUnitPrice') then 'currency'
      else 'number'
    end;
    v_measures_json := v_measures_json || jsonb_build_array(
      jsonb_build_object('id', v_measure_id, 'role', 'measure', 'format', v_format)
    );
  end loop;

  v_primary_measure_expr := private.pivot_materials_measure_expr(v_measure_ids[1]);

  -- Sort rules for grouped/pivot rows
  if jsonb_typeof(v_sort_arr) = 'array' then
    for v_sort_item in select value from jsonb_array_elements(v_sort_arr)
    loop
      v_sort_idx := v_sort_idx + 1;
      if v_sort_idx > 4 then exit; end if;
      v_sort_target := lower(coalesce(v_sort_item ->> 'target', ''));
      v_sort_field := nullif(btrim(coalesce(v_sort_item ->> 'field', '')), '');
      v_sort_dir := case when lower(coalesce(v_sort_item ->> 'dir', 'asc')) = 'desc' then 'desc' else 'asc' end;

      if v_sort_target = 'measure' then
        for v_dim_idx in 1..cardinality(v_measure_ids)
        loop
          if v_measure_ids[v_dim_idx] = v_sort_field then
            v_order_parts := array_append(v_order_parts, format('m_%s %s nulls last', v_dim_idx, v_sort_dir));
          end if;
        end loop;
      else
        v_dim_idx := 0;
        for v_dim_item in select value from jsonb_array_elements(v_row_dims)
        loop
          v_dim_idx := v_dim_idx + 1;
          if v_dim_item ->> 'field' = v_sort_field then
            v_order_parts := array_append(v_order_parts, format('d%s_label %s nulls last', v_dim_idx, v_sort_dir));
          end if;
        end loop;
      end if;
    end loop;
  end if;
  v_order_parts := array_append(v_order_parts, 'm_1 desc');
  for v_dim_idx in 1..jsonb_array_length(v_row_dims)
  loop
    v_order_parts := array_append(v_order_parts, format('d%s_key asc', v_dim_idx));
  end loop;

  -- ============================================================
  -- MODE 2: GROUP
  -- ============================================================
  if v_mode = 'group' then
    v_sql := v_base_cte || format(
      ', grouped as (select %s, %s from scoped b group by %s) select count(*)::integer from grouped',
      array_to_string(v_row_dim_select, ', '),
      array_to_string(v_measure_select_parts, ', '),
      array_to_string(v_row_dim_group, ', ')
    );
    execute v_sql into v_total_count;
    v_truncated := coalesce(v_total_count, 0) > v_max_groups;

    v_sql := v_base_cte || format(
      ', grouped as (select %s, %s from scoped b group by %s) select coalesce(jsonb_agg(row_obj), ''[]''::jsonb) from (select jsonb_build_object(%s, %s) as row_obj from grouped g order by %s limit %s) s',
      array_to_string(v_row_dim_select, ', '),
      array_to_string(v_measure_select_parts, ', '),
      array_to_string(v_row_dim_group, ', '),
      array_to_string(v_row_dim_json_pairs, ', '),
      array_to_string(v_measure_json_pairs, ', '),
      array_to_string(v_order_parts, ', '),
      v_max_groups
    );
    execute v_sql into v_rows_json;

    if v_include_totals then
      v_sql := v_base_cte || format(
        ' select jsonb_build_object(%s) from (select %s from scoped b) t',
        array_to_string(v_measure_json_pairs, ', '),
        array_to_string(v_measure_select_parts, ', ')
      );
      execute v_sql into v_totals_json;
    end if;

    return jsonb_build_object(
      'dataset', v_dataset,
      'mode', v_mode,
      'columns', v_row_dim_meta || v_measures_json,
      'rows', coalesce(v_rows_json, '[]'::jsonb),
      'totals', v_totals_json,
      'pagination', jsonb_build_object('page', 1, 'pageSize', v_max_groups, 'total', coalesce(v_total_count, 0)),
      'meta', jsonb_build_object(
        'truncated', v_truncated,
        'columnPivotTruncated', false,
        'executedAt', timezone('utc', now())
      )
    );
  end if;

  -- ============================================================
  -- MODE 3: PIVOT (rows x 1 column dimension x measures)
  -- ============================================================
  if v_col_dim is null or jsonb_typeof(v_col_dim) <> 'object' then
    raise exception 'columnDimension is required for pivot mode' using errcode = '22023';
  end if;

  v_col_dim_field := nullif(btrim(coalesce(v_col_dim ->> 'field', '')), '');
  v_col_dim_grain := nullif(btrim(coalesce(v_col_dim ->> 'timeGrain', '')), '');
  select * into v_col_dim_meta from private.pivot_materials_field_meta(v_col_dim_field, v_col_dim_grain);
  if not found or not v_col_dim_meta.can_dimension then
    raise exception 'Field % cannot be used as a columnDimension', v_col_dim_field using errcode = '22023';
  end if;

  v_pivot_dim_key_expr := format('coalesce((%s), ''__null__'')', v_col_dim_meta.key_expr);
  v_pivot_dim_label_expr := format('coalesce((%s), ''__null__'')', v_col_dim_meta.label_expr);

  -- Determine distinct pivot columns (cap at 20; overflow bucket '__other__')
  v_sql := v_base_cte || format(
    ' select count(distinct %s)::integer from scoped b %s',
    v_pivot_dim_key_expr,
    case when v_include_null_bucket then '' else format('where (%s) is not null', v_col_dim_meta.key_expr) end
  );
  execute v_sql into v_all_col_count;

  if coalesce(v_all_col_count, 0) > v_max_pivot_cols then
    v_col_truncated := true;
    v_sql := v_base_cte || format(
      $q$
        select coalesce(array_agg(col_key order by col_sort desc, col_key asc), '{}'::text[]),
               coalesce(jsonb_agg(jsonb_build_object('key', col_key, 'label', col_label) order by col_sort desc, col_key asc), '[]'::jsonb)
        from (
          select %s as col_key, %s as col_label, %s as col_sort
          from scoped b
          %s
          group by 1, 2
          order by %s desc, 1 asc
          limit %s
        ) top_cols
      $q$,
      v_pivot_dim_key_expr,
      v_pivot_dim_label_expr,
      v_primary_measure_expr,
      case when v_include_null_bucket then '' else format('where (%s) is not null', v_col_dim_meta.key_expr) end,
      v_primary_measure_expr,
      v_max_pivot_cols - 1
    );
    execute v_sql into v_kept_keys, v_pivot_columns_json;
    v_pivot_columns_json := coalesce(v_pivot_columns_json, '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object('key', '__other__', 'label', '__other__')
    );
  else
    v_sql := v_base_cte || format(
      $q$
        select coalesce(array_agg(col_key order by case when col_key = '__null__' then 1 else 0 end, col_key asc), '{}'::text[]),
               coalesce(jsonb_agg(jsonb_build_object('key', col_key, 'label', col_label) order by case when col_key = '__null__' then 1 else 0 end, col_key asc), '[]'::jsonb)
        from (
          select %s as col_key, %s as col_label
          from scoped b
          %s
          group by 1, 2
        ) all_cols
      $q$,
      v_pivot_dim_key_expr,
      v_pivot_dim_label_expr,
      case when v_include_null_bucket then '' else format('where (%s) is not null', v_col_dim_meta.key_expr) end
    );
    execute v_sql into v_kept_keys, v_pivot_columns_json;
  end if;

  -- Build rowTotals + cells matrix per row group
  v_sql := v_base_cte || format(
    $q$
      , filtered_pivot as (
        select
          b.*,
          case
            when %L::boolean and not ((%s) = any(%L::text[])) then '__other__'
            else %s
          end as pivot_col_key
        from scoped b
        %s
      ),
      row_totals as (
        select %s, %s
        from filtered_pivot b
        group by %s
      ),
      top_rows as (
        select row_number() over (order by %s) as rn, rt.*
        from row_totals rt
        order by %s
        limit %s
      ),
      cell_agg as (
        select
          %s,
          b.pivot_col_key,
          %s
        from filtered_pivot b
        group by %s, b.pivot_col_key
      ),
      row_cells as (
        select
          %s,
          jsonb_object_agg(
            ca.pivot_col_key,
            jsonb_build_object(%s)
          ) as cells_json
        from cell_agg ca
        group by %s
      )
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'dimensions', jsonb_build_object(%s),
          'cells', coalesce(rc.cells_json, '{}'::jsonb),
          'rowTotals', jsonb_build_object(%s)
        ) order by g.rn asc
      ), '[]'::jsonb)
      from top_rows g
      left join row_cells rc on %s
    $q$,
    v_col_truncated,
    v_pivot_dim_key_expr,
    v_kept_keys,
    v_pivot_dim_key_expr,
    case when v_include_null_bucket then '' else format('where (%s) is not null', v_col_dim_meta.key_expr) end,
    array_to_string(v_row_dim_select, ', '),
    array_to_string(v_measure_select_parts, ', '),
    array_to_string(v_row_dim_group, ', '),
    array_to_string(v_order_parts, ', '),
    array_to_string(v_order_parts, ', '),
    v_max_groups,
    array_to_string(v_row_dim_select, ', '),
    array_to_string(v_measure_select_parts, ', '),
    array_to_string(v_row_dim_group, ', '),
    array_to_string(v_row_dim_key_cols, ', '),
    array_to_string(v_measure_json_pairs, ', '),
    array_to_string(v_row_dim_key_cols, ', '),
    array_to_string(v_row_dim_json_pairs, ', '),
    replace(array_to_string(v_measure_json_pairs, ', '), 'm_', 'g.m_'),
    (
      select string_agg(format('rc.d%s_key = g.d%s_key', i, i), ' and ')
      from generate_series(1, jsonb_array_length(v_row_dims)) as i
    )
  );
  execute v_sql into v_rows_json;

  -- Check total row groups for truncated flag
  v_sql := v_base_cte || format(
    ' select count(*)::integer from (select 1 from scoped b %s group by %s) x',
    case when v_include_null_bucket then '' else format('where (%s) is not null', v_col_dim_meta.key_expr) end,
    array_to_string(v_row_dim_group, ', ')
  );
  execute v_sql into v_total_count;
  v_truncated := coalesce(v_total_count, 0) > v_max_groups;

  -- Column totals & grand totals
  if v_include_totals then
    v_sql := v_base_cte || format(
      $q$
        , filtered_pivot as (
          select
            b.*,
            case
              when %L::boolean and not ((%s) = any(%L::text[])) then '__other__'
              else %s
            end as pivot_col_key
          from scoped b
          %s
        ),
        col_agg as (
          select b.pivot_col_key, %s
          from filtered_pivot b
          group by b.pivot_col_key
        )
        select coalesce(jsonb_object_agg(ca.pivot_col_key, jsonb_build_object(%s)), '{}'::jsonb)
        from col_agg ca
      $q$,
      v_col_truncated,
      v_pivot_dim_key_expr,
      v_kept_keys,
      v_pivot_dim_key_expr,
      case when v_include_null_bucket then '' else format('where (%s) is not null', v_col_dim_meta.key_expr) end,
      array_to_string(v_measure_select_parts, ', '),
      array_to_string(v_measure_json_pairs, ', ')
    );
    execute v_sql into v_col_totals_json;

    v_sql := v_base_cte || format(
      ' select jsonb_build_object(%s) from (select %s from scoped b %s) t',
      array_to_string(v_measure_json_pairs, ', '),
      array_to_string(v_measure_select_parts, ', '),
      case when v_include_null_bucket then '' else format('where (%s) is not null', v_col_dim_meta.key_expr) end
    );
    execute v_sql into v_grand_totals_json;
  end if;

  return jsonb_build_object(
    'dataset', v_dataset,
    'mode', v_mode,
    'rowDimensions', v_row_dim_meta,
    'pivotDimension', jsonb_strip_nulls(jsonb_build_object(
      'id', v_col_dim_field,
      'labelField', v_col_dim_meta.label_field,
      'timeGrain', v_col_dim_grain,
      'dataType', v_col_dim_meta.data_type
    )),
    'pivotColumns', coalesce(v_pivot_columns_json, '[]'::jsonb),
    'measures', v_measures_json,
    'rows', coalesce(v_rows_json, '[]'::jsonb),
    'columnTotals', coalesce(v_col_totals_json, '{}'::jsonb),
    'grandTotals', coalesce(v_grand_totals_json, '{}'::jsonb),
    'meta', jsonb_build_object(
      'truncated', v_truncated,
      'columnPivotTruncated', v_col_truncated,
      'executedAt', timezone('utc', now())
    )
  );
end;
$$;

grant execute on function public.run_report_query(jsonb) to authenticated;
