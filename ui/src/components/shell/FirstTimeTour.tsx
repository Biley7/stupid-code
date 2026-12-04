// First-Time Interactive Tour (Phase 1B). A skippable 4-step forensic walkthrough card
// for new standalone Web visitors. Non-blocking: no backdrop, no focus trap, the rest of
// the app stays usable while it is open. Progress is stored in localStorage only (no
// account needed). Never auto-opens in the Kiro webview or under Vitest.
import { useEffect, useRef, useState } from 'react';
import { isKiroWebview } from '../../core/kiroBridge';

export const TOUR_STORAGE_KEY = 'stupid_code_tour_v1';

interface TourStep {
  title: string;
  body: string;
}

const STEPS: readonly TourStep[] = [
  {
    title: 'Specimen Rail & Vital Organs',
    body:
      'Tree-sitter parses every file and PageRank over the dependency graph ranks the modules the architecture leans on most. The Vital Organs list on the rail is computed deterministically, at 0 LLM tokens.',
  },
  {
    title: 'AST Graph & Arterial Blast Radius',
    body:
      'Click any file or symbol to isolate its live upstream callers and downstream dependencies. Toggle between Files, Symbols, and Topology to change the level of the dissection.',
  },
  {
    title: 'L1 / L2 / L3 Autopsy Lenses',
    body:
      'L1 explains syntax and primitives, L2 traces execution flow and real DSA patterns, L3 weighs architecture tradeoffs. Each dissection is cached deterministically by its normalized AST hash.',
  },
  {
    title: 'Study Mode & Exorcism Check',
    body:
      'Flip Study Mode ON to answer a code-grounded Socratic check and prove you own the code in about 60 seconds. Passing marks the module Mastered in emerald.',
  },
];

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

interface FirstTimeTourProps {
  open: boolean;
  onClose: () => void;
}

export function FirstTimeTour({ open, onClose }: FirstTimeTourProps) {
  const [step, setStep] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);

  // Each opening (first visit or replay) starts at step 1 and moves focus to the card.
  useEffect(() => {
    if (!open) return;
    setStep(0);
    cardRef.current?.focus();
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

  const current = STEPS[step];
  if (!open || !current) return null;

  const total = STEPS.length;
  const last = step === total - 1;
  const dismiss = () => {
    markTourDone();
    onClose();
  };

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby="first-time-tour-title"
      aria-describedby="first-time-tour-body"
      tabIndex={-1}
      className="fixed bottom-5 right-5 z-50 w-[min(22rem,calc(100vw-2.5rem))] rounded-sm border border-hairline bg-surface p-4 text-bone shadow-[0_12px_32px_rgba(0,0,0,0.55)] outline-none focus-visible:border-muted"
    >
      {/* Crimson corner accent. */}
      <span aria-hidden="true" className="pointer-events-none absolute -left-px -top-px h-px w-6 bg-crimson" />
      <span aria-hidden="true" className="pointer-events-none absolute -left-px -top-px h-6 w-px bg-crimson" />

      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.24em] text-muted">
        <span>Forensic Walkthrough</span>
        <span aria-label={`Step ${step + 1} of ${total}`}>
          {step + 1} / {total}
        </span>
      </div>

      <div aria-hidden="true" className="mt-2 flex gap-1">
        {STEPS.map((s, i) => (
          <span key={s.title} className={`h-0.5 flex-1 ${i <= step ? 'bg-crimson' : 'bg-hairline'}`} />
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
  );
}
