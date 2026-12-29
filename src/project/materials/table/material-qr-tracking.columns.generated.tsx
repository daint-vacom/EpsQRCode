/**
 * Scaffolded by table-builder from `src/project/materials/table/material-qr-tracking.table.fixture.ts`. Run `npm run gen:table` — do NOT hand-write this file.
 * You own this file now — fill the `cell: () => null` stubs and wire it up. To change columns or
 * badge config, edit the spec and re-gen to a scratch path, then reconcile your edits. Do not
 * hand-edit this banner or the generated badge config — that's how review detects a bypassed builder.
 */
import { useMemo } from 'react';
import type { ColumnDef, ColumnPinningState } from '@tanstack/react-table';
import { ExternalLink, Eye, Link2, QrCode } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNumberFormat } from '@/providers/number-format-provider';
import {
  createColumnHelpers,
  DataGridActionButton,
  getDataGridActionsColumnSize,
} from '@/components/ui/data-grid-columns';
import { MaterialIdentity } from '@/components/material-identity';
import { MaterialAvailabilityCell } from '../components/material-availability-cell';
import { MaterialQrCodeButton } from '../components/material-qr-code-button';
import type { Material } from '../model/material';
import type { MaterialQrTrackingRow } from '../model/material-qr-tracking';
import {
  buildMaterialAvailabilityFilterOptions,
  buildMaterialQrCodeFilterOptions,
} from './material-column-filters';
import type { MaterialQrTrackingTableColumnFiltersParams } from './material-qr-tracking-column-filters';
import {
  MaterialQrTrackingAvailabilityColumnFilter,
  MaterialQrTrackingIdentityColumnFilter,
  MaterialQrTrackingLastPrintedAtColumnFilter,
  MaterialQrTrackingQrCodeColumnFilter,
  MaterialQrTrackingScanCountColumnFilter,
} from './material-qr-tracking-column-filters.generated';

export const MATERIAL_QR_TRACKING_ROW_COLUMN_PINNING: ColumnPinningState = {
  left: ['select'],
  right: ['actions'],
};

export interface UseMaterialQrTrackingColumnsParams {
  canManage: boolean;
  pendingAvailabilityIds: ReadonlySet<string>;
  columnFilters?: MaterialQrTrackingTableColumnFiltersParams;
  onAvailabilityChange: (material: Material, isActive: boolean) => void;
  onOpenQr: (material: Material) => void;
  onViewQr: (row: MaterialQrTrackingRow) => void;
  onOpen: (row: MaterialQrTrackingRow) => void;
  onCopyLink: (row: MaterialQrTrackingRow) => void;
}

