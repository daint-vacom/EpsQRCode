import { epsApi, epsGraphql } from '@/features/eps/api/eps-api-client';
import {
  fromEpsMaterial,
  MATERIAL_FRAGMENT,
  toEpsMaterialFilter,
  type EpsMaterial,
} from '@/project/materials/api/materials.api';
import type {
  Material,
  MaterialListFilters,
} from '@/project/materials/model/material';

export type HandoverQrScanMode = 'sender_add' | 'receiver_verify';
export type HandoverQrScanSessionStatus = 'active' | 'closed' | 'expired';
export type HandoverQrScanEventStatus = 'accepted' | 'duplicate' | 'rejected';

export interface HandoverScanMaterialResult {
  accepted: boolean;
  message: string | null;
  material: Material | null;
}

export interface HandoverQrScanSession {
  sessionId: string;
  token: string;
  mode: HandoverQrScanMode;
  handoverId: string | null;
  status: HandoverQrScanSessionStatus;
  expiresAt: Date;
}

export interface HandoverQrScanEvent {
  seq: number;
  materialId: string;
  materialCode: string | null;
  materialName: string | null;
  status?: HandoverQrScanEventStatus;
  accepted: boolean;
  message: string | null;
  createdAt: Date;
  material?: Material | null;
}

export interface HandoverQrScanSessionDetail {
  sessionId: string;
  token: string;
  mode: HandoverQrScanMode;
  handoverId: string | null;
  handoverCode: string | null;
  context: {
    handoverCode?: string | null;
    materialFilters?: Omit<MaterialListFilters, 'search' | 'page' | 'pageSize'>;
    allowReservedByHandoverId?: string | null;
    existingMaterialIds?: string[];
  };
  status: HandoverQrScanSessionStatus;
  expiresAt: Date;
  recentEvents: HandoverQrScanEvent[];
}

export interface HandoverQrScanSubmitResult {
  seq?: number;
  status?: HandoverQrScanEventStatus;
  accepted: boolean;
  sessionStatus: HandoverQrScanSessionStatus;
  materialId?: string | null;
  materialCode?: string | null;
  materialName?: string | null;
  message: string | null;
  createdAt?: Date;
}

export interface HandoverQrScanPollResult {
  sessionId: string;
  status: HandoverQrScanSessionStatus;
  expiresAt: Date;
  events: HandoverQrScanEvent[];
}

type ScanFilters = Omit<MaterialListFilters, 'search' | 'page' | 'pageSize'>;

async function lookupScanMaterial(
  target: { materialId?: string; code?: string },
  filters: ScanFilters,
  allowReservedByHandoverId?: string,
): Promise<HandoverScanMaterialResult> {
  const { handoverScanMaterial } = await epsGraphql<{
    handoverScanMaterial: Omit<HandoverScanMaterialResult, 'material'> & {
      material: EpsMaterial | null;
    };
  }>(
    `query HandoverScanMaterial(
      $materialId: UUID
      $code: String
      $filter: MaterialListFilters
    ) {
      handoverScanMaterial(
        materialId: $materialId
        code: $code
        filter: $filter
      ) {
        accepted message
        material { ...MaterialFields }
      }
    }
    ${MATERIAL_FRAGMENT}`,
    {
      ...target,
      filter: {
        ...toEpsMaterialFilter(filters),
        allowReservedByHandoverId: allowReservedByHandoverId || null,
      },
    },
  );
  const { material } = handoverScanMaterial;
  return {
    ...handoverScanMaterial,
    material: material && fromEpsMaterial(material),
  };
}

export function lookupHandoverScanMaterial(
  materialId: string,
  filters: ScanFilters = {},
  allowReservedByHandoverId?: string,
): Promise<HandoverScanMaterialResult> {
  return lookupScanMaterial({ materialId }, filters, allowReservedByHandoverId);
}

export function lookupHandoverScanMaterialByCode(
  code: string,
  filters: ScanFilters = {},
  allowReservedByHandoverId?: string,
): Promise<HandoverScanMaterialResult> {
  return lookupScanMaterial({ code }, filters, allowReservedByHandoverId);
}

export function createHandoverQrScanSession(input: {
  handoverId?: string | null;
  mode: HandoverQrScanMode;
  context?: HandoverQrScanSessionDetail['context'];
}): Promise<HandoverQrScanSession> {
  const context = input.context ?? {};
  return epsApi.post<HandoverQrScanSession>('/handover-qr-sessions', {
    handoverId: input.handoverId || null,
    mode: input.mode,
    context: {
      materialFilters:
        context.materialFilters && toEpsMaterialFilter(context.materialFilters),
      allowReservedByHandoverId: context.allowReservedByHandoverId || null,
      existingMaterialIds: context.existingMaterialIds ?? [],
    },
  });
}

export async function syncHandoverQrScanMaterials(
  sessionId: string,
  materialIds: readonly string[],
): Promise<boolean> {
  await epsApi.put(`/handover-qr-sessions/${sessionId}/materials`, {
    materialIds: [...new Set(materialIds)],
  });
  return true;
}

const SCAN_EVENT_FIELDS =
  'seq materialId materialCode materialName status accepted message createdAt';

export async function loadHandoverQrScanSessionByToken(
  token: string,
): Promise<HandoverQrScanSessionDetail> {
  const { handoverQrScanSession } = await epsGraphql<{
    handoverQrScanSession: Omit<HandoverQrScanSessionDetail, 'token'>;
  }>(
    `query HandoverQrScanSession($token: String!) {
      handoverQrScanSession(token: $token) {
        sessionId mode handoverId handoverCode status expiresAt
        context { handoverCode existingMaterialIds }
        recentEvents { ${SCAN_EVENT_FIELDS} }
      }
    }`,
    { token },
  );
  return { ...handoverQrScanSession, token };
}

export function submitHandoverQrScanEvent(input: {
  token: string;
  materialId?: string;
  materialCode?: string;
}): Promise<HandoverQrScanSubmitResult> {
  return epsApi.post<HandoverQrScanSubmitResult>(
    '/handover-qr-sessions/scans',
    input,
  );
}

export async function pollHandoverQrScanEvents(
  sessionId: string,
  afterSeq: number,
  signal?: AbortSignal,
): Promise<HandoverQrScanPollResult> {
  const { handoverQrScanEvents } = await epsGraphql<{
    handoverQrScanEvents: Omit<HandoverQrScanPollResult, 'events'> & {
      events: (Omit<HandoverQrScanEvent, 'material'> & {
        material: EpsMaterial | null;
      })[];
    };
  }>(
    `query HandoverQrScanEvents($sessionId: UUID!, $afterSeq: Int) {
      handoverQrScanEvents(sessionId: $sessionId, afterSeq: $afterSeq) {
        sessionId status expiresAt
        events { ${SCAN_EVENT_FIELDS} material { ...MaterialFields } }
      }
    }
    ${MATERIAL_FRAGMENT}`,
    { sessionId, afterSeq },
    signal,
  );
  return {
    ...handoverQrScanEvents,
    events: handoverQrScanEvents.events.map((event) => ({
      ...event,
      material: event.material && fromEpsMaterial(event.material),
    })),
  };
}

export async function closeHandoverQrScanSession(
  sessionId: string,
): Promise<boolean> {
  await epsApi.post(`/handover-qr-sessions/${sessionId}/close`);
  return true;
}
