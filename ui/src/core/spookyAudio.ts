// Procedural forensic soundtrack. Everything is synthesized with the native Web Audio
// API; there are no audio files. Audio always starts muted on page load (no autoplay):
// the first toggle is a user gesture, which creates and resumes the context. Every entry
// point is a safe no-op when audio is off or Web Audio is missing (jsdom, Vitest).
//
// Two soundtracks, chosen by setAudioMode (Study Mode OFF = 'autopsy', ON = 'exorcism'):
//
// Autopsy (default):
//   1. Haunted pad: detuned D-minor voices through a slowly sweeping low-pass filter,
//      with a slow amplitude "breath". The chord glides through Dm, Bb/D, Gm/D, A/C#.
//   2. Music box: a sparse arpeggio on the current chord, scheduled with a look-ahead
//      timer and sent through a soft, filtered feedback echo.
//
// Exorcism (Study Mode on):
//   1. Tension pad: a low diminished drone (D, F, Ab: the D-Ab tritone) that sinks a
//      semitone and back, through a darker, slower-breathing low-pass filter.
//   2. Heartbeat: a soft "lub-dub" sub-pulse at about 52 BPM.
//   3. Bells: a sparser, lower-octave pattern with a longer, darker echo.
//
// Switching modes while playing crossfades the two tracks over CROSSFADE seconds.
// Micro-SFX (node ping, Exorcism open, verdict chime) play on the master bus.

type AudioCtor = typeof AudioContext;

export type AudioMode = 'autopsy' | 'exorcism';

interface Track {
  mode: AudioMode;
  /** Fades the track out over `fade` seconds, then stops and disconnects everything. */
  stop: (fade: number) => void;
}

let enabled = false;
let mode: AudioMode = 'autopsy';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let music: Track | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // A broken subscriber must not break audio.
    }
  });
}

