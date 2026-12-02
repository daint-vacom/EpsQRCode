/**
 * Scaffolded by table-builder from `src/project/material-safety-inspections/table/safety-inspection-checklist-template.table.fixture.ts`. Run `npm run gen:table` — do NOT hand-write this file.
 * You own this file now — fill the `cell: () => null` stubs and wire it up. To change columns or
 * badge config, edit the spec and re-gen to a scratch path, then reconcile your edits. Do not
 * hand-edit this banner or the generated badge config — that's how review detects a bypassed builder.
 */
import { useMemo } from 'react';
import type { ColumnDef, ColumnPinningState } from '@tanstack/react-table';
import { Pencil, Trash2 } from 'lucide-react';
import { useIntl } from 'react-intl';
import {
  createColumnHelpers,
  DataGridActionButton,
  getDataGridActionsColumnSize,
} from '@/components/ui/data-grid-columns';
import { SafetyInspectionChecklistTemplateContentsCell } from '../components/safety-inspection-checklist-template-cells';
import {
  SafetyInspectionTemplateIntervalCell,
  SafetyInspectionTemplateNameCell,
  SafetyInspectionTypeNameCell,
} from '../components/safety-inspection-template-cells';
import type { SafetyInspectionChecklistTemplateRow } from '../model/safety-inspection-checklist-template';

export const SAFETY_INSPECTION_CHECKLIST_TEMPLATE_ROW_COLUMN_PINNING: ColumnPinningState =
  {
    right: ['actions'],
  };

export interface UseSafetyInspectionChecklistTemplateRowColumnsParams {
  onEdit: (row: SafetyInspectionChecklistTemplateRow) => void;
  onDelete: (row: SafetyInspectionChecklistTemplateRow) => void;
}

export function useSafetyInspectionChecklistTemplateRowColumns(
  params: UseSafetyInspectionChecklistTemplateRowColumnsParams,
): ColumnDef<SafetyInspectionChecklistTemplateRow>[] {
  const intl = useIntl();
  const { onEdit, onDelete } = params;

  return useMemo(() => {
    const col = createColumnHelpers<SafetyInspectionChecklistTemplateRow>();

    return [
      col.custom({
        id: 'inspectionType',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.fields.type',
        }),
        cell: (row) => (
          <SafetyInspectionTypeNameCell
            name={row.inspectionTypeName}
            archivedAt={row.inspectionTypeArchivedAt}
          />
        ),
        size: 220,
        enableSorting: false,
      }),
      col.custom({
        id: 'name',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.fields.name',
        }),
        size: 280,
        enableSorting: false,
        cell: (row) => <SafetyInspectionTemplateNameCell name={row.name} />,
      }),
      col.custom({
        id: 'interval',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.fields.interval',
        }),
        size: 150,
        enableSorting: false,
        cell: (row) => (
          <SafetyInspectionTemplateIntervalCell
            value={row.intervalValue}
            unit={row.intervalUnit}
          />
        ),
      }),
      col.custom({
        id: 'contents',
        header: intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.fields.contents',
        }),
        size: 180,
        enableSorting: false,
        cell: (row) => (
          <SafetyInspectionChecklistTemplateContentsCell
            groupCount={row.groupCount}
            criterionCount={row.criterionCount}
          />
        ),
      }),
      col.actions({
        header: '',
        size: getDataGridActionsColumnSize(2),
        enableSorting: false,
        cell: (row) => (
          <div className="flex justify-end gap-1">
            <DataGridActionButton
              action="edit"
              tooltip="Sửa"
              aria-label="Sửa"
              type="button"
              mode="icon"
              size="sm"
              onClick={() => onEdit(row)}
            >
              <Pencil className="size-4" />
            </DataGridActionButton>
            <DataGridActionButton
              action="delete"
              tooltip="Xóa"
              aria-label="Xóa"
              type="button"
              mode="icon"
              size="sm"
              onClick={() => onDelete(row)}
            >
              <Trash2 className="size-4" />
            </DataGridActionButton>
          </div>
        ),
      }),
    ];
  }, [intl, onEdit, onDelete]);
}
