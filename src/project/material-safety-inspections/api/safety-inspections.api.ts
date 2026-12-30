import {
  epsApi,
  epsGraphql,
  loadEpsPage,
  patchEps,
  toEpsFilter,
  uploadEpsFile,
} from '@/features/eps/api/eps-api-client';
import {
  safetyInspectionFormSchema,
  type MaterialSafetyInspectionPlanFilters,
  type MaterialSafetyInspectionPlanResult,
  type MaterialSafetyInspectionQueueFilters,
  type MaterialSafetyInspectionQueueResult,
  type MaterialSafetyInspectionQueueRow,
  type MaterialSafetyInspectionType,
  type SafetyInspection,
  type SafetyInspectionAttachment,
  type SafetyInspectionFormValues,
  type SafetyInspectionListFilters,
  type SafetyInspectionListResult,
  type SafetyInspectionListRow,
  type SafetyInspectionListSummary,
  type SafetyInspectionTypeOption,
} from '../model/safety-inspection';
import {
  fromEpsChecklist,
  type EpsChecklistGroup,
} from '../model/safety-inspection-checklist';

const INSPECTION_FRAGMENT = `
  fragment InspectionFields on SafetyInspectionDto {
    id materialId code inspectionTypeId inspectionTypeName status
    inspectedAt inspectorUserId inspectorName overallNote overallResult
    createdAt version
    checklistResult { id name criteria { id content detail passed note } }
    attachments { id fileName mimeType sizeBytes fileId url }
  }
`;

/** Kết quả checklist của BE có `detail = null` khi hạng mục không có mô tả. */
function fromEpsInspection(inspection: SafetyInspection): SafetyInspection {
  return {
    ...inspection,
    checklistResult: inspection.checklistResult.map((group) => ({
      ...group,
      criteria: group.criteria.map((criterion) => ({
        ...criterion,
        detail: criterion.detail ?? undefined,
      })),
    })),
  };
}

export async function loadMaterialSafetyInspections(
  materialId: string,
  signal?: AbortSignal,
  inspectionTypeId?: string,
): Promise<SafetyInspection[]> {
  const { materialSafetyInspectionHistory } = await epsGraphql<{
    materialSafetyInspectionHistory: SafetyInspection[];
  }>(
    `query MaterialSafetyInspectionHistory(
      $materialId: UUID!
      $inspectionTypeId: UUID
    ) {
      materialSafetyInspectionHistory(
        materialId: $materialId
        inspectionTypeId: $inspectionTypeId
      ) { ...InspectionFields }
    }
    ${INSPECTION_FRAGMENT}`,
    { materialId, inspectionTypeId: inspectionTypeId || null },
    signal,
  );
  return materialSafetyInspectionHistory.map(fromEpsInspection);
}

export async function loadMaterialSafetyInspectionQueue(
  {
    page = 1,
    pageSize = 20,
    ...queueFilters
  }: MaterialSafetyInspectionQueueFilters,
  signal?: AbortSignal,
): Promise<MaterialSafetyInspectionQueueResult> {
  const filters = toEpsFilter(queueFilters);
  const { materialsRequiringSafetyInspection: queue, summary } =
    await epsGraphql<{
      materialsRequiringSafetyInspection: {
        nodes: MaterialSafetyInspectionQueueRow[] | null;
        totalCount: number;
      };
      summary: MaterialSafetyInspectionQueueResult['summary'] &
        Pick<
          MaterialSafetyInspectionQueueResult,
          'groupCounts' | 'groupCountsTotal' | 'ownerFilter' | 'inspectionTypes'
        >;
    }>(
      `query MaterialsRequiringSafetyInspection(
        $queueFilter: MaterialSafetyInspectionQueueFilters
        $first: Int
        $skip: Int
        $search: String
        $ownerPartyId: UUID
        $groupIds: [UUID!]
        $filter: FilterGroupInput
      ) {
        materialsRequiringSafetyInspection(
          filter: $queueFilter
          first: $first
          skip: $skip
        ) {
          nodes {
            id typeId typeName code name lastInspectedAt nextDueDate
            daysRemaining status activeInspectionId hasChecklist
          }
          totalCount
        }
        summary: materialsRequiringSafetyInspectionSummary(
          search: $search
          ownerPartyId: $ownerPartyId
          groupIds: $groupIds
          filter: $filter
        ) {
          groupCounts total due upcoming inProgress groupCountsTotal
          ownerFilter { types departmentId teamId }
          inspectionTypes { id name }
        }
      }`,
      {
        queueFilter: filters,
        first: pageSize,
        skip: (page - 1) * pageSize,
        search: filters.search,
        ownerPartyId: filters.ownerPartyId,
        groupIds: filters.groupIds,
        filter: filters.filter,
      },
      signal,
    );
  const {
    groupCounts,
    groupCountsTotal,
    ownerFilter,
    inspectionTypes,
    ...counts
  } = summary;
  return {
    items: queue.nodes ?? [],
    total: queue.totalCount,
    page,
    pageSize,
    summary: counts,
    groupCounts,
    groupCountsTotal,
    ownerFilter,
    inspectionTypes,
  };
}

