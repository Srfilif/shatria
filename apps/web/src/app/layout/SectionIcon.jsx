/**
 * SectionIcon.jsx — Monochrome line icons for the application navigation.
 *
 * Emoji render differently on every OS and cannot inherit the theme colour, so
 * the sidebar uses one stroke-based icon set instead. Icons are decorative:
 * the link label is always the accessible name.
 */

const ICONS = {
  dashboard: (
    <>
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      <path d="M9 22V12h6v10" />
    </>
  ),
  academy: (
    <>
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z" />
    </>
  ),
  tactics: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  chess: (
    <>
      <circle cx="12" cy="6" r="2.6" />
      <path d="M9.2 9.5h5.6l1.1 6H8.1Z" />
      <path d="M8 15.5h8" />
      <path d="M7 20h10" />
    </>
  ),
  analysis: (
    <>
      <path d="M3 3v18h18" />
      <path d="m7 15 4-4 3 3 5-6" />
    </>
  ),
  shop: (
    <>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" />
    </>
  ),
  online: (
    <>
      <path d="m14.5 17.5 6 3 1-1-3-6" />
      <path d="M13 19 4 10V4h6l9 9" />
      <path d="m9.5 17.5-6 3-1-1 3-6" />
      <path d="M11 19 20 10V4h-6" />
    </>
  ),
  friends: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20v-1.5a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5V20" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
      <path d="M18.5 13.7a5 5 0 0 1 3 4.8V20" />
    </>
  ),
  learn: (
    <>
      <path d="M22 10 12 5 2 10l10 5 10-5Z" />
      <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
    </>
  ),
  'ai-lab': (
    <>
      <rect x="5" y="5" width="14" height="14" rx="2" />
      <rect x="9" y="9" width="6" height="6" rx="1" />
      <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
    </>
  ),
  training: <path d="M22 12h-4l-3 8-6-16-3 8H2" />,
  network: (
    <>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
    </>
  ),
  statistics: (
    <>
      <path d="M3 3v18h18" />
      <path d="M8 17v-4M13 17V7M18 17v-7" />
    </>
  ),
  experiments: (
    <>
      <path d="M10 2v6.3a6.5 6.5 0 1 0 4 0V2" />
      <path d="M8.5 2h7" />
      <path d="M5.5 16h13" />
    </>
  ),
  arena: (
    <>
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M6 2h12v7a6 6 0 0 1-12 0Z" />
      <path d="M12 15v4M8 22h8" />
    </>
  ),
  brain: (
    <>
      <path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" />
      <path d="M3.2 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h4.8" />
    </>
  ),
  admin: (
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9Z" />
  ),
};

export default function SectionIcon({ name, className = '' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {ICONS[name] ?? ICONS.dashboard}
    </svg>
  );
}
