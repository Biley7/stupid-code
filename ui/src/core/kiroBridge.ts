// Dual-mode bridge: no-op in browser, active inside Kiro IDE Webview.
interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

declare global {
  interface Window {
    acquireVsCodeApi?: () => VsCodeApi;
    __STUPID_CODE_KIRO_API__?: VsCodeApi;
  }
}

let cachedApi: VsCodeApi | null = null;
let installed = false;
let seq = 0;

interface PendingReq {
  resolve: (res: Response) => void;
  reject: (err: unknown) => void;
}

const pending = new Map<string, PendingReq>();

export function getKiroApi(): VsCodeApi | null {
  if (cachedApi) return cachedApi;
  if (typeof window === 'undefined') return null;
  if (window.__STUPID_CODE_KIRO_API__) {
    cachedApi = window.__STUPID_CODE_KIRO_API__;
    return cachedApi;
  }
  if (typeof window.acquireVsCodeApi === 'function') {
    cachedApi = window.acquireVsCodeApi();
    window.__STUPID_CODE_KIRO_API__ = cachedApi;
    return cachedApi;
  }
  return null;
}

export function isKiroWebview(): boolean {
  return getKiroApi() !== null;
}

export function installKiroFetchBridge(): void {
  const api = getKiroApi();
  if (!api || installed) return;
  installed = true;

  const nativeFetch = globalThis.fetch.bind(globalThis);

  window.addEventListener('message', (event: MessageEvent) => {
    const msg = event.data as {
      type?: string;
      id?: string;
      status?: number;
      text?: string;
      retryAfter?: string;
      error?: string;
    } | null;
    if (!msg || msg.type !== 'api-response' || !msg.id) return;
    const entry = pending.get(msg.id);
    if (!entry) return;
    pending.delete(msg.id);
    if (msg.error) {
      entry.reject(new TypeError(msg.error));
      return;
    }
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (msg.retryAfter) headers.set('Retry-After', msg.retryAfter);
    entry.resolve(new Response(msg.text ?? '', { status: msg.status ?? 200, headers }));
  });

  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!url.startsWith('/api/') && url !== '/health') {
      return nativeFetch(input, init);
    }
    const id = `req-${++seq}`;
    return new Promise<Response>((resolve, reject) => {
      if (init?.signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const onAbort = () => {
        pending.delete(id);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      init?.signal?.addEventListener('abort', onAbort, { once: true });
      pending.set(id, {
        resolve: (r) => {
          init?.signal?.removeEventListener('abort', onAbort);
          resolve(r);
        },
        reject: (e) => {
          init?.signal?.removeEventListener('abort', onAbort);
          reject(e);
        },
      });
      api.postMessage({
        type: 'api-request',
        id,
        method: init?.method ?? 'GET',
        path: url,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });
    });
  }) as typeof fetch;
}

export function openFileInKiro(filePath: string, line?: number): void {
  const api = getKiroApi();
  if (!api) return;
  api.postMessage({ type: 'open-file', filePath, line });
}

export function reportVitalsToKiro(mastered: number, total: number, repoId: string | null): void {
  const api = getKiroApi();
  if (!api) return;
  api.postMessage({ type: 'vitals-update', mastered, total, repoId });
}
