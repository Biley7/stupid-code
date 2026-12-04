import { useEffect, useRef } from 'react';
import { isKiroWebview, reportVitalsToKiro } from '../../core/kiroBridge';
import { buildSnapshotIndex, resolveTarget } from '../../core/snapshotIndex';
import { useAppDispatch, useAppState, useDataState } from '../../state/store';

export function KiroBridgeController(): null {
  const app = useAppState();
  const data = useDataState();
  const dispatch = useAppDispatch();
  const pendingFileRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isKiroWebview()) return;
    const onMessage = (event: MessageEvent) => {
      const msg = event.data as { type?: string; filePath?: string } | null;
      if (msg?.type === 'kiro-focus-file' && typeof msg.filePath === 'string') {
        pendingFileRef.current = msg.filePath;
        if (data.snapshot.status === 'ready') {
          const index = buildSnapshotIndex(data.snapshot.data.snapshot, data.snapshot.data.topology);
          const target = resolveTarget(index, msg.filePath);
          if (target) {
            dispatch({ type: 'select-target', target });
            pendingFileRef.current = null;
          }
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [data.snapshot, dispatch]);

  useEffect(() => {
    if (!isKiroWebview() || !pendingFileRef.current) return;
    if (data.snapshot.status !== 'ready') return;
    const index = buildSnapshotIndex(data.snapshot.data.snapshot, data.snapshot.data.topology);
    const target = resolveTarget(index, pendingFileRef.current);
    if (target) {
      dispatch({ type: 'select-target', target });
      pendingFileRef.current = null;
    }
  }, [data.snapshot, dispatch]);

  useEffect(() => {
    if (!isKiroWebview() || data.vitals.status !== 'ready') return;
    const v = data.vitals.data;
    reportVitalsToKiro(v.mastered_count, v.total_modules, app.repoId);
  }, [data.vitals, app.repoId]);

  return null;
}
