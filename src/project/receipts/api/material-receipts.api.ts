import {
  epsApi,
  epsGraphql,
  loadEpsPage,
  toEpsFilter,
  uploadEpsFile,
} from '@/features/eps/api/eps-api-client';
import { toEpsImages } from '@/project/material-models/api/material-models.api';
import { toEpsInspectionConfig } from '@/project/material-safety-inspections/api/safety-inspection-type-configs.api';
import {
  fromEpsChecklist,
  type EpsChecklistGroup,
} from '@/project/material-safety-inspections/model/safety-inspection-checklist';
import { toEpsMaterialValues } from '@/project/materials/api/materials.api';
import type { MaterialImageDraft } from '@/project/materials/model/material';
import type { ApiError } from '@/types/api.types';
import { env } from '@/config/env';
import { getStorageItem, setStorageItem } from '@/lib/storage';
import type {
  MaterialReceipt,
  MaterialReceiptFilterSummary,
  MaterialReceiptHistoryEntry,
  MaterialReceiptInlineUpdatePreview,
  MaterialReceiptItemsResult,
  MaterialReceiptLineInput,
  MaterialReceiptListFilters,
  MaterialReceiptListResult,
  MaterialReceiptRepresentative,
  MaterialReceiptRepresentativeInput,
  MaterialReceiptRequestListResult,
  MaterialReceiptSelectResult,
} from '../model/material-receipt';

/** File lớn chạy hơn 15 giây, có thể vượt mức mặc định 30 giây. */
const IMPORT_TIMEOUT_MS = 5 * 60_000;

const RECEIPT_FIELDS = `
  id code status warehouseId warehouse { id code name type } note receivedOn
  version createdBy confirmedBy completedBy createdAt confirmedAt completedAt
  updatedAt totalItems receivedItems pendingAllocationItems allocationsClosed
  requestRegistrationScope requestRegistrationPartyIds
`;

const RECEIPT_QUERY = `
  query MaterialReceipt($id: UUID!) {
    materialReceipt(id: $id) {
      ${RECEIPT_FIELDS}
      lines {
        id modelId externalCode quantity sortOrder receivingPartyId
        specificationOverrides specificationOverrideLabels representative
        model {
          id code name groupId requiresInspection externalCodes
          specifications { id dataType name isList isPublic values valueLabels }
        }
        items {
          id materialId serialNumber condition conditionNote note status
          voidReason material currentSpecificationOverrides
          currentSpecificationOverrideLabels
        }
      }
    }
  }
`;

export function loadMaterialReceipts(
  { page, pageSize, ...filters }: MaterialReceiptListFilters = {},
  signal?: AbortSignal,
): Promise<MaterialReceiptListResult> {
  return loadEpsPage<MaterialReceipt>(
    `query MaterialReceipts($filter: MaterialReceiptListFilters, $first: Int, $skip: Int) {
      materialReceipts(filter: $filter, first: $first, skip: $skip) {
        nodes { ${RECEIPT_FIELDS} }
        totalCount
      }
    }`,
    { filter: toEpsFilter({ ...filters, search: filters.search?.trim() }) },
    { page, pageSize },
    signal,
  );
}

export function loadAvailableMaterialReceiptRequests(
  filters: { search?: string; page?: number; pageSize?: number } = {},
  signal?: AbortSignal,
): Promise<MaterialReceiptRequestListResult> {
  return loadEpsPage<MaterialReceipt>(
    `query AvailableMaterialReceiptRequests($filter: MaterialReceiptRequestFilterDtoInput, $first: Int, $skip: Int) {
      availableMaterialReceiptRequests(filter: $filter, first: $first, skip: $skip) {
        nodes { ${RECEIPT_FIELDS} }
        totalCount
      }
    }`,
    { filter: { search: filters.search?.trim() || null } },
    filters,
    signal,
  );
}

