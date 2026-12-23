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

