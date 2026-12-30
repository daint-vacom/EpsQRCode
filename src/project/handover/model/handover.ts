import type { MaterialCondition } from '@/project/materials/model/material';

export type HandoverType = 'transfer' | 'loan' | 'return';
export type HandoverStatus =
  | 'draft'
  | 'pending'
  | 'completed'
  | 'rejected'
  | 'cancelled';
export type HandoverMode =
  | 'standard'
  | 'warehouse_allocation'
  | 'warehouse_request';
export type HandoverPartyKind = 'eps' | 'external' | 'warehouse' | 'other';

export interface HandoverPartySnapshot {
  id: string | null;
  code: string;
  name: string;
  type: 'department' | 'team' | 'person' | 'external' | 'other' | 'warehouse';
  isHandoverCustom?: boolean;
  phone?: string | null;
  email?: string | null;
  representativeName?: string | null;
  handoverScopePartyId?: string | null;
  scopePartyId?: string | null;
  externalOrganizationId?: string | null;
  warehouseId?: string | null;
  sourceType?: string | null;
  sourceId?: string | null;
  departmentId?: string | null;
  departmentSourceId?: string | null;
  departmentCode?: string | null;
  departmentName?: string | null;
  teamId?: string | null;
  teamSourceId?: string | null;
  teamCode?: string | null;
  teamName?: string | null;
  employeeId?: string | null;
  employeeSourceId?: string | null;
  employeeCode?: string | null;
  employeeName?: string | null;
  catalogPartyId?: string | null;
  canRepresent?: boolean;
}

export interface HandoverRepresentativeSnapshot {
  userId: string | null;
  displayName: string;
}

export interface HandoverItem {
  id: string;
  materialId: string;
  senderGroupId: string;
  receiverGroupId: string | null;
  modelId: string | null;
  onwardRecipientPartyId: string | null;
  onwardRecipientPartyName?: string | null;
  materialCode: string;
  materialName: string;
  modelCode: string;
  modelName: string;
  serialNumber: string | null;
  condition: MaterialCondition;
  note: string | null;
  senderCondition: MaterialCondition;
  senderNote?: string | null;
  receiverOutcome: 'pending' | 'received' | 'not_received';
}

export interface HandoverAttachment {
  id: string;
  fileId: string;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface HandoverDocument {
  id: string;
  code: string;
  type: HandoverType;
  status: HandoverStatus;
  warehouseApproved?: boolean;
  mode: HandoverMode;
  receiptId: string | null;
  senderParty: HandoverPartySnapshot;
  recipientParty: HandoverPartySnapshot;
  senderRepresentative: HandoverRepresentativeSnapshot | null;
  recipientRepresentative: HandoverRepresentativeSnapshot | null;
  recipientHasQrAccount: boolean;
  senderCanRepresent?: boolean;
  recipientCanRepresent?: boolean;
  reversesHandoverId?: string | null;
  plannedDate: string | null;
  dueDate: string | null;
  note: string | null;
  items: HandoverItem[];
  onwardHandovers?: Array<{
    id: string;
    code: string;
    status: HandoverStatus;
    recipientPartyId: string;
  }>;
  originHandoverId?: string | null;
  attachments: HandoverAttachment[];
  version: number;
  createdBy: string;
  confirmedBy: string | null;
  createdAt: Date;
  completedAt: Date | null;
}

/** Đơn vị ngoài không có tài khoản: ADMIN hoàn tất, bên nhận không ký. */
export function isExternalAllocation(
  document: Pick<HandoverDocument, 'mode' | 'recipientParty'>,
) {
  return (
    document.mode === 'warehouse_allocation' &&
    document.recipientParty.type === 'external'
  );
}

export interface HandoverItemInput {
  materialId: string;
  groupId: string;
  condition: MaterialCondition;
  note: string;
}

export interface WarehouseHandoverSaveInput {
  id: string | null;
  values: {
    mode: Exclude<HandoverMode, 'standard'>;
    warehouseId: string;
    recipientPartyId: string;
    receiptId: string | null;
    plannedDate: string;
    note: string;
    items: HandoverItemInput[];
    attachmentFileIds: string[];
    expectedVersion?: number;
  };
}

export interface HandoverFormValues {
  type: HandoverType;
  senderPartyId: string;
  recipientPartyId: string;
  senderPartyKind: HandoverPartyKind;
  recipientPartyKind: HandoverPartyKind;
  senderPartyCode: string;
  recipientPartyCode: string;
  senderPartyName: string;
  recipientPartyName: string;
  senderPartyPhone: string;
  recipientPartyPhone: string;
  senderPartyEmail: string;
  recipientPartyEmail: string;
  senderRepresentativeName: string;
  recipientRepresentativeName: string;
  senderPartyScopePartyId: string;
  recipientPartyScopePartyId: string;
  senderRepresentativeUserId: string | null;
  recipientRepresentativeUserId: string | null;
  plannedDate: string;
  dueDate: string;
  note: string;
  items: HandoverItemInput[];
  attachmentFileIds: string[];
  expectedVersion?: number;
  reverseFromHandoverId?: string | null;
}

export type HandoverAction = 'send' | 'confirm' | 'reject' | 'cancel';
export interface HandoverActionInput {
  id: string;
  action: HandoverAction;
  expectedVersion: number;
  note?: string;
  itemResults?: Array<{
    materialId: string;
    groupId: string;
    outcome: 'received' | 'not_received';
    condition: MaterialCondition;
    note: string;
    onwardRecipientPartyId: string | null;
  }>;
}

export interface HandoverHistoryEntry {
  id: string;
  handoverId: string;
  actorUserId: string | null;
  actorDisplayName: string | null;
  action:
    | 'created'
    | 'updated'
    | 'sent'
    | 'warehouse_approved'
    | 'warehouse_approval_invalidated'
    | 'confirmed'
    | 'confirmed_offline'
    | 'rejected'
    | 'cancelled';
  note: string | null;
  fromStatus: HandoverStatus | null;
  toStatus: HandoverStatus;
  createdAt: Date;
}

export interface HandoverListFilters {
  relationship?: 'relatedToMe' | 'needsAction';
  search?: string;
  type?: HandoverType;
  status?: HandoverStatus;
  page?: number;
  pageSize?: number;
  senderPartyId?: string;
  recipientPartyId?: string;
  materialId?: string;
  receiptId?: string;
  dateFrom?: string;
  dateTo?: string;
  filter?: {
    conjunction: 'and' | 'or';
    rules: unknown[];
  };
}

export interface HandoverListResult {
  items: HandoverDocument[];
  total: number;
  page: number;
  pageSize: number;
}

export interface HandoverFilterSummary {
  relatedToMe?: number;
  needsAction?: number;
  total: number;
  draft: number;
  pending: number;
  completed: number;
  rejected: number;
  cancelled: number;
  transfer: number;
  loan: number;
  return: number;
}
