// Original PawPal illustrations — minimal tonal silhouettes in the brand palette.
// Pure SVG, no external assets. All decorative (aria-hidden).

const INK = 'var(--pp-silhouette)';
const LINE = 'var(--pp-silhouette-line)';

export function CatSilhouette({ className = '', style }) {
  return (
    <svg viewBox="0 0 200 260" className={className} style={style} aria-hidden="true" focusable="false">
      <path
        d="M70 250C40 252 20 238 22 214c2-16 16-22 26-14"
        fill="none"
        stroke={INK}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        fill={INK}
        d="M72 76c-8-14-8-34-2-48l4-26 24 22c7-2 15-2 22 0l24-20 2 26c6 14 6 32-2 46-4 10-10 16-16 20 16 16 28 44 32 76 4 32 2 56-6 76H64c-18-2-26-20-22-42 4-36 18-74 42-106-6-8-10-16-12-24Z"
      />
      <path d="M78 10l13 14M140 12l-1 15" stroke="var(--pp-silhouette-accent)" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M60 252c-2-38 14-68 44-74M126 170c4 26 4 54 0 80"
        fill="none"
        stroke={LINE}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DogSilhouette({ className = '', style }) {
  return (
    <svg viewBox="0 0 220 262" className={className} style={style} aria-hidden="true" focusable="false">
      <path d="M186 232c18-8 28-26 26-44" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      <path
        fill={INK}
        d="M78 38c10-12 34-16 46-6 8 8 10 18 8 28 8 20 16 40 24 64 14 26 32 56 34 90 2 24-8 40-26 42H82c-8 0-10-8-2-10 6-26 8-56 6-86-2-24-8-42-16-54-8-8-14-14-18-18-8-2-16-4-20-8-6-4-6-14 2-18 14-4 32-10 44-24Z"
      />
      <path fill="var(--pp-silhouette-deep)" d="M112 34c14 4 20 26 16 54-2 10-14 10-16 0-4-18-6-38 0-54Z" />
      <ellipse cx="33" cy="70" rx="5.5" ry="4.6" fill="#24110f" />
      <path d="M72 112c20-2 44-10 62-20" fill="none" stroke="var(--pp-brand-300)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="84" cy="118" r="5" fill="var(--pp-brand-300)" />
      <path
        d="M164 256c-24-6-36-34-28-60 6-18 24-26 40-20M110 160c4 30 4 62-2 96"
        fill="none"
        stroke={LINE}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Editorial "arch" vignette: a pet silhouette standing in a soft arch,
 * with a small mocha accent disc. Used in hero, stats and CTA sections.
 */
export function ArchScene({ animal = 'cat', accent = 'tl', className = '' }) {
  const Pet = animal === 'dog' ? DogSilhouette : CatSilhouette;
  return (
    <div className={`pp-arch ${className}`} aria-hidden="true">
      <span className="pp-arch__shape" />
      <span className={`pp-arch__accent pp-arch__accent--${accent}`} />
      <span className="pp-arch__ring" />
      <Pet className={`pp-arch__pet pp-arch__pet--${animal}`} />
    </div>
  );
}