/** Subscribe to preference changes (shape matches useSyncExternalStore). */
export function subscribeAudio(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isAudioEnabled(): boolean {
  return enabled;
}

export function getAudioMode(): AudioMode {
  return mode;
}

/** Lazily creates the context and master bus. Returns null when Web Audio is unavailable. */
function getContext(): { c: AudioContext; out: GainNode } | null {
  try {
    if (ctx === null || master === null) {
      if (typeof window === 'undefined') return null;
      const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return { c: ctx, out: master };
  } catch {
    return null;
  }
}

function safeDisconnect(node: AudioNode): void {
  try {
    node.disconnect();
  } catch {
    // Already disconnected.
  }
}

function safeStop(osc: OscillatorNode, at: number): void {
  try {
    osc.stop(at);
  } catch {
    // Already stopped.
  }
}

interface ToneSpec {
  freq: number;
  type: OscillatorType;
  /** Seconds from now. */
  at: number;
  dur: number;
  peak: number;
  attack: number;
  /** Optional exponential glide target in Hz. */
  toFreq?: number;
  /** Optional low-pass cutoff in Hz. */
  lowpass?: number;
}

function tone(c: AudioContext, out: AudioNode, spec: ToneSpec): void {
  const t0 = c.currentTime + spec.at;
  const osc = c.createOscillator();
  const env = c.createGain();
  osc.type = spec.type;
  osc.frequency.setValueAtTime(spec.freq, t0);
  if (spec.toFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(spec.toFreq, t0 + spec.dur);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(spec.peak, t0 + spec.attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + spec.dur);
  const nodes: AudioNode[] = [osc, env];
  let tail: AudioNode = osc;
  if (spec.lowpass !== undefined) {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = spec.lowpass;
    osc.connect(lp);
    tail = lp;
    nodes.push(lp);
  }
  tail.connect(env);
  env.connect(out);
  osc.start(t0);
  osc.stop(t0 + spec.dur + 0.05);
  osc.onended = () => nodes.forEach(safeDisconnect);
}

// ---------------------------------------------------------------------------
// Track plumbing shared by both soundtracks

/** Fade-in when audio is switched on, in seconds. */
const START_FADE = 2.5;
/** Mode-switch crossfade, in seconds. */
const CROSSFADE = 0.6;
/** Fade-out on mute or unmount, in seconds. */
const STOP_FADE = 0.7;

/** Scheduler wake-up interval in ms, and look-ahead window in seconds. */
const TICK_MS = 90;
const LOOKAHEAD = 0.3;
/** Background tabs throttle timers to about 1 s, so the window widens there. */
const HIDDEN_LOOKAHEAD = 1.4;

/** Everything one soundtrack owns, so it can be faded and torn down as a unit. */
interface Rig {
  c: AudioContext;
  /** Track bus: all layers feed it, and its gain carries the fades. */
  bed: GainNode;
  /** Every oscillator still running (continuous voices plus in-flight notes). */
  oscillators: Set<OscillatorNode>;
  /** Long-lived non-oscillator nodes, disconnected on release. */
  nodes: AudioNode[];
}

/** Freezes a param at its current value so a new ramp starts from there (no jump, no click). */
function holdParam(param: AudioParam, t: number): void {
  const p = param as AudioParam & { cancelAndHoldAtTime?: (time: number) => AudioParam };
  if (typeof p.cancelAndHoldAtTime === 'function') {
    p.cancelAndHoldAtTime(t);
  } else {
    const value = param.value;
    param.cancelScheduledValues(t);
    param.setValueAtTime(value, t);
  }
}

function openRig(c: AudioContext, out: AudioNode, fadeIn: number): Rig {
  const now = c.currentTime;
  const bed = c.createGain();
  if (fadeIn > 1) {
    // Slow start from silence: exponential reads as an even swell.
    bed.gain.setValueAtTime(0.0001, now);
    bed.gain.exponentialRampToValueAtTime(1, now + fadeIn);
  } else {
    // Crossfade: linear, mirrored by the outgoing track's linear fade-out.
    bed.gain.setValueAtTime(0, now);
    bed.gain.linearRampToValueAtTime(1, now + fadeIn);
  }
  bed.connect(out);
  return { c, bed, oscillators: new Set(), nodes: [bed] };
}

/** Fades the rig out, stops every oscillator after the fade and releases the graph. */
function closeRig(rig: Rig, fade: number): void {
  const { c, bed } = rig;
  const t = c.currentTime;
  try {
    holdParam(bed.gain, t);
    bed.gain.linearRampToValueAtTime(0, t + fade);
  } catch {
    // Context already closed.
  }
  const all = [...rig.oscillators];
  rig.oscillators.clear();
  all.forEach((o) => safeStop(o, t + fade + 0.05));
  // Released on a timer rather than an onended handler: a note that had already ended
  // would fire early and cut the rest of the graph off mid-fade.
  const release = () => {
    all.forEach(safeDisconnect);
    rig.nodes.forEach(safeDisconnect);
  };
  setTimeout(release, Math.ceil((fade + 0.25) * 1000));
}

/** Immediate teardown after a failed build. */
function abortRig(rig: Rig): void {
  rig.oscillators.forEach((o) => {
    safeStop(o, 0);
    safeDisconnect(o);
  });
  rig.oscillators.clear();
  rig.nodes.forEach(safeDisconnect);
}

/** Starts a continuous oscillator owned by the rig. */
function voice(rig: Rig, type: OscillatorType, freq: number, dest: AudioNode | AudioParam, level: number): OscillatorNode {
  const { c } = rig;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const gain = c.createGain();
  gain.gain.value = level;
  osc.connect(gain);
  gain.connect(dest as AudioNode);
  rig.oscillators.add(osc);
  rig.nodes.push(gain);
  return osc;
}

/** Feedback echo bus feeding the bed; returns its input. */
function echoBus(rig: Rig, delayTime: number, feedbackGain: number, toneHz: number, wetGain: number): GainNode {
  const { c, bed } = rig;
  const input = c.createGain();
  input.gain.value = 1;
  const delay = c.createDelay(2);
  delay.delayTime.value = delayTime;
  const feedback = c.createGain();
  feedback.gain.value = feedbackGain;
  const echoTone = c.createBiquadFilter();
  echoTone.type = 'lowpass';
  echoTone.frequency.value = toneHz;
  const wet = c.createGain();
  wet.gain.value = wetGain;
  input.connect(bed);
  input.connect(delay);
  delay.connect(echoTone);
  echoTone.connect(feedback);
  feedback.connect(delay);
  echoTone.connect(wet);
  wet.connect(bed);
  rig.nodes.push(input, delay, feedback, echoTone, wet);
  return input;
}

/** A one-shot note owned by the rig: [frequency ratio, peak, decay seconds] partials. */
function strike(rig: Rig, dest: AudioNode, freq: number, at: number, partials: readonly (readonly [number, number, number])[]): void {
  const { c } = rig;
  partials.forEach(([ratio, peak, decay]) => {
    const osc = c.createOscillator();
    const env = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq * ratio;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(peak, at + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(env);
    env.connect(dest);
    rig.oscillators.add(osc);
    osc.start(at);
    osc.stop(at + decay + 0.05);
    osc.onended = () => {
      rig.oscillators.delete(osc);
      safeDisconnect(osc);
      safeDisconnect(env);
    };
  });
}

/**
 * Look-ahead scheduler: the timer only queues events; Web Audio plays them on time.
 * Returns the cancel function.
 */
function runScheduler(c: AudioContext, stepSeconds: number, firstAt: number, onStep: (step: number, at: number) => void): () => void {
  let step = 0;
  let nextAt = firstAt;
  const schedule = (): void => {
    try {
      const hidden = typeof document !== 'undefined' && document.hidden;
      const horizon = c.currentTime + (hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD);
      while (nextAt < horizon) {
        onStep(step, nextAt);
        nextAt += stepSeconds;
        step += 1;
      }
    } catch {
      // A scheduling failure leaves the pad running; it never throws into the UI.
    }
  };
  schedule();
  const timer = setInterval(schedule, TICK_MS);
  return () => clearInterval(timer);
}

// ---------------------------------------------------------------------------
// Autopsy soundtrack (Study Mode off)

/** Seconds per arpeggio step (about 65 BPM eighth notes). */
const STEP = 0.46;
/** Steps per chord: two bars of eight. */
const STEPS_PER_CHORD = 16;

interface Chord {
  /** Pad voices in Hz: three chord tones plus a sub root. */
  pad: readonly [number, number, number, number];
  /** Bell tones: root, third, fifth, octave, colour tone. */
  box: readonly [number, number, number, number, number];
}

// D minor with a harmonic-minor turn. Pad voices move by step so the glide stays smooth.
const PROGRESSION: readonly Chord[] = [
  // Dm (colour: Eb, the Phrygian flat second)
  { pad: [146.83, 174.61, 220.0, 73.42], box: [587.33, 698.46, 880.0, 1174.66, 622.25] },
  // Bb/D
  { pad: [146.83, 174.61, 233.08, 58.27], box: [466.16, 587.33, 698.46, 932.33, 1046.5] },
  // Gm/D
  { pad: [146.83, 196.0, 233.08, 49.0], box: [392.0, 466.16, 587.33, 783.99, 880.0] },
  // A/C# (colour: Bb, the flat ninth)
  { pad: [138.59, 164.81, 220.0, 55.0], box: [440.0, 554.37, 659.26, 880.0, 932.33] },
];

// Two bars of arpeggio; null is a rest. Indices point into Chord.box.
const PATTERN: readonly (number | null)[] = [
  0, 2, 3, null, 1, 2, null, null,
  3, null, 2, 4, 1, null, 0, null,
];

/** Builds the Autopsy layers on the rig and returns the scheduler's cancel function. */
function buildAutopsy(rig: Rig): () => void {
  const { c, bed } = rig;
  const now = c.currentTime;
  const first = PROGRESSION[0]!;

  // Layer 1: haunted pad.
  const padFilter = c.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 620;
  padFilter.Q.value = 1.4;
  const padGain = c.createGain();
  padGain.gain.value = 0.09;
  padFilter.connect(padGain);
  padGain.connect(bed);
  rig.nodes.push(padFilter, padGain);

  // The filter sweeps between about 300 and 940 Hz every ~18 s.
  const sweep = voice(rig, 'sine', 0.055, padFilter.frequency, 320);
  // Slow amplitude breath, offset from the filter so the two never line up.
  const breath = voice(rig, 'sine', 0.083, padGain.gain, 0.03);

  // Each pad voice is a pair of oscillators detuned against each other.
  const voices: OscillatorNode[][] = first.pad.map((freq, i) => {
    const sub = i === 3;
    return (sub ? [0] : [-7, 7]).map((detune) => {
      const osc = voice(rig, sub ? 'sine' : 'sawtooth', freq, padFilter, sub ? 0.55 : 0.16);
      osc.detune.value = detune;
      return osc;
    });
  });

  // Layer 2: music box with a filtered feedback echo (dotted-eighth delay).
  const boxBus = echoBus(rig, STEP * 1.5, 0.38, 2200, 0.45);

  sweep.start(now);
  breath.start(now);
  voices.flat().forEach((o) => o.start(now));

  return runScheduler(c, STEP, now + 0.6, (step, at) => {
    const chord = PROGRESSION[Math.floor(step / STEPS_PER_CHORD) % PROGRESSION.length]!;
    const inChord = step % STEPS_PER_CHORD;
    if (inChord === 0) {
      // Glide every pad voice to the new chord.
      voices.forEach((pair, i) => {
        const freq = chord.pad[i]!;
        pair.forEach((osc) => osc.frequency.setTargetAtTime(freq, at, 0.9));
      });
    }
    const slot = PATTERN[inChord];
    if (slot !== null && slot !== undefined) {
      const humanize = (Math.random() - 0.5) * 0.02;
      const accent = inChord % 8 === 0 ? 1 : 0.75;
      // Sine fundamental plus a quickly fading upper partial: a soft celesta strike.
      strike(rig, boxBus, chord.box[slot]!, at + humanize, [
        [1, 0.07 * accent, 1.9],
        [3.01, 0.014 * accent, 0.35],
      ]);
    }
  });
}

// ---------------------------------------------------------------------------
// Exorcism soundtrack (Study Mode on)

/** Seconds per step; the heartbeat lands every other step (about 52 BPM). */
const EX_STEP = 0.58;
/** Steps per chord: about 18.5 s on each drone. */
const EX_STEPS_PER_CHORD = 32;

// A diminished drone (the D-Ab tritone over a minor third) that sinks a semitone to
// C# and back. Ab is held across both so the glide only moves three voices.
const EX_PROGRESSION: readonly Chord[] = [
  // D dim: D3 F3 Ab3 over D2 (colour: Eb4)
  { pad: [146.83, 174.61, 207.65, 73.42], box: [293.66, 349.23, 415.3, 587.33, 311.13] },
  // C# minor (Ab spelled G#): C#3 E3 G#3 over C#2 (colour: D4)
  { pad: [138.59, 164.81, 207.65, 69.3], box: [277.18, 329.63, 415.3, 554.37, 293.66] },
];

// Four bars of eight, mostly rests: five strikes in ~18.5 s.
const EX_PATTERN: readonly (number | null)[] = [
  0, null, null, null, null, null, 2, null,
  null, null, null, null, 4, null, null, null,
  1, null, null, null, null, null, null, null,
  3, null, null, null, 2, null, null, null,
];

/** One soft, low-passed sub thump: half of a heartbeat. */
function thump(rig: Rig, at: number, freq: number, toFreq: number, peak: number, dur: number): void {
  const { c, bed } = rig;
  const osc = c.createOscillator();
  const lp = c.createBiquadFilter();
  const env = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(toFreq, at + dur);
  lp.type = 'lowpass';
  lp.frequency.value = 160;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(peak, at + 0.014);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(lp);
  lp.connect(env);
  env.connect(bed);
  rig.oscillators.add(osc);
  osc.start(at);
  osc.stop(at + dur + 0.05);
  osc.onended = () => {
    rig.oscillators.delete(osc);
    [osc, lp, env].forEach(safeDisconnect);
  };
}

/** Builds the Exorcism layers on the rig and returns the scheduler's cancel function. */
function buildExorcism(rig: Rig): () => void {
  const { c, bed } = rig;
  const now = c.currentTime;
  const first = EX_PROGRESSION[0]!;

  // Layer 1: tension pad, darker and slower than the Autopsy pad.
  const padFilter = c.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 420;
  padFilter.Q.value = 1.8;
  const padGain = c.createGain();
  padGain.gain.value = 0.09;
  padFilter.connect(padGain);
  padGain.connect(bed);
  rig.nodes.push(padFilter, padGain);

  // The filter breathes between about 200 and 640 Hz every ~22 s.
  const sweep = voice(rig, 'sine', 0.045, padFilter.frequency, 220);
  const breath = voice(rig, 'sine', 0.061, padGain.gain, 0.028);

  const voices: OscillatorNode[][] = first.pad.map((freq, i) => {
    const sub = i === 3;
    return (sub ? [0] : [-6, 6]).map((detune) => {
      const osc = voice(rig, sub ? 'sine' : 'sawtooth', freq, padFilter, sub ? 0.6 : 0.16);
      osc.detune.value = detune;
      return osc;
    });
  });

  // Layer 3: low bells through a longer, darker echo.
  const bellBus = echoBus(rig, EX_STEP * 1.5, 0.42, 1300, 0.5);

  sweep.start(now);
  breath.start(now);
  voices.flat().forEach((o) => o.start(now));

  return runScheduler(c, EX_STEP, now + 0.6, (step, at) => {
    const chord = EX_PROGRESSION[Math.floor(step / EX_STEPS_PER_CHORD) % EX_PROGRESSION.length]!;
    const inChord = step % EX_STEPS_PER_CHORD;
    if (inChord === 0) {
      voices.forEach((pair, i) => {
        const freq = chord.pad[i]!;
        pair.forEach((osc) => osc.frequency.setTargetAtTime(freq, at, 1.6));
      });
    }
    // Layer 2: heartbeat sub-pulse, "lub" then a softer "dub".
    if (step % 2 === 0) {
      thump(rig, at, 58, 42, 0.07, 0.22);
      thump(rig, at + 0.2, 52, 38, 0.045, 0.2);
    }
    const slot = EX_PATTERN[inChord];
    if (slot !== null && slot !== undefined) {
      const humanize = (Math.random() - 0.5) * 0.02;
      // Long sine fundamental plus a faint inharmonic partial: a low, distant bell.
      strike(rig, bellBus, chord.box[slot]!, at + humanize, [
        [1, 0.075, 2.6],
        [2.76, 0.01, 0.6],
      ]);
    }
  });
}

// ---------------------------------------------------------------------------
// Track lifecycle

function startTrack(which: AudioMode, fadeIn: number): Track | null {
  const bus = getContext();
  if (bus === null) return null;
  const rig = openRig(bus.c, bus.out, fadeIn);
  try {
    const cancel = which === 'exorcism' ? buildExorcism(rig) : buildAutopsy(rig);
    let stopped = false;
    return {
      mode: which,
      stop: (fade) => {
        if (stopped) return;
        stopped = true;
        cancel();
        closeRig(rig, fade);
      },
    };
  } catch {
    abortRig(rig);
    return null;
  }
}

function startMusic(): void {
  if (music !== null) return;
  music = startTrack(mode, START_FADE);
}

function stopMusic(fade: number): void {
  const current = music;
  music = null;
  if (current === null) return;
  try {
    current.stop(fade);
  } catch {
    // Nothing left to stop.
  }
}

/** Flips the preference and returns the new value. Call from a user gesture. */
export function toggleAudio(): boolean {
  enabled = !enabled;
  if (enabled) startMusic();
  else stopMusic(STOP_FADE);
  notify();
  return enabled;
}

/**
 * Selects the soundtrack: 'autopsy' (Study Mode off) or 'exorcism' (Study Mode on).
 * While playing, crossfades to the matching track; while muted, only records the mode
 * so the next unmute starts in it. Never creates audio on its own.
 */
export function setAudioMode(next: AudioMode): void {
  if (next !== 'autopsy' && next !== 'exorcism') return;
  mode = next;
  if (!enabled || music === null || music.mode === next) return;
  const outgoing = music;
  music = startTrack(next, CROSSFADE);
  try {
    outgoing.stop(CROSSFADE);
  } catch {
    // Nothing left to stop.
  }
}

/** Mutes and tears the soundtrack down (unmount). Safe to call at any time. */
export function stopAudio(): void {
  const wasEnabled = enabled;
  enabled = false;
  stopMusic(STOP_FADE);
  if (wasEnabled) notify();
}

/** Runs one SFX only when audio is on and Web Audio exists. Never throws. */
function sfx(play: (c: AudioContext, out: GainNode) => void): void {
  if (!enabled) return;
  try {
    const bus = getContext();
    if (bus === null) return;
    play(bus.c, bus.out);
  } catch {
    // Audio is decoration; it must never break the UI.
  }
}

/** Subtle telemetry ping when a node or file is selected. */
export function playNodePing(): void {
  sfx((c, out) => {
    tone(c, out, { freq: 1900, toFreq: 1250, type: 'sine', at: 0, dur: 0.09, peak: 0.03, attack: 0.004 });
    tone(c, out, { freq: 3400, type: 'triangle', at: 0, dur: 0.02, peak: 0.012, attack: 0.002 });
  });
}

/** Low resonant pulse when the Exorcism Check opens. */
export function playExorcismOpen(): void {
  sfx((c, out) => {
    tone(c, out, { freq: 72, toFreq: 58, type: 'sine', at: 0, dur: 1.1, peak: 0.12, attack: 0.06, lowpass: 300 });
    tone(c, out, { freq: 108, toFreq: 87, type: 'triangle', at: 0.04, dur: 0.9, peak: 0.04, attack: 0.08, lowpass: 260 });
  });
}

/** Harmonic resolution on pass, muted low thud on fail. */
export function playVerdictChime(passed: boolean): void {
  sfx((c, out) => {
    if (passed) {
      // D major with an added octave: the minor soundtrack resolves to its parallel major.
      [293.66, 369.99, 440, 587.33].forEach((freq, i) => {
        tone(c, out, { freq, type: 'sine', at: i * 0.07, dur: 1.4, peak: 0.035, attack: 0.02 });
      });
    } else {
      tone(c, out, { freq: 62, toFreq: 38, type: 'sine', at: 0, dur: 0.45, peak: 0.14, attack: 0.008, lowpass: 200 });
    }
  });
}
