import type { ReactNode } from 'react';

const paths: Record<string, ReactNode> = {
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 4h1m3 0h1m3 0h1m-9 3h1m3 0h1"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/></>,
  play: <><circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  tooth: <path d="M12 4C8 1 3 3 3 8c0 4 2 5 3 10 .6 3 2.2 4 3 1l1.1-4.3c.7-2.3 3.1-2.3 3.8 0L15 19c.8 3 2.4 2 3-1 1-5 3-6 3-10 0-5-5-7-9-4Zm0 0c.7.5 1.5.8 2.5.9"/>,
  diamond: <path d="m2 9 4-5h12l4 5-10 12L2 9Zm0 0h20M6 4l6 17 6-17M8 9l4-5 4 5"/>,
  heart: <path d="M20.8 5.4a5 5 0 0 0-7.1 0L12 7l-1.7-1.6a5 5 0 0 0-7.1 7L12 21l8.8-8.6a5 5 0 0 0 0-7Z"/>,
  chat: <path d="M20 4H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2v4l5-4h9a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2ZM7 9h10M7 13h6"/>,
  plan: <><rect x="6" y="4" width="14" height="17" rx="2"/><path d="M10 4V2h6v2M10 10h6m-6 4h6m-6 4h4"/></>,
  check: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  phone: <path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a13 13 0 0 1-7-7l2-2-2-5Z"/>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></>,
  instagram: <><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/></>,
  pin: <><path d="M20 10c0 5.4-8 11-8 11S4 15.4 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/></>,
  chevron: <path d="m9 5 7 7-7 7"/>,
  search: <><circle cx="10.9" cy="10.9" r="6.5"/><path d="m16 16 4 4"/></>,
  photo: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m4 17 5-5 4 4 3-3 5 5"/><circle cx="8" cy="8" r="1"/></>,
  upload: <path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>,
  trash: <><path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14m-8 4v6m4-6v6"/></>,
  restore: <path d="M4 5v6h6m-6 0a8 8 0 1 1 2 8"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  sliders: <path d="M3 6h6m4 0h8M3 12h12m4 0h2M3 18h4m4 0h10M9 4v4m6 2v4m-8 2v4"/>,
  eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  sparkle: <path d="M12 2c1.3 6 4 8.7 10 10-6 1.3-8.7 4-10 10-1.3-6-4-8.7-10-10 6-1.3 8.7-4 10-10Z"/>,
};

export function Icon({ name, size = 24 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
