// Kiro ghost mascot: a ~44px geometric ghost anchored at the bottom-right of the graph
// canvas. Standalone Web only; it renders nothing inside the Kiro webview or in tests.
// State mapping (every cue maps to a real app state, never decoration):
//   idle                      bone outline, slow float
//   explanation loading       crimson scan ring
//   Study Mode on             crimson eyes
//   selected node MASTERED    emerald outline
import { X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { EXORCISM_SECONDS } from '../../core/exorcism';
import { isKiroWebview } from '../../core/kiroBridge';
import { fileMasteryView } from '../../core/mastery';
import { useAppState, useDataState } from '../../state/store';

type Tone = 'bone' | 'crimson' | 'verified';

interface MascotState {
  loading: boolean;
  study: boolean;
  mastered: boolean;
  tip: string;
}

function useMascotState(): MascotState {
  const { file, symbol, node, studyMode } = useAppState();
  const data = useDataState();

  const loading = Object.values(data.explain).some((entry) => entry.status === 'loading');
  const study = studyMode === true;
  // Only a file or symbol selection counts; a directory key in `node` does not.
  const hasTarget = node !== null && file !== null && (node === file || node === symbol);
  const mastered = hasTarget && fileMasteryView(data.vitals, file).category === 'MASTERED';

  let tip: string;
  if (loading) tip = 'Dissecting: running deterministic analysis…';
  else if (mastered) tip = 'MASTERED: verified by a passed Exorcism Check.';
  else if (study && symbol !== null) tip = `Run an Exorcism Check on this symbol: ${EXORCISM_SECONDS}s.`;
  else if (study) tip = 'Select a symbol, then run an Exorcism Check.';
  else if (node !== null) tip = `Flip Study Mode ON to trigger a ${EXORCISM_SECONDS}s Exorcism Check.`;
  else tip = 'Click any node to isolate its import blast radius.';

  return { loading, study, mastered, tip };
}

function Ghost({ outline, eyes, scanning }: { outline: Tone; eyes: Tone; scanning: boolean }) {
  const outlineClass = outline === 'verified' ? 'text-verified' : 'text-bone';
  const eyeClass = eyes === 'crimson' ? 'fill-crimson' : eyes === 'verified' ? 'fill-verified' : 'fill-bone';
  return (
    <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true" focusable="false" className="block">
      {scanning ? (
        <circle
          className="mascot-scan text-crimson"
          cx="22"
          cy="22"
          r="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      ) : null}
      <g className="mascot-float">
        <path
          className={`fill-obsidian ${outlineClass}`}
          d="M10 36 V20 A12 12 0 0 1 34 20 V36 L30 32 L26 36 L22 32 L18 36 L14 32 Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="miter"
        />
        <circle className={eyeClass} cx="17.5" cy="20" r="2" />
        <circle className={eyeClass} cx="26.5" cy="20" r="2" />
      </g>
    </svg>
  );
}

function MascotBody() {
  const { loading, study, mastered, tip } = useMascotState();
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const tipId = useId();
  const visible = pinned || hover;

  const rootRef = useRef<HTMLDivElement>(null);

  const dismiss = useCallback(() => {
    setPinned(false);
    setHover(false);
  }, []);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && visible) dismiss();
  };
  // The ghost toggles the bubble: open (pinned) when closed, fully closed when open,
  // even while the pointer still hovers it, so the bubble never feels stuck.
  const onGhostClick = () => {
    if (visible) dismiss();
    else setPinned(true);
  };

  // A pinned bubble also closes on any press outside the mascot.
  useEffect(() => {
    if (!pinned) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current !== null && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        dismiss();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [pinned, dismiss]);

  const eyes: Tone = study ? 'crimson' : mastered ? 'verified' : 'bone';
  const mood = loading ? 'dissecting' : study ? 'study' : mastered ? 'mastered' : 'idle';

  return (
    // The wrapper ignores pointer events so it never covers graph nodes or zoom controls.
    <div className="pointer-events-none absolute bottom-7 right-3 z-10" data-mascot={mood}>
      <div
        ref={rootRef}
        className="pointer-events-auto flex items-center gap-2"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onKeyDown={onKeyDown}
      >
        {visible ? (
          <div
            id={tipId}
            className="flex max-w-xs items-start gap-2 border border-hairline bg-surface py-1 pl-2 pr-1 text-xs text-bone"
          >
            <span className="py-0.5">{tip}</span>
            <button
              type="button"
              aria-label="Dismiss tip"
              title="Dismiss"
              onClick={dismiss}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center border border-transparent text-muted transition-colors duration-150 hover:border-crimson/60 hover:text-bone"
            >
              <X aria-hidden="true" size={12} strokeWidth={2} />
            </button>
          </div>
        ) : null}
        <button
          type="button"
          aria-label="Kiro mascot tip"
          aria-expanded={visible}
          aria-describedby={visible ? tipId : undefined}
          onClick={onGhostClick}
          className="block h-11 w-11 shrink-0 p-0"
        >
          <Ghost outline={mastered ? 'verified' : 'bone'} eyes={eyes} scanning={loading} />
        </button>
      </div>
    </div>
  );
}

export function KiroMascot() {
  if (isKiroWebview() || import.meta.env.MODE === 'test') return null;
  return <MascotBody />;
}
