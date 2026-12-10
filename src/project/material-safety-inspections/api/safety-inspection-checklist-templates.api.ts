import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  SafetyInspectionChecklistTemplate,
  SafetyInspectionChecklistTemplateInput,
} from '../model/safety-inspection-checklist-template';

function queryParams(params: Record<string, string>) {
  return { params };
}

async function request<T>(promise: Promise<unknown>): Promise<T> {
  return (await promise) as T;
}

export async function loadSafetyInspectionChecklistTemplates(
  signal?: AbortSignal,
): Promise<SafetyInspectionChecklistTemplate[]> {
  assertSupabaseConfigured();
  return request<Array<Record<string, unknown>>>(
    supabaseApi.get('/material_safety_inspection_templates', {
      params: {
        select:
          'id,name,checklist,inspection_type_id,interval_value,interval_unit,updated_at,inspection_type:material_safety_inspection_types!material_safety_inspection_templates_type_fkey(name,archived_at)',
        order: 'updated_at.desc,id.asc',
      },
      signal,
    }),
  ).then((rows: Array<Record<string, unknown>>) =>
    rows.map((row) => {
      const inspectionType = row.inspection_type as Record<
        string,
        unknown
      > | null;
      return {
        id: String(row.id),
        name: String(row.name),
        inspectionTypeId: row.inspection_type_id
          ? String(row.inspection_type_id)
          : null,
        inspectionTypeName: inspectionType?.name
          ? String(inspectionType.name)
          : null,
        inspectionTypeArchivedAt: inspectionType?.archived_at
          ? (inspectionType.archived_at as Date)
          : null,
        intervalValue:
          typeof row.interval_value === 'number' ? row.interval_value : null,
        intervalUnit:
          row.interval_unit === 'day' ||
          row.interval_unit === 'month' ||
          row.interval_unit === 'quarter'
            ? row.interval_unit
            : null,
        checklist:
          row.checklist as SafetyInspectionChecklistTemplate['checklist'],
        updatedAt: row.updated_at as Date,
      };
    }),
  );
}

export async function saveSafetyInspectionChecklistTemplate(
  input: SafetyInspectionChecklistTemplateInput,
): Promise<void> {
  assertSupabaseConfigured();
  const payload = {
    name: input.name.trim(),
    inspection_type_id: input.inspectionTypeId,
    interval_value: input.intervalValue,
    interval_unit: input.intervalUnit,
    is_legacy_incomplete: false,
    checklist: input.checklist,
  };
  if (input.id) {
    await request(
      supabaseApi.patch('/material_safety_inspection_templates', payload, {
        ...queryParams({ id: `eq.${input.id}` }),
        headers: { Prefer: 'return=minimal' },
      }),
    );
    return;
  }
  await request(
    supabaseApi.post('/material_safety_inspection_templates', payload),
  );
}

export async function deleteSafetyInspectionChecklistTemplate(
  id: string,
): Promise<void> {
  assertSupabaseConfigured();
  await request(
    supabaseApi.delete(
      '/material_safety_inspection_templates',
      queryParams({ id: `eq.${id}` }),
    ),
  );
}
