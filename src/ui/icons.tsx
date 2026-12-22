const ICONS = {
  bike: 'M5.5 18a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm13 0a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5.5 14.5 9 8h6.5l3 6.5M9 8l3.5 6.5L15.5 8M15.5 8l-1-3H17M7.5 6h3',
  map: 'M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Zm0 0v14m6-12v14',
  chart: 'M4 20h16M7 16v-5m5 5V5m5 11V9',
  sliders: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.5 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-7 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  pause: 'M8.5 5v14m7-14v14',
  play: 'M8 5.5v13l10.5-6.5L8 5.5Z',
  flag: 'M6 21V4m0 1h11l-2.5 4L17 13H6',
  edit: 'm4 20 1-4.5L16 4.5l3.5 3.5L8.5 19 4 20Z',
  cards: 'M4 5h16v5.5H4ZM4 13.5h16V19H4Z',
  grid: 'M4.5 4.5h6v6h-6Zm9 0h6v6h-6Zm-9 9h6v6h-6Zm9 0h6v6h-6Z',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  trash: 'M5 7h14M10 7V4.5h4V7m-7.5 0 1 13h9l1-13',
} as const;

export function Icon({ name, size = 24 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'grip' ? 3.2 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Completion counter, shaped like a highway shield. */
export function Shield({ count, size = 40 }: { count: number; size?: number }) {
  const label = String(count);
  return (
    <svg
      className="shield"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      role="img"
      aria-label={`Completed ${count} ${count === 1 ? 'time' : 'times'}`}
    >
      <path
        className="shield-edge"
        d="M20 1.5c3 2.4 7.6 3 11.6 1.3L38 9.4c-2 4-1.2 7.4.2 11 2.2 6.6-3.4 11.6-9.4 13.4-3.6 1-6.6 2.4-8.8 4.9-2.2-2.5-5.2-3.9-8.8-4.9C5.2 32 -.4 27 1.8 20.4c1.4-3.6 2.2-7 .2-11l6.4-6.6C12.4 4.5 17 3.9 20 1.5Z"
      />
      <path
        className="shield-face"
        d="M20 4.6c3.2 2 7.2 2.5 11 1.2l4 4.1c-1.4 3.8-.6 7.3.7 11 1.6 4.9-2.8 8.8-7.6 10.2-3.4 1-6 2.2-8.1 4.2-2.1-2-4.7-3.2-8.1-4.2-4.8-1.4-9.2-5.3-7.6-10.2 1.3-3.7 2.1-7.2.7-11l4-4.1c3.8 1.3 7.8.8 11-1.2Z"
      />
      <text x="20" y="20.5" textAnchor="middle" dominantBaseline="central" fontSize={label.length > 2 ? 14 : 19}>
        {label}
      </text>
    </svg>
  );
}
