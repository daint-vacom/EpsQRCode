/**
 * Scaffolded by table-builder from `src/project/reports/table/duplicate-linked-code.table.fixture.ts`. Run `npm run gen:table` — do NOT hand-write this file.
 * You own this file now — fill the `cell: () => null` stubs and wire it up. To change columns or
 * badge config, edit the spec and re-gen to a scratch path, then reconcile your edits. Do not
 * hand-edit this banner or the generated badge config — that's how review detects a bypassed builder.
 */
import { useMemo } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import type { ColumnDef, ColumnPinningState } from '@tanstack/react-table';
import { ExternalLink, Eye } from 'lucide-react';
import { useIntl } from 'react-intl';
import { toAbsoluteUrl } from '@/lib/helpers';
import { useNumberFormat } from '@/providers/number-format-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  createColumnHelpers,
  DataGridActionButton,
  getDataGridActionsColumnSize,
} from '@/components/ui/data-grid-columns';
import type {
  DuplicateLinkedCodeEntry,
  DuplicateLinkedCodeGroup,
} from '../model/duplicate-linked-codes-report';

export const DUPLICATE_LINKED_CODE_GROUP_COLUMN_PINNING: ColumnPinningState = {
  right: ['actions'],
};

const MAX_INLINE_ENTRIES = 3;

export function getDuplicateLinkedCodeEntityUrl(
  entry: Pick<DuplicateLinkedCodeEntry, 'entityType' | 'entityId'>,
): string {
  const path =
    entry.entityType === 'model'
      ? buildPath(ROUTES.PROJECT.MATERIAL_MODEL_EDIT, { id: entry.entityId })
      : buildPath(ROUTES.PROJECT.MATERIAL_DETAIL, { id: entry.entityId });
  return toAbsoluteUrl(path);
}

export interface UseDuplicateLinkedCodeGroupColumnsParams {
  onView: (row: DuplicateLinkedCodeGroup) => void;
}

