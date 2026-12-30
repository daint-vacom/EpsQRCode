import {
  epsApi,
  epsGraphql,
  getEpsUpdatedAt,
  loadAllEpsNodes,
  patchEps,
  type EpsRecord,
} from '@/features/eps/api/eps-api-client';
import { toEpsInspectionConfig } from '@/project/material-safety-inspections/api/safety-inspection-type-configs.api';
import {
  fromEpsChecklist,
  type EpsChecklistGroup,
} from '@/project/material-safety-inspections/model/safety-inspection-checklist';
import type { SaveSafetyInspectionTypeConfigInput } from '@/project/material-safety-inspections/model/safety-inspection-type-config';
import {
  ROOT_MATERIAL_GROUP_PARENT,
  type MaterialGroup,
  type MaterialGroupFilterSummary,
  type MaterialGroupFormValues,
} from '../model/material-group';

type EpsMaterialGroup = Omit<
  EpsRecord<MaterialGroup>,
  'safetyInspectionChecklist'
> & { safetyInspectionChecklist: EpsChecklistGroup[] };

const MATERIAL_GROUPS_QUERY = `
  query MaterialGroups($first: Int, $after: String) {
    materialGroups(first: $first, after: $after) {
      nodes {
        id
        code
        name
        parentId
        description
        specifications { id dataType name isList isPublic values valueLabels }
        safetyInspectionChecklist { id name criteria { id content detail } }
        recommendedLabelTemplateIds
        defaultLabelTemplateId
        isActive
        createdAt
        updatedAt
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export async function loadMaterialGroups(
  signal?: AbortSignal,
): Promise<MaterialGroup[]> {
  const nodes = await loadAllEpsNodes<EpsMaterialGroup>(
    MATERIAL_GROUPS_QUERY,
    {},
    signal,
  );
  return nodes.map((group) => ({
    ...group,
    description: group.description ?? '',
    safetyInspectionChecklist: fromEpsChecklist(
      group.safetyInspectionChecklist,
    ),
    updatedAt: getEpsUpdatedAt(group),
  }));
}

export async function loadMaterialGroupFilterSummary(
  search = '',
  signal?: AbortSignal,
): Promise<MaterialGroupFilterSummary> {
  const { materialGroupFilterSummary } = await epsGraphql<{
    materialGroupFilterSummary: MaterialGroupFilterSummary;
  }>(
    `query ($search: String) {
      materialGroupFilterSummary(search: $search) { total active inactive }
    }`,
    { search: search.trim() || null },
    signal,
  );
  return materialGroupFilterSummary;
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

function toEpsMaterialGroup(
  values: MaterialGroupFormValues,
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[],
) {
  return {
    name: values.name.trim(),
    parentId:
      values.parentId === ROOT_MATERIAL_GROUP_PARENT ? null : values.parentId,
    description: values.description.trim() || null,
    specifications: values.specifications,
    safetyInspectionChecklist: values.safetyInspectionChecklist,
    inspectionConfigs: inspectionConfigs.map(toEpsInspectionConfig),
    recommendedLabelTemplateIds: values.recommendedLabelTemplateIds ?? [],
    defaultLabelTemplateId: values.defaultLabelTemplateId ?? null,
  };
}

export async function createMaterialGroup(
  values: MaterialGroupFormValues,
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[],
): Promise<void> {
  await epsApi.post('/material-groups', {
    code: values.codeMode === 'auto' ? null : values.code.trim(),
    ...toEpsMaterialGroup(values, inspectionConfigs),
  });
}

export async function updateMaterialGroup(
  id: string,
  values: MaterialGroupFormValues,
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[],
): Promise<void> {
  await patchEps(`/material-groups/${id}`, {
    code: values.code.trim(),
    ...toEpsMaterialGroup(values, inspectionConfigs),
  });
}

export async function moveMaterialGroup(
  id: string,
  parentId: string | null,
): Promise<void> {
  await patchEps(`/material-groups/${id}`, { parentId });
}

export async function updateMaterialGroupAvailability(
  id: string,
  isActive: boolean,
): Promise<Pick<MaterialGroup, 'id' | 'isActive' | 'updatedAt'>> {
  const group = await patchEps<EpsRecord<MaterialGroup>>(
    `/material-groups/${id}`,
    { isActive },
  );
  return {
    id: group.id,
    isActive: group.isActive,
    updatedAt: getEpsUpdatedAt(group),
  };
}

export async function deleteMaterialGroup(id: string): Promise<void> {
  await epsApi.delete(`/material-groups/${id}`);
}
