// Command_Bar (Requirement 5.1). Tab order: repository selector, Ingest,
// vitals, Study Mode switch, visual mode toggle.
// Standalone Web gets the flagship header (taller bar, 36px mark, larger wordmark,
// crimson hairline). The Kiro webview keeps the compact bar synced to the IDE theme.
import { useState } from 'react';
import { isKiroWebview } from '../../core/kiroBridge';
import { BrandLogo } from '../shared/BrandLogo';
import { AudioToggle } from './AudioToggle';
import { IngestModal } from './IngestModal';
import { RepoSelector } from './RepoSelector';
import { StudyModeSwitch } from './StudyModeSwitch';
import { VisualModeToggle } from './VisualModeToggle';
import { VitalsMeter } from './VitalsMeter';

export function CommandBar() {
  const [ingestOpen, setIngestOpen] = useState(false);
  const web = !isKiroWebview();
  return (
    <header
      role="banner"
      aria-labelledby="command-bar-heading"
      className={`relative z-30 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b ${
        web
          ? 'min-h-[72px] border-crimson/25 bg-surface bg-[linear-gradient(180deg,var(--color-obsidian)_0%,var(--color-surface)_100%)] px-5 py-3'
          : 'border-hairline bg-surface px-3 py-2'
      }`}
    >
      <BrandLogo />
      <div className={`flex items-baseline ${web ? '-ml-1.5 gap-3' : '-ml-2 gap-2'}`}>
        <h1
          id="command-bar-heading"
          tabIndex={-1}
          className={`m-0 font-bold uppercase text-bone ${
            web ? 'text-lg leading-none tracking-[0.22em]' : 'text-sm tracking-[0.18em]'
          }`}
        >
          Stupid Code
        </h1>
        <span
          aria-hidden="true"
          className={
            web
              ? 'inline-flex items-center gap-1.5 self-center border-l border-crimson/40 pl-3 font-mono text-[10px] uppercase leading-none tracking-[0.3em] text-muted'
              : 'border-l border-hairline pl-2 font-mono text-[10px] uppercase tracking-widest text-muted'
          }
        >
          {web ? <span className="inline-block h-1 w-1 shrink-0 bg-crimson" /> : null}
          Code Autopsy
        </span>
      </div>
      <div className="flex items-center gap-2">
        <RepoSelector onIngest={() => setIngestOpen(true)} />
        <button
          type="button"
          onClick={() => setIngestOpen(true)}
          className="rounded-sm border border-hairline px-2.5 py-1 text-sm text-bone transition-colors duration-150 hover:border-muted"
        >
          Ingest
        </button>
      </div>
      <div className="min-w-[18rem] flex-1">
        <VitalsMeter />
      </div>
      <div className="flex items-center gap-3">
        <StudyModeSwitch />
        <VisualModeToggle />
        {web ? <AudioToggle /> : null}
      </div>
      {ingestOpen ? <IngestModal onClose={() => setIngestOpen(false)} /> : null}
    </header>
  );
}