export function useDuplicateLinkedCodeGroupColumns(
  params: UseDuplicateLinkedCodeGroupColumnsParams,
): ColumnDef<DuplicateLinkedCodeGroup>[] {
  const { formatNumber, formatCurrency, formatPercent } = useNumberFormat();
  const { onView } = params;
  const intl = useIntl();

  return useMemo(() => {
    const col = createColumnHelpers<DuplicateLinkedCodeGroup>({
      formatNumber,
      formatCurrency,
      formatPercent,
    });

    return [
      col.custom({
        id: 'displayValue',
        header: intl.formatMessage({
          id: 'reports.duplicateLinkedCodes.columns.value',
        }),
        size: 200,
        enableSorting: false,
        cell: (row) => (
          <div className="min-w-0 py-1">
            <span className="block truncate font-mono text-sm font-semibold text-foreground">
              {row.displayValue}
            </span>
            {row.displayValue.toLowerCase() !== row.normalizedValue ? (
              <span className="block truncate font-mono text-xs text-muted-foreground">
                {row.normalizedValue}
              </span>
            ) : null}
          </div>
        ),
      }),
      col.number({
        id: 'occurrenceCount',
        header: intl.formatMessage({
          id: 'reports.duplicateLinkedCodes.columns.occurrenceCount',
        }),
        get: (row) => row.occurrenceCount,
        size: 110,
        enableSorting: false,
      }),
      col.custom({
        id: 'conflictTypes',
        header: intl.formatMessage({
          id: 'reports.duplicateLinkedCodes.columns.conflictTypes',
        }),
        size: 220,
        enableSorting: false,
        cell: (row) => (
          <div className="flex flex-wrap gap-1.5 py-1">
            {row.hasWithinRecordDuplicate ? (
              <Badge variant="warning" appearance="light" size="sm">
                {intl.formatMessage({
                  id: 'reports.duplicateLinkedCodes.badges.withinRecord',
                })}
              </Badge>
            ) : null}
            {row.entityCount >= 2 ? (
              <Badge variant="info" appearance="light" size="sm">
                {intl.formatMessage(
                  { id: 'reports.duplicateLinkedCodes.badges.acrossRecords' },
                  { count: row.entityCount },
                )}
              </Badge>
            ) : null}
            {row.hasMixedEntityTypes ? (
              <Badge variant="destructive" appearance="light" size="sm">
                {intl.formatMessage({
                  id: 'reports.duplicateLinkedCodes.badges.mixedEntities',
                })}
              </Badge>
            ) : null}
          </div>
        ),
      }),
      col.custom({
        id: 'labels',
        header: intl.formatMessage({
          id: 'reports.duplicateLinkedCodes.columns.labels',
        }),
        size: 200,
        enableSorting: false,
        cell: (row) => (
          <div className="flex flex-wrap gap-1 py-1">
            {row.distinctLabels.length > 0
              ? row.distinctLabels.map((label) => (
                  <Badge
                    key={label}
                    variant="secondary"
                    appearance="light"
                    size="sm"
                  >
                    {label}
                  </Badge>
                ))
              : '—'}
          </div>
        ),
      }),
      col.custom({
        id: 'affectedRecords',
        header: intl.formatMessage({
          id: 'reports.duplicateLinkedCodes.columns.affectedRecords',
        }),
        size: 420,
        enableSorting: false,
        cell: (row) => {
          const visibleEntries = row.entries.slice(0, MAX_INLINE_ENTRIES);
          const remainingCount = row.entries.length - visibleEntries.length;

          return (
            <div className="space-y-1.5 py-1">
              {visibleEntries.map((entry) => (
                <div
                  key={`${entry.entityType}:${entry.entityId}:${entry.entryIndex}`}
                  className="flex min-w-0 items-center gap-1.5 text-xs"
                >
                  <Badge
                    variant={
                      entry.entityType === 'model' ? 'primary' : 'secondary'
                    }
                    appearance="light"
                    size="sm"
                    className="shrink-0"
                  >
                    {intl.formatMessage({
                      id:
                        entry.entityType === 'model'
                          ? 'reports.duplicateLinkedCodes.badges.model'
                          : 'reports.duplicateLinkedCodes.badges.material',
                    })}
                  </Badge>
                  <a
                    href={getDuplicateLinkedCodeEntityUrl(entry)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-w-0 items-center gap-1 truncate font-medium text-foreground hover:text-primary hover:underline"
                  >
                    <span className="shrink-0 font-mono">
                      {entry.entityCode}
                    </span>
                    <span className="truncate text-muted-foreground">
                      · {entry.entityName}
                    </span>
                    <ExternalLink
                      className="size-3 shrink-0 opacity-60"
                      aria-hidden="true"
                    />
                  </a>
                  {entry.label ? (
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      {entry.label}
                    </span>
                  ) : null}
                  {entry.isWithinRecordDuplicate ? (
                    <Badge
                      variant="warning"
                      appearance="light"
                      size="sm"
                      className="shrink-0"
                    >
                      #{entry.entryIndex}
                    </Badge>
                  ) : null}
                </div>
              ))}
              {remainingCount > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-xs text-primary"
                  onClick={() => onView(row)}
                >
                  {intl.formatMessage(
                    { id: 'reports.duplicateLinkedCodes.moreEntries' },
                    { count: remainingCount },
                  )}
                </Button>
              ) : null}
            </div>
          );
        },
      }),
      col.actions({
        header: '',
        size: getDataGridActionsColumnSize(1),
        enableSorting: false,
        cell: (row) => {
          const viewLabel = intl.formatMessage({
            id: 'reports.duplicateLinkedCodes.actions.viewDetail',
          });
          return (
            <div className="flex justify-end gap-1">
              <DataGridActionButton
                action="view"
                tooltip={viewLabel}
                aria-label={viewLabel}
                type="button"
                mode="icon"
                size="sm"
                onClick={() => onView(row)}
              >
                <Eye className="size-4" />
              </DataGridActionButton>
            </div>
          );
        },
      }),
    ];
  }, [formatNumber, formatCurrency, formatPercent, intl, onView]);
}