export async function loadMaterialSafetyInspectionPlan(
  filters: MaterialSafetyInspectionPlanFilters,
  signal?: AbortSignal,
): Promise<MaterialSafetyInspectionPlanResult> {
  const { materialSafetyInspectionPlan } = await epsGraphql<{
    materialSafetyInspectionPlan: MaterialSafetyInspectionPlanResult;
  }>(
    `query ($filter: MaterialSafetyInspectionPlanFilters) {
      materialSafetyInspectionPlan(filter: $filter) {
        year
        items { month notInspected inProgress completed }
      }
    }`,
    { filter: toEpsFilter(filters) },
    signal,
  );
  return materialSafetyInspectionPlan;
}

export function loadSafetyInspectionList(
  { page, pageSize, ...filters }: SafetyInspectionListFilters,
  signal?: AbortSignal,
): Promise<SafetyInspectionListResult<SafetyInspectionListRow>> {
  return loadEpsPage<SafetyInspectionListRow>(
    `query MaterialSafetyInspections(
      $filter: SafetyInspectionListFilters
      $first: Int
      $skip: Int
    ) {
      materialSafetyInspections(filter: $filter, first: $first, skip: $skip) {
        nodes {
          id code materialId inspectionTypeId inspectionTypeName
          materialCode materialName inspectedAt inspectorName status
          overallResult
        }
        totalCount
      }
    }`,
    { filter: toEpsFilter(filters) },
    { page, pageSize },
    signal,
  );
}

export async function loadSafetyInspectionFilterSummary(
  search: string,
  inspectionTypeId: string,
  filter?: SafetyInspectionListFilters['filter'],
  signal?: AbortSignal,
): Promise<SafetyInspectionListSummary> {
  const { safetyInspectionFilterSummary } = await epsGraphql<{
    safetyInspectionFilterSummary: SafetyInspectionListSummary;
  }>(
    `query (
      $search: String
      $inspectionTypeId: UUID
      $filter: FilterGroupInput
    ) {
      safetyInspectionFilterSummary(
        search: $search
        inspectionTypeId: $inspectionTypeId
        filter: $filter
      ) {
        total inProgress completed passed failed noResult relatedToMe
        needsAction
        inspectionTypes { id name }
      }
    }`,
    {
      search: search.trim() || null,
      inspectionTypeId: inspectionTypeId || null,
      filter: filter ?? null,
    },
    signal,
  );
  return safetyInspectionFilterSummary;
}

export async function loadMaterialSafetyInspectionTypes(
  materialId: string,
  signal?: AbortSignal,
): Promise<MaterialSafetyInspectionType[]> {
  const { materialSafetyInspectionTypes } = await epsGraphql<{
    materialSafetyInspectionTypes: MaterialSafetyInspectionType[];
  }>(
    `query ($materialId: UUID!) {
      materialSafetyInspectionTypes(materialId: $materialId) {
      typeId catalogTypeId typeName enabled intervalValue intervalUnit
      startsOn dueDate daysRemaining lastInspectedAt activeInspectionId
      status sourceKind sourceId
      checklist { id name criteria { id content detail } }
      }
    }`,
    { materialId },
    signal,
  );
  return materialSafetyInspectionTypes.map((type) => ({
    ...type,
    checklist: fromEpsChecklist(type.checklist as EpsChecklistGroup[]),
  }));
}

