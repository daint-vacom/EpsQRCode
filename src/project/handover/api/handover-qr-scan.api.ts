import { resolveListMaterialImages } from '@/project/materials/api/materials.api';
import type {
  Material,
  MaterialListFilters,
} from '@/project/materials/model/material';
import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';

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

async function request<T>(promise: Promise<unknown>): Promise<T> {
  return (await promise) as T;
}

async function resolveScanMaterialResult(
  raw: HandoverScanMaterialResult,
): Promise<HandoverScanMaterialResult> {
  if (!raw.material) return raw;
  const [resolved] = await resolveListMaterialImages([raw.material]);
  return {
    ...raw,
    material: resolved ?? raw.material,
  };
}

export async function lookupHandoverScanMaterial(
  materialId: string,
  filters: Omit<MaterialListFilters, 'search' | 'page' | 'pageSize'> = {},
  allowReservedByHandoverId?: string,
): Promise<HandoverScanMaterialResult> {
  assertSupabaseConfigured();
  const result = await request<HandoverScanMaterialResult>(
    supabaseApi.post('/rpc/get_handover_scan_material', {
      p_material_id: materialId,
      p_filters: filters,
      p_allow_reserved_by_handover_id: allowReservedByHandoverId ?? null,
    }),
  );
  return resolveScanMaterialResult(result);
}

export async function lookupHandoverScanMaterialByCode(
  code: string,
  filters: Omit<MaterialListFilters, 'search' | 'page' | 'pageSize'> = {},
  allowReservedByHandoverId?: string,
): Promise<HandoverScanMaterialResult> {
  assertSupabaseConfigured();
  const result = await request<HandoverScanMaterialResult>(
    supabaseApi.post('/rpc/lookup_handover_scan_material_by_code', {
      p_code: code,
      p_filters: filters,
      p_allow_reserved_by_handover_id: allowReservedByHandoverId ?? null,
    }),
  );
  return resolveScanMaterialResult(result);
}

export async function createHandoverQrScanSession(input: {
  handoverId?: string | null;
  mode: HandoverQrScanMode;
  context?: HandoverQrScanSessionDetail['context'];
}): Promise<HandoverQrScanSession> {
  assertSupabaseConfigured();
  return request<HandoverQrScanSession>(
    supabaseApi.post('/rpc/create_handover_qr_scan_session', {
      p_handover_id: input.handoverId ?? null,
      p_mode: input.mode,
      p_context: input.context ?? {},
    }),
  );
}

export async function syncHandoverQrScanMaterials(
  sessionId: string,
  materialIds: readonly string[],
): Promise<boolean> {
  assertSupabaseConfigured();
  return request<boolean>(
    supabaseApi.post('/rpc/sync_handover_qr_scan_materials', {
      p_session_id: sessionId,
      p_material_ids: [...new Set(materialIds)],
    }),
  );
}

export async function loadHandoverQrScanSessionByToken(
  token: string,
): Promise<HandoverQrScanSessionDetail> {
  assertSupabaseConfigured();
  return request<HandoverQrScanSessionDetail>(
    supabaseApi.post('/rpc/get_handover_qr_scan_session_by_token', {
      p_token: token,
    }),
  );
}

export async function submitHandoverQrScanEvent(input: {
  token: string;
  materialId?: string;
  materialCode?: string;
}): Promise<HandoverQrScanSubmitResult> {
  assertSupabaseConfigured();
  return request<HandoverQrScanSubmitResult>(
    supabaseApi.post('/rpc/submit_handover_qr_scan_event', {
      p_token: input.token,
      p_material_id: input.materialId ?? null,
      p_material_code: input.materialCode ?? null,
    }),
  );
}

export async function pollHandoverQrScanEvents(
  sessionId: string,
  afterSeq: number,
  signal?: AbortSignal,
): Promise<HandoverQrScanPollResult> {
  assertSupabaseConfigured();
  const result = await request<HandoverQrScanPollResult>(
    supabaseApi.post(
      '/rpc/poll_handover_qr_scan_events',
      {
        p_session_id: sessionId,
        p_after_seq: afterSeq,
      },
      { signal },
    ),
  );
  const acceptedMaterials = result.events
    .map((event) => event.material)
    .filter((material): material is Material => Boolean(material));
  if (!acceptedMaterials.length) return result;

  const resolvedMaterials = await resolveListMaterialImages(acceptedMaterials);
  const resolvedById = new Map(
    resolvedMaterials.map((material) => [material.id, material]),
  );
  return {
    ...result,
    events: result.events.map((event) =>
      event.material
        ? {
            ...event,
            material: resolvedById.get(event.material.id) ?? event.material,
          }
        : event,
    ),
  };
}

export async function closeHandoverQrScanSession(
  sessionId: string,
): Promise<boolean> {
  assertSupabaseConfigured();
  return request<boolean>(
    supabaseApi.post('/rpc/close_handover_qr_scan_session', {
      p_session_id: sessionId,
    }),
  );
}
