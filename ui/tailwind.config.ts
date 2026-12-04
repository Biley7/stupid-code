import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';

/**
 * Token color that also supports opacity modifiers (`border-crimson/25`). Tailwind cannot
 * apply alpha to a bare `var()`, so a literal modifier is expressed with `color-mix`;
 * every unmodified utility still resolves to the plain variable.
 */
function token(name: string) {
  return ({ opacityValue }: { opacityValue?: string }): string => {
    const alpha = Number(opacityValue);
    if (opacityValue === undefined || !/^[0-9.]+$/.test(opacityValue) || !(alpha < 1)) return `var(${name})`;
    return `color-mix(in srgb, var(${name}) ${Math.round(alpha * 1000) / 10}%, transparent)`;
  };
}

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // Full replacement (not `extend`): no default palette color exists.
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      obsidian: token('--color-obsidian'),
      surface: token('--color-surface'),
      bone: token('--color-bone'),
      muted: token('--color-muted'),
      hairline: token('--color-hairline'),
      crimson: token('--color-crimson'),
      signal: token('--color-signal'),
      verified: token('--color-verified'),
      stale: token('--color-stale'),
    } as unknown as Record<string, string>,
    fontFamily: {
      sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
    },
  },
  plugins: [
    plugin(({ addVariant }) => {
      addVariant('autopsy', '[data-visual-mode="autopsy"] &');
      addVariant('lab', '[data-visual-mode="lab"] &');
    }),
  ],
};

export default config;
