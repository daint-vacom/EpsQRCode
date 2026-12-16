import type { SaveSafetyInspectionTypeConfigInput } from '@/project/material-safety-inspections/model/safety-inspection-type-config';
import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  MaterialGroup,
  MaterialGroupFilterSummary,
  MaterialGroupFormValues,
  MaterialGroupLabelTemplateLink,
  MaterialGroupRow,
} from '../model/material-group';
import {
  mapMaterialGroupRow,
  ROOT_MATERIAL_GROUP_PARENT,
} from '../model/material-group';

function queryParams(params: Record<string, string>) {
  return { params };
}

async function request<T>(promise: Promise<unknown>): Promise<T> {
  return (await promise) as T;
}

export async function loadMaterialGroups(
  signal?: AbortSignal,
): Promise<MaterialGroup[]> {
  assertSupabaseConfigured();
  const [rows, labelLinks] = await Promise.all([
    request<MaterialGroupRow[]>(
      supabaseApi.post('/rpc/list_material_groups', {}, { signal }),
    ),
    request<MaterialGroupLabelTemplateLink[]>(
      supabaseApi.post(
        '/rpc/list_material_group_label_templates',
        {},
        { signal },
      ),
    ).catch(() => [] as MaterialGroupLabelTemplateLink[]),
  ]);
  const recommendedByGroup = new Map<string, string[]>();
  const defaultByGroup = new Map<string, string>();
  for (const link of labelLinks) {
    const existing = recommendedByGroup.get(link.groupId) ?? [];
    existing.push(link.templateId);
    recommendedByGroup.set(link.groupId, existing);
    if (link.isDefault) {
      defaultByGroup.set(link.groupId, link.templateId);
    }
  }
  return rows.map((row) => ({
    ...mapMaterialGroupRow(row),
    recommendedLabelTemplateIds: recommendedByGroup.get(row.id) ?? [],
    defaultLabelTemplateId: defaultByGroup.get(row.id) ?? null,
  }));
}

export async function loadMaterialGroupFilterSummary(
  search = '',
  signal?: AbortSignal,
): Promise<MaterialGroupFilterSummary> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post(
      '/rpc/get_material_group_filter_summary',
      { p_search: search.trim() || null },
      { signal },
    ),
  );
}

export async function loadAvailableMaterialGroups(
  signal?: AbortSignal,
): Promise<MaterialGroup[]> {
  return (await loadMaterialGroups(signal)).filter((group) => group.isActive);
}

export async function loadMaterialGroupById(
  id: string,
  signal?: AbortSignal,
): Promise<MaterialGroup> {
  const group = (await loadMaterialGroups(signal)).find(
    (item) => item.id === id,
  );
  if (!group) throw new Error('Không tìm thấy nhóm thiết bị.');
  return group;
}

export async function createMaterialGroup(
  id: string,
  values: MaterialGroupFormValues,
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[],
): Promise<void> {
  await saveMaterialGroupWithSafetyInspectionConfigs(
    'create',
    id,
    values,
    inspectionConfigs,
  );
}

export async function updateMaterialGroup(
  id: string,
  values: MaterialGroupFormValues,
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[],
): Promise<void> {
  await saveMaterialGroupWithSafetyInspectionConfigs(
    'update',
    id,
    values,
    inspectionConfigs,
  );
}

async function saveMaterialGroupWithSafetyInspectionConfigs(
  operation: 'create' | 'update',
  id: string,
  values: MaterialGroupFormValues,
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[],
): Promise<void> {
  assertSupabaseConfigured();
  await request(
    supabaseApi.post(
      '/rpc/save_material_group_with_safety_inspection_configs',
      {
        p_operation: operation,
        p_group_id: id,
        p_code:
          operation === 'create' && values.codeMode === 'auto'
            ? null
            : values.code.trim(),
        p_name: values.name.trim(),
        p_parent_id:
          values.parentId === ROOT_MATERIAL_GROUP_PARENT
            ? null
            : values.parentId,
        p_description: values.description.trim() || null,
        p_specifications: values.specifications,
        p_safety_inspection_checklist: values.safetyInspectionChecklist,
        p_inspection_configs: inspectionConfigs.map(
          ({
            typeId,
            removed,
            catalogTypeId,
            typeName,
            checklist,
            intervalValue,
            intervalUnit,
            enabled,
            startsOn,
          }) => ({
            typeId,
            catalogTypeId,
            typeName,
            checklist,
            checklistMode: removed ? 'remove' : 'replace',
            intervalValue,
            intervalUnit,
            enabled,
            startsOn,
          }),
        ),
        p_recommended_label_template_ids:
          values.recommendedLabelTemplateIds ?? [],
        p_default_label_template_id: values.defaultLabelTemplateId ?? null,
      },
    ),
  );
}

export async function moveMaterialGroup(
  id: string,
  parentId: string | null,
): Promise<void> {
  assertSupabaseConfigured();
  await request(
    supabaseApi.patch(
      '/material_groups',
      { parent_id: parentId },
      {
        ...queryParams({ id: `eq.${id}` }),
        headers: { Prefer: 'return=minimal' },
      },
    ),
  );
}

export async function updateMaterialGroupAvailability(
  id: string,
  isActive: boolean,
): Promise<Pick<MaterialGroupRow, 'id' | 'is_active' | 'updated_at'>> {
  assertSupabaseConfigured();
  const rows = await request<
    Pick<MaterialGroupRow, 'id' | 'is_active' | 'updated_at'>[]
  >(
    supabaseApi.patch(
      '/material_groups',
      { is_active: isActive },
      {
        ...queryParams({ id: `eq.${id}`, select: 'id,is_active,updated_at' }),
        headers: { Prefer: 'return=representation' },
      },
    ),
  );
  if (!rows[0]) throw new Error('Không tìm thấy nhóm thiết bị để cập nhật.');
  return rows[0];
}

export async function deleteMaterialGroup(id: string): Promise<void> {
  assertSupabaseConfigured();
  await request(
    supabaseApi.delete('/material_groups', queryParams({ id: `eq.${id}` })),
  );
}
