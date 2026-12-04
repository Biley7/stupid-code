// Engine switcher (Phase 1C, standalone Web only). Chooses which backend the portal talks
// to: the deployed Cloud API (build-time default) or a user-run local backend whose base URL
// is stored in localStorage. The choice takes effect on reload, because the API client is
// built once at startup.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  createApiClient,
  getConfiguredApiBaseUrl,
  getDefaultApiBaseUrl,
  setConfiguredApiBaseUrl,
} from '../../api/client';
import { Modal } from '../shared/Modal';

export const LOCAL_DEFAULT_URL = 'http://127.0.0.1:8000';
export const OLLAMA_LAUNCH_COMMAND =
  'LLM_PROVIDER=ollama OLLAMA_MODEL=gemma4:e4b uvicorn backend.api.main:create_app --factory --port 8000';
const HEALTH_TIMEOUT_MS = 4000;
const MAX_URL = 2048;

type Preset = 'cloud' | 'local';
type HealthState = 'idle' | 'checking' | 'online' | 'offline';

export interface EngineModalProps {
  onClose: () => void;
}

/** A normalized http(s) origin+path without trailing slashes, or an error message. */
function parseLocalUrl(raw: string): { url: string } | { error: string } {
  const value = raw.trim();
  if (value === '') return { error: 'Backend URL must not be blank.' };
  if (value.length > MAX_URL) return { error: `Backend URL must be at most ${MAX_URL} characters.` };
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { error: 'Backend URL must be a full URL, for example http://127.0.0.1:8000' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { error: 'Backend URL must start with http:// or https://' };
  }
  if (parsed.search !== '' || parsed.hash !== '' || parsed.username !== '' || parsed.password !== '') {
    return { error: 'Backend URL must not contain credentials, a query, or a fragment.' };
  }
  return { url: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '') };
}

function reloadPage(): void {
  window.location.reload();
}

