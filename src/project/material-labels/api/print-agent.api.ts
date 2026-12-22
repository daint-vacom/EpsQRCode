import type {
  LabelCutMode,
  PrintBatchItemStatus,
} from '../model/material-label-template';

export const DEFAULT_PRINT_AGENT_BASE_URL = 'http://127.0.0.1:17890';
export const PRINT_AGENT_WAKE_URL = 'eps-print://start';
const PRINT_AGENT_URL_STORAGE_KEY = 'eps:print-agent:base-url';

export interface PrintAgentHealth {
  status: 'ok';
  version: string;
  platform: 'windows' | 'macos' | 'mock';
  engine: 'bpac' | 'raster' | 'mock';
  bpacAvailable: boolean;
  printersCount: number;
}

export interface PrintAgentPrinter {
  name: string;
  model: string;
  isOnline: boolean;
  isDefault: boolean;
  isBrother: boolean;
  mediaWidthMm: number | null;
  mediaName: string | null;
  supportsHalfCut: boolean;
  supportsChainPrint: boolean;
}

export interface PrintAgentBatchItemInput {
  itemId: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  copies: number;
  textFields: Record<string, string>;
  barcodeFields: Record<string, string>;
}

export interface PrintAgentTemplatePayload {
  id: string;
  fileName: string;
  fileHash: string;
  downloadUrl: string | null;
}

export interface PrintAgentBatchRequest {
  printerName: string;
  cutMode: LabelCutMode;
  cutAtEnd: boolean;
  expectedTapeWidthMm: number | null;
  template: PrintAgentTemplatePayload;
  items: PrintAgentBatchItemInput[];
}

export interface PrintAgentItemResult {
  itemId: string;
  materialId: string;
  status: PrintBatchItemStatus;
  error?: string | null;
}

export interface PrintAgentJobSnapshot {
  jobId: string;
  status:
    'queued' | 'running' | 'completed' | 'completed_with_errors' | 'failed';
  totalItems: number;
  printedItems: number;
  failedItems: number;
  error?: string | null;
  items: PrintAgentItemResult[];
}

export interface PrintAgentPreviewRequest {
  printerName?: string;
  template: PrintAgentTemplatePayload;
  textFields: Record<string, string>;
  barcodeFields: Record<string, string>;
}

export interface PrintAgentPreviewResponse {
  imageDataUrl: string;
  widthPx?: number;
  heightPx?: number;
}

export function getPrintAgentBaseUrl(): string {
  try {
    const saved = globalThis.localStorage?.getItem(PRINT_AGENT_URL_STORAGE_KEY);
    if (
      saved &&
      /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(saved.trim())
    ) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {
    // Ignore storage access errors.
  }
  return DEFAULT_PRINT_AGENT_BASE_URL;
}

export function setPrintAgentBaseUrl(url: string): void {
  try {
    const normalized = url.trim().replace(/\/+$/, '');
    if (!normalized) {
      globalThis.localStorage?.removeItem(PRINT_AGENT_URL_STORAGE_KEY);
      return;
    }
    globalThis.localStorage?.setItem(PRINT_AGENT_URL_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage access errors.
  }
}

export function triggerPrintAgentWake(): void {
  const link = document.createElement('a');
  link.href = PRINT_AGENT_WAKE_URL;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

async function agentFetch<T>(
  path: string,
  init: Parameters<typeof fetch>[1] = {},
  timeoutMs = 5000,
): Promise<T> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const response = await fetch(`${getPrintAgentBaseUrl()}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const errorBody = (await response.json()) as {
          message?: string;
          error?: string;
        };
        detail = errorBody.message ?? errorBody.error ?? detail;
      } catch {
        // Use HTTP status fallback.
      }
      throw new Error(detail);
    }
    return (await response.json()) as T;
  } finally {
    globalThis.clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function fetchPrintAgentHealth(
  signal?: AbortSignal,
): Promise<PrintAgentHealth> {
  return agentFetch<PrintAgentHealth>('/api/v1/health', { signal }, 2500);
}

export async function fetchPrintAgentPrinters(
  signal?: AbortSignal,
): Promise<PrintAgentPrinter[]> {
  const result = await agentFetch<{ printers: PrintAgentPrinter[] }>(
    '/api/v1/printers',
    { signal },
    4000,
  );
  return result.printers ?? [];
}

export async function fetchPrintAgentExactPreview(
  payload: PrintAgentPreviewRequest,
  signal?: AbortSignal,
): Promise<PrintAgentPreviewResponse> {
  return agentFetch<PrintAgentPreviewResponse>(
    '/api/v1/preview',
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
    10_000,
  );
}

export async function executePrintAgentBatch(
  request: PrintAgentBatchRequest,
  onProgress?: (snapshot: PrintAgentJobSnapshot) => void,
  signal?: AbortSignal,
): Promise<PrintAgentJobSnapshot> {
  const created = await agentFetch<PrintAgentJobSnapshot>(
    '/api/v1/print-jobs',
    {
      method: 'POST',
      body: JSON.stringify(request),
      signal,
    },
    15_000,
  );
  onProgress?.(created);

  let current = created;
  while (current.status === 'queued' || current.status === 'running') {
    if (signal?.aborted) {
      throw new Error('Đã hủy tiến trình theo dõi lệnh in.');
    }
    await new Promise((resolve) => globalThis.setTimeout(resolve, 350));
    current = await agentFetch<PrintAgentJobSnapshot>(
      `/api/v1/print-jobs/${encodeURIComponent(created.jobId)}`,
      { signal },
      5000,
    );
    onProgress?.(current);
  }

  return current;
}
