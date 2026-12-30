import type { AxiosProgressEvent } from 'axios';
import { env } from '@/config/env';
import { createApiClient, getConfiguredApiToken } from './axios';

/**
 * Supabase PostgREST client dùng Axios.
 *
 * Chỉ dùng publishable/anon key ở browser. RLS mới là lớp bảo vệ dữ liệu;
 * tuyệt đối không đưa service_role key vào VITE_* hoặc bundle frontend.
 */
export const supabaseApi = createApiClient(
  {
    baseURL: env.supabaseRestUrl,
    timeout: env.apiTimeoutMs,
    headers: {
      Accept: 'application/json',
      apikey: env.supabaseAnonKey,
    },
  },
  {
    dateHandling: true,
  },
);

/** Supabase Auth API, cũng gọi qua Axios để dùng chung timeout/error handling. */
export const supabaseAuthApi = createApiClient(
  {
    baseURL: env.supabaseAuthUrl,
    timeout: env.apiTimeoutMs,
    headers: {
      Accept: 'application/json',
      apikey: env.supabaseAnonKey,
    },
  },
  {
    dateHandling: true,
  },
);

/** Supabase Storage REST client dùng cùng token/session với PostgREST. */
export const supabaseStorageApi = createApiClient({
  baseURL: env.supabaseUrl ? `${env.supabaseUrl}/storage/v1` : '',
  timeout: env.apiTimeoutMs,
  headers: {
    Accept: 'application/json',
    apikey: env.supabaseAnonKey,
  },
});

/** Supabase Edge Functions client for trusted server-side workflows. */
export const supabaseFunctionApi = createApiClient({
  baseURL: env.supabaseUrl ? `${env.supabaseUrl}/functions/v1` : '',
  timeout: env.apiTimeoutMs,
  headers: {
    Accept: 'application/json',
    apikey: env.supabaseAnonKey,
  },
});

supabaseApi.interceptors.request.use((config) => {
  config.headers.set('apikey', env.supabaseAnonKey);
  config.headers.set(
    'Authorization',
    `Bearer ${getConfiguredApiToken() ?? env.supabaseAnonKey}`,
  );

  if (env.supabaseSchema !== 'public') {
    config.headers.set('Accept-Profile', env.supabaseSchema);
    if (config.method !== 'get' && config.method !== 'head') {
      config.headers.set('Content-Profile', env.supabaseSchema);
    }
  }

  return config;
});

supabaseAuthApi.interceptors.request.use((config) => {
  config.headers.set('apikey', env.supabaseAnonKey);
  const isTokenRequest = config.url?.startsWith('/token') === true;
  config.headers.set(
    'Authorization',
    `Bearer ${isTokenRequest ? env.supabaseAnonKey : (getConfiguredApiToken() ?? env.supabaseAnonKey)}`,
  );
  return config;
});

supabaseStorageApi.interceptors.request.use((config) => {
  config.headers.set('apikey', env.supabaseAnonKey);
  config.headers.set(
    'Authorization',
    `Bearer ${getConfiguredApiToken() ?? env.supabaseAnonKey}`,
  );
  return config;
});

supabaseFunctionApi.interceptors.request.use((config) => {
  config.headers.set('apikey', env.supabaseAnonKey);
  config.headers.set(
    'Authorization',
    `Bearer ${getConfiguredApiToken() ?? env.supabaseAnonKey}`,
  );
  return config;
});

export function assertSupabaseConfigured(): void {
  if (!env.supabaseEnabled) {
    throw new Error(
      'Supabase chưa được cấu hình. Hãy thiết lập VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.',
    );
  }
}

export const WORKSPACE_ASSETS_BUCKET = 'workspace-assets';

export interface StorageObjectInput {
  bucket: string;
  path: string;
  file: File;
  upsert?: boolean;
  onProgress?: (progress: { loaded: number; total?: number }) => void;
}

export async function uploadStorageObject({
  bucket,
  path,
  file,
  upsert = false,
  onProgress,
}: StorageObjectInput): Promise<void> {
  assertSupabaseConfigured();

  await supabaseStorageApi.post(`/object/${bucket}/${path}`, file, {
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'x-upsert': String(upsert),
    },
    onUploadProgress: (event: AxiosProgressEvent) => {
      onProgress?.({ loaded: event.loaded, total: event.total });
    },
  });
}

export function getPublicStorageUrl(bucket: string, path: string): string {
  return `${env.supabaseUrl}/storage/v1/object/public/${bucket}/${path}`;
}
