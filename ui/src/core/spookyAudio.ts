// Procedural forensic soundtrack. Everything is synthesized with the native Web Audio
// API; there are no audio files. Audio always starts muted on page load (no autoplay):
// the first toggle is a user gesture, which creates and resumes the context. Every entry
// point is a safe no-op when audio is off or Web Audio is missing (jsdom, Vitest).
//
// Layers:
//   1. Haunted pad: detuned D-minor voices through a slowly sweeping low-pass filter,
//      with a slow amplitude "breath". The chord glides through Dm, Bb/D, Gm/D, A/C#.
//   2. Music box: a sparse arpeggio on the current chord, scheduled with a look-ahead
//      timer and sent through a soft, filtered feedback echo.
//   3. Micro-SFX: node ping, Exorcism open, verdict chime, on the master bus.

type AudioCtor = typeof AudioContext;

let enabled = false;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let music: { stop: () => void } | null = null;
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
// Soundtrack

/** Seconds per arpeggio step (about 65 BPM eighth notes). */
const STEP = 0.46;
/** Steps per chord: two bars of eight. */
const STEPS_PER_CHORD = 16;
/** Scheduler wake-up interval in ms, and look-ahead window in seconds. */
const TICK_MS = 90;
const LOOKAHEAD = 0.3;
/** Background tabs throttle timers to about 1 s, so the window widens there. */
const HIDDEN_LOOKAHEAD = 1.4;

