// Study Mode switch (Requirement 9). The displayed value changes only after the
// backend confirms; while pending the previous value stays and aria-busy is set.
// Layout contract: the switch occupies a fixed 138px in every state (off, on, unknown,
// pending, error). Pending is shown inside the pill; the pending announcement is
// sr-only; an error floats below the pill instead of sitting inline, so nothing in this
// component can push the neighbouring Command_Bar controls.
import { useStudyMode } from '../../data/useStudyMode';
import { useAppState } from '../../state/store';
import { PlainText } from '../shared/PlainText';

export function StudyModeSwitch() {
  const { repoId, studyMode } = useAppState();
  const { pending, error, toggle } = useStudyMode();
  const on = studyMode === true;
  const label = studyMode === 'unknown' ? 'Study Mode unknown' : on ? 'Study Mode on' : 'Study Mode off';
  return (
    <div className="relative flex shrink-0 items-center text-sm">
      <button
        type="button"
        role="switch"
        data-tour="study-mode"
        aria-checked={on}
        aria-busy={pending}
        aria-label={label}
        disabled={repoId === null || pending}
        onClick={() => toggle(!on)}
        className={`inline-flex w-[138px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-1 text-xs font-medium transition-colors duration-150 disabled:text-muted ${
          pending ? 'cursor-wait' : ''
        } ${on ? 'border-verified text-bone' : 'border-hairline text-muted hover:text-bone'}`}
      >
        <span
          aria-hidden="true"
          className={`relative inline-block h-3.5 w-[22px] shrink-0 rounded-full ${on ? 'bg-verified' : 'bg-hairline'}`}
        >
          <span
            className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-bone transition-all ${
              on ? 'left-[10px]' : 'left-0.5'
            } ${pending ? 'animate-pulse' : ''}`}
          />
        </span>
        <span>{on ? 'Study Mode: On' : studyMode === 'unknown' ? 'Study Mode: —' : 'Study Mode: Off'}</span>
      </button>
      {error ? (
        <PlainText
          as="span"
          text={error.message}
          className="absolute right-0 top-full z-40 mt-1 max-w-[18rem] truncate border border-hairline bg-surface px-1.5 py-0.5 text-xs text-signal"
        />
      ) : null}
      <span role="status" aria-live="polite" className="sr-only">
        {error ? error.message : pending ? 'Updating Study Mode…' : label}
      </span>
    </div>
  );
}
