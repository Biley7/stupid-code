// Compact Engine status pill (standalone Web only; CommandBar hides it in the Kiro webview).
// Shows which backend is in use and a dot fed by the active client's /health endpoint.
import { useEffect, useState } from 'react';
import { getConfiguredApiBaseUrl } from '../../api/client';
import { useApi } from '../../api/context';

const POLL_MS = 30_000;
type Reachability = 'unknown' | 'online' | 'offline';

export interface EnginePillProps {
  onOpen: () => void;
}

export function EnginePill({ onOpen }: EnginePillProps) {
  const api = useApi();
  const local = getConfiguredApiBaseUrl() !== null;
  const [reach, setReach] = useState<Reachability>('unknown');

  useEffect(() => {
    // The test suite fails on unmocked requests, so the background ping stays off there.
    if (import.meta.env.MODE === 'test') return undefined;
    let controller = new AbortController();
    const ping = () => {
      controller.abort();
      controller = new AbortController();
      const current = controller;
      api
        .getHealth({ signal: current.signal })
        .then(() => {
          if (!current.signal.aborted) setReach('online');
        })
        .catch(() => {
          if (!current.signal.aborted) setReach('offline');
        });
    };
    ping();
    const timer = window.setInterval(ping, POLL_MS);
    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [api]);

  const mode = local ? 'LOCAL' : 'CLOUD';
  const status = reach === 'online' ? 'reachable' : reach === 'offline' ? 'offline' : 'not checked';
  const dot = reach === 'online' ? 'bg-verified' : reach === 'offline' ? 'bg-crimson' : 'bg-muted';

  return (
    <button
      type="button"
      data-tour="engine"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`Engine: ${mode}, ${status}`}
      title="Switch between the Cloud API and a local backend"
      className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-bone transition-colors duration-150 hover:border-muted ${
        local ? 'border-crimson/60' : 'border-hairline'
      }`}
    >
      <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 rounded-full ${dot}`} />
      <span aria-hidden="true" className="text-muted">Engine</span>
      <span aria-hidden="true">{mode}</span>
    </button>
  );
}
