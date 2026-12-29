/**
 * Scaffolded by table-builder from `src/project/material-safety-inspections/table/safety-inspection-list.table.fixture.ts`. Run `npm run gen:table` — do NOT hand-write this file.
 * You own this file now — fill the `cell: () => null` stubs and wire it up. To change columns or
 * badge config, edit the spec and re-gen to a scratch path, then reconcile your edits. Do not
 * hand-edit this banner or the generated badge config — that's how review detects a bypassed builder.
 */
import { useMemo } from 'react';
import type { ColumnDef, ColumnPinningState } from '@tanstack/react-table';
import { Eye } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';
import {
  createColumnHelpers,
  DataGridActionButton,
  getDataGridActionsColumnSize,
} from '@/components/ui/data-grid-columns';
import { MaterialIdentity } from '@/components/material-identity';
import type { SafetyInspectionListRow } from '../model/safety-inspection';
import {
  buildSafetyInspectionResultFilterOptions,
  type SafetyInspectionTableColumnFiltersParams,
} from './safety-inspection-column-filters';
import {
  SafetyInspectionCodeColumnFilter,
  SafetyInspectionInspectedAtColumnFilter,
  SafetyInspectionInspectionTypeColumnFilter,
  SafetyInspectionInspectorNameColumnFilter,
  SafetyInspectionMaterialColumnFilter,
  SafetyInspectionResultColumnFilter,
} from './safety-inspection-column-filters.generated';

export const SAFETY_INSPECTION_LIST_ROW_COLUMN_PINNING: ColumnPinningState = {
  right: ['actions'],
};

export interface UseSafetyInspectionListColumnsParams {
  onView: (row: SafetyInspectionListRow) => void;
  columnFilters?: SafetyInspectionTableColumnFiltersParams;
}

export function useSafetyInspectionListColumns(
  params: UseSafetyInspectionListColumnsParams,
): ColumnDef<SafetyInspectionListRow>[] {
  const intl = useIntl();
  const { onView, columnFilters } = params;
  const hasColumnFilters = Boolean(columnFilters);
  const resultFilterOptions = useMemo(
    () =>
      hasColumnFilters ? buildSafetyInspectionResultFilterOptions(intl) : [],
    [hasColumnFilters, intl],
  );

  return useMemo(() => {
    const col = createColumnHelpers<SafetyInspectionListRow>();

    return [
      col.text({
        id: 'code',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.list.code',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionCodeColumnFilter
            value={columnFilters.code}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onCodeChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.code),
        get: (row) => row.code,
        size: 140,
        enableSorting: false,
      }),
      col.date({
        id: 'inspectedAt',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.list.inspectedAt',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionInspectedAtColumnFilter
            value={columnFilters.inspectedAt}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onInspectedAtChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(
          columnFilters?.inspectedAt.from || columnFilters?.inspectedAt.to,
        ),
        get: (row) => row.inspectedAt,
        mode: 'datetime',
        size: 148,
        enableSorting: false,
      }),
      col.custom({
        id: 'material',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.list.material',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionMaterialColumnFilter
            value={columnFilters.material}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onMaterialChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.material),
        headerClassName: 'min-w-[210px]',
        size: 260,
        enableSorting: false,
        cell: (row) => (
          <MaterialIdentity name={row.materialName} code={row.materialCode} />
        ),
      }),
      col.text({
        id: 'inspectionType',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.type',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionInspectionTypeColumnFilter
            value={columnFilters.inspectionTypeIds}
            options={columnFilters.inspectionTypeOptions}
            disabled={
              columnFilters.disabled || columnFilters.inspectionTypesLoading
            }
            onChange={columnFilters.onInspectionTypeIdsChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.inspectionTypeIds.length),
        get: (row) => row.inspectionTypeName,
        size: 155,
        enableSorting: false,
      }),
      col.text({
        id: 'inspectorName',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.list.inspector',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionInspectorNameColumnFilter
            value={columnFilters.inspectorName}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onInspectorNameChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.inspectorName),
        get: (row) => row.inspectorName,
        size: 155,
        enableSorting: false,
      }),
      col.custom({
        id: 'result',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.list.result',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionResultColumnFilter
            value={columnFilters.results}
            options={resultFilterOptions}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onResultsChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.results.length),
        size: 120,
        enableSorting: false,
        cell: (row) => (
          <Badge
            variant={
              row.status === 'in_progress'
                ? 'warning'
                : row.overallResult === 'passed'
                  ? 'success'
                  : 'destructive'
            }
          >
            {intl.formatMessage({
              id:
                row.status === 'in_progress'
                  ? 'project.materials.safetyInspection.status.inProgress'
                  : `project.materials.safetyInspection.results.${row.overallResult}`,
            })}
          </Badge>
        ),
      }),
      col.actions({
        header: '',
        size: getDataGridActionsColumnSize(1),
        enableSorting: false,
        cell: (row) => (
          <div className="flex justify-end gap-1">
            <DataGridActionButton
              action="view"
              tooltip="Xem"
              aria-label="Xem"
              type="button"
              mode="icon"
              size="sm"
              onClick={() => onView(row)}
            >
              <Eye className="size-4" />
            </DataGridActionButton>
          </div>
        ),
      }),
    ];
  }, [columnFilters, intl, onView, resultFilterOptions]);
}