export function useMaterialQrTrackingColumns(
  params: UseMaterialQrTrackingColumnsParams,
): ColumnDef<MaterialQrTrackingRow>[] {
  const {
    canManage,
    pendingAvailabilityIds,
    columnFilters,
    onAvailabilityChange,
    onOpenQr,
    onViewQr,
    onOpen,
    onCopyLink,
  } = params;
  const { formatNumber, formatCurrency, formatPercent } = useNumberFormat();

  const intl = useIntl();
  const hasColumnFilters = Boolean(columnFilters);
  const availabilityFilterOptions = useMemo(
    () =>
      hasColumnFilters ? buildMaterialAvailabilityFilterOptions(intl) : [],
    [hasColumnFilters, intl],
  );
  const qrCodeFilterOptions = useMemo(
    () => (hasColumnFilters ? buildMaterialQrCodeFilterOptions(intl) : []),
    [hasColumnFilters, intl],
  );

  return useMemo(() => {
    const col = createColumnHelpers<MaterialQrTrackingRow>({
      formatNumber,
      formatCurrency,
      formatPercent,
    });

    return [
      col.select(),
      col.custom({
        id: 'availability',
        header: intl.formatMessage({
          id: 'materialModels.fields.availability',
        }),
        headerFilter: columnFilters ? (
          <MaterialQrTrackingAvailabilityColumnFilter
            value={columnFilters.availability}
            options={availabilityFilterOptions}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onAvailabilityChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.availability),
        size: 88,
        enableSorting: false,
        cell: (row) => (
          <MaterialAvailabilityCell
            material={row}
            canManage={canManage}
            isPending={pendingAvailabilityIds.has(row.id)}
            onChange={onAvailabilityChange}
          />
        ),
      }),
      col.custom({
        id: 'qrCode',
        header: intl.formatMessage({ id: 'project.materials.fields.qrCode' }),
        headerFilter: columnFilters ? (
          <MaterialQrTrackingQrCodeColumnFilter
            value={columnFilters.qrCode}
            options={qrCodeFilterOptions}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onQrCodeChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.qrCode),
        size: 82,
        enableSorting: false,
        cell: (row) => (
          <MaterialQrCodeButton material={row} onOpen={onOpenQr} />
        ),
      }),
      col.custom({
        id: 'identity',
        header: intl.formatMessage({ id: 'project.materials.fields.identity' }),
        headerFilter: columnFilters ? (
          <MaterialQrTrackingIdentityColumnFilter
            value={columnFilters.identity}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onIdentityChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.identity),
        headerClassName: 'min-w-[210px]',
        size: 280,
        enableSorting: false,
        cell: (row) => (
          <MaterialIdentity
            name={row.nameOverride?.trim() || row.modelSnapshot.name}
            code={row.code}
            imageUrl={
              row.images.find((image) => image.isCover)?.url ??
              (row.useModelImages ? row.modelImageUrl : undefined)
            }
          />
        ),
      }),
      col.custom({
        id: 'scanCount',
        header: intl.formatMessage({
          id: 'project.materialQrTracking.columns.scanCount',
        }),
        headerFilter: columnFilters ? (
          <MaterialQrTrackingScanCountColumnFilter
            value={columnFilters.scanCount}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onScanCountChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(
          columnFilters &&
          (columnFilters.scanCount.min !== undefined ||
            columnFilters.scanCount.max !== undefined),
        ),
        size: 108,
        enableSorting: false,
        cellClassName: 'text-right tabular-nums',
        cell: (row) => (
          <span className="flex items-center justify-end gap-2">
            <Eye className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>{formatNumber(row.scanCount)}</span>
          </span>
        ),
      }),
      col.date({
        id: 'lastPrintedAt',
        header: intl.formatMessage({
          id: 'project.materialQrTracking.columns.lastPrintedAt',
        }),
        headerFilter: columnFilters ? (
          <MaterialQrTrackingLastPrintedAtColumnFilter
            value={columnFilters.lastPrintedAt}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onLastPrintedAtChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(
          columnFilters?.lastPrintedAt.from || columnFilters?.lastPrintedAt.to,
        ),
        get: (row) => row.lastPrintedAt,
        mode: 'date',
        size: 124,
        enableSorting: false,
      }),
      col.actions({
        header: '',
        cellClassName: 'text-right',
        size: getDataGridActionsColumnSize(3),
        enableSorting: false,
        cell: (row) => (
          <div className="flex justify-end gap-1">
            <DataGridActionButton
              action="view"
              tooltip={intl.formatMessage({
                id: 'project.materialQrTracking.actions.viewQr',
              })}
              aria-label={intl.formatMessage({
                id: 'project.materialQrTracking.actions.viewQr',
              })}
              type="button"
              mode="icon"
              size="sm"
              onClick={() => onViewQr(row)}
            >
              <QrCode className="size-4" />
            </DataGridActionButton>
            <DataGridActionButton
              action="primary"
              tooltip={intl.formatMessage({
                id: 'project.materialQrTracking.actions.open',
              })}
              aria-label={intl.formatMessage({
                id: 'project.materialQrTracking.actions.open',
              })}
              type="button"
              mode="icon"
              size="sm"
              onClick={() => onOpen(row)}
            >
              <ExternalLink className="size-4" />
            </DataGridActionButton>
            <DataGridActionButton
              action="copy"
              tooltip={intl.formatMessage({
                id: 'project.materialQrTracking.actions.copyLink',
              })}
              aria-label={intl.formatMessage({
                id: 'project.materialQrTracking.actions.copyLink',
              })}
              type="button"
              mode="icon"
              size="sm"
              onClick={() => onCopyLink(row)}
            >
              <Link2 className="size-4" />
            </DataGridActionButton>
          </div>
        ),
      }),
    ];
  }, [
    availabilityFilterOptions,
    columnFilters,
    formatNumber,
    formatCurrency,
    formatPercent,
    intl,
    canManage,
    pendingAvailabilityIds,
    onAvailabilityChange,
    onOpenQr,
    onViewQr,
    onOpen,
    onCopyLink,
    qrCodeFilterOptions,
  ]);
}
