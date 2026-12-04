// First-Time Interactive Tour (Phase 1B). A skippable 6-step forensic walkthrough for
// new standalone Web visitors. Each step spotlights a real control (found by its
// `data-tour` attribute) with a crimson ring and anchors the card beside it, with an
// arrow pointing at the control's centre. A missing target falls back to a plain
// bottom-right card. Non-blocking: the ring ignores pointer events, there is no focus
// trap, and the rest of the app stays usable. Progress is stored in localStorage only
// (no account needed). Never auto-opens in the Kiro webview or under Vitest.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { isKiroWebview } from '../../core/kiroBridge';

export const TOUR_STORAGE_KEY = 'stupid_code_tour_v1';

/** Where the card sits relative to its target. */
type Placement = 'below' | 'right' | 'left' | 'top-center';

interface TourStep {
  /** Matches a `data-tour` attribute in the shell. */
  target: string;
  placement: Placement;
  title: string;
  body: string;
}

const STEPS: readonly TourStep[] = [
  {
    target: 'ingest',
    placement: 'below',
    title: '1. Ingest a Codebase',
    body: 'Start here. Point Stupid Code at any GitHub repo or local workspace to run deterministic Tree-sitter AST extraction.',
  },
  {
    target: 'rail',
    placement: 'right',
    title: '2. Specimen Rail & Vital Organs',
    body: 'Tree-sitter + PageRank ranks your highest-impact files and symbols automatically at 0 LLM tokens.',
  },
  {
    target: 'canvas',
    placement: 'top-center',
    title: '3. AST Graph & Arterial Blast Radius',
    body: 'Click any node to isolate live upstream callers and downstream dependencies, or switch between Files, Symbols, and Topology.',
  },
  {
    target: 'slab',
    placement: 'left',
    title: '4. L1 / L2 / L3 Autopsy Lenses',
    body: 'Dissect Syntax, Execution Flow + DSA, and Architecture tradeoffs\u2014cached deterministically by normalized AST hash.',
  },
  {
    target: 'study-mode',
    placement: 'below',
    title: '5. Study Mode & Exorcism Check',
    body: 'Flip Study Mode ON to unlock 60-second Exorcism Checks, prove real code ownership, and mark modules Mastered.',
  },
  {
    target: 'engine',
    placement: 'below',
    title: '6. Cloud API & Local Ollama Engine',
    body: 'Run fast on Cloud Gemini API by default, or connect your own local Ollama backend anytime.',
  },
];

/** Spotlight padding around the target, in px. */
const RING_PAD = 4;
/** Space between the ring and the card edge (room for the arrow), in px. */
const GAP = 14;
/** Minimum distance between the card and the viewport edge, in px. */
const MARGIN = 12;
/** Closest the arrow may sit to a card corner, in px. */
const ARROW_INSET = 18;
/** How far below the canvas top edge the card sits (clears the view tabs), in px. */
const CANVAS_INSET = 56;
/** Re-measure interval while open, for layout shifts no event reports, in ms. */
const LAYOUT_POLL_MS = 250;

function readTourFlag(): string | null {
  try {
    return window.localStorage.getItem(TOUR_STORAGE_KEY);
  } catch {
    return null;
  }
}

function markTourDone(): void {
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, 'done');
  } catch {
    // Storage unavailable (private mode, quota): the tour simply shows again next visit.
  }
}

