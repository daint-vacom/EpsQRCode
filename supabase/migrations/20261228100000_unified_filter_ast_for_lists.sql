-- Shared server-side Filter AST compiler for paginated list RPCs.
-- `p_fields` MUST be a trusted hardcoded whitelist map passed only by server functions:
--   { "<fieldId>": { "expr": "<sql_expr>", "type": "text|enum|uuid|boolean|number|date|datetime", "nullToken": "optional" } }

create or replace function private.compile_filter_ast_rule(
  p_rule jsonb,
  p_fields jsonb
)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_field text := nullif(btrim(coalesce(p_rule ->> 'field', '')), '');
  v_op text := nullif(btrim(coalesce(p_rule ->> 'op', '')), '');
  v_val jsonb := p_rule -> 'value';
  v_meta jsonb;
  v_expr text;
  v_data_type text;
  v_null_token text;
  v_text text;
  v_num double precision;
  v_num2 double precision;
  v_bool boolean;
  v_date date;
  v_date2 date;
  v_uuid uuid;
  v_uuids uuid[];
  v_arr_vals text[];
  v_has_null_token boolean := false;
  v_clean_vals text[];
begin
  if v_field is null or v_op is null then
    raise exception 'Filter rule requires field and op' using errcode = '22023';
  end if;

  if p_fields is null or jsonb_typeof(p_fields) <> 'object' or not (p_fields ? v_field) then
    raise exception 'Field % is not filterable', v_field using errcode = '22023';
  end if;

  v_meta := p_fields -> v_field;
  v_expr := v_meta ->> 'expr';
  v_data_type := v_meta ->> 'type';
  v_null_token := nullif(v_meta ->> 'nullToken', '');

  if v_op = 'isEmpty' then
    if v_data_type = 'text' then
      return format('(%s is null or btrim(%s) = '''')', v_expr, v_expr);
    else
      return format('(%s is null)', v_expr);
    end if;
  elsif v_op = 'isNotEmpty' then
    if v_data_type = 'text' then
      return format('(%s is not null and btrim(%s) <> '''')', v_expr, v_expr);
    else
      return format('(%s is not null)', v_expr);
    end if;
  end if;

  if v_val is null or jsonb_typeof(v_val) = 'null' then
    raise exception 'Filter value required for field % and op %', v_field, v_op using errcode = '22023';
  end if;

  -- TEXT
  if v_data_type = 'text' then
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

  -- ENUM (supports optional nullToken -> IS NULL / IS NOT NULL)
  elsif v_data_type = 'enum' then
    if v_op in ('in', 'notIn') then
      if jsonb_typeof(v_val) <> 'array' then
        raise exception 'Array value required for op %', v_op using errcode = '22023';
      end if;
      select coalesce(array_agg(elem), '{}'::text[])
      into v_arr_vals
      from jsonb_array_elements_text(v_val) elem;
      if cardinality(v_arr_vals) = 0 then return 'true'; end if;

      if v_null_token is not null then
        v_has_null_token := v_null_token = any(v_arr_vals);
        select coalesce(array_agg(x), '{}'::text[])
        into v_clean_vals
        from unnest(v_arr_vals) x
        where x <> v_null_token;

        if v_op = 'in' then
          if v_has_null_token and cardinality(v_clean_vals) > 0 then
            return format('(%s is null or %s = any(%L::text[]))', v_expr, v_expr, v_clean_vals);
          elsif v_has_null_token then
            return format('(%s is null)', v_expr);
          else
            return format('(%s = any(%L::text[]))', v_expr, v_clean_vals);
          end if;
        else
          if v_has_null_token and cardinality(v_clean_vals) > 0 then
            return format('(%s is not null and not (%s = any(%L::text[])))', v_expr, v_expr, v_clean_vals);
          elsif v_has_null_token then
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
      if v_null_token is not null and v_text = v_null_token then
        return case when v_op = 'eq' then format('(%s is null)', v_expr) else format('(%s is not null)', v_expr) end;
      end if;
      return case v_op
        when 'eq' then format('(%s = %L)', v_expr, v_text)
        when 'neq' then format('(%s is null or %s <> %L)', v_expr, v_expr, v_text)
      end;
    end if;

  -- UUID
  elsif v_data_type = 'uuid' then
    if v_op in ('in', 'notIn') then
      if jsonb_typeof(v_val) <> 'array' then
        raise exception 'Array value required for op %', v_op using errcode = '22023';
      end if;
      select coalesce(array_agg(elem::uuid), '{}'::uuid[])
      into v_uuids
      from jsonb_array_elements_text(v_val) elem
      where nullif(btrim(elem), '') is not null;
      if cardinality(v_uuids) = 0 then return 'true'; end if;
      if v_op = 'in' then
        return format('(%s = any(%L::uuid[]))', v_expr, v_uuids);
      else
        return format('(%s is null or not (%s = any(%L::uuid[])))', v_expr, v_expr, v_uuids);
      end if;
    elsif v_op in ('eq', 'neq') then
      v_uuid := (v_val #>> '{}')::uuid;
      return case v_op
        when 'eq' then format('(%s = %L::uuid)', v_expr, v_uuid)
        when 'neq' then format('(%s is null or %s <> %L::uuid)', v_expr, v_expr, v_uuid)
      end;
    end if;

  -- BOOLEAN
  elsif v_data_type = 'boolean' then
    v_bool := (v_val #>> '{}')::boolean;
    return case v_op
      when 'eq' then format('(%s = %L::boolean)', v_expr, v_bool)
      when 'neq' then format('(%s is distinct from %L::boolean)', v_expr, v_bool)
      else null
    end;

  -- NUMBER
  elsif v_data_type = 'number' then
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

  -- DATE & DATETIME (compared as Asia/Ho_Chi_Minh calendar day)
  elsif v_data_type in ('date', 'datetime') then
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

revoke all on function private.compile_filter_ast_rule(jsonb, jsonb) from public, anon, authenticated;

create or replace function private.compile_filter_ast(
  p_filter jsonb,
  p_fields jsonb,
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

  if jsonb_typeof(p_filter) <> 'object' then
    raise exception 'Filter must be an object' using errcode = '22023';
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
      v_part := private.compile_filter_ast(v_item, p_fields, p_depth + 1, p_counter);
    else
      p_counter[1] := p_counter[1] + 1;
      if p_counter[1] > 20 then
        raise exception 'Too many filter rules (max 20)' using errcode = '22023';
      end if;
      v_part := private.compile_filter_ast_rule(v_item, p_fields);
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

revoke all on function private.compile_filter_ast(jsonb, jsonb, integer, integer[]) from public, anon, authenticated;

-- 1) Handovers list with optional `filter` AST
create or replace function public.list_handovers(p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page int := greatest(coalesce((p_filters->>'page')::int, 1), 1);
  v_size int := least(greatest(coalesce((p_filters->>'pageSize')::int, 20), 1), 100);
  v_ast_sql text := private.compile_filter_ast(
    p_filters -> 'filter',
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
    with filtered as (
      select handover.id, handover.created_at
      from public.material_handovers handover
      where public.can_view_handover(handover.id)
        and case coalesce($1->>'relationship', '')
          when 'relatedToMe' then private.handover_is_related_to_me(handover)
          when 'needsAction' then handover.status in ('draft', 'pending')
            and (handover.created_by = (select auth.uid()) or private.handover_is_waiting_for_me(handover))
          else true
        end
        and (nullif($1->>'search', '') is null or handover.code ilike '%%' || btrim($1->>'search') || '%%')
        and (nullif($1->>'status', '') is null or handover.status = $1->>'status')
        and (nullif($1->>'type', '') is null or handover.type = $1->>'type')
        and (nullif($1->>'senderPartyId', '') is null or handover.sender_party_id = ($1->>'senderPartyId')::uuid)
        and (nullif($1->>'recipientPartyId', '') is null or handover.recipient_party_id = ($1->>'recipientPartyId')::uuid)
        and (nullif($1->>'receiptId', '') is null or handover.receipt_id = ($1->>'receiptId')::uuid)
        and (nullif($1->>'materialId', '') is null or exists (
          select 1 from public.material_handover_items item
          where item.handover_id = handover.id and item.material_id = ($1->>'materialId')::uuid
        ))
        and (nullif($1->>'dateFrom', '') is null or handover.created_at >= ($1->>'dateFrom')::date)
        and (nullif($1->>'dateTo', '') is null or handover.created_at < ($1->>'dateTo')::date + 1)
        and (%s)
    )
    select jsonb_build_object(
      'items', coalesce((select jsonb_agg(private.scoped_handover_json(page.id) order by page.created_at desc, page.id)
        from (select * from filtered order by created_at desc, id offset ($2 - 1) * $3 limit $3) page), '[]'::jsonb),
      'total', (select count(*) from filtered), 'page', $2, 'pageSize', $3
    )
    $q$,
    v_ast_sql
  )
  into v_result
  using coalesce(p_filters, '{}'::jsonb), v_page, v_size;

  return v_result;
end;
$$;

-- 2) Material receipts list with optional `filter` AST
create or replace function public.list_material_receipts(p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page int := greatest(coalesce((p_filters->>'page')::int, 1), 1);
  v_size int := least(greatest(coalesce((p_filters->>'pageSize')::int, 20), 1), 100);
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
    with filtered as (
      select receipt.id, receipt.created_at
      from public.material_receipts receipt
      where public.can_view_receipt(receipt.id)
        and case coalesce($1->>'relationship', '')
          when 'relatedToMe' then receipt.created_by = (select auth.uid())
          when 'needsAction' then receipt.created_by = (select auth.uid()) and receipt.status in ('draft', 'handover')
          else true
        end
        and (nullif($1->>'search', '') is null or receipt.code ilike '%%' || btrim($1->>'search') || '%%')
        and (nullif($1->>'status', '') is null or receipt.status = $1->>'status')
        and (nullif($1->>'warehouseId', '') is null or receipt.warehouse_id = ($1->>'warehouseId')::uuid)
        and (nullif($1->>'dateFrom', '') is null or receipt.created_at >= ($1->>'dateFrom')::date)
        and (nullif($1->>'dateTo', '') is null or receipt.created_at < ($1->>'dateTo')::date + 1)
        and (nullif($1->>'materialId', '') is null or exists (
          select 1 from public.material_receipt_items item
          where item.receipt_id = receipt.id and item.material_id = ($1->>'materialId')::uuid
        ))
        and (%s)
    )
    select jsonb_build_object(
      'items', coalesce((select jsonb_agg(public.material_receipt_json(page.id) order by page.created_at desc, page.id)
        from (select * from filtered order by created_at desc, id offset ($2 - 1) * $3 limit $3) page), '[]'::jsonb),
      'total', (select count(*) from filtered), 'page', $2, 'pageSize', $3
    )
    $q$,
    v_ast_sql
  )
  into v_result
  using coalesce(p_filters, '{}'::jsonb), v_page, v_size;

  return v_result;
end;
$$;

-- 3) Safety inspections list with optional `filter` AST
create or replace function private.list_material_safety_inspections(
  p_filters jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page integer := greatest(coalesce(nullif(p_filters ->> 'page', '')::integer, 1), 1);
  v_page_size integer := least(greatest(coalesce(nullif(p_filters ->> 'pageSize', '')::integer, 25), 1), 100);
  v_search text := nullif(pg_catalog.btrim(p_filters ->> 'search'), '');
  v_type_id uuid := nullif(p_filters ->> 'inspectionTypeId', '')::uuid;
  v_status text := nullif(p_filters ->> 'status', '');
  v_overall_result text := nullif(p_filters ->> 'overallResult', '');
  v_ast_sql text := private.compile_filter_ast(
    p_filters -> 'filter',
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
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  execute format(
    $q$
    with visibility_context as materialized (
      select * from private.current_material_visibility_context()
    ), filtered as (
      select
        inspection.id,
        inspection.code,
        inspection.material_id,
        inspection.inspection_type_id,
        inspection.inspection_type_name_snapshot,
        inspection.inspected_at,
        inspection.inspector_name,
        inspection.status,
        inspection.overall_result,
        material.code as material_code,
        coalesce(
          nullif(pg_catalog.btrim(material.name_override), ''),
          nullif(material.model_snapshot ->> 'name', ''),
          material.code
        ) as material_name
      from public.material_safety_inspections inspection
      join public.materials material on material.id = inspection.material_id
      cross join visibility_context visibility
      where (
        visibility.can_view_all
        or coalesce(material.owner_party_id, nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids)
        or (material.status = 'loaned' and coalesce(material.borrower_party_id,
          nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids))
      )
        and ($1 is null or inspection.inspection_type_id = $1)
        and case coalesce($2->>'relationship', '')
          when 'relatedToMe' then inspection.created_by = (select auth.uid())
          when 'needsAction' then inspection.created_by = (select auth.uid()) and inspection.status = 'in_progress'
          else true
        end
        and ($3 is null or inspection.status = $3)
        and (
          $4 is null
          or ($4 = 'none' and inspection.overall_result is null)
          or inspection.overall_result = $4
        )
        and (
          $5 is null
          or inspection.code ilike '%%' || $5 || '%%'
          or material.code ilike '%%' || $5 || '%%'
          or material.name_override ilike '%%' || $5 || '%%'
          or material.model_snapshot ->> 'name' ilike '%%' || $5 || '%%'
          or inspection.inspector_name ilike '%%' || $5 || '%%'
          or inspection.inspection_type_name_snapshot ilike '%%' || $5 || '%%'
        )
        and (%s)
    ), page_items as (
      select *
      from filtered
      order by inspected_at desc, id desc
      offset ($6 - 1) * $7
      limit $7
    )
    select pg_catalog.jsonb_build_object(
      'items', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'id', id,
          'code', code,
          'materialId', material_id,
          'inspectionTypeId', inspection_type_id,
          'inspectionTypeName', inspection_type_name_snapshot,
          'materialCode', material_code,
          'materialName', material_name,
          'inspectedAt', inspected_at,
          'inspectorName', inspector_name,
          'status', status,
          'overallResult', overall_result
        ) order by inspected_at desc, id desc)
        from page_items
      ), '[]'::jsonb),
      'total', (select pg_catalog.count(*) from filtered),
      'page', $6,
      'pageSize', $7
    )
    $q$,
    v_ast_sql
  )
  into v_result
  using v_type_id, coalesce(p_filters, '{}'::jsonb), v_status, v_overall_result, v_search, v_page, v_page_size;

  return v_result;
end;
$$;
