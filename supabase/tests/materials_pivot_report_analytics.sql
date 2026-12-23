-- Smoke & authorization test for materials pivot report analytics.
-- Run inside a transaction that rolls back so no test data persists.
begin;

do $$
declare
  v_admin_uid uuid;
  v_catalog jsonb;
  v_detail jsonb;
  v_group jsonb;
  v_pivot jsonb;
  v_bad_field_failed boolean := false;
  v_bad_op_failed boolean := false;
  v_unauth_failed boolean := false;
begin
  -- 1. Unauthenticated must be rejected
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{}', true);
  begin
    perform public.get_report_catalog();
  exception when insufficient_privilege then
    v_unauth_failed := true;
  end;
  if not v_unauth_failed then
    raise exception 'Expected unauthenticated get_report_catalog to raise 42501';
  end if;

  -- 2. Find an active user with system_admin role
  select ur.user_id into v_admin_uid
  from public.user_roles ur
  join public.roles r on r.id = ur.role_id
  where r.code = 'system_admin'
  limit 1;

  if v_admin_uid is null then
    raise notice 'No system_admin user found; skipping authenticated assertions';
    return;
  end if;

  perform set_config('request.jwt.claim.sub', v_admin_uid::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_uid, 'role', 'authenticated')::text, true);

  -- 3. Catalog returns materials dataset
  v_catalog := public.get_report_catalog();
  if jsonb_array_length(v_catalog -> 'datasets') < 1 then
    raise exception 'Expected at least 1 dataset in catalog for system_admin';
  end if;

  -- 4. Detail query
  v_detail := public.run_report_query(jsonb_build_object(
    'dataset', 'materials',
    'mode', 'detail',
    'columns', jsonb_build_array('code', 'displayName', 'assetType', 'condition', 'effectiveUnitPrice'),
    'filter', jsonb_build_object(
      'conjunction', 'and',
      'rules', jsonb_build_array(
        jsonb_build_object('field', 'isActive', 'op', 'eq', 'value', true)
      )
    ),
    'pagination', jsonb_build_object('page', 1, 'pageSize', 10)
  ));
  if v_detail ->> 'mode' <> 'detail' then
    raise exception 'Unexpected mode in detail response: %', v_detail ->> 'mode';
  end if;

  -- 5. Group query
  v_group := public.run_report_query(jsonb_build_object(
    'dataset', 'materials',
    'mode', 'group',
    'rowDimensions', jsonb_build_array(jsonb_build_object('field', 'condition')),
    'measures', jsonb_build_array('materialCount', 'totalValue'),
    'options', jsonb_build_object('includeTotals', true)
  ));
  if v_group ->> 'mode' <> 'group' then
    raise exception 'Unexpected mode in group response: %', v_group ->> 'mode';
  end if;

  -- 6. Pivot query
  v_pivot := public.run_report_query(jsonb_build_object(
    'dataset', 'materials',
    'mode', 'pivot',
    'rowDimensions', jsonb_build_array(jsonb_build_object('field', 'orgDepartmentId')),
    'columnDimension', jsonb_build_object('field', 'assetType'),
    'measures', jsonb_build_array('materialCount', 'totalValue'),
    'options', jsonb_build_object('includeTotals', true, 'includeNullBucket', true)
  ));
  if v_pivot ->> 'mode' <> 'pivot' then
    raise exception 'Unexpected mode in pivot response: %', v_pivot ->> 'mode';
  end if;

  -- 7. Whitelist rejects unknown field
  begin
    perform public.run_report_query(jsonb_build_object(
      'dataset', 'materials',
      'mode', 'group',
      'rowDimensions', jsonb_build_array(jsonb_build_object('field', 'id; drop table materials;--')),
      'measures', jsonb_build_array('materialCount')
    ));
  exception when invalid_parameter_value then
    v_bad_field_failed := true;
  end;
  if not v_bad_field_failed then
    raise exception 'Expected unknown field to be rejected with 22023';
  end if;

  -- 8. Whitelist rejects invalid operator
  begin
    perform public.run_report_query(jsonb_build_object(
      'dataset', 'materials',
      'mode', 'detail',
      'columns', jsonb_build_array('code'),
      'filter', jsonb_build_object(
        'conjunction', 'and',
        'rules', jsonb_build_array(
          jsonb_build_object('field', 'code', 'op', 'sqlInject', 'value', 'x')
        )
      )
    ));
  exception when invalid_parameter_value then
    v_bad_op_failed := true;
  end;
  if not v_bad_op_failed then
    raise exception 'Expected unknown operator to be rejected with 22023';
  end if;

  raise notice 'All materials pivot report analytics tests passed! detail_total=%, group_total=%, pivot_cols=%',
    v_detail -> 'pagination' ->> 'total',
    v_group -> 'totals' ->> 'materialCount',
    jsonb_array_length(v_pivot -> 'pivotColumns');
end;
$$;

rollback;
