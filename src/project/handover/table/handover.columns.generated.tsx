/**
 * Scaffolded by table-builder from `src/project/handover/table/handover.table.fixture.ts`. Run `npm run gen:table` — do NOT hand-write this file.
 * You own this file now — fill the `cell: () => null` stubs and wire it up. To change columns or
 * badge config, edit the spec and re-gen to a scratch path, then reconcile your edits. Do not
 * hand-edit this banner or the generated badge config — that's how review detects a bypassed builder.
 */
import { useMemo } from 'react';
import type { ColumnDef, ColumnPinningState } from '@tanstack/react-table';
import { CircleCheck, CircleEllipsis, CircleX, Eye } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';
import {
  createColumnHelpers,
  DataGridActionButton,
  getDataGridActionsColumnSize,
} from '@/components/ui/data-grid-columns';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { HandoverDocument } from '../model/handover';
import { isExternalAllocation } from '../model/handover';
import {
  buildHandoverStatusFilterOptions,
  buildHandoverTypeFilterOptions,
  type HandoverTableColumnFiltersParams,
} from './handover-column-filters';
import {
  HandoverCodeColumnFilter,
  HandoverCreatedAtColumnFilter,
  HandoverRecipientPartyColumnFilter,
  HandoverSenderPartyColumnFilter,
  HandoverStatusColumnFilter,
  HandoverTypeColumnFilter,
} from './handover-column-filters.generated';

export const HANDOVER_DOCUMENT_COLUMN_PINNING: ColumnPinningState = {
  right: ['actions'],
};

type SignatureStatus = 'signed' | 'pending' | 'rejected';

