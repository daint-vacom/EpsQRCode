/**
 * Scaffolded by table-builder from `src/project/material-safety-inspections/table/safety-inspection-spreadsheet-import-preview.table.fixture.ts`. Run `npm run gen:table` — do NOT hand-write this file.
 * You own this file now — fill the `cell: () => null` stubs and wire it up. To change columns or
 * badge config, edit the spec and re-gen to a scratch path, then reconcile your edits. Do not
 * hand-edit this banner or the generated badge config — that's how review detects a bypassed builder.
 */
import { useMemo } from 'react';
import type { ColumnDef, ColumnPinningState } from '@tanstack/react-table';
import { BadgeCheck, BadgeX } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';
import { createColumnHelpers } from '@/components/ui/data-grid-columns';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { MaterialIdentity } from '@/components/material-identity';
import type { SafetyInspectionImportPreviewRow } from '../spreadsheet/safety-inspection-spreadsheet-import';

export const SAFETY_INSPECTION_IMPORT_PREVIEW_ROW_COLUMN_PINNING: ColumnPinningState =
  {
    left: ['select', 'status'],
  };

export function useSafetyInspectionImportPreviewRowColumns(): ColumnDef<SafetyInspectionImportPreviewRow>[] {
  const intl = useIntl();

  return useMemo(() => {
    const col = createColumnHelpers<SafetyInspectionImportPreviewRow>();

    return [
      col.select(),
      col.custom({
        id: 'status',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.spreadsheet.previewStatus',
        }),
        size: 220,
        enableSorting: false,
        cell: (row) => {
          const message = row.isValid
            ? row.warning ||
              intl.formatMessage({
                id: 'project.materials.spreadsheet.validLabel',
              })
            : row.error;
          return (
            <div className="flex min-w-0 items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className="inline-flex shrink-0 cursor-help"
                    tabIndex={0}
                    aria-label={message}
                  >
                    {row.isValid ? (
                      <BadgeCheck className="size-4 text-[var(--color-success-accent,var(--color-green-600))]" />
                    ) : (
                      <BadgeX className="size-4 text-destructive" />
                    )}
                  </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs whitespace-normal">
                  {message}
                </TooltipContent>
              </Tooltip>
              <span
                className={`truncate text-xs ${
                  row.isValid ? 'text-muted-foreground' : 'text-destructive'
                }`}
                title={message}
              >
                {message}
              </span>
            </div>
          );
        },
      }),
      col.custom({
        id: 'source',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.spreadsheet.previewFile',
        }),
        size: 190,
        enableSorting: false,
        cell: (row) => (
          <div className="min-w-0">
            <p
              className="truncate text-sm font-medium text-foreground"
              title={row.sheetName}
            >
              {row.sheetName}
            </p>
            <p
              className="truncate text-xs text-muted-foreground"
              title={row.fileName}
            >
              {row.fileName}
            </p>
          </div>
        ),
      }),
      col.custom({
        id: 'material',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.spreadsheet.previewMaterial',
        }),
        size: 260,
        enableSorting: false,
        cell: (row) =>
          row.materialId ? (
            <MaterialIdentity name={row.materialName} code={row.materialCode} />
          ) : (
            <span
              className="truncate text-sm text-muted-foreground"
              title={row.materialIdentifier}
            >
              {row.materialIdentifier || '—'}
            </span>
          ),
      }),
      col.text({
        id: 'inspectionTypeName',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.spreadsheet.previewType',
        }),
        get: (row) => row.inspectionTypeName,
        size: 180,
        enableSorting: false,
      }),
      col.date({
        id: 'inspectedAt',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.spreadsheet.previewDate',
        }),
        get: (row) => row.inspectedAt,
        mode: 'date',
        size: 140,
        enableSorting: false,
      }),
      col.text({
        id: 'inspectorName',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.spreadsheet.previewInspector',
        }),
        get: (row) => row.inspectorName,
        size: 180,
        enableSorting: false,
      }),
      col.custom({
        id: 'checklistProgress',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.spreadsheet.previewChecklist',
        }),
        size: 130,
        enableSorting: false,
        cell: (row) => (
          <span className="text-sm tabular-nums text-foreground">
            {row.totalCriteriaCount > 0
              ? `${row.evaluatedCount}/${row.totalCriteriaCount}`
              : '—'}
          </span>
        ),
      }),
      col.custom({
        id: 'overallResult',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspection.spreadsheet.previewResult',
        }),
        size: 140,
        enableSorting: false,
        cell: (row) =>
          row.overallResult ? (
            <Badge
              variant={
                row.overallResult === 'passed' ? 'success' : 'destructive'
              }
              size="sm"
            >
              {intl.formatMessage({
                id: `project.materials.safetyInspection.results.${row.overallResult}`,
              })}
            </Badge>
          ) : (
            <Badge variant="warning" size="sm">
              {intl.formatMessage({
                id: 'project.materials.safetyInspection.results.unassessed',
              })}
            </Badge>
          ),
      }),
    ];
  }, [intl]);
}
