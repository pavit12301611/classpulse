/**
 * Sculpted 3D clay clouds, organic floating pebbles, scalloped cloud-wave dividers,
 * and a tiny smiling Cloud-Buddy mascot — pure lightweight SVG (zero image bloat,
 * theme-aware via CSS variables, respects prefers-reduced-motion).
 */

export function ClaySkyBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {/* Top-left large puffy cloud */}
      <svg
        viewBox="0 0 360 150"
        className="cp-float-slow absolute -left-14 top-10 w-64 opacity-90 sm:w-96"
        fill="none"
      >
        <defs>
          <linearGradient id="cpCloudL" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--cp-cloud-top)" />
            <stop offset="100%" stopColor="var(--cp-cloud-bot)" />
          </linearGradient>
          <filter id="cpCloudSh" x="-20%" y="-20%" width="140%" height="150%">
            <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="var(--cp-cloud-shadow)" />
          </filter>
        </defs>
        <g filter="url(#cpCloudSh)">
          <path
            d="M66 118h214c31 0 54-19 54-44 0-24-21-43-49-44-8-20-29-32-55-32-19 0-37 7-48 19-9-6-20-9-32-9-29 0-53 19-57 44-27 2-47 18-47 37 0 17 9 29 20 29z"
            fill="url(#cpCloudL)"
          />
          <ellipse cx="148" cy="54" rx="46" ry="18" fill="rgba(255,255,255,0.45)" />
        </g>
      </svg>

      {/* Top-right fluffy sunlit cloud */}
      <svg
        viewBox="0 0 340 140"
        className="cp-float-med absolute -right-12 top-20 w-56 opacity-90 sm:w-80"
        fill="none"
      >
        <defs>
          <linearGradient id="cpCloudR" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--cp-cloud-top)" />
            <stop offset="100%" stopColor="var(--cp-cloud-bot-alt)" />
          </linearGradient>
        </defs>
        <path
          d="M58 112h220c27 0 48-17 48-39 0-21-18-38-42-40-10-19-30-31-55-31-24 0-45 12-56 29-8-4-17-6-27-6-27 0-49 17-54 39-22 3-38 16-38 30 0 12 2 18 4 18z"
          fill="url(#cpCloudR)"
        />
        <ellipse cx="212" cy="40" rx="44" ry="16" fill="rgba(255,255,255,0.48)" />
      </svg>

      {/* Soft lower drifting mini clouds */}
      <svg
        viewBox="0 0 220 90"
        className="cp-float-slow absolute bottom-24 left-[8%] hidden w-44 opacity-80 md:block"
        fill="none"
      >
        <path
          d="M36 74h142c19 0 33-12 33-28 0-15-13-27-30-28-7-12-20-18-35-18-16 0-30 8-37 20-5-2-10-3-16-3-17 0-32 11-36 25-15 2-25 11-25 20 0 8 2 12 4 12z"
          fill="var(--cp-cloud-top)"
        />
      </svg>

      {/* Floating sculpted matte clay orbs (3D depth accents) */}
      <span
        className="cp-float-med absolute left-[5%] top-[44%] hidden h-12 w-12 rounded-full lg:block"
        style={{
          background: 'radial-gradient(circle at 30% 28%, #FFD8BF, #F59E6C 68%, #DA7440)',
          boxShadow: '0 14px 26px rgba(218,116,64,0.28), inset 0 3px 5px rgba(255,255,255,0.65)',
        }}
      />
      <span
        className="cp-float-slow absolute right-[6%] top-[52%] hidden h-14 w-14 rounded-full lg:block"
        style={{
          background: 'radial-gradient(circle at 32% 28%, #D8E9FF, #7FB4FF 65%, #4A84E8)',
          boxShadow: '0 14px 26px rgba(74,132,232,0.25), inset 0 3px 5px rgba(255,255,255,0.7)',
        }}
      />
      <span
        className="cp-float-med absolute bottom-20 right-[14%] hidden h-9 w-9 rounded-full md:block"
        style={{
          background: 'radial-gradient(circle at 30% 28%, #CFFAE6, #5FD9A8 66%, #18A571)',
          boxShadow: '0 10px 20px rgba(24,165,113,0.24), inset 0 2px 4px rgba(255,255,255,0.7)',
        }}
      />
    </div>
  );
}

/** Smiling 3D clay cloud-buddy mascot sitting peacefully in the hero! */
export function CloudBuddyMascot({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 140" className={`cp-float-med ${className}`} role="img" aria-label="Smiling ClassPulse cloud buddy">
      <defs>
        <radialGradient id="cbBody" cx="38%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="58%" stopColor="var(--cp-cloud-top)" />
          <stop offset="100%" stopColor="var(--cp-cloud-bot)" />
        </radialGradient>
        <radialGradient id="cbStar" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFF4B8" />
          <stop offset="100%" stopColor="#F59E0B" />
        </radialGradient>
      </defs>
      {/* Floating golden clay star */}
      <g transform="translate(174 26)">
        <path
          d="M0-14 4.2-4.6 14-3.4 6.7 3.6 8.6 13.5 0 8.5-8.6 13.5-6.7 3.6-14-3.4-4.2-4.6z"
          fill="url(#cbStar)"
        />
      </g>
      {/* Soft ground shadow */}
      <ellipse cx="106" cy="126" rx="68" ry="9" fill="var(--cp-cloud-shadow)" opacity="0.55" />
      {/* Sculpted puffy cloud body */}
      <path
        d="M46 112h120c22 0 38-14 38-32 0-17-14-31-33-32-6-20-26-34-50-34-21 0-40 11-48 27-4-1-9-2-14-2-21 0-38 14-41 32-16 3-26 14-26 26 0 10 4 15 10 15z"
        fill="url(#cbBody)"
      />
      {/* Top glossy clay highlight */}
      <ellipse cx="104" cy="36" rx="28" ry="10" fill="rgba(255,255,255,0.62)" />
      {/* Happy curved eyes */}
      <path d="M82 72c3-5 10-5 13 0" stroke="#2D2A42" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <path d="M121 72c3-5 10-5 13 0" stroke="#2D2A42" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      {/* Sweet tiny smile */}
      <path d="M99 84c5 6 13 6 18 0" stroke="#2D2A42" strokeWidth="4" strokeLinecap="round" fill="none" />
      {/* Rosy clay cheeks */}
      <ellipse cx="73" cy="83" rx="9" ry="5.5" fill="#FF9AA2" opacity="0.6" />
      <ellipse cx="143" cy="83" rx="9" ry="5.5" fill="#FF9AA2" opacity="0.6" />
      {/* Tiny mint sprout badge */}
      <path d="M116 14c-8-1-12-7-10-12 7 0 12 5 10 12z" fill="#34D399" />
      <path d="M118 14c2-8 9-11 14-8-2 7-8 10-14 8z" fill="#10B981" />
    </svg>
  );
}

/** Smooth scalloped cloud divider transitioning softly between sections */
export function CloudWaveDivider({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 1200 64"
      preserveAspectRatio="none"
      className={`block h-8 w-full sm:h-12 ${flip ? 'rotate-180' : ''}`}
      aria-hidden="true"
    >
      <path
        d="M0 64V36c34-18 76-22 118-8 38-28 96-30 142-6 46-24 108-22 152 6 52-30 122-28 172 4 44-22 98-20 140 6 48-28 114-26 160 6 44-26 108-26 156 2 46-22 108-18 160 6v26z"
        fill="var(--cp-cloud-band)"
      />
    </svg>
  );
}
