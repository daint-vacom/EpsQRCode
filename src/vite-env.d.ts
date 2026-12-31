/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL của REST API. Bỏ trống khi FE và BE chung domain (`/api/v1`). */
  readonly VITE_API_URL?: string;
  /** Timeout request API tính theo mili-giây. */
  readonly VITE_API_TIMEOUT_MS?: string;
  /** Bật mock data thay vì gọi API thật. '1' | 'true' để bật. */
  readonly VITE_USE_MOCK: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
