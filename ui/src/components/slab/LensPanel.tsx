// Lens content of the Autopsy_Slab (Requirements 3.10, 19.1 to 19.15). Resolves the
// explain target, sends a request only for a valid target, and owns loading, error,
// and retry. A file path is never sent as a target id.
import { useMemo, useState } from 'react';
import { resolveExplainTarget } from '../../core/explainTarget';
import { presentError } from '../../core/present';
import { buildSnapshotIndex } from '../../core/snapshotIndex';
import { useExplain } from '../../data/useExplain';
import { useRetry } from '../../data/useRetry';
import { useAppDispatch, useAppState, useDataState } from '../../state/store';
import { PlainText } from '../shared/PlainText';
import { StateBlock } from '../shared/StateBlock';
import { LENS_PANEL_ID, lensTabId } from './LensTabs';
import { L1Panel } from './L1Panel';
import { L2Panel } from './L2Panel';
import { L3Panel } from './L3Panel';

/** A filter input appears only when the list is longer than this. */
const FILTER_THRESHOLD = 6;

function SymbolPicker({ filePath }: { filePath: string }) {
  const data = useDataState();
  const dispatch = useAppDispatch();
  const [query, setQuery] = useState('');
  const symbols = useMemo(() => {
    if (data.snapshot.status !== 'ready') return [];
    const index = buildSnapshotIndex(data.snapshot.data.snapshot, data.snapshot.data.topology);
    return index.symbolsByFile.get(filePath) ?? [];
  }, [data.snapshot, filePath]);
  const filterable = symbols.length > FILTER_THRESHOLD;
  const needle = filterable ? query.trim().toLowerCase() : '';
  const visible = useMemo(
    () =>
      needle === ''
        ? symbols
        : symbols.filter((s) => s.qualname.toLowerCase().includes(needle) || String(s.kind).toLowerCase().includes(needle)),
    [symbols, needle],
  );
  if (symbols.length === 0) {
    return <StateBlock variant="empty" label="This file has no explainable symbols." />;
  }
  return (
    <div className="flex flex-col gap-2 p-3">
      <p className="m-0 text-sm text-muted">Pick a symbol in this file to explain it.</p>
      {filterable ? (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter symbols..."
          aria-label="Filter symbols"
          spellCheck={false}
          autoComplete="off"
          className="w-full rounded-none border border-hairline bg-obsidian px-2 py-1 font-mono text-xs text-bone placeholder:text-muted focus:border-muted"
        />
      ) : null}
      {visible.length === 0 ? (
        <p className="m-0 text-xs text-muted">No symbols match the filter.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {visible.map((s) => (
            <li key={s.id}>
              {/* The accessible name stays the bare qualname; kind and arrow are visual only. */}
              <button
                type="button"
                aria-label={s.qualname}
                title={`${s.qualname} (${s.kind})`}
                onClick={() =>
                  dispatch({ type: 'select-target', target: { kind: 'symbol', id: s.id, filePath: s.file_path } })
                }
                className="group flex w-full items-center gap-2 border border-hairline px-2 py-1 text-left font-mono text-[13px] text-bone transition-colors duration-150 hover:border-crimson/60 hover:bg-obsidian"
              >
                <PlainText text={s.qualname} className="min-w-0 flex-1 truncate" />
                <span aria-hidden="true" className="shrink-0 font-sans text-[10px] uppercase tracking-wider text-muted">
                  {s.kind}
                </span>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-muted transition-colors duration-150 group-hover:text-crimson"
                >
                  →
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LensPanel() {
  const app = useAppState();
  const data = useDataState();
  const snapshot = data.snapshot;
  const index = useMemo(
    () =>
      snapshot.status === 'ready' ? buildSnapshotIndex(snapshot.data.snapshot, snapshot.data.topology) : null,
    [snapshot],
  );
  const target = resolveExplainTarget({
    repoId: app.repoId,
    lens: app.lens,
    file: app.file,
    symbol: app.symbol,
    node: app.node,
    index,
  });
  const targetId = target.kind === 'ok' ? target.targetId : null;
  const { explain, retry: reload } = useExplain(targetId, app.lens);
  const lastError = explain.status === 'error' ? explain.error : null;
  const retry = useRetry(reload, lastError);

  let body;
  if (target.kind === 'pick-symbol') {
    // Keyed on the file so the filter resets when another file is selected.
    body = <SymbolPicker key={target.filePath} filePath={target.filePath} />;
  } else if (target.kind === 'none') {
    body = <StateBlock variant="empty" label="Nothing to explain for this selection." />;
  } else if (explain.status === 'error') {
    const presented = presentError(explain.error, 'explain');
    body = presented ? (
      <StateBlock
        variant="error"
        message={presented.message}
        onRetry={retry.retry}
        retryAfterSeconds={retry.secondsLeft ?? presented.retryAfterSeconds}
        healthNote={retry.health === 'unreachable' ? 'The server did not answer the health check.' : undefined}
      />
    ) : null;
  } else if (explain.status === 'ready') {
    const { envelope } = explain.data;
    if (envelope.lens !== app.lens) {
      body = <StateBlock variant="loading" label="Loading explanation" />;
    } else if (envelope.lens === 'L1_SYNTAX') {
      body = <L1Panel l1={envelope.l1} />;
    } else if (envelope.lens === 'L2_FLOW') {
      body = <L2Panel response={explain.data} />;
    } else {
      body = <L3Panel l3={envelope.l3} />;
    }
  } else {
    body = <StateBlock variant="loading" label="Loading explanation" />;
  }

  return (
    <div
      role="tabpanel"
      id={LENS_PANEL_ID}
      aria-labelledby={lensTabId(app.lens)}
      aria-busy={explain.status === 'loading'}
      tabIndex={0}
      className="min-w-0 break-words p-3"
    >
      {/* Keyed on the lens so each tab switch replays the 160ms lens-enter fade. */}
      <div key={app.lens} className="lens-enter">
        {body}
      </div>
    </div>
  );
}
