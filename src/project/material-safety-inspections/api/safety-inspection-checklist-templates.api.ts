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
    supabaseApi.get('/material_safety_inspection_checklist_templates', {
      params: {
        select: 'id,name,description,checklist,updated_at',
        order: 'name.asc',
      },
      signal,
    }),
  ).then((rows: Array<Record<string, unknown>>) =>
    rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      description: row.description ? String(row.description) : null,
      checklist:
        row.checklist as SafetyInspectionChecklistTemplate['checklist'],
      updatedAt: String(row.updated_at),
    })),
  );
}

export async function saveSafetyInspectionChecklistTemplate(
  input: SafetyInspectionChecklistTemplateInput,
): Promise<void> {
  assertSupabaseConfigured();
  const payload = {
    name: input.name.trim(),
    description: input.description.trim() || null,
    checklist: input.checklist,
  };
  if (input.id) {
    await request(
      supabaseApi.patch(
        '/material_safety_inspection_checklist_templates',
        payload,
        {
          ...queryParams({ id: `eq.${input.id}` }),
          headers: { Prefer: 'return=minimal' },
        },
      ),
    );
    return;
  }
  await request(
    supabaseApi.post(
      '/material_safety_inspection_checklist_templates',
      payload,
    ),
  );
}

export async function deleteSafetyInspectionChecklistTemplate(
  id: string,
): Promise<void> {
  assertSupabaseConfigured();
  await request(
    supabaseApi.delete(
      '/material_safety_inspection_checklist_templates',
      queryParams({ id: `eq.${id}` }),
    ),
  );
}