export function loadMaterialReceiptOptions(
  filters: {
    search?: string;
    statuses?: Array<'draft' | 'handover'>;
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal,
): Promise<MaterialReceiptSelectResult> {
  return loadEpsPage(
    `query IncompleteMaterialReceiptOptions($filter: MaterialReceiptOptionFilterDtoInput, $first: Int, $skip: Int) {
      incompleteMaterialReceiptOptions(filter: $filter, first: $first, skip: $skip) {
        nodes { id code status warehouseId warehouseCode warehouseName createdAt }
        totalCount
      }
    }`,
    {
      filter: {
        search: filters.search?.trim() || null,
        statuses: filters.statuses ?? null,
      },
    },
    filters,
    signal,
  );
}

export async function loadMaterialReceiptFilterSummary(
  filters: {
    search?: string;
    warehouseId?: string;
    filter?: MaterialReceiptListFilters['filter'];
  } = {},
  signal?: AbortSignal,
): Promise<MaterialReceiptFilterSummary> {
  const { materialReceiptFilterSummary } = await epsGraphql<{
    materialReceiptFilterSummary: MaterialReceiptFilterSummary;
  }>(
    `query MaterialReceiptFilterSummary($search: String, $warehouseId: UUID, $filter: FilterGroupInput) {
      materialReceiptFilterSummary(search: $search, warehouseId: $warehouseId, filter: $filter) {
        total draft handover completed cancelled relatedToMe needsAction
      }
    }`,
    {
      search: filters.search?.trim() || null,
      warehouseId: filters.warehouseId || null,
      filter: filters.filter ?? null,
    },
    signal,
  );
  return materialReceiptFilterSummary;
}

type EpsRepresentative = {
  id: string;
  materialValues: Record<string, unknown> & {
    safetyInspectionChecklistOverride?: EpsChecklistGroup[] | null;
    inspectionConfigs?: Array<
      Record<string, unknown> & {
        checklist: EpsChecklistGroup[] | null;
        checklistMode: string | null;
      }
    > | null;
  };
  images: Array<{
    fileId: string | null;
    externalUrl: string | null;
    isCover: boolean;
  }>;
  publicDisplaySettings: MaterialReceiptRepresentative['publicDisplaySettings'];
  publicSpecificationSettings: Record<string, boolean>;
};

/** BE lưu JSON thô: ảnh chỉ có `fileId`, ô trống là `null`, không có mã và chủ sở hữu. */
function fromEpsRepresentative({
  materialValues,
  images,
  ...representative
}: EpsRepresentative): MaterialReceiptRepresentative {
  const {
    safetyInspectionChecklistOverride,
    inspectionConfigs,
    unitPriceOverride = null,
    ...values
  } = materialValues;
  return {
    ...representative,
    materialValues: {
      code: '',
      ownerPartyId: '',
      nameOverride: '',
      descriptionOverride: '',
      serialNumber: '',
      note: '',
      placedIntoServiceDate: '',
      manufacturedDate: '',
      expiryDate: '',
      capitalSourceId: '',
      // Bỏ ô `null` để giữ giá trị trống của form ở trên.
      ...Object.fromEntries(
        Object.entries(values).filter(([, value]) => value !== null),
      ),
      unitPriceOverride,
      safetyInspectionChecklistOverride: fromEpsChecklist(
        safetyInspectionChecklistOverride ?? [],
      ),
      ...(inspectionConfigs
        ? {
            inspectionConfigs: inspectionConfigs.map(
              ({ checklist, checklistMode, ...config }) => ({
                ...config,
                scopeKind: 'material',
                scopeId: '',
                removed: checklistMode === 'remove',
                checklist: checklist && fromEpsChecklist(checklist),
              }),
            ),
          }
        : {}),
    } as MaterialReceiptRepresentative['materialValues'],
    images: images.map((image, sortOrder) => ({
      ...image,
      id: `${representative.id}-${sortOrder}`,
      sortOrder,
      url: image.fileId
        ? `${env.apiUrl}/files/${image.fileId}`
        : (image.externalUrl ?? ''),
    })),
  };
}

export async function loadMaterialReceipt(
  id: string,
  signal?: AbortSignal,
): Promise<MaterialReceipt> {
  const { materialReceipt } = await epsGraphql<{
    materialReceipt:
      | (Omit<MaterialReceipt, 'lines'> & {
          lines: Array<
            Omit<MaterialReceipt['lines'][number], 'representative'> & {
              representative: EpsRepresentative | null;
            }
          >;
        })
      | null;
  }>(RECEIPT_QUERY, { id }, signal);
  if (!materialReceipt) throw new Error('Không tìm thấy phiếu nhập.');
  return {
    ...materialReceipt,
    lines: materialReceipt.lines.map((line) => ({
      ...line,
      representative:
        line.representative && fromEpsRepresentative(line.representative),
    })),
  };
}

// Mỗi File chỉ tải lên một lần: preview và apply, hay lần gửi lại, phải dùng cùng fileId.
const uploadedImageIds = new WeakMap<File, Promise<string>>();

function uploadImageOnce(file: File) {
  let fileId = uploadedImageIds.get(file);
  if (!fileId) {
    fileId = uploadEpsFile(file, 'material-image').then(({ id }) => id);
    uploadedImageIds.set(file, fileId);
    fileId.catch(() => uploadedImageIds.delete(file));
  }
  return fileId;
}

async function toEpsRepresentative({
  materialValues,
  images,
  publicDisplaySettings,
  publicSpecificationSettings,
}: MaterialReceiptRepresentativeInput) {
  const uploaded: MaterialImageDraft[] = [];
  for (const image of images) {
    uploaded.push(
      image.file && !image.isModelImage
        ? {
            ...image,
            file: undefined,
            fileId: await uploadImageOnce(image.file),
          }
        : image,
    );
  }
  return {
    materialValues: {
      ...toEpsMaterialValues(materialValues),
      modelId: materialValues.modelId,
      inspectionConfigs: materialValues.inspectionConfigs?.map(
        toEpsInspectionConfig,
      ),
    },
    images: await toEpsImages(uploaded, 'material-image'),
    publicDisplaySettings,
    publicSpecificationSettings,
  };
}

function toEpsLines(lines: MaterialReceiptLineInput[]) {
  return Promise.all(
    lines.map(async ({ representative, ...line }) => ({
      ...line,
      ...(representative
        ? { representative: await toEpsRepresentative(representative) }
        : {}),
    })),
  );
}

export async function saveMaterialReceipt(
  id: string | null,
  values: {
    warehouseId: string;
    note: string;
    receivedOn: string;
    requestRegistrationScope: 'all' | 'selected';
    requestRegistrationPartyIds: string[];
    expectedVersion?: number;
    lines: MaterialReceiptLineInput[];
  },
): Promise<string> {
  const body = { ...values, lines: await toEpsLines(values.lines) };
  const receipt = id
    ? await epsApi.put<{ id: string }>(`/material-receipts/${id}`, body)
    : await epsApi.post<{ id: string }>('/material-receipts', body);
  return receipt.id;
}

type MaterialReceiptExcelLineInput = MaterialReceiptLineInput & {
  receivingPartyId: string | null;
  items: Array<
    MaterialReceiptLineInput['items'][number] & {
      code?: string;
      linkedCodes: Array<{ label: string; value: string }>;
    }
  >;
};

export interface MaterialReceiptExcelImportValues {
  warehouseId: string;
  note: string;
  receivedOn: string;
  requestRegistrationScope: 'all' | 'selected';
  requestRegistrationPartyIds: string[];
  lines: MaterialReceiptExcelLineInput[];
}

const inMemoryReceiptImportRequestIds = new Map<string, string>();

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), (value) =>
    value.toString(16).padStart(2, '0'),
  ).join('');
}

