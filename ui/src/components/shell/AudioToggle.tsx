// Optional forensic soundtrack switch. Muted on every page load; hidden entirely in the
// Kiro webview. Playing: an animated 3-bar crimson equalizer and AUDIO. Off: a muted
// speaker and MUTE.
import { VolumeX } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { isKiroWebview } from '../../core/kiroBridge';
import { isAudioEnabled, subscribeAudio, toggleAudio } from '../../core/spookyAudio';

function Equalizer() {
  return (
    <span aria-hidden="true" className="audio-eq inline-flex h-3 items-end gap-[2px]">
      <span className="audio-eq-bar h-full w-[2px] bg-crimson" />
      <span className="audio-eq-bar h-full w-[2px] bg-crimson" />
      <span className="audio-eq-bar h-full w-[2px] bg-crimson" />
    </span>
  );
}

export function AudioToggle() {
  const on = useSyncExternalStore(subscribeAudio, isAudioEnabled, () => false);
  if (isKiroWebview()) return null;
  return (
    <button
      type="button"
      aria-label="Toggle forensic audio"
      aria-pressed={on}
      title={on ? 'Haunted soundtrack playing. Click to mute.' : 'Audio muted. Click to play the haunted soundtrack.'}
      onClick={() => {
        toggleAudio();
      }}
      // Fixed width: the AUDIO (equalizer) and MUTE (icon) states must not resize the pill.
      className={`inline-flex h-7 w-[84px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2 font-mono text-[10px] font-semibold uppercase leading-none tracking-[0.2em] transition-colors duration-150 ${
        on
          ? 'border-crimson/60 bg-crimson/10 text-bone hover:border-crimson'
          : 'border-hairline text-muted hover:border-muted hover:text-bone'
      }`}
    >
      {on ? <Equalizer /> : <VolumeX aria-hidden="true" size={13} strokeWidth={1.75} />}
      <span aria-hidden="true">{on ? 'Audio' : 'Mute'}</span>
    </button>
  );
}
