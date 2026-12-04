// Study Mode switch (Requirement 9). The displayed value changes only after the
// backend confirms; while pending the previous value stays and aria-busy is set.
import { useStudyMode } from '../../data/useStudyMode';
import { useAppState } from '../../state/store';
import { PlainText } from '../shared/PlainText';

export function StudyModeSwitch() {
  const { repoId, studyMode } = useAppState();
  const { pending, error, toggle } = useStudyMode();
  const on = studyMode === true;
  const label = studyMode === 'unknown' ? 'Study Mode unknown' : on ? 'Study Mode on' : 'Study Mode off';
  return (
    <div className="flex items-center gap-2 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-busy={pending}
        aria-label={label}
        disabled={repoId === null || pending}
        onClick={() => toggle(!on)}
        // Fixed minimum width (and a 15ch label box below) so On / Off / — never resize
        // the pill and shift the neighbouring controls.
        className={`inline-flex min-w-[134px] items-center justify-center gap-2 rounded-sm border px-2.5 py-1 text-xs font-medium transition-colors duration-150 disabled:text-muted ${
          on ? 'border-verified text-bone' : 'border-hairline text-muted hover:text-bone'
        }`}
      >
        <span
          aria-hidden="true"
          className={`relative inline-block h-3.5 w-6 rounded-full ${on ? 'bg-verified' : 'bg-hairline'}`}
        >
          <span
            className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-bone transition-all ${
              on ? 'left-3' : 'left-0.5'
            }`}
          />
        </span>
        <span className="inline-block min-w-[15ch] whitespace-nowrap text-left">
          {on ? 'Study Mode: On' : studyMode === 'unknown' ? 'Study Mode: —' : 'Study Mode: Off'}
        </span>
      </button>
      {/* The pending note keeps its space while hidden, so it never pushes the next control. */}
      <span aria-hidden={!pending} className={`whitespace-nowrap text-xs text-muted ${pending ? '' : 'invisible'}`}>
        Updating…
      </span>
      {error ? <PlainText as="span" text={error.message} className="text-xs text-signal" /> : null}
      <span role="status" aria-live="polite" className="sr-only">
        {error ? error.message : label}
      </span>
    </div>
  );
}