export async function updateMaterialSafetyInspectionNextDueDate(
  materialId: string,
  inspectionTypeId: string,
  nextDueDate: string,
): Promise<void> {
  await epsApi.put(
    `/materials/${materialId}/safety-inspection-types/${inspectionTypeId}/next-due-date`,
    { nextDueDate },
  );
}

export async function loadMaterialSafetyInspectionHistoryTypes(
  materialId: string,
  signal?: AbortSignal,
): Promise<SafetyInspectionTypeOption[]> {
  const { materialSafetyInspectionHistoryTypes } = await epsGraphql<{
    materialSafetyInspectionHistoryTypes: SafetyInspectionTypeOption[];
  }>(
    `query ($materialId: UUID!) {
      materialSafetyInspectionHistoryTypes(materialId: $materialId) { id name }
    }`,
    { materialId },
    signal,
  );
  return materialSafetyInspectionHistoryTypes;
}

export function startMaterialSafetyInspectionDraft(
  materialId: string,
  inspectionTypeId: string,
  inspectorName: string,
  inspectedAt: Date,
): Promise<SafetyInspection> {
  return epsApi.post<SafetyInspection>(
    `/materials/${materialId}/safety-inspections`,
    { inspectionTypeId, inspectorName, inspectedAt },
  );
}

export async function loadSafetyInspection(
  inspectionId: string,
  signal?: AbortSignal,
): Promise<SafetyInspection | null> {
  const { materialSafetyInspection } = await epsGraphql<{
    materialSafetyInspection: SafetyInspection | null;
  }>(
    `query MaterialSafetyInspection($id: UUID!) {
      materialSafetyInspection(id: $id) { ...InspectionFields }
    }
    ${INSPECTION_FRAGMENT}`,
    { id: inspectionId },
    signal,
  );
  return (
    materialSafetyInspection && fromEpsInspection(materialSafetyInspection)
  );
}

export async function deleteMaterialSafetyInspectionDraft(
  inspectionId: string,
): Promise<void> {
  await epsApi.delete(`/material-safety-inspections/${inspectionId}`);
}

function resolveMimeType(file: File): string {
  if (file.type) return file.type;
  const extension = file.name.split('.').at(-1)?.toLocaleLowerCase();
  const mimeTypes: Record<string, string> = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
  };
  return mimeTypes[extension ?? ''] ?? 'application/octet-stream';
}

export async function saveMaterialSafetyInspection(input: {
  inspectionId: string;
  expectedVersion: number;
  values: SafetyInspectionFormValues;
  attachments: SafetyInspectionAttachment[];
  files: File[];
  complete: boolean;
}): Promise<void> {
  const { inspectionId, expectedVersion, values, files, complete } = input;
  if (complete && !safetyInspectionFormSchema.safeParse(values).success) {
    throw new Error(
      'Vui lòng chọn kết quả kiểm định trước khi hoàn tất phiếu.',
    );
  }

  const attachments = input.attachments.map(({ fileId }) => ({ fileId }));
  for (const file of files) {
    const type = resolveMimeType(file);
    if (type === 'application/octet-stream') {
      throw new Error(`Không hỗ trợ định dạng tệp "${file.name}".`);
    }
    const { id } = await uploadEpsFile(
      new File([file], file.name, { type }),
      'material-safety-inspection-attachment',
    );
    attachments.push({ fileId: id });
  }

  const payload = {
    inspectedAt: values.inspectedAt,
    inspectorName: values.inspectorName.trim(),
    checklistResult: values.checklistResult,
    overallNote: values.overallNote.trim(),
    overallResult: values.overallResult ?? null,
    attachments,
  };
  await (complete
    ? epsApi.post(`/material-safety-inspections/${inspectionId}/complete`, {
        ...payload,
        expectedVersion,
      })
    : patchEps(
        `/material-safety-inspections/${inspectionId}`,
        payload,
        expectedVersion,
      ));
}
