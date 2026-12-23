import React from 'react';

export type ResourceIconKind = 'wood' | 'stone' | 'ore' | 'food' | 'pearls' | 'dna' | 'all' | 'fish';

export type HudActionIconKind =
  | 'aim'
  | 'bow'
  | 'sword'
  | 'shield'
  | 'ram'
  | 'target'
  | 'crown'
  | 'clock'
  | 'vehicle'
  | 'boat'
  | 'flag'
  | 'gather'
  | 'skull'
  | 'star'
  | 'home'
  | 'wings'
  | 'boss'
  | 'guard';

interface IconProps {
  className?: string;
  size?: number;
}

/**
 * Crisp inline SVG icons for all resources — guaranteed never to render as empty □ tofu squares on any OS/browser.
 */
export const ResourceIcon: React.FC<IconProps & { kind: ResourceIconKind }> = ({
  kind,
  className = '',
  size = 14,
}) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    className: `inline-block shrink-0 align-middle ${className}`,
    'aria-hidden': true as const,
  };

  switch (kind) {
    case 'wood':
      // Stacked timber log with growth rings
      return (
        <svg {...common}>
          <rect x="3" y="8" width="18" height="8" rx="3.5" fill="#92400e" stroke="#f59e0b" strokeWidth="1.6" />
          <ellipse cx="6.5" cy="12" rx="2.3" ry="3.6" fill="#fcd34d" stroke="#78350f" strokeWidth="1.3" />
          <circle cx="6.5" cy="12" r="0.9" fill="#78350f" />
          <path d="M11 10.5h7M12 13.5h5.5" stroke="#fde68a" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />
        </svg>
      );
    case 'stone':
      // Faceted granite boulder
      return (
        <svg {...common}>
          <path
            d="M5 17L3.5 11.5L8.5 5.5L16.5 6.5L20.5 12L18 18.5L5 17Z"
            fill="#94a3b8"
            stroke="#e2e8f0"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M8.5 5.5L11.5 11.5L18 18.5M11.5 11.5L20.5 12M11.5 11.5L5 17" stroke="#475569" strokeWidth="1.2" />
        </svg>
      );
    case 'ore':
      // Pickaxe / glowing copper-gold ore crystal cluster
      return (
        <svg {...common}>
          <path
            d="M4.5 17.5L7 9.5L12 5L17.5 8.5L19.5 17.5H4.5Z"
            fill="#334155"
            stroke="#94a3b8"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M10 15L12 8.5L14.8 11.5L13 15.5H10Z" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.1" />
          <path d="M6.8 15.5L8.2 11.5L10.3 13.5L9.2 16H6.8Z" fill="#f59e0b" />
          <circle cx="15.8" cy="14" r="1.4" fill="#fbbf24" />
        </svg>
      );
    case 'food':
      // Juicy ripe berry / fruit with leaf
      return (
        <svg {...common}>
          <circle cx="12" cy="13.5" r="6.5" fill="#ea580c" stroke="#fed7aa" strokeWidth="1.4" />
          <path d="M12 7C12 4.8 14.5 3.5 17 4.2C16.2 6.4 14.2 7.5 12 7Z" fill="#4ade80" stroke="#166534" strokeWidth="1.1" />
          <path d="M12 7V4.2" stroke="#854d0e" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="9.8" cy="11.6" r="1.4" fill="#ffedd5" opacity="0.65" />
        </svg>
      );
    case 'fish':
      return (
        <svg {...common}>
          <path
            d="M4 12C6.5 8.2 11.5 7.5 16 11.5L20 8.5V15.5L16 12.5C11.5 16.5 6.5 15.8 4 12Z"
            fill="#38bdf8"
            stroke="#e0f2fe"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="11.4" r="1.1" fill="#0f172a" />
        </svg>
      );
    case 'pearls':
      // Luminous ocean pearl inside shell sheen
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7.5" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.6" />
          <circle cx="9.6" cy="9.4" r="2.2" fill="#ffffff" />
          <path d="M8.5 16.2C10.5 17.5 13.8 17.3 15.8 15.4" stroke="#7dd3fc" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'dna':
      // Double helix DNA strand
      return (
        <svg {...common}>
          <path d="M7 4C7 9 17 9 17 14C17 17.5 13 19.5 7 20" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
          <path d="M17 4C17 9 7 9 7 14C7 17.5 11 19.5 17 20" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
          <path d="M8.5 7h7M9 12h6M8.5 17h7" stroke="#fef3c7" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'all':
    default:
      // 4-color resource bundle diamond
      return (
        <svg {...common}>
          <circle cx="8" cy="8.5" r="3.2" fill="#d97706" stroke="#fde68a" strokeWidth="1.1" />
          <circle cx="16" cy="8.5" r="3.2" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.1" />
          <circle cx="8" cy="16" r="3.2" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1.1" />
          <circle cx="16" cy="16" r="3.2" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1.1" />
        </svg>
      );
  }
};

