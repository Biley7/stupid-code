import logoUrl from '../../assets/logo.png';
import { isKiroWebview } from '../../core/kiroBridge';

/** Unboxed brand mark: 36px in the standalone Web portal, compact 24px inside the Kiro webview. */
export function BrandLogo() {
  const size = isKiroWebview() ? 'h-6 w-6' : 'h-9 w-9';
  return (
    <img
      src={logoUrl}
      alt=""
      aria-hidden="true"
      className={`${size} shrink-0 object-contain mix-blend-lighten`}
    />
  );
}
