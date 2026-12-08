import { PawGlyph } from './Icon';

/**
 * Soft organic wave used to transition between page sections.
 * `fill` is the colour of the section the wave belongs to; `position`
 * decides whether it sits on the top or bottom edge of that section.
 */
export function WaveDivider({ fill = 'var(--pp-blush-200)', position = 'top', variant = 'a', className = '' }) {
  const paths = {
    a: 'M0 56C120 20 240 4 400 18s300 70 480 70 300-58 420-66c60-4 110 4 140 12V120H0Z',
    b: 'M0 40c160 46 300 62 470 40S780 6 960 10s320 52 480 30V120H0Z',
  };
  return (
    <div className={`pp-wave pp-wave--${position} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none">
        <path d={paths[variant] || paths.a} fill={fill} />
      </svg>
    </div>
  );
}

/**
 * Scattered paw prints for decorative backgrounds.
 * items: [{ top, left|right, size, rotate, opacity }]
 */
export function PawScatter({ items = [], color = 'var(--pp-brand-300)' }) {
  return (
    <div className="pp-paw-scatter" aria-hidden="true">
      {items.map((p, i) => (
        <span
          key={i}
          style={{
            top: p.top,
            bottom: p.bottom,
            left: p.left,
            right: p.right,
            color,
            opacity: p.opacity ?? 0.7,
            transform: `rotate(${p.rotate ?? 0}deg)`,
          }}
        >
          <PawGlyph size={p.size ?? 28} />
        </span>
      ))}
    </div>
  );
}

/** Centered or left-aligned section heading with eyebrow + supporting copy. */
export function SectionHeading({ eyebrow, title, children, align = 'center', className = '' }) {
  const centered = align === 'center';
  return (
    <div className={`pp-section-heading ${centered ? 'text-center mx-auto' : ''} ${className}`}>
      {eyebrow && <span className="pp-eyebrow mb-3">{eyebrow}</span>}
      <h2 className="pp-section-heading__title">{title}</h2>
      {children && <p className="pp-lead mb-0">{children}</p>}
    </div>
  );
}