/**
 * Crisp inline SVG icons for combat, siege, aiming, era timers, and commands — zero tofu squares.
 */
export const HudActionIcon: React.FC<IconProps & { kind: HudActionIconKind }> = ({
  kind,
  className = '',
  size = 14,
}) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: `inline-block shrink-0 align-middle ${className}`,
    'aria-hidden': true as const,
  };

  switch (kind) {
    case 'aim':
    case 'target':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      );
    case 'bow':
      return (
        <svg {...common}>
          <path d="M6 18C12 17 17 12 18 6" />
          <path d="M6 18L18 6" strokeWidth="1.4" opacity="0.65" />
          <path d="M5 5l14 14" />
          <path d="M15 19h4v-4" />
        </svg>
      );
    case 'sword':
      return (
        <svg {...common}>
          <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
          <path d="M13 19l6-6" />
          <path d="M16 16l4 4" />
          <path d="M19 21l2-2" />
        </svg>
      );
    case 'shield':
    case 'guard':
      return (
        <svg {...common}>
          <path d="M12 3l7 3v5c0 4.8-3 8.4-7 10-4-1.6-7-5.2-7-10V6l7-3Z" fill="currentColor" fillOpacity="0.18" />
        </svg>
      );
    case 'ram':
      return (
        <svg {...common}>
          <rect x="4" y="8" width="13" height="6" rx="1.5" fill="currentColor" fillOpacity="0.2" />
          <path d="M17 7l4 4-4 4V7Z" fill="currentColor" />
          <circle cx="7.5" cy="17.5" r="2" />
          <circle cx="14.5" cy="17.5" r="2" />
        </svg>
      );
    case 'crown':
      return (
        <svg {...common}>
          <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z" fill="currentColor" fillOpacity="0.25" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7v5l3.5 2" />
        </svg>
      );
    case 'vehicle':
      return (
        <svg {...common}>
          <path d="M4 14l2-5h12l2 5v4h-2v-1H6v1H4v-4Z" fill="currentColor" fillOpacity="0.18" />
          <circle cx="7.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="16.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'boat':
      return (
        <svg {...common}>
          <path d="M3 15l3 4h12l3-4H3Z" fill="currentColor" fillOpacity="0.2" />
          <path d="M12 4v11M12 5l6 7h-6" />
        </svg>
      );
    case 'flag':
      return (
        <svg {...common}>
          <path d="M5 21V4" />
          <path d="M5 5h12l-2.5 4L17 13H5" fill="currentColor" fillOpacity="0.25" />
        </svg>
      );
    case 'gather':
      return (
        <svg {...common}>
          <path d="M14.5 5.5l4 4L9 19H5v-4l9.5-9.5Z" />
          <path d="M12 8l4 4" />
        </svg>
      );
    case 'skull':
    case 'boss':
      return (
        <svg {...common}>
          <path d="M6 13a6 6 0 1 1 12 0c0 2-1 3.5-2 4.5V20H8v-2.5C7 16.5 6 15 6 13Z" fill="currentColor" fillOpacity="0.16" />
          <circle cx="9.5" cy="12.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="12.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'home':
      return (
        <svg {...common}>
          <path d="M3 11l9-7 9 7" />
          <path d="M6 10v9h12v-9" fill="currentColor" fillOpacity="0.18" />
        </svg>
      );
    case 'wings':
      return (
        <svg {...common}>
          <path d="M3 7c4 0 7 3 9 7 2-4 5-7 9-7-1 6-4 10-9 11-5-1-8-5-9-11Z" fill="currentColor" fillOpacity="0.2" />
        </svg>
      );
    case 'star':
    default:
      return (
        <svg {...common}>
          <path d="M12 3l2.7 5.6 6.2.9-4.5 4.3 1.1 6.2L12 17l-5.5 3 1.1-6.2-4.5-4.3 6.2-.9L12 3Z" fill="currentColor" fillOpacity="0.25" />
        </svg>
      );
  }
};