async function materialReceiptImportFingerprint(
  values: MaterialReceiptExcelImportValues,
) {
  const lines = await Promise.all(
    values.lines.map(async (line) => ({
      ...line,
      representative: line.representative
        ? {
            ...line.representative,
            images: await Promise.all(
              line.representative.images.map(async (image) => ({
                fileId: image.fileId ?? null,
                externalUrl: image.externalUrl ?? null,
                isCover: image.isCover,
                isModelImage: image.isModelImage ?? false,
                fileName: image.file?.name ?? null,
                fileHash: image.file
                  ? toHex(
                      await crypto.subtle.digest(
                        'SHA-256',
                        await image.file.arrayBuffer(),
                      ),
                    )
                  : null,
              })),
            ),
          }
        : undefined,
    })),
  );
  const bytes = new TextEncoder().encode(JSON.stringify({ ...values, lines }));
  return toHex(await crypto.subtle.digest('SHA-256', bytes));
}

/** Lỗi mạng, timeout, 408, 425, 429 và 5xx có thể đã tạo phiếu: giữ requestId. */
function isDefinitiveClientFailure(error: unknown) {
  const status = (error as Partial<ApiError> | null)?.status;
  return Boolean(
    status &&
    status >= 400 &&
    status < 500 &&
    ![408, 425, 429].includes(status),
  );
}

/** Lưu, xác nhận và phân bổ phiếu nhập từ Excel trong một request idempotent. */
export async function importMaterialReceiptFromExcel(
  actorUserId: string,
  values: MaterialReceiptExcelImportValues,
): Promise<string> {
  const fingerprint = await materialReceiptImportFingerprint(values);
  const requestStorageKey = `material-receipt-excel-request:${actorUserId}:${fingerprint}`;
  let requestId =
    getStorageItem<string>(requestStorageKey) ??
    inMemoryReceiptImportRequestIds.get(requestStorageKey);
  if (!requestId) {
    requestId = crypto.randomUUID();
    inMemoryReceiptImportRequestIds.set(requestStorageKey, requestId);
    setStorageItem(requestStorageKey, requestId);
  }
  const forgetRequestId = () => {
    try {
      globalThis.localStorage.removeItem(requestStorageKey);
    } catch {
      // Kết quả của BE mới là chuẩn, không xóa được thì thôi.
    }
    inMemoryReceiptImportRequestIds.delete(requestStorageKey);
  };

  const body = {
    requestId,
    values: { ...values, lines: await toEpsLines(values.lines) },
  };
  try {
    const receipt = await epsApi.post<{ id: string }>(
      '/material-receipts/import',
      body,
      { timeout: IMPORT_TIMEOUT_MS },
    );
    forgetRequestId();
    return receipt.id;
  } catch (error) {
    if (isDefinitiveClientFailure(error)) forgetRequestId();
    throw error;
  }
}