export function EngineModal({ onClose }: EngineModalProps) {
  const configured = getConfiguredApiBaseUrl();
  const cloudBase = getDefaultApiBaseUrl();
  const [preset, setPreset] = useState<Preset>(configured !== null ? 'local' : 'cloud');
  const [localUrl, setLocalUrl] = useState(configured ?? LOCAL_DEFAULT_URL);
  const [validation, setValidation] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthState>('idle');
  const [checkedTarget, setCheckedTarget] = useState<string | null>(null);
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
  const controllerRef = useRef<AbortController | null>(null);

  const runCheck = useCallback(async (base: string) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    setHealth('checking');
    setCheckedTarget(base);
    try {
      await createApiClient({ baseUrl: base }).getHealth({ signal: controller.signal });
      if (controllerRef.current === controller) setHealth('online');
    } catch {
      if (controllerRef.current === controller) setHealth('offline');
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

  // Check the backend currently in use as soon as the dialog opens.
  useEffect(() => {
    void runCheck(configured ?? cloudBase);
    return () => controllerRef.current?.abort();
    // Run once on open; later checks come from the Test Connection button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function testConnection() {
    if (preset === 'cloud') {
      setValidation(null);
      void runCheck(cloudBase);
      return;
    }
    const result = parseLocalUrl(localUrl);
    if ('error' in result) {
      setValidation(result.error);
      return;
    }
    setValidation(null);
    void runCheck(result.url);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (preset === 'cloud') {
      setConfiguredApiBaseUrl(null);
      reloadPage();
      return;
    }
    const result = parseLocalUrl(localUrl);
    if ('error' in result) {
      setValidation(result.error);
      return;
    }
    setValidation(null);
    setConfiguredApiBaseUrl(result.url);
    reloadPage();
  }

  function resetToCloud() {
    setConfiguredApiBaseUrl(null);
    reloadPage();
  }

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(OLLAMA_LAUNCH_COMMAND);
      setCopied('copied');
    } catch {
      setCopied('failed');
    }
  }

  const activeLocal = configured !== null;
  const targetLabel = checkedTarget === null || checkedTarget === '' ? 'same origin' : checkedTarget;
  const healthText =
    health === 'online'
      ? 'Reachable'
      : health === 'offline'
        ? 'Offline'
        : health === 'checking'
          ? 'Checking…'
          : 'Not checked';
  const dotClass =
    health === 'online' ? 'bg-verified' : health === 'offline' ? 'bg-crimson' : 'bg-muted';

  const presetClass = (selected: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-sm border p-3 transition-colors duration-150 ${
      selected ? 'border-crimson bg-obsidian' : 'border-hairline hover:border-muted'
    }`;

  return (
    <Modal title="Analysis engine" onRequestClose={onClose} closeLabel={<span aria-hidden="true">×</span>}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <section
          aria-label="Engine status"
          className="flex flex-wrap items-center justify-between gap-3 border border-hairline bg-obsidian px-3 py-2"
        >
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">Active</span>
            <span
              data-testid="engine-active-mode"
              className={`rounded-sm border px-2 py-0.5 font-mono text-xs uppercase tracking-wider ${
                activeLocal ? 'border-crimson/60 text-bone' : 'border-hairline text-bone'
              }`}
            >
              {activeLocal ? 'Local Backend' : 'Cloud API'}
            </span>
          </div>
          <div role="status" aria-live="polite" className="flex items-center gap-2 text-xs">
            <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${dotClass}`} />
            <span className={health === 'offline' ? 'text-signal' : 'text-bone'}>{healthText}</span>
            <span className="font-mono text-muted">/health · {targetLabel}</span>
          </div>
        </section>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm text-muted">Engine</legend>
          <label className={presetClass(preset === 'cloud')}>
            <input
              type="radio"
              name="engine-preset"
              checked={preset === 'cloud'}
              onChange={() => {
                setPreset('cloud');
                setValidation(null);
              }}
              className="mt-1"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-bone">Cloud Gemini API (Default · Fast)</span>
              <span className="text-xs text-muted">
                Uses the deployed cloud backend. Clears any saved local URL.
              </span>
            </span>
          </label>
          <label className={presetClass(preset === 'local')}>
            <input
              type="radio"
              name="engine-preset"
              checked={preset === 'local'}
              onChange={() => setPreset('local')}
              className="mt-1"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-bone">
                Local Ollama Mode <span className="font-mono font-normal text-muted">{LOCAL_DEFAULT_URL}</span>
              </span>
              <span className="text-xs text-muted">
                Points the portal at a backend you run on this machine.
              </span>
            </span>
          </label>
        </fieldset>

        {preset === 'local' && (
          <label className="flex flex-col gap-1 text-sm">
            <span>Local backend URL</span>
            <input
              type="url"
              value={localUrl}
              onChange={(e) => setLocalUrl(e.target.value)}
              aria-invalid={validation !== null}
              aria-describedby={validation !== null ? 'engine-validation' : undefined}
              placeholder={LOCAL_DEFAULT_URL}
              spellCheck={false}
              autoComplete="off"
              className="border border-hairline bg-obsidian px-2 py-1 font-mono text-bone"
            />
          </label>
        )}
        {validation !== null && (
          <p id="engine-validation" role="alert" className="text-sm text-signal">
            {validation}
          </p>
        )}

        <section aria-label="Launch local backend" className="flex flex-col gap-1">
          <span className="text-sm text-muted">Start the local Ollama backend from the repository root:</span>
          <div className="flex items-stretch border border-hairline bg-obsidian">
            <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap px-2 py-1.5 font-mono text-xs text-bone">
              {OLLAMA_LAUNCH_COMMAND}
            </code>
            <button
              type="button"
              onClick={() => void copyCommand()}
              aria-label="Copy launch command"
              className="shrink-0 border-l border-hairline px-2.5 text-xs text-muted transition-colors duration-150 hover:text-bone"
            >
              {copied === 'copied' ? 'Copied' : 'Copy'}
            </button>
          </div>
          {copied === 'failed' && (
            <p role="alert" className="text-xs text-signal">
              Copy failed. Select the command and copy it manually.
            </p>
          )}
          <span className="text-xs text-muted">
            If this portal is not served from localhost, add its origin to{' '}
            <code className="font-mono">STUPID_CODE_CORS_ORIGINS</code> on the local backend.
          </span>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
          <button
            type="button"
            onClick={testConnection}
            disabled={health === 'checking'}
            className="border border-hairline px-3 py-1 text-sm text-bone transition-colors duration-150 hover:border-muted disabled:opacity-50"
          >
            Test Connection
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={resetToCloud}
              disabled={!activeLocal}
              className="border border-hairline px-3 py-1 text-sm text-bone transition-colors duration-150 hover:border-muted disabled:opacity-50"
            >
              Reset to Cloud Default
            </button>
            <button
              type="submit"
              className="border border-crimson px-3 py-1 text-sm text-bone transition-colors duration-150 hover:bg-crimson/15"
            >
              Save &amp; Reload
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
