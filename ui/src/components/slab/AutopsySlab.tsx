// Autopsy_Slab landmark (Requirements 5.9, 18, 19, 22.10). Above the fold: subject
// header, Exorcism Check (Study Mode on), and the lens tabs. The lens content follows,
// then collapsible commits and spec provenance. The slab owns its own scrollbar.
import { isKiroWebview, openFileInKiro } from '../../core/kiroBridge';
import { buildSnapshotIndex, resolveTarget } from '../../core/snapshotIndex';
import { isTestPath } from '../rail/VitalOrgansList';
import { useAppDispatch, useAppState, useDataState } from '../../state/store';
import { ErrorBoundary } from '../shared/ErrorBoundary';
import { StateBlock } from '../shared/StateBlock';
import { ExorcismAction } from './ExorcismAction';
import { LensPanel } from './LensPanel';
import { LensTabs } from './LensTabs';
import { SlabMetadata } from './SlabMetadata';
import { SlabProvenance } from './SlabProvenance';

export function AutopsySlab() {
  const { file, symbol, node } = useAppState();
  const { snapshot } = useDataState();
  const dispatch = useAppDispatch();
  const topOrgan =
    snapshot.status === 'ready'
      ? (snapshot.data.snapshot.vital_organs.find((id) => !isTestPath(id)) ??
        snapshot.data.snapshot.vital_organs[0] ??
        null)
      : null;
  const hasSelection = file !== null || symbol !== null || node !== null;
  return (
    <aside
      aria-label="Autopsy slab"
      data-tour="slab"
      className="flex min-h-0 w-[26rem] max-w-[40vw] shrink-0 flex-col overflow-y-auto overflow-x-hidden border-l border-hairline bg-surface"
    >
      <ErrorBoundary region="Autopsy slab">
        {hasSelection ? (
          <div className="flex min-w-0 flex-col">
            <div className="flex min-w-0 flex-col gap-2 p-3 pb-2">
              <SlabMetadata />
              <ExorcismAction />
                  {isKiroWebview() && file && (
                    <button
                      type="button"
                      onClick={() => openFileInKiro(file)}
                      className="self-start border border-hairline px-2 py-1 text-xs text-bone hover:border-signal"
                    >
                      Open in Kiro Editor
                    </button>
                  )}
            </div>
            <div className="sticky top-0 z-10 bg-surface">
              <LensTabs />
            </div>
            <LensPanel />
            <SlabProvenance />
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <StateBlock variant="empty" label="Select a file or symbol to open its autopsy." />
            {topOrgan !== null && snapshot.status === 'ready' && (
              <div className="mx-3 border border-hairline bg-obsidian/60 p-3 text-xs">
                <div className="font-semibold uppercase tracking-wide text-muted">Suggested First Specimen</div>
                <div className="mt-1 break-all font-mono text-bone">{topOrgan}</div>
                <button
                  type="button"
                  onClick={() => {
                    const index = buildSnapshotIndex(snapshot.data.snapshot, snapshot.data.topology);
                    const target = resolveTarget(index, topOrgan);
                    if (target) dispatch({ type: 'select-target', target });
                  }}
                  className="mt-2 border border-signal px-2.5 py-1 font-medium text-bone hover:bg-signal/15"
                >
                  Inspect #1 Vital Organ
                </button>
              </div>
            )}
          </div>
        )}
      </ErrorBoundary>
    </aside>
  );
}