export async function saveMaterialReceiptRepresentative(input: {
  receiptId: string;
  lineId: string;
  expectedVersion: number;
  representative: MaterialReceiptRepresentativeInput;
  reason?: string;
}): Promise<string> {
  await epsApi.put(
    `/material-receipts/${input.receiptId}/lines/${input.lineId}/representative`,
    {
      expectedVersion: input.expectedVersion,
      reason: input.reason ?? null,
      representative: await toEpsRepresentative(input.representative),
    },
  );
  return input.receiptId;
}

export async function actOnMaterialReceipt({
  id,
  action,
  expectedVersion,
  reason,
}: {
  id: string;
  action: 'confirm' | 'complete' | 'reopen' | 'cancel';
  expectedVersion: number;
  reason?: string;
}): Promise<string> {
  await epsApi.post(`/material-receipts/${id}/${action}`, {
    expectedVersion,
    reason: reason || null,
  });
  return id;
}

export async function deleteMaterialReceipt(input: {
  id: string;
  expectedVersion: number;
}): Promise<string> {
  await epsApi.delete(
    `/material-receipts/${input.id}?expectedVersion=${input.expectedVersion}`,
  );
  return input.id;
}

export async function loadMaterialReceiptHistory(
  id: string,
  signal?: AbortSignal,
): Promise<MaterialReceiptHistoryEntry[]> {
  const { materialReceiptHistory } = await epsGraphql<{
    materialReceiptHistory: MaterialReceiptHistoryEntry[];
  }>(
    `query MaterialReceiptHistory($receiptId: UUID!) {
      materialReceiptHistory(receiptId: $receiptId) {
        id actorUserId actorDisplayName action reason fromStatus toStatus
        createdAt beforeState afterState
      }
    }`,
    { receiptId: id },
    signal,
  );
  return materialReceiptHistory;
}

export function loadMaterialReceiptItems(
  id: string,
  filters: { page: number; pageSize: number; status?: string; search?: string },
  signal?: AbortSignal,
): Promise<MaterialReceiptItemsResult> {
  return loadEpsPage(
    `query MaterialReceiptItems($receiptId: UUID!, $filter: MaterialReceiptItemListFilters, $first: Int, $skip: Int) {
      materialReceiptItems(receiptId: $receiptId, filter: $filter, first: $first, skip: $skip) {
        nodes {
          id receiptId lineId materialId materialCode materialName modelCode
          modelName serialNumber condition conditionNote note status voidReason
          receiverOutcome
        }
        totalCount
      }
    }`,
    {
      receiptId: id,
      filter: {
        search: filters.search?.trim() || null,
        status: filters.status || null,
      },
    },
    filters,
    signal,
  );
}

export async function previewMaterialReceiptInlineUpdate(input: {
  id: string;
  expectedVersion: number;
  warehouseId: string;
  lines: MaterialReceiptLineInput[];
}): Promise<MaterialReceiptInlineUpdatePreview> {
  const { materialReceiptInlineUpdatePreview } = await epsGraphql<{
    materialReceiptInlineUpdatePreview: MaterialReceiptInlineUpdatePreview;
  }>(
    `query MaterialReceiptInlineUpdatePreview($id: UUID!, $expectedVersion: Int!, $warehouseId: UUID!, $lines: Any!) {
      materialReceiptInlineUpdatePreview(id: $id, expectedVersion: $expectedVersion, warehouseId: $warehouseId, lines: $lines) {
        basePreviewToken warehouseId warehouseChanged receiptId receiptVersion
        previewToken addCount removeCount
        removedItems { id materialId code }
        affectedHandovers { id code status version }
        blockedItems { receiptItemId materialId code reason }
      }
    }`,
    { ...input, lines: await toEpsLines(input.lines) },
  );
  return materialReceiptInlineUpdatePreview;
}

export async function applyMaterialReceiptInlineUpdate({
  id,
  lines,
  ...input
}: {
  id: string;
  expectedVersion: number;
  previewToken: string;
  warehouseId: string;
  note: string;
  receivedOn: string;
  lines: MaterialReceiptLineInput[];
  requestRegistrationScope: 'all' | 'selected';
  requestRegistrationPartyIds: string[];
  cancelHandoverIds: string[];
}): Promise<string> {
  await epsApi.post(`/material-receipts/${id}/inline-updates`, {
    ...input,
    lines: await toEpsLines(lines),
  });
  return id;
}
