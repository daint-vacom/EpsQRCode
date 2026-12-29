/**
 * Scaffolded by table-builder from `src/project/material-safety-inspections/table/safety-inspection-queue.table.fixture.ts`. Run `npm run gen:table` — do NOT hand-write this file.
 * You own this file now — fill the `cell: () => null` stubs and wire it up. To change columns or
 * badge config, edit the spec and re-gen to a scratch path, then reconcile your edits. Do not
 * hand-edit this banner or the generated badge config — that's how review detects a bypassed builder.
 */
import { useMemo } from 'react';
import { ROUTES } from '@/constants/routes';
import { MaterialQrCode } from '@/project/materials/components/material-qr-code';
import type { ColumnDef } from '@tanstack/react-table';
import { useIntl } from 'react-intl';
import {
  createColumnHelpers,
  getDataGridActionsColumnSize,
} from '@/components/ui/data-grid-columns';
import { MaterialIdentity } from '@/components/material-identity';
import {
  SafetyInspectionDueDate,
  SafetyInspectionRowAction,
  SafetyInspectionStatusBadge,
} from '../components/safety-inspection-schedule-cells';
import type { MaterialSafetyInspectionQueueRow } from '../model/safety-inspection';
import {
  buildSafetyInspectionQueueStatusFilterOptions,
  type SafetyInspectionQueueTableColumnFiltersParams,
} from './safety-inspection-queue-column-filters';
import {
  SafetyInspectionQueueIdentityColumnFilter,
  SafetyInspectionQueueInspectionTypeColumnFilter,
  SafetyInspectionQueueLastInspectionColumnFilter,
  SafetyInspectionQueueNextDueColumnFilter,
  SafetyInspectionQueueStatusColumnFilter,
} from './safety-inspection-queue-column-filters.generated';

export interface UseMaterialSafetyInspectionQueueColumnsParams {
  canManage: boolean;
  columnFilters?: SafetyInspectionQueueTableColumnFiltersParams;
}

export function useMaterialSafetyInspectionQueueColumns(
  params: UseMaterialSafetyInspectionQueueColumnsParams,
): ColumnDef<MaterialSafetyInspectionQueueRow>[] {
  const intl = useIntl();
  const { canManage, columnFilters } = params;
  const hasColumnFilters = Boolean(columnFilters);
  const statusFilterOptions = useMemo(
    () =>
      hasColumnFilters
        ? buildSafetyInspectionQueueStatusFilterOptions(intl)
        : [],
    [hasColumnFilters, intl],
  );

  return useMemo(() => {
    const col = createColumnHelpers<MaterialSafetyInspectionQueueRow>();

    return [
      col.custom({
        id: 'status',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.queue.status',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionQueueStatusColumnFilter
            value={columnFilters.statuses}
            options={statusFilterOptions}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onStatusesChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.statuses.length),
        size: 124,
        enableSorting: false,
        cell: (row) => <SafetyInspectionStatusBadge status={row.status} />,
      }),
      col.custom({
        id: 'qrCode',
        header: intl.formatMessage({ id: 'project.materials.fields.qrCode' }),
        size: 72,
        enableSorting: false,
        cell: (row) => (
          <MaterialQrCode
            materialId={row.id}
            materialCode={row.code}
            size={40}
            className="mx-auto block"
          />
        ),
      }),
      col.custom({
        id: 'identity',
        header: intl.formatMessage({ id: 'project.materials.fields.identity' }),
        headerFilter: columnFilters ? (
          <SafetyInspectionQueueIdentityColumnFilter
            value={columnFilters.identity}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onIdentityChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.identity),
        headerClassName: 'min-w-[210px]',
        size: 260,
        enableSorting: false,
        cell: (row) => <MaterialIdentity name={row.name} code={row.code} />,
      }),
      col.text({
        id: 'inspectionType',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.type',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionQueueInspectionTypeColumnFilter
            value={columnFilters.inspectionTypeIds}
            options={columnFilters.inspectionTypeOptions}
            disabled={
              columnFilters.disabled || columnFilters.inspectionTypesLoading
            }
            onChange={columnFilters.onInspectionTypeIdsChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.inspectionTypeIds.length),
        get: (row) => row.typeName,
        size: 155,
        enableSorting: false,
      }),
      col.date({
        id: 'lastInspection',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.queue.lastInspection',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionQueueLastInspectionColumnFilter
            value={columnFilters.lastInspection}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onLastInspectionChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(
          columnFilters?.lastInspection.from ||
          columnFilters?.lastInspection.to,
        ),
        get: (row) => row.lastInspectedAt,
        mode: 'date',
        size: 128,
        enableSorting: false,
      }),
      col.custom({
        id: 'nextDue',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.queue.nextDue',
        }),
        headerFilter: columnFilters ? (
          <SafetyInspectionQueueNextDueColumnFilter
            value={columnFilters.nextDue}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onNextDueChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(
          columnFilters?.nextDue.from || columnFilters?.nextDue.to,
        ),
        size: 136,
        enableSorting: false,
        cell: (row) => (
          <SafetyInspectionDueDate
            dueDate={row.nextDueDate}
            daysRemaining={row.daysRemaining}
          />
        ),
      }),
      col.custom({
        id: 'startInspection',
        header: ' ',
        cellClassName: 'text-right',
        size: getDataGridActionsColumnSize(1),
        enableSorting: false,
        cell: (row) => (
          <SafetyInspectionRowAction
            materialId={row.id}
            typeId={row.typeId}
            activeInspectionId={row.activeInspectionId}
            hasChecklist={row.hasChecklist}
            canManage={canManage}
            returnTo={ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION}
          />
        ),
      }),
    ];
  }, [canManage, columnFilters, intl, statusFilterOptions]);
}