interface Chord {
  /** Pad voices in Hz: three chord tones around D3 plus a sub root. */
  pad: readonly [number, number, number, number];
  /** Music-box tones: root, third, fifth, octave, colour tone. */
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

function startMusic(): void {
  if (music !== null) return;
  const bus = getContext();
  if (bus === null) return;
  const { c, out } = bus;
  const oscillators = new Set<OscillatorNode>();
  const nodes: AudioNode[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;

  try {
    const now = c.currentTime;
    const first = PROGRESSION[0]!;

    // Music bus: slow fade-in so the soundtrack never starts abruptly.
    const bed = c.createGain();
    bed.gain.setValueAtTime(0.0001, now);
    bed.gain.exponentialRampToValueAtTime(1, now + 2.5);
    bed.connect(out);
    nodes.push(bed);

    // Layer 1: haunted pad.
    const padFilter = c.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 620;
    padFilter.Q.value = 1.4;
    const padGain = c.createGain();
    padGain.gain.value = 0.09;
    padFilter.connect(padGain);
    padGain.connect(bed);
    nodes.push(padFilter, padGain);

    // The filter sweeps between about 300 and 940 Hz every ~18 s.
    const sweep = c.createOscillator();
    sweep.frequency.value = 0.055;
    const sweepDepth = c.createGain();
    sweepDepth.gain.value = 320;
    sweep.connect(sweepDepth);
    sweepDepth.connect(padFilter.frequency);
    // Slow amplitude breath, offset from the filter so the two never line up.
    const breath = c.createOscillator();
    breath.frequency.value = 0.083;
    const breathDepth = c.createGain();
    breathDepth.gain.value = 0.03;
    breath.connect(breathDepth);
    breathDepth.connect(padGain.gain);
    [sweep, breath].forEach((o) => oscillators.add(o));
    nodes.push(sweepDepth, breathDepth);

    // Each pad voice is a pair of oscillators detuned against each other.
    const voices: OscillatorNode[][] = first.pad.map((freq, i) => {
      const sub = i === 3;
      const pair = (sub ? [0] : [-7, 7]).map((detune) => {
        const osc = c.createOscillator();
        osc.type = sub ? 'sine' : 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const level = c.createGain();
        level.gain.value = sub ? 0.55 : 0.16;
        osc.connect(level);
        level.connect(padFilter);
        oscillators.add(osc);
        nodes.push(level);
        return osc;
      });
      return pair;
    });

    // Layer 2: music box with a filtered feedback echo (dotted-eighth delay).
    const boxBus = c.createGain();
    boxBus.gain.value = 1;
    const delay = c.createDelay(2);
    delay.delayTime.value = STEP * 1.5;
    const feedback = c.createGain();
    feedback.gain.value = 0.38;
    const echoTone = c.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.value = 2200;
    const wet = c.createGain();
    wet.gain.value = 0.45;
    boxBus.connect(bed);
    boxBus.connect(delay);
    delay.connect(echoTone);
    echoTone.connect(feedback);
    feedback.connect(delay);
    echoTone.connect(wet);
    wet.connect(bed);
    nodes.push(boxBus, delay, feedback, echoTone, wet);

    const bell = (freq: number, at: number, accent: number): void => {
      // Sine fundamental plus a quickly fading upper partial: a soft celesta strike.
      const partials: readonly [number, number, number][] = [
        [1, 0.07 * accent, 1.9],
        [3.01, 0.014 * accent, 0.35],
      ];
      partials.forEach(([ratio, peak, decay]) => {
        const osc = c.createOscillator();
        const env = c.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq * ratio;
        env.gain.setValueAtTime(0.0001, at);
        env.gain.linearRampToValueAtTime(peak, at + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
        osc.connect(env);
        env.connect(boxBus);
        oscillators.add(osc);
        osc.start(at);
        osc.stop(at + decay + 0.05);
        osc.onended = () => {
          oscillators.delete(osc);
          safeDisconnect(osc);
          safeDisconnect(env);
        };
      });
    };

    sweep.start(now);
    breath.start(now);
    voices.flat().forEach((o) => o.start(now));

    // Look-ahead scheduler: the timer only queues events; Web Audio plays them on time.
    let step = 0;
    let nextAt = now + 0.6;
    const schedule = (): void => {
      try {
        const hidden = typeof document !== 'undefined' && document.hidden;
        const horizon = c.currentTime + (hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD);
        while (nextAt < horizon) {
          const chord = PROGRESSION[Math.floor(step / STEPS_PER_CHORD) % PROGRESSION.length]!;
          const inChord = step % STEPS_PER_CHORD;
          if (inChord === 0) {
            // Glide every pad voice to the new chord.
            voices.forEach((pair, i) => {
              const freq = chord.pad[i]!;
              pair.forEach((osc) => osc.frequency.setTargetAtTime(freq, nextAt, 0.9));
            });
          }
          const slot = PATTERN[inChord];
          if (slot !== null && slot !== undefined) {
            const humanize = (Math.random() - 0.5) * 0.02;
            bell(chord.box[slot]!, nextAt + humanize, inChord % 8 === 0 ? 1 : 0.75);
          }
          nextAt += STEP;
          step += 1;
        }
      } catch {
        // A scheduling failure leaves the pad running; it never throws into the UI.
      }
    };
    schedule();
    timer = setInterval(schedule, TICK_MS);

    music = {
      stop: () => {
        if (timer !== null) clearInterval(timer);
        timer = null;
        const t = c.currentTime;
        try {
          bed.gain.cancelScheduledValues(t);
          bed.gain.setValueAtTime(Math.max(bed.gain.value, 0.0001), t);
          bed.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        } catch {
          // Context already closed.
        }
        const all = [...oscillators];
        oscillators.clear();
        all.forEach((o) => safeStop(o, t + 0.8));
        // Disconnect the whole graph once the last oscillator has stopped.
        const last = all[all.length - 1];
        const release = () => {
          all.forEach(safeDisconnect);
          nodes.forEach(safeDisconnect);
        };
        if (last !== undefined) last.onended = release;
        else release();
      },
    };
  } catch {
    if (timer !== null) clearInterval(timer);
    oscillators.forEach((o) => {
      safeStop(o, 0);
      safeDisconnect(o);
    });
    nodes.forEach(safeDisconnect);
    music = null;
  }
}

function stopMusic(): void {
  const current = music;
  music = null;
  if (current === null) return;
  try {
    current.stop();
  } catch {
    // Nothing left to stop.
  }
}

/** Flips the preference and returns the new value. Call from a user gesture. */
export function toggleAudio(): boolean {
  enabled = !enabled;
  if (enabled) startMusic();
  else stopMusic();
  notify();
  return enabled;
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
