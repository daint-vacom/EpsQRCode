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
import {
  SafetyInspectionChecklistTemplateContentsCell,
  SafetyInspectionChecklistTemplateDescriptionCell,
} from '../components/safety-inspection-checklist-template-cells';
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
      col.text({
        id: 'name',
        header: intl.formatMessage({
          id: 'project.materials.safetyChecklistTemplates.fields.name',
        }),
        get: (row) => row.name,
        size: 300,
        enableSorting: false,
      }),
      col.custom({
        id: 'contents',
        header: intl.formatMessage({
          id: 'project.materials.safetyChecklistTemplates.fields.contents',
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
      col.custom({
        id: 'description',
        header: intl.formatMessage({
          id: 'project.materials.safetyChecklistTemplates.fields.description',
        }),
        size: 360,
        enableSorting: false,
        // Optional descriptions stay blank when absent; do not render a dash placeholder.
        cell: (row) => (
          <SafetyInspectionChecklistTemplateDescriptionCell
            description={row.description}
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
