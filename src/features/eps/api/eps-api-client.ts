import { useAuthStore } from '@/stores/auth.store';
import type { AxiosRequestConfig } from 'axios';
import type { ApiError } from '@/types/api.types';
import { env } from '@/config/env';
import { createApiClient } from '@/lib/axios';
import { queryClient } from '@/lib/query-client';

interface UnwrappedEpsApiClient {
  get<T>(url: string, config?: AxiosRequestConfig): Promise<T>;
  post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T>;
  put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T>;
  patch<T>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<T>;
  delete<T>(url: string, config?: AxiosRequestConfig): Promise<T>;
}

export interface JsonPatchOperation {
  op: 'test' | 'replace';
  path: string;
  value: unknown;
}

interface GraphqlResponse<T> {
  data?: T | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

const REFRESHED_AT_KEY = 'eps-session-refreshed-at';

const baseConfig: AxiosRequestConfig = {
  baseURL: env.apiUrl,
  timeout: env.apiTimeoutMs,
  withCredentials: true,
};

/**
 * Client cho login, refresh, logout. 401 ở đây là câu trả lời (sai mật khẩu, hết
 * phiên), không phải tín hiệu để làm mới phiên.
 */
export const epsSessionApi = createApiClient(baseConfig, {
  authMode: 'none',
}) as unknown as UnwrappedEpsApiClient;

let pendingRefresh: Promise<void> | null = null;

function wasRefreshedSince(sentAt: number): boolean {
  try {
    return Number(localStorage.getItem(REFRESHED_AT_KEY) ?? 0) >= sentAt;
  } catch {
    return false;
  }
}

export function clearEpsSessionCache(): void {
  queryClient.clear();
  try {
    localStorage.removeItem(REFRESHED_AT_KEY);
  } catch {
    // Bỏ qua khi storage bị chặn.
  }
}

/**
 * BE xóa phiên khi một refresh token đã xoay được gửi lại. Các tab dùng chung
 * cookie, nên cần khóa giữa các tab chứ không chỉ một promise trong tab này.
 */
export function refreshEpsSession(sentAt: number): Promise<void> {
  if (wasRefreshedSince(sentAt)) return Promise.resolve();

  const refresh = async () => {
    if (wasRefreshedSince(sentAt)) return;
    await epsSessionApi.post('/auth/refresh');
    try {
      localStorage.setItem(REFRESHED_AT_KEY, String(Date.now()));
    } catch {
      // Bỏ qua khi storage bị chặn.
    }
  };

  // navigator.locks chỉ có trên HTTPS hoặc localhost.
  pendingRefresh ??= Promise.resolve(
    navigator.locks
      ? navigator.locks.request('eps-session-refresh', refresh)
      : refresh(),
  ).finally(() => {
    pendingRefresh = null;
  });

  return pendingRefresh;
}

function handleUnauthorized(): void {
  clearEpsSessionCache();
  useAuthStore.getState().logout();
}

async function refreshOrLogout(sentAt: number): Promise<void> {
  try {
    await refreshEpsSession(sentAt);
  } catch (error) {
    // Lỗi mạng, 429 hay 5xx không có nghĩa là phiên đã hết.
    if ((error as ApiError).status === 401) handleUnauthorized();
    throw error;
  }
}

/** Client REST của BE EpsQRApi. Phiên nằm trong cookie HttpOnly. */
export const epsApi = createApiClient(baseConfig, {
  authMode: 'cookie',
  dateHandling: true,
  refreshSession: refreshOrLogout,
  onUnauthorized: handleUnauthorized,
}) as unknown as UnwrappedEpsApiClient;

/**
 * GraphQL trả HTTP 200 cả khi chưa đăng nhập hoặc thiếu quyền, nên interceptor
 * 401 không bắt được. Mọi `errors` đều thành `ApiError`, không coi là dữ liệu rỗng.
 */
export async function epsGraphql<T>(
  query: string,
  variables?: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const send = () =>
    epsApi.post<GraphqlResponse<T>>(
      '',
      { query, variables },
      { baseURL: env.graphqlUrl, signal },
    );
  const isUnauthenticated = (response: GraphqlResponse<T>) =>
    response.errors?.some(
      (error) => error.extensions?.code === 'AUTH_NOT_AUTHENTICATED',
    );

  const sentAt = Date.now();
  let response = await send();
  if (isUnauthenticated(response)) {
    await refreshOrLogout(sentAt);
    response = await send();
    if (isUnauthenticated(response)) handleUnauthorized();
  }

  if (response.errors?.length || !response.data) {
    throw toGraphqlApiError(response);
  }
  return response.data;
}

interface EpsConnection<T> {
  nodes: T[] | null;
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

/**
 * Tải hết một danh mục. Query phải có đúng một field gốc dạng connection và nhận
 * `$first`, `$after`.
 *
 * BE chặn query có cost trên 10000 (`HC0047`). Mỗi field có `@cost(weight: "10")`
 * trong SDL tốn 10 cho mỗi dòng, tức 2000 cho một trang.
 */
export async function loadAllEpsNodes<T>(
  query: string,
  variables: Record<string, unknown> = {},
  signal?: AbortSignal,
): Promise<T[]> {
  const nodes: T[] = [];
  let after: string | null = null;

  do {
    const data: Record<string, EpsConnection<T>> = await epsGraphql(
      query,
      { ...variables, first: EPS_MAX_PAGE_SIZE, after },
      signal,
    );
    const [connection] = Object.values(data);
    nodes.push(...(connection.nodes ?? []));
    after = connection.pageInfo.hasNextPage
      ? connection.pageInfo.endCursor
      : null;
  } while (after);

  return nodes;
}

/** Kích thước trang lớn nhất BE nhận. */
export const EPS_MAX_PAGE_SIZE = 200;

export interface EpsPageResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Tải một trang theo số trang. Query nhận `$first`, `$skip` và có một field gốc. */
export async function loadEpsPage<T>(
  query: string,
  variables: Record<string, unknown>,
  { page = 1, pageSize = 20 }: { page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<EpsPageResult<T>> {
  const data = await epsGraphql<
    Record<string, { nodes: T[] | null; totalCount: number }>
  >(
    query,
    { ...variables, first: pageSize, skip: (page - 1) * pageSize },
    signal,
  );
  const [connection] = Object.values(data);
  return {
    items: connection.nodes ?? [],
    total: connection.totalCount,
    page,
    pageSize,
  };
}

/** Bộ lọc của FE để trống bằng chuỗi rỗng; BE chỉ hiểu `null` là không lọc. */
export function toEpsFilter<T extends object>(filters: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== '' && value !== undefined,
    ),
  ) as Partial<T>;
}

/** Danh mục BE trả `updatedAt = null` khi bản ghi chưa từng sửa. */
export type EpsRecord<T extends { updatedAt: Date }> = Omit<T, 'updatedAt'> & {
  updatedAt: Date | null;
};

export function getEpsUpdatedAt(record: {
  createdAt: Date;
  updatedAt: Date | null;
}): Date {
  return record.updatedAt ?? record.createdAt;
}

export interface EpsFile {
  id: string;
  fileName: string;
  size: number;
}

export function uploadEpsFile(file: File, purpose: string): Promise<EpsFile> {
  const body = new FormData();
  body.append('purpose', purpose);
  body.append('file', file);
  return epsApi.post<EpsFile>('/files', body);
}

/** Link tải sống 10 phút, mở được cả khi không có cookie đăng nhập. */
export async function getEpsSignedFileUrl(fileId: string): Promise<string> {
  const { url } = await epsApi.get<{ url: string }>(
    `/files/${fileId}/signed-url`,
  );
  return url;
}

function toGraphqlApiError(response: GraphqlResponse<unknown>): ApiError {
  const error = response.errors?.[0];
  const code = error?.extensions?.code;
  const base = { code, details: response, isNetworkError: false };

  // Hai mã AUTH_NOT_* của BE có message tiếng Anh.
  if (code === 'AUTH_NOT_AUTHENTICATED') {
    return {
      ...base,
      status: 401,
      message: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
    };
  }
  if (code === 'AUTH_NOT_AUTHORIZED') {
    return {
      ...base,
      status: 403,
      message: 'Bạn không có quyền xem dữ liệu này.',
    };
  }
  return {
    ...base,
    message: error?.message || 'Đã có lỗi xảy ra, vui lòng thử lại.',
  };
}

/** Đổi giá trị form thành JSON Patch: mỗi field một `replace`, mảng thay cả mảng. */
export function toJsonPatch(
  values: Record<string, unknown>,
  expectedVersion?: number,
): JsonPatchOperation[] {
  const operations: JsonPatchOperation[] = Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([field, value]) => ({ op: 'replace', path: `/${field}`, value }));

  if (expectedVersion !== undefined) {
    operations.unshift({
      op: 'test',
      path: '/version',
      value: expectedVersion,
    });
  }
  return operations;
}

export function patchEps<T>(
  url: string,
  values: Record<string, unknown>,
  expectedVersion?: number,
): Promise<T> {
  return epsApi.patch<T>(url, toJsonPatch(values, expectedVersion), {
    headers: { 'Content-Type': 'application/json-patch+json' },
  });
}
