import {
  epsApi,
  epsGraphql,
  loadEpsPage,
  toEpsFilter,
} from '@/features/eps/api/eps-api-client';
import type {
  HandoverActionInput,
  HandoverDocument,
  HandoverFilterSummary,
  HandoverFormValues,
  HandoverHistoryEntry,
  HandoverListFilters,
  HandoverListResult,
  WarehouseHandoverSaveInput,
} from '../model/handover';

const PARTY_FIELDS = `
  id code name type isHandoverCustom phone email representativeName
  handoverScopePartyId scopePartyId externalOrganizationId warehouseId
  sourceType sourceId departmentId departmentSourceId departmentCode
  departmentName teamId teamSourceId teamCode teamName employeeId
  employeeSourceId employeeCode employeeName catalogPartyId
`;

const HANDOVER_FRAGMENT = `
  fragment HandoverFields on Handover {
    id code type mode status version plannedDate dueDate note createdBy
    confirmedBy createdAt completedAt warehouseApproved receiptId
    reversesHandoverId originHandoverId recipientHasQrAccount
    senderCanRepresent recipientCanRepresent
    attachments { id fileId fileName mimeType sizeBytes url }
    senderParty { ${PARTY_FIELDS} }
    recipientParty { ${PARTY_FIELDS} }
    senderRepresentative { userId displayName }
    recipientRepresentative { userId displayName }
    onwardHandovers { id code status recipientPartyId }
    items {
      id materialId senderGroupId receiverGroupId modelId
      onwardRecipientPartyId onwardRecipientPartyName materialCode
      materialName modelCode modelName serialNumber condition note
      senderCondition senderNote receiverOutcome
    }
  }
`;

export async function loadHandovers(
  filters: HandoverListFilters = {},
  signal?: AbortSignal,
): Promise<HandoverListResult> {
  const { page, pageSize, ...filter } = filters;
  return loadEpsPage<HandoverDocument>(
    `query Handovers($filter: HandoverListFilters, $first: Int, $skip: Int) {
      handovers(filter: $filter, first: $first, skip: $skip) {
        nodes { ...HandoverFields }
        totalCount
      }
    }
    ${HANDOVER_FRAGMENT}`,
    { filter: toEpsFilter(filter) },
    { page, pageSize },
    signal,
  );
}

export async function loadHandoverFilterSummary(
  search = '',
  filter?: HandoverListFilters['filter'],
  signal?: AbortSignal,
): Promise<HandoverFilterSummary> {
  const { handoverFilterSummary } = await epsGraphql<{
    handoverFilterSummary: HandoverFilterSummary;
  }>(
    `query HandoverFilterSummary($search: String, $filter: FilterGroupInput) {
      handoverFilterSummary(search: $search, filter: $filter) {
        relatedToMe needsAction total draft pending completed rejected
        cancelled transfer loan return
      }
    }`,
    { search: search.trim() || null, filter: filter ?? null },
    signal,
  );
  return handoverFilterSummary;
}

export async function loadHandover(id: string): Promise<HandoverDocument> {
  const { handover } = await epsGraphql<{ handover: HandoverDocument | null }>(
    `query Handover($id: UUID!) {
      handover(id: $id) { ...HandoverFields }
    }
    ${HANDOVER_FRAGMENT}`,
    { id },
  );
  if (!handover) throw new Error('Không tìm thấy phiếu bàn giao.');
  return handover;
}

/** BE không nhận chuỗi rỗng cho UUID và ngày. */
async function writeHandover(
  id: string | null,
  values: HandoverFormValues | WarehouseHandoverSaveInput['values'],
): Promise<string> {
  const body = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      value === '' ? null : value,
    ]),
  );
  const handover = id
    ? await epsApi.put<{ id: string }>(`/handovers/${id}`, body)
    : await epsApi.post<{ id: string }>('/handovers', body);
  return handover.id;
}

export function saveHandover(
  id: string | null,
  values: HandoverFormValues,
): Promise<string> {
  return writeHandover(id, values);
}

export function saveWarehouseHandover({
  id,
  values,
}: WarehouseHandoverSaveInput): Promise<string> {
  return writeHandover(id, values);
}

export function saveOpenHandoverEdit(input: {
  id: string;
  values: HandoverFormValues | WarehouseHandoverSaveInput['values'];
}): Promise<string> {
  return writeHandover(input.id, input.values);
}

export async function actOnHandover({
  id,
  action,
  expectedVersion,
  note,
  itemResults,
}: HandoverActionInput): Promise<string> {
  await epsApi.post(`/handovers/${id}/${action}`, {
    expectedVersion,
    note: note ?? null,
    itemResults,
  });
  return id;
}

export async function completeHandoverOffline({
  id,
  expectedVersion,
}: {
  id: string;
  expectedVersion: number;
}): Promise<string> {
  await epsApi.post(`/handovers/${id}/complete-offline`, { expectedVersion });
  return id;
}

export interface WarehouseHandoverActionInput {
  id: string;
  action: 'send' | 'approve' | 'confirm' | 'reject' | 'cancel';
  expectedVersion: number;
  note?: string;
}

export async function actOnWarehouseHandover({
  id,
  action,
  expectedVersion,
  note,
}: WarehouseHandoverActionInput): Promise<string> {
  await epsApi.post(`/handovers/${id}/${action}`, {
    expectedVersion,
    note: note ?? null,
  });
  return id;
}

export async function loadHandoverHistory(
  id: string,
  signal?: AbortSignal,
): Promise<HandoverHistoryEntry[]> {
  const { handoverHistory } = await epsGraphql<{
    handoverHistory: HandoverHistoryEntry[];
  }>(
    `query HandoverHistory($handoverId: UUID!) {
      handoverHistory(handoverId: $handoverId) {
        id handoverId actorUserId actorDisplayName action note
        fromStatus toStatus createdAt
      }
    }`,
    { handoverId: id },
    signal,
  );
  return handoverHistory;
}
