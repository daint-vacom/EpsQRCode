import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  SafetyInspectionTypeCatalogInput,
  SafetyInspectionTypeCatalogItem,
} from '../model/safety-inspection-type-catalog';

async function request<T>(promise: Promise<unknown>): Promise<T> {
  return (await promise) as T;
}

export async function loadSafetyInspectionTypeCatalog(
  signal?: AbortSignal,
): Promise<SafetyInspectionTypeCatalogItem[]> {
  assertSupabaseConfigured();
  return request<Array<Record<string, unknown>>>(
    supabaseApi.get('/material_safety_inspection_types', {
      params: {
        select: 'id,code,name,archived_at,is_system',
        catalog_type_id: 'is.null',
        order: 'name.asc,id.asc',
      },
      signal,
    }),
  ).then((rows) =>
    rows.map((row) => ({
      id: String(row.id),
      code: String(row.code ?? ''),
      name: String(row.name),
      archivedAt: (row.archived_at as Date | null) ?? null,
      isSystem: row.is_system === true,
    })),
  );
}

export async function saveSafetyInspectionTypeCatalogItem(
  input: SafetyInspectionTypeCatalogInput,
): Promise<SafetyInspectionTypeCatalogItem> {
  assertSupabaseConfigured();
  const payload = {
    code: input.code.trim(),
    name: input.name.trim(),
  };
  const rows = await request<Array<Record<string, unknown>>>(
    input.id
      ? supabaseApi.patch('/material_safety_inspection_types', payload, {
          params: {
            id: `eq.${input.id}`,
            catalog_type_id: 'is.null',
            is_system: 'eq.false',
            select: 'id,code,name,archived_at,is_system',
          },
          headers: { Prefer: 'return=representation' },
        })
      : supabaseApi.post('/material_safety_inspection_types', payload, {
          params: {
            catalog_type_id: 'is.null',
            select: 'id,code,name,archived_at,is_system',
          },
          headers: { Prefer: 'return=representation' },
        }),
  );
  const row = rows[0];
  if (!row) {
    throw new Error(
      input.id
        ? 'Không tìm thấy loại kiểm định để cập nhật.'
        : 'Không thể tạo loại kiểm định.',
    );
  }
  return {
    id: String(row.id),
    code: String(row.code ?? ''),
    name: String(row.name),
    archivedAt: (row.archived_at as Date | null) ?? null,
    isSystem: row.is_system === true,
  };
}

export async function archiveSafetyInspectionTypeCatalogItem(
  id: string,
): Promise<void> {
  assertSupabaseConfigured();
  const rows = await request<Array<Record<string, unknown>>>(
    supabaseApi.patch(
      '/material_safety_inspection_types',
      { archived_at: new Date() },
      {
        params: {
          id: `eq.${id}`,
          catalog_type_id: 'is.null',
          is_system: 'eq.false',
          select: 'id',
        },
        headers: { Prefer: 'return=representation' },
      },
    ),
  );
  if (!rows[0]) {
    throw new Error('Không tìm thấy loại kiểm định để xóa.');
  }
}
