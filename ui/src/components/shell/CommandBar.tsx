// Command_Bar (Requirement 5.1). Tab order: repository selector, Ingest,
// vitals, Study Mode switch, visual mode toggle, then (standalone Web only) the Engine
// pill, audio and the tour replay button. The First-Time Tour card is owned here so the `?` button can
// reopen it.
// Standalone Web gets the flagship header (taller bar, 36px mark, larger wordmark,
// crimson hairline). The Kiro webview keeps the compact bar synced to the IDE theme.
import { useCallback, useEffect, useState } from 'react';
import { isKiroWebview } from '../../core/kiroBridge';
import { setAudioMode, stopAudio } from '../../core/spookyAudio';
import { useAppState } from '../../state/store';
import { BrandLogo } from '../shared/BrandLogo';
import { AudioToggle } from './AudioToggle';
import { EngineModal } from './EngineModal';
import { EnginePill } from './EnginePill';
import { FirstTimeTour, shouldAutoOpenTour } from './FirstTimeTour';
import { IngestModal } from './IngestModal';
import { RepoSelector } from './RepoSelector';
import { StudyModeSwitch } from './StudyModeSwitch';
import { VisualModeToggle } from './VisualModeToggle';
import { VitalsMeter } from './VitalsMeter';

export function CommandBar() {
  const [ingestOpen, setIngestOpen] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(shouldAutoOpenTour);
  const closeTour = useCallback(() => setTourOpen(false), []);
  const web = !isKiroWebview();
  const { studyMode } = useAppState();
  // Soundtrack follows Study Mode (standalone Web only; never in the webview or tests):
  // ON plays the Exorcism track, OFF (or unknown) the Autopsy track. While muted this
  // only records the mode, so the next unmute starts in the matching track.
  const audioSync = web && import.meta.env.MODE !== 'test';
  useEffect(() => {
    if (audioSync) setAudioMode(studyMode === true ? 'exorcism' : 'autopsy');
  }, [audioSync, studyMode]);
  // The audio toggle lives in this bar, so unmounting it tears the soundtrack down.
  useEffect(() => (audioSync ? stopAudio : undefined), [audioSync]);
  return (
    <header
      role="banner"
      aria-labelledby="command-bar-heading"
      // Layout contract (no horizontal shift): the brand, repository and control groups
      // are shrink-0 and every control inside them has a state-independent width; only
      // the centre Vitals column flexes. From xl (1280px) up the bar never wraps; below
      // that it may wrap, but at a fixed break point because no group changes width.
      className={`relative z-30 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b xl:flex-nowrap min-[1700px]:gap-x-4 ${
        web
          ? 'min-h-[72px] border-crimson/25 bg-surface bg-[linear-gradient(180deg,var(--color-obsidian)_0%,var(--color-surface)_100%)] px-5 py-3'
          : 'border-hairline bg-surface px-3 py-2'
      }`}
    >
      <div className={`flex shrink-0 items-center ${web ? 'gap-2.5' : 'gap-2'}`}>
        <BrandLogo />
        {/* Web: wordmark over the tag below 1700px (saves ~140px of row width), side by side from 1700px. */}
        <div
          className={
            web ? 'flex flex-col gap-1.5 min-[1700px]:flex-row min-[1700px]:items-baseline min-[1700px]:gap-3' : 'flex items-baseline gap-2'
          }
        >
          <h1
            id="command-bar-heading"
            tabIndex={-1}
            className={`m-0 whitespace-nowrap font-bold uppercase text-bone ${
              web ? 'text-lg leading-none tracking-[0.22em]' : 'text-sm tracking-[0.18em]'
            }`}
          >
            Stupid Code
          </h1>
          <span
            aria-hidden="true"
            className={
              web
                ? 'inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[10px] uppercase leading-none tracking-[0.3em] text-muted min-[1700px]:self-center min-[1700px]:border-l min-[1700px]:border-crimson/40 min-[1700px]:pl-3'
                : 'whitespace-nowrap border-l border-hairline pl-2 font-mono text-[10px] uppercase tracking-widest text-muted'
            }
          >
            {web ? <span className="inline-block h-1 w-1 shrink-0 bg-crimson" /> : null}
            Code Autopsy
          </span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <RepoSelector onIngest={() => setIngestOpen(true)} showEmptyIngest={false} />
        <button
          type="button"
          data-tour="ingest"
          onClick={() => setIngestOpen(true)}
          className="shrink-0 whitespace-nowrap rounded-sm border border-hairline px-2.5 py-1 text-sm text-bone transition-colors duration-150 hover:border-muted"
        >
          Ingest
        </button>
      </div>
      {/* The only flexible column. min-w-0 lets it absorb all slack at xl+, and the fixed
          min-height keeps loading / ready / refresh swaps from changing the bar height. */}
      {/* Below 1440px the stats can wrap to three lines, so that height is reserved up front. */}
      <div className="flex min-h-9 min-w-[16rem] flex-1 items-center max-[1439px]:min-h-[3.875rem] xl:min-w-0">
        <VitalsMeter />
      </div>
      <div className="flex shrink-0 items-center gap-2 min-[1700px]:gap-3">
        <StudyModeSwitch />
        <VisualModeToggle />
        {web ? <EnginePill onOpen={() => setEngineOpen(true)} /> : null}
        {web ? <AudioToggle /> : null}
        {web ? (
          <button
            type="button"
            aria-label="Replay tour"
            title="Replay the 6-step forensic walkthrough"
            onClick={() => setTourOpen(true)}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-hairline font-mono text-xs font-semibold leading-none text-muted transition-colors duration-150 hover:border-muted hover:text-bone"
          >
            <span aria-hidden="true">?</span>
          </button>
        ) : null}
      </div>
      {ingestOpen ? <IngestModal onClose={() => setIngestOpen(false)} /> : null}
      {web && engineOpen ? <EngineModal onClose={() => setEngineOpen(false)} /> : null}
      {web ? <FirstTimeTour open={tourOpen} onClose={closeTour} /> : null}
    </header>
  );
}
