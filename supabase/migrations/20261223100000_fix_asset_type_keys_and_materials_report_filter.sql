-- Fix assetType translation keys in get_report_catalog and reuse the Notion
-- filter compiler inside private.filtered_materials(p_filters).

-- Move permission check inside BEGIN after auth.uid() null guard.

create or replace function public.get_report_catalog(p_dataset text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_can_view_materials boolean;
  v_datasets jsonb := '[]'::jsonb;
  v_materials_dataset jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_can_view_materials := coalesce((select public.has_permission('materials:material:view')), false);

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
            jsonb_build_object('value', 'fixed_asset', 'labelKey', 'project.materials.assetType.fixedAsset'),
            jsonb_build_object('value', 'tool_equipment', 'labelKey', 'project.materials.assetType.toolEquipment'),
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



create or replace function private.pivot_materials_matching_ids(p_filter jsonb)
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_where_sql text;
  v_ids uuid[];
begin
  if p_filter is null or jsonb_typeof(p_filter) <> 'object' then
    return null;
  end if;
  if jsonb_typeof(p_filter -> 'rules') <> 'array' or jsonb_array_length(p_filter -> 'rules') = 0 then
    return null;
  end if;

  v_where_sql := private.pivot_materials_compile_filter(p_filter, 0, array[0]);
  if v_where_sql = 'true' then
    return null;
  end if;

  execute format('select coalesce(array_agg(b.id), ''{}''::uuid[]) from private.analytics_materials_base b where %s', v_where_sql)
    into v_ids;
  return coalesce(v_ids, '{}'::uuid[]);
end;
$$;

revoke all on function private.pivot_materials_matching_ids(jsonb) from public, anon, authenticated;

create or replace function private.filtered_materials(p_filters jsonb)
returns setof public.materials
language sql
stable
as $$
  with visibility_context as materialized (
    select * from private.current_material_visibility_context()
  ), excluded_ids as materialized (
    select entry.id::uuid
    from jsonb_array_elements_text(coalesce(nullif(p_filters->'excludedMaterialIds', 'null'::jsonb), '[]'::jsonb)) as entry(id)
  ), filters as (
    select
      nullif(p_filters->>'ownerPartyId', '')::uuid as owner_id,
      nullif(p_filters->>'ownerCatalogId', '') as owner_catalog,
      nullif(p_filters->>'ownerScopePartyId', '')::uuid as owner_scope,
      nullif(p_filters->>'borrowerScopePartyId', '')::uuid as borrower_scope,
      nullif(btrim(p_filters->>'ownerName'), '') as owner_name,
      nullif(btrim(p_filters->>'borrowerName'), '') as borrower_name,
      nullif(p_filters->>'scanState', '') as scan_state,
      nullif(p_filters->>'assetType', '') as asset_type,
      p_filters->'modelIds' as model_ids,
      p_filters->'statuses' as statuses,
      p_filters->'scanStates' as scan_states,
      p_filters->'assetTypes' as asset_types,
      nullif(p_filters->>'groupKey', '') as group_key,
      coalesce((p_filters->'groupBy'->>'owner')::boolean, true) as by_owner,
      coalesce((p_filters->'groupBy'->>'condition')::boolean, false) as by_condition
  ), receipt_scope as materialized (
    select exists (
      select 1
      from public.material_receipts receipt
      where receipt.id = nullif(p_filters->>'receiptId', '')::uuid
        and exists (
          select 1
          from public.material_custodians party
          where party.is_active and party.type <> 'warehouse'
            and private.can_request_material_receipt(receipt.id, party.id)
        )
    ) as can_request
  )
  select material.*
  from public.materials material
  cross join visibility_context visibility
  cross join filters f
  cross join receipt_scope request_scope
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
      or (
        request_scope.can_request
        and material.is_active
        and material.status = 'available'
        and material.borrower_party_id is null
        and material.active_loan_handover_id is null
        and material.reserved_handover_id is null
        and exists (
          select 1
          from public.material_receipt_items item
          join public.material_receipts receipt on receipt.id = item.receipt_id
          where item.receipt_id = nullif(p_filters->>'receiptId', '')::uuid
            and item.material_id = material.id
            and item.status = 'active'
            and receipt.status = 'handover'
            and receipt.warehouse_id = material.owner_party_id
        )
      )
    )
    and (nullif(p_filters->>'id', '') is null or material.id = (p_filters->>'id')::uuid)
    and not exists (select 1 from excluded_ids excluded where excluded.id = material.id)
    and (not coalesce((p_filters->>'excludeReserved')::boolean, false)
      or material.reserved_handover_id is null
      or material.reserved_handover_id = nullif(p_filters->>'allowReservedByHandoverId', '')::uuid)
    and (nullif(p_filters->>'modelId', '') is null or material.model_id = (p_filters->>'modelId')::uuid)
    and (
      f.model_ids is null
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(f.model_ids) = 'array' then f.model_ids
            else '[]'::jsonb
          end
        ) as selected_model(model_id)
        where material.model_id = selected_model.model_id::uuid
      )
    )
    and (nullif(p_filters->>'groupId', '') is null or material.model_snapshot->>'groupId' = p_filters->>'groupId')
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
    and (f.owner_id is null or material.owner_party_id = f.owner_id
      or material.owner_snapshot->>'departmentId' = f.owner_id::text
      or material.owner_snapshot->>'teamId' = f.owner_id::text
      or material.owner_snapshot->>'employeeId' = f.owner_id::text)
    and (f.owner_scope is null or (material.owner_party_id is null
      and material.owner_snapshot->>'kind' = 'other'
      and nullif(material.owner_snapshot->>'scopePartyId', '')::uuid = f.owner_scope
      and (f.owner_name is null or lower(btrim(material.owner_snapshot->>'name')) = lower(f.owner_name))))
    and (f.owner_catalog is null
      or material.owner_snapshot->>'sourceId' = f.owner_catalog
      or material.owner_snapshot->>'departmentSourceId' = f.owner_catalog
      or material.owner_snapshot->>'teamSourceId' = f.owner_catalog
      or material.owner_snapshot->>'employeeSourceId' = f.owner_catalog
      or material.owner_snapshot->>'externalOrganizationId' = f.owner_catalog
      or material.owner_snapshot->>'warehouseId' = f.owner_catalog)
    and (nullif(p_filters->>'borrowerPartyId', '') is null
      or material.borrower_party_id = (p_filters->>'borrowerPartyId')::uuid)
    and (f.borrower_scope is null or (material.borrower_party_id is null
      and material.borrower_snapshot->>'type' = 'other'
      and nullif(material.borrower_snapshot->>'scopePartyId', '')::uuid = f.borrower_scope
      and (f.borrower_name is null or lower(btrim(material.borrower_snapshot->>'name')) = lower(f.borrower_name))))
    and (nullif(p_filters->>'status', '') is null or material.status = p_filters->>'status')
    and (
      f.statuses is null
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(f.statuses) = 'array' then f.statuses
            else '[]'::jsonb
          end
        ) as selected_status(status)
        where material.status::text = selected_status.status
      )
    )
    and (nullif(p_filters->>'condition', '') is null or material.condition = p_filters->>'condition')
    and (
      f.asset_type is null
      or (f.asset_type = 'unassigned' and material.asset_type is null)
      or material.asset_type = f.asset_type
    )
    and (
      f.asset_types is null
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(f.asset_types) = 'array' then f.asset_types
            else '[]'::jsonb
          end
        ) as selected_asset(asset_type)
        where (selected_asset.asset_type = 'unassigned' and material.asset_type is null)
          or material.asset_type = selected_asset.asset_type
      )
    )
    and (nullif(p_filters->>'search', '') is null or concat_ws(' ', material.code, material.serial_number,
      material.name_override, material.model_snapshot->>'name') ilike '%' || btrim(p_filters->>'search') || '%')
    and (nullif(p_filters->>'updatedFrom', '') is null or material.updated_at >= (p_filters->>'updatedFrom')::timestamptz)
    and (nullif(p_filters->>'updatedTo', '') is null or material.updated_at < (p_filters->>'updatedTo')::timestamptz + interval '1 day')
    and (nullif(p_filters->>'isActive', '') is null or material.is_active = (p_filters->>'isActive')::boolean)
    and (nullif(p_filters->>'ownerKind', '') is null or material.owner_snapshot->>'kind' = p_filters->>'ownerKind')
    and (
      f.scan_states is null
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(f.scan_states) = 'array' then f.scan_states
            else '[]'::jsonb
          end
        ) as selected_scan(scan_state)
        where (selected_scan.scan_state = 'scanned' and exists (
          select 1 from public.material_qr_scan_counts scan
          where scan.material_id = material.id and scan.scan_count > 0
        ))
        or (selected_scan.scan_state = 'not_scanned' and not exists (
          select 1 from public.material_qr_scan_counts scan
          where scan.material_id = material.id and scan.scan_count > 0
        ))
      )
    )
    and (
      f.scan_state is null
      or (f.scan_state = 'scanned' and exists (
        select 1 from public.material_qr_scan_counts scan
        where scan.material_id = material.id and scan.scan_count > 0
      ))
      or (f.scan_state = 'not_scanned' and not exists (
        select 1 from public.material_qr_scan_counts scan
        where scan.material_id = material.id and scan.scan_count > 0
      ))
    )
    and (nullif(p_filters->>'receiptId', '') is null or exists (
      select 1
      from public.material_receipt_items item
      join public.material_receipts receipt on receipt.id = item.receipt_id
      where item.receipt_id = (p_filters->>'receiptId')::uuid
        and item.material_id = material.id
        and item.status = 'active'
        and receipt.status = 'handover'
        and receipt.warehouse_id = material.owner_party_id
        and (public.can_view_receipt(receipt.id) or request_scope.can_request)
    ))
    and (p_filters->>'ownerKind' = 'warehouse' or material.owner_snapshot->>'kind' is distinct from 'warehouse')
    and (
      p_filters -> 'reportFilter' is null
      or jsonb_typeof(p_filters -> 'reportFilter') <> 'object'
      or jsonb_typeof(p_filters -> 'reportFilter' -> 'rules') <> 'array'
      or jsonb_array_length(p_filters -> 'reportFilter' -> 'rules') = 0
      or material.id = any(private.pivot_materials_matching_ids(p_filters -> 'reportFilter'))
    )
    and (f.group_key is null or private.material_group_key(
      material.model_id, material.owner_party_id, material.owner_snapshot,
      material.condition, f.by_owner, f.by_condition
    ) = f.group_key);
$$;

revoke all on function private.filtered_materials(jsonb) from public, anon, authenticated;
