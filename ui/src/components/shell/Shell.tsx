// Application layout (Requirement 5). Landmarks in tab order: Command_Bar,
// Specimen_Rail, Canvas, Autopsy_Slab. The shell fills the viewport and never scrolls:
// the Command_Bar stays fixed on top, and the three workspace columns each own their
// scrollbar.
import { isKiroWebview } from '../../core/kiroBridge';
import { useAppState } from '../../state/store';
import { CommandBar } from './CommandBar';
import { SpecimenRail } from '../rail/SpecimenRail';
import { Canvas } from '../canvas/Canvas';
import { NoticeBar } from './NoticeBar';
import { AutopsySlab } from '../slab/AutopsySlab';

/**
 * Study Mode crimson vignette (standalone Web only). An overlay above the three columns,
 * because an inset shadow on the container itself would be painted under their
 * backgrounds. It ignores pointer events and is hidden from assistive technology; the
 * Study Mode switch already announces the state.
 */
function StudyVignette() {
  const { studyMode } = useAppState();
  if (isKiroWebview()) return null;
  const on = studyMode === true;
  return (
    <div
      aria-hidden="true"
      data-study-vignette={on ? 'on' : 'off'}
      className={`pointer-events-none absolute inset-0 z-20 transition-shadow duration-500 ${
        on ? 'shadow-[inset_0_0_110px_rgba(220,38,38,0.16)]' : 'shadow-[inset_0_0_0_rgba(220,38,38,0)]'
      }`}
    />
  );
}

export function Shell() {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-obsidian text-bone">
      <CommandBar />
      <NoticeBar />
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <SpecimenRail />
        <Canvas />
        <AutopsySlab />
        <StudyVignette />
      </div>
      {/* Modals portal into #modal-root (index.html); this mount marks where ModalRoot content is composed. */}
      <div data-region="modal-mount" />
    </div>
  );
}