/** True only on a first visit to the standalone Web app, never in tests or the Kiro webview. */
export function shouldAutoOpenTour(): boolean {
  if (import.meta.env.MODE === 'test' || isKiroWebview()) return false;
  return !readTourFlag();
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface Geometry {
  /** Spotlight ring box (target plus RING_PAD), or null when the target is missing. */
  ring: Box | null;
  ringRadius: number;
  cardW: number;
  cardH: number;
  vw: number;
  vh: number;
}

type ArrowSide = 'top' | 'bottom' | 'left' | 'right';

interface CardLayout {
  top: number;
  left: number;
  arrow: { side: ArrowSide; offset: number } | null;
}

function clamp(value: number, min: number, max: number): number {
  return max < min ? min : Math.min(Math.max(value, min), max);
}

function sameGeometry(a: Geometry | null, b: Geometry): boolean {
  if (a === null) return false;
  const ringsEqual =
    a.ring === b.ring ||
    (a.ring !== null &&
      b.ring !== null &&
      a.ring.top === b.ring.top &&
      a.ring.left === b.ring.left &&
      a.ring.width === b.ring.width &&
      a.ring.height === b.ring.height);
  return (
    ringsEqual && a.ringRadius === b.ringRadius && a.cardW === b.cardW && a.cardH === b.cardH && a.vw === b.vw && a.vh === b.vh
  );
}

/** Reads the target box and corner radius; null when the target is absent or not rendered. */
function measureTarget(target: string): { ring: Box; radius: number } | null {
  const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  if (el === null) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  const radius = Number.parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 0;
  return {
    ring: { top: r.top - RING_PAD, left: r.left - RING_PAD, width: r.width + RING_PAD * 2, height: r.height + RING_PAD * 2 },
    radius: radius > 0 ? Math.min(radius + RING_PAD, 9999) : 0,
  };
}

/** Places the card beside the ring, inside the viewport, with the arrow aimed at the target centre. */
function layoutCard(placement: Placement, g: Geometry): CardLayout {
  const { ring, cardW: w, cardH: h, vw, vh } = g;
  const maxLeft = vw - w - MARGIN;
  const maxTop = vh - h - MARGIN;
  if (ring === null) {
    return { top: clamp(vh - h - 20, MARGIN, maxTop), left: clamp(vw - w - 20, MARGIN, maxLeft), arrow: null };
  }
  const cx = ring.left + ring.width / 2;
  const cy = ring.top + ring.height / 2;
  const alongX = (left: number) => clamp(cx - left, ARROW_INSET, w - ARROW_INSET);
  const alongY = (top: number) => clamp(cy - top, ARROW_INSET, h - ARROW_INSET);
  switch (placement) {
    case 'below': {
      const left = clamp(cx - w / 2, MARGIN, maxLeft);
      const top = clamp(ring.top + ring.height + GAP, MARGIN, maxTop);
      return { top, left, arrow: { side: 'top', offset: alongX(left) } };
    }
    case 'right': {
      const left = clamp(ring.left + ring.width + GAP, MARGIN, maxLeft);
      const top = clamp(cy - h / 2, MARGIN, maxTop);
      return { top, left, arrow: { side: 'left', offset: alongY(top) } };
    }
    case 'left': {
      const left = clamp(ring.left - GAP - w, MARGIN, maxLeft);
      const top = clamp(cy - h / 2, MARGIN, maxTop);
      return { top, left, arrow: { side: 'right', offset: alongY(top) } };
    }
    case 'top-center': {
      // Inside the canvas near its top edge; the arrow points down at the canvas centre.
      const left = clamp(cx - w / 2, MARGIN, maxLeft);
      const top = clamp(ring.top + CANVAS_INSET, MARGIN, maxTop);
      return { top, left, arrow: { side: 'bottom', offset: alongX(left) } };
    }
  }
}

/** A rotated square straddling the card edge; its two bordered sides form the pointer. */
const ARROW_CLASS: Record<ArrowSide, string> = {
  top: '-top-[7px] -ml-[6px] border-l border-t',
  bottom: '-bottom-[7px] -ml-[6px] border-b border-r',
  left: '-left-[7px] -mt-[6px] border-b border-l',
  right: '-right-[7px] -mt-[6px] border-r border-t',
};

interface FirstTimeTourProps {
  open: boolean;
  onClose: () => void;
}

export function FirstTimeTour({ open, onClose }: FirstTimeTourProps) {
  const [step, setStep] = useState(0);
  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const current = STEPS[step];
  const target = current?.target ?? null;

  // Each opening (first visit or replay) starts at step 1 and moves focus to the card.
  useEffect(() => {
    if (!open) return;
    setStep(0);
    cardRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      markTourDone();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const measure = useCallback(() => {
    if (target === null) return;
    const card = cardRef.current;
    const found = measureTarget(target);
    const next: Geometry = {
      ring: found?.ring ?? null,
      ringRadius: found?.radius ?? 0,
      cardW: card?.offsetWidth ?? 352,
      cardH: card?.offsetHeight ?? 200,
      vw: window.innerWidth,
      vh: window.innerHeight,
    };
    setGeometry((prev) => (sameGeometry(prev, next) ? prev : next));
  }, [target]);

  // Measure before paint on every step, so the card never flashes at a stale position.
  useLayoutEffect(() => {
    if (open) measure();
  }, [open, measure]);

  // Follow the target through window resizes, scrolling (any container, via capture),
  // size changes of the target or the card, and layout shifts that move the target
  // without resizing it (a sibling growing once data loads), which no event reports, so
  // a light poll covers those. Updates are coalesced to one per frame and only re-render
  // when a number actually changed.
  useEffect(() => {
    if (!open || target === null) return undefined;
    let frame = 0;
    const schedule = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    const poll = window.setInterval(schedule, LAYOUT_POLL_MS);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(schedule);
      const el = document.querySelector(`[data-tour="${target}"]`);
      if (el !== null) observer.observe(el);
      if (cardRef.current !== null) observer.observe(cardRef.current);
    }
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.clearInterval(poll);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      observer?.disconnect();
    };
  }, [open, target, measure]);

  if (!open || !current) return null;

  const total = STEPS.length;
  const last = step === total - 1;
  const dismiss = () => {
    markTourDone();
    onClose();
  };

  const ring = geometry?.ring ?? null;
  const layout = geometry !== null ? layoutCard(current.placement, geometry) : null;
  // Until the first measurement the card sits bottom-right, which is also the fallback.
  const cardStyle: CSSProperties = layout !== null ? { top: layout.top, left: layout.left } : { bottom: 20, right: 20 };
  const arrow = layout?.arrow ?? null;
  const arrowStyle: CSSProperties | undefined =
    arrow === null ? undefined : arrow.side === 'top' || arrow.side === 'bottom' ? { left: arrow.offset } : { top: arrow.offset };

  return createPortal(
    <>
      {ring !== null ? (
        <div
          aria-hidden="true"
          data-tour-spotlight={current.target}
          className="pointer-events-none fixed z-[60] border-2 border-crimson shadow-[0_0_0_9999px_rgba(9,9,11,0.5)] transition-all duration-300 ease-out"
          style={{ top: ring.top, left: ring.left, width: ring.width, height: ring.height, borderRadius: geometry?.ringRadius ?? 0 }}
        />
      ) : null}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="first-time-tour-title"
        aria-describedby="first-time-tour-body"
        tabIndex={-1}
        data-tour-card={ring !== null ? current.placement : 'fallback'}
        style={cardStyle}
        className="fixed z-[61] w-[min(22rem,calc(100vw-2.5rem))] rounded-sm border border-crimson/60 bg-surface p-4 text-bone shadow-[0_12px_32px_rgba(0,0,0,0.55)] outline-none transition-[top,left] duration-300 ease-out focus-visible:border-crimson"
      >
        {arrow !== null ? (
          <span
            aria-hidden="true"
            style={arrowStyle}
            className={`pointer-events-none absolute h-3 w-3 rotate-45 border-crimson/60 bg-surface transition-[top,left] duration-300 ease-out ${ARROW_CLASS[arrow.side]}`}
          />
        ) : null}

        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.24em] text-muted">
          <span>Forensic Walkthrough</span>
          <span aria-label={`Step ${step + 1} of ${total}`}>
            {step + 1} / {total}
          </span>
        </div>

        <div aria-hidden="true" className="mt-2 flex gap-1">
          {STEPS.map((s, i) => (
            <span key={s.target} className={`h-0.5 flex-1 ${i <= step ? 'bg-crimson' : 'bg-hairline'}`} />
          ))}
        </div>

        <h2 id="first-time-tour-title" className="m-0 mt-3 text-sm font-semibold text-bone">
          {current.title}
        </h2>
        <p id="first-time-tour-body" className="m-0 mt-1.5 text-[13px] leading-relaxed text-muted">
          {current.body}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={dismiss}
            className="rounded-sm px-1 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-muted transition-colors duration-150 hover:text-bone"
          >
            Skip Tour
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="rounded-sm border border-hairline px-2.5 py-1 text-sm text-bone transition-colors duration-150 hover:border-muted disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-hairline"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => (last ? dismiss() : setStep((s) => Math.min(total - 1, s + 1)))}
              className="rounded-sm border border-crimson/60 bg-crimson/10 px-2.5 py-1 text-sm text-bone transition-colors duration-150 hover:border-crimson"
            >
              {last ? 'Finish' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
