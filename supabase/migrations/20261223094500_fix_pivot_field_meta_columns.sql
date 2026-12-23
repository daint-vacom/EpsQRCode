-- Select only the 10 return columns from field metadata VALUES table.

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

