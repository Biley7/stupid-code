// Ambient autopsy-table atmosphere for the graph canvas: drifting spectral motes behind
// the graph and a slow crimson scanline sweeping over it. Standalone Web only: both
// render nothing inside the Kiro webview or in tests. The CSS additionally gates them on
// the Autopsy visual mode and hides them under prefers-reduced-motion. Pure CSS
// keyframes on transform and opacity, pointer-events disabled, no React state.
import type { CSSProperties } from 'react';
import { isKiroWebview } from '../../core/kiroBridge';

function ambientAllowed(): boolean {
  return !isKiroWebview() && import.meta.env.MODE !== 'test';
}

interface Mote {
  x: string;
  y: string;
  size: number;
  tone: 'bone' | 'crimson';
  opacity: number;
  duration: number;
  delay: number;
  dx: number;
  dy: number;
}

// Fixed table, so the layout is identical on every render.
const MOTES: readonly Mote[] = [
  { x: '8%', y: '72%', size: 2, tone: 'bone', opacity: 0.22, duration: 18, delay: -3, dx: 26, dy: -120 },
  { x: '19%', y: '34%', size: 3, tone: 'crimson', opacity: 0.3, duration: 22, delay: -11, dx: -18, dy: -90 },
  { x: '31%', y: '86%', size: 2, tone: 'bone', opacity: 0.18, duration: 15, delay: -7, dx: 14, dy: -140 },
  { x: '44%', y: '52%', size: 2, tone: 'crimson', opacity: 0.26, duration: 24, delay: -16, dx: 32, dy: -80 },
  { x: '57%', y: '18%', size: 3, tone: 'bone', opacity: 0.16, duration: 20, delay: -2, dx: -24, dy: 70 },
  { x: '66%', y: '64%', size: 2, tone: 'crimson', opacity: 0.28, duration: 14, delay: -9, dx: -12, dy: -110 },
  { x: '78%', y: '40%', size: 2, tone: 'bone', opacity: 0.2, duration: 19, delay: -13, dx: 20, dy: -95 },
  { x: '88%', y: '78%', size: 3, tone: 'crimson', opacity: 0.24, duration: 23, delay: -5, dx: -30, dy: -130 },
  { x: '94%', y: '24%', size: 2, tone: 'bone', opacity: 0.17, duration: 16, delay: -12, dx: -16, dy: 85 },
];

/** Faint floating dust, drawn behind the graph (render before the React Flow pane). */
export function SpectralMotes() {
  if (!ambientAllowed()) return null;
  return (
    <div aria-hidden="true" className="forensic-ambient spectral-motes pointer-events-none absolute inset-0 overflow-hidden">
      {MOTES.map((m, i) => (
        <span
          key={i}
          className={`spectral-mote ${m.tone === 'crimson' ? 'bg-crimson' : 'bg-bone'}`}
          style={
            {
              left: m.x,
              top: m.y,
              width: m.size,
              height: m.size,
              '--mote-opacity': m.opacity,
              '--mote-dx': `${m.dx}px`,
              '--mote-dy': `${m.dy}px`,
              animationDuration: `${m.duration}s`,
              animationDelay: `${m.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Slow vertical crimson sweep across the canvas grid (render after the React Flow pane). */
export function ForensicScanline() {
  if (!ambientAllowed()) return null;
  return (
    <div aria-hidden="true" className="forensic-ambient pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      <div className="forensic-scanline absolute inset-0" />
    </div>
  );
}
