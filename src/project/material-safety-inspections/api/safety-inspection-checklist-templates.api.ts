import {
  epsApi,
  getEpsUpdatedAt,
  loadAllEpsNodes,
  patchEps,
} from '@/features/eps/api/eps-api-client';
import {
  fromEpsChecklist,
  type EpsChecklistGroup,
} from '../model/safety-inspection-checklist';
import type {
  SafetyInspectionChecklistTemplate,
  SafetyInspectionChecklistTemplateInput,
} from '../model/safety-inspection-checklist-template';

interface EpsTemplate {
  id: string;
  name: string;
  inspectionTypeId: string;
  inspectionType: { name: string; archivedAt: Date | null } | null;
  intervalValue: number;
  intervalUnit: SafetyInspectionChecklistTemplate['intervalUnit'];
  checklist: EpsChecklistGroup[];
  createdAt: Date;
  updatedAt: Date | null;
}

const TEMPLATES_QUERY = `
  query SafetyInspectionTemplates($first: Int, $after: String) {
    safetyInspectionTemplates(first: $first, after: $after) {
      nodes {
        id
        name
        inspectionTypeId
        inspectionType { name archivedAt }
        intervalValue
        intervalUnit
        checklist { id name criteria { id content detail } }
        createdAt
        updatedAt
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export async function loadSafetyInspectionChecklistTemplates(
  signal?: AbortSignal,
): Promise<SafetyInspectionChecklistTemplate[]> {
  const nodes = await loadAllEpsNodes<EpsTemplate>(TEMPLATES_QUERY, {}, signal);
  return nodes
    .map(({ inspectionType, createdAt, updatedAt, ...template }) => ({
      ...template,
      inspectionTypeName: inspectionType?.name ?? null,
      inspectionTypeArchivedAt: inspectionType?.archivedAt ?? null,
      checklist: fromEpsChecklist(template.checklist),
      updatedAt: getEpsUpdatedAt({ createdAt, updatedAt }),
    }))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

export async function saveSafetyInspectionChecklistTemplate({
  id,
  ...input
}: SafetyInspectionChecklistTemplateInput): Promise<void> {
  const values = { ...input, name: input.name.trim() };
  await (id
    ? patchEps(`/safety-inspection-templates/${id}`, values)
    : epsApi.post('/safety-inspection-templates', values));
}

export async function deleteSafetyInspectionChecklistTemplate(
  id: string,
): Promise<void> {
  await epsApi.delete(`/safety-inspection-templates/${id}`);
}
