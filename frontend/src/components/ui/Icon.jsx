// Lightweight inline SVG icon set (original line icons, 24×24 grid, currentColor).
// Usage: <Icon name="search" size={18} />  — decorative by default (aria-hidden).

const PATHS = {
  menu: <path d="M4 7h16M4 12h16M4 17h10" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
  arrowLeft: <path d="M19 12H5M11 6l-6 6 6 6" />,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20.5c1.4-3.6 4.4-5.5 8-5.5s6.6 1.9 8 5.5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.9-3.4 3.4-5.2 6.5-5.2s5.6 1.8 6.5 5.2" />
      <path d="M15.5 4.6a3.5 3.5 0 0 1 0 6.8M17.2 14.9c2.1.5 3.6 2.2 4.3 5.1" />
    </>
  ),
  logout: (
    <>
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
      <path d="m9 16-4-4 4-4M5 12h11" />
    </>
  ),
  login: (
    <>
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
      <path d="m10 8 4 4-4 4M14 12H3" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3.8 2.9 19.5h18.2L12 3.8Z" />
      <path d="M12 10v4.2M12 16.9v.1" />
    </>
  ),
  siren: (
    <>
      <path d="M7 18v-6a5 5 0 0 1 10 0v6" />
      <path d="M4.5 18h15v2.5h-15zM12 3v2M4.2 6.2l1.4 1.4M19.8 6.2l-1.4 1.4" />
    </>
  ),
  heart: (
    <path d="M12 20.2s-7.5-4.6-7.5-10.4A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8c0 5.8-7.5 10.4-7.5 10.4Z" />
  ),
  handHeart: (
    <>
      <path d="M12 11.4s-4-2.4-4-5.3A2.2 2.2 0 0 1 12 4.7a2.2 2.2 0 0 1 4 1.4c0 2.9-4 5.3-4 5.3Z" />
      <path d="M3 14.5h3.2l3.4 1.8h3.6a1.4 1.4 0 0 1 0 2.8H9.5" />
      <path d="m13.5 19 5.3-2.4a1.6 1.6 0 0 1 1.6 2.7L14 22H6.5L3 20.5" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5.5" y="4.5" width="13" height="16.5" rx="2" />
      <path d="M9 4.5V3h6v1.5M9 11h6M9 15h4" />
    </>
  ),
  stethoscope: (
    <>
      <path d="M6 3.5H5v5a4 4 0 0 0 8 0v-5h-1" />
      <path d="M9 12.5v2a5 5 0 0 0 10 0v-1.5" />
      <circle cx="19" cy="11" r="2" />
    </>
  ),
  bell: (
    <>
      <path d="M18 15.5V11a6 6 0 0 0-12 0v4.5L4.5 18h15L18 15.5Z" />
      <path d="M10 20.5a2.1 2.1 0 0 0 4 0" />
    </>
  ),
  mapPin: (
    <>
      <path d="M12 21s-6.8-6-6.8-11.3a6.8 6.8 0 0 1 13.6 0C18.8 15 12 21 12 21Z" />
      <circle cx="12" cy="9.6" r="2.4" />
    </>
  ),
  phone: (
    <path d="M5.2 3.5h3l1.8 4.6-2.3 1.4a11.5 11.5 0 0 0 6.8 6.8l1.4-2.3 4.6 1.8v3a2 2 0 0 1-2.1 2A16.5 16.5 0 0 1 3.2 5.6a2 2 0 0 1 2-2.1Z" />
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3.8 6.5 8.2 6.3 8.2-6.3" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="16" rx="2" />
      <path d="M4 10h16M8.5 3v4M15.5 3v4" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 19 6v5.2c0 4.4-2.9 8.2-7 9.8-4.1-1.6-7-5.4-7-9.8V6l7-3Z" />
      <path d="m9.3 12 2 2 3.6-3.8" />
    </>
  ),
  clinic: (
    <>
      <path d="M4 21V8.5L12 4l8 4.5V21" />
      <path d="M12 9.5v6M9 12.5h6M3 21h18" />
    </>
  ),
  home: <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1v-9.5Z" />,
  activity: <path d="M3 12h4l2.5-6.5 5 13L17 12h4" />,
  camera: (
    <>
      <path d="M4 8h3.2L9 5.5h6L16.8 8H20a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.3" r="3.5" />
    </>
  ),
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" />,
  trash: <path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 14h9l1-14M10 10.5v6M14 10.5v6" />,
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" />
      <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
    </>
  ),
  graduation: (
    <>
      <path d="M2.5 9 12 4.5 21.5 9 12 13.5 2.5 9Z" />
      <path d="M6.5 11v5c3 2.2 8 2.2 11 0v-5M21.5 9v5" />
    </>
  ),
  sparkle: <path d="M12 3.5c.6 4.3 2.4 6.3 7 7-4.6.7-6.4 2.7-7 7-.6-4.3-2.4-6.3-7-7 4.6-.7 6.4-2.7 7-7Z" />,
  upload: <path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4.5 14.5V19a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4.5" />,
  image: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m20.5 16-4.5-4.5L7 19" />
    </>
  ),
};

// Filled paw used as a brand glyph; kept separate from the stroke set.
export function PawGlyph({ size = 24, className = '', title, ...rest }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      {...rest}
    >
      {title && <title>{title}</title>}
      <path d="M12 22c-3.9 0-7-1.9-7-4.8 0-2.7 3.1-6.4 7-6.4s7 3.7 7 6.4c0 2.9-3.1 4.8-7 4.8Z" />
      <ellipse cx="3.6" cy="9.6" rx="2.3" ry="3" transform="rotate(-22 3.6 9.6)" />
      <ellipse cx="8.6" cy="4.2" rx="2.4" ry="3.2" transform="rotate(-8 8.6 4.2)" />
      <ellipse cx="15.4" cy="4.2" rx="2.4" ry="3.2" transform="rotate(8 15.4 4.2)" />
      <ellipse cx="20.4" cy="9.6" rx="2.3" ry="3" transform="rotate(22 20.4 9.6)" />
    </svg>
  );
}

export default function Icon({ name, size = 20, strokeWidth = 1.7, className = '', title, ...rest }) {
  if (name === 'paw') return <PawGlyph size={size} className={className} title={title} {...rest} />;
  const glyph = PATHS[name];
  if (!glyph) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`pp-icon ${className}`}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
      {...rest}
    >
      {title && <title>{title}</title>}
      {glyph}
    </svg>
  );
}