function SignatureStatusIcon({
  status,
  label,
}: {
  status: SignatureStatus;
  label: string;
}) {
  const iconClassName =
    status === 'signed'
      ? 'text-[var(--color-success-accent,var(--color-green-600))]'
      : status === 'rejected'
        ? 'text-destructive'
        : 'text-muted-foreground';
  const Icon =
    status === 'signed'
      ? CircleCheck
      : status === 'rejected'
        ? CircleX
        : CircleEllipsis;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          aria-label={label}
          className="mt-0.5 inline-flex shrink-0 cursor-help"
          role="img"
          tabIndex={0}
        >
          <Icon aria-hidden="true" className={`size-5 ${iconClassName}`} />
        </span>
      </TooltipTrigger>
      <TooltipContent
        variant={
          status === 'signed'
            ? 'success'
            : status === 'rejected'
              ? 'destructive'
              : 'warning'
        }
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

export function useHandoverDocumentColumns(params: {
  onView: (row: HandoverDocument) => void;
  showViewLabel?: boolean;
  columnFilters?: HandoverTableColumnFiltersParams;
}): ColumnDef<HandoverDocument>[] {
  const intl = useIntl();
  const { onView, showViewLabel, columnFilters } = params;
  const hasColumnFilters = Boolean(columnFilters);
  const typeFilterOptions = useMemo(
    () => (hasColumnFilters ? buildHandoverTypeFilterOptions(intl) : []),
    [hasColumnFilters, intl],
  );
  const statusFilterOptions = useMemo(
    () => (hasColumnFilters ? buildHandoverStatusFilterOptions(intl) : []),
    [hasColumnFilters, intl],
  );

  return useMemo(() => {
    const col = createColumnHelpers<HandoverDocument>();

    return [
      col.date({
        id: 'createdAt',
        header: intl.formatMessage({
          id: 'project.handover.columns.createdAt',
        }),
        headerFilter: columnFilters ? (
          <HandoverCreatedAtColumnFilter
            value={columnFilters.createdAt}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onCreatedAtChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(
          columnFilters?.createdAt.from || columnFilters?.createdAt.to,
        ),
        get: (row) => row.createdAt,
        mode: 'date',
        size: 120,
        enableSorting: false,
      }),
      col.text({
        id: 'code',
        header: intl.formatMessage({ id: 'project.handover.columns.code' }),
        headerFilter: columnFilters ? (
          <HandoverCodeColumnFilter
            value={columnFilters.code}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onCodeChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.code),
        get: (row) => row.code,
        size: 132,
        enableSorting: false,
      }),
      col.custom({
        id: 'type',
        header: intl.formatMessage({ id: 'project.handover.fields.type' }),
        headerFilter: columnFilters ? (
          <HandoverTypeColumnFilter
            value={columnFilters.types}
            options={typeFilterOptions}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onTypesChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.types.length),
        size: 124,
        enableSorting: false,
        cell: (row) =>
          intl.formatMessage({ id: `project.handover.type.${row.type}` }),
      }),
      col.custom({
        id: 'senderParty',
        header: intl.formatMessage({ id: 'project.handover.fields.sender' }),
        headerFilter: columnFilters ? (
          <HandoverSenderPartyColumnFilter
            value={columnFilters.senderPartyIds}
            options={columnFilters.partyOptions}
            disabled={columnFilters.disabled || columnFilters.partiesLoading}
            onChange={columnFilters.onSenderPartyIdsChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.senderPartyIds.length),
        size: 175,
        enableSorting: false,
        cell: (row) => {
          const senderStatus: SignatureStatus =
            row.status === 'rejected' && row.mode === 'warehouse_request'
              ? 'rejected'
              : (row.status === 'pending' &&
                    (row.mode !== 'warehouse_request' ||
                      row.warehouseApproved)) ||
                  row.status === 'completed' ||
                  row.status === 'rejected'
                ? 'signed'
                : 'pending';
          const label = intl.formatMessage({
            id:
              senderStatus === 'signed'
                ? 'project.handover.table.signed'
                : 'project.handover.table.pending',
          });

          return (
            <div className="flex min-w-0 items-start gap-2">
              <SignatureStatusIcon status={senderStatus} label={label} />
              <span className="whitespace-normal break-words">
                {row.senderParty.name}
              </span>
            </div>
          );
        },
      }),
      col.custom({
        id: 'recipientParty',
        header: intl.formatMessage({
          id: 'project.handover.fields.recipient',
        }),
        headerFilter: columnFilters ? (
          <HandoverRecipientPartyColumnFilter
            value={columnFilters.recipientPartyIds}
            options={columnFilters.partyOptions}
            disabled={columnFilters.disabled || columnFilters.partiesLoading}
            onChange={columnFilters.onRecipientPartyIdsChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.recipientPartyIds.length),
        size: 175,
        enableSorting: false,
        cell: (row) => {
          const recipientStatus: SignatureStatus =
            row.status === 'rejected' && row.mode !== 'warehouse_request'
              ? 'rejected'
              : (row.status === 'completed' &&
                    (row.mode !== 'standard' || row.recipientHasQrAccount) &&
                    !isExternalAllocation(row)) ||
                  (row.mode === 'warehouse_request' &&
                    (row.status === 'pending' ||
                      row.status === 'rejected' ||
                      row.warehouseApproved))
                ? 'signed'
                : 'pending';
          const label = intl.formatMessage({
            id: `project.handover.table.${recipientStatus}`,
          });

          return (
            <div className="flex min-w-0 items-start gap-2">
              <SignatureStatusIcon status={recipientStatus} label={label} />
              <span className="whitespace-normal break-words">
                {row.recipientParty.name}
              </span>
            </div>
          );
        },
      }),
      col.custom({
        id: 'items',
        header: intl.formatMessage({ id: 'project.handover.columns.items' }),
        size: 84,
        enableSorting: false,
        cell: (row) =>
          intl.formatMessage(
            { id: 'project.handover.table.materialCount' },
            { count: row.items.length },
          ),
      }),
      col.custom({
        id: 'status',
        header: intl.formatMessage({ id: 'project.handover.fields.status' }),
        headerFilter: columnFilters ? (
          <HandoverStatusColumnFilter
            value={columnFilters.statuses}
            options={statusFilterOptions}
            disabled={columnFilters.disabled}
            onChange={columnFilters.onStatusesChange}
          />
        ) : undefined,
        headerFilterActive: Boolean(columnFilters?.statuses.length),
        size: 116,
        enableSorting: false,
        cell: (row) => {
          const variant =
            row.status === 'completed'
              ? 'success'
              : row.status === 'pending'
                ? 'warning'
                : row.status === 'rejected' || row.status === 'cancelled'
                  ? 'secondary'
                  : 'outline';
          return (
            <Badge variant={variant}>
              {intl.formatMessage({
                id: `project.handover.status.${row.status}`,
              })}
            </Badge>
          );
        },
      }),
      col.actions({
        id: 'actions',
        header: '',
        headerClassName: showViewLabel
          ? 'w-[112px] max-w-[112px] px-2'
          : undefined,
        cellClassName: showViewLabel
          ? 'w-[112px] max-w-[112px] px-2 text-right'
          : 'text-right',
        size: showViewLabel ? 112 : getDataGridActionsColumnSize(1),
        enableSorting: false,
        cell: (row) => (
          <div className="flex items-center justify-end gap-2">
            <DataGridActionButton
              action="view"
              mode={showViewLabel ? 'link' : 'icon'}
              size="sm"
              aria-label={intl.formatMessage({
                id: 'project.handover.actions.view',
              })}
              tooltip={
                showViewLabel
                  ? undefined
                  : intl.formatMessage({
                      id: 'project.handover.actions.view',
                    })
              }
              onClick={() => onView(row)}
            >
              <Eye className="size-3.5" />
              {showViewLabel
                ? intl.formatMessage({ id: 'project.handover.actions.view' })
                : null}
            </DataGridActionButton>
          </div>
        ),
      }),
    ];
  }, [
    columnFilters,
    intl,
    onView,
    showViewLabel,
    statusFilterOptions,
    typeFilterOptions,
  ]);
}
