/**
 * Scaffolded by table-builder from `src/project/material-safety-inspections/table/safety-inspection-checklist-template-selection.table.fixture.ts`. Run `npm run gen:table` — do NOT hand-write this file.
 * You own this file now — fill the `cell: () => null` stubs and wire it up. To change columns or
 * badge config, edit the spec and re-gen to a scratch path, then reconcile your edits. Do not
 * hand-edit this banner or the generated badge config — that's how review detects a bypassed builder.
 */
import { useMemo } from 'react';
import type { ColumnDef, ColumnPinningState } from '@tanstack/react-table';
import { useIntl } from 'react-intl';
import { createColumnHelpers } from '@/components/ui/data-grid-columns';
import {
  SafetyInspectionChecklistTemplateContentsCell,
  SafetyInspectionChecklistTemplateDescriptionCell,
} from '../components/safety-inspection-checklist-template-cells';
import type { SafetyInspectionChecklistTemplateSelectionRow } from '../model/safety-inspection-checklist-template';

export const SAFETY_INSPECTION_CHECKLIST_TEMPLATE_SELECTION_ROW_COLUMN_PINNING: ColumnPinningState =
  {
    left: ['select'],
  };

export function useSafetyInspectionChecklistTemplateSelectionRowColumns(): ColumnDef<SafetyInspectionChecklistTemplateSelectionRow>[] {
  const intl = useIntl();

  return useMemo(() => {
    const col =
      createColumnHelpers<SafetyInspectionChecklistTemplateSelectionRow>();

    return [
      col.select(),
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
        size: 220,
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
    ];
  }, [intl]);
}
