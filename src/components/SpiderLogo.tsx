interface SpiderLogoProps {
  size?: number;
  className?: string;
}

export function SpiderLogo({ size = 112, className = '' }: SpiderLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Spider'Alone Logo"
    >
      <defs>
        <linearGradient id="saShieldGrad" x1="20" y1="10" x2="140" y2="150" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1b2944" />
          <stop offset="50%" stopColor="#0d1526" />
          <stop offset="100%" stopColor="#090d18" />
        </linearGradient>
        <linearGradient id="saRedGrad" x1="35" y1="20" x2="125" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff3b47" />
          <stop offset="55%" stopColor="#c91624" />
          <stop offset="100%" stopColor="#7a0d17" />
        </linearGradient>
      </defs>

      {/* Outer Hex Crest */}
      <polygon
        points="80,8 142,40 142,114 80,152 18,114 18,40"
        fill="url(#saShieldGrad)"
        stroke="url(#saRedGrad)"
        strokeWidth="5"
      />

      {/* Inner Web Rings */}
      <polygon
        points="80,22 128,48 128,107 80,137 32,107 32,48"
        fill="none"
        stroke="#2f466e"
        strokeWidth="1.6"
        strokeOpacity="0.65"
      />
      <line x1="80" y1="22" x2="80" y2="137" stroke="#2f466e" strokeWidth="1.2" strokeOpacity="0.45" />
      <line x1="32" y1="48" x2="128" y2="107" stroke="#2f466e" strokeWidth="1.2" strokeOpacity="0.45" />
      <line x1="128" y1="48" x2="32" y2="107" stroke="#2f466e" strokeWidth="1.2" strokeOpacity="0.45" />

      {/* Crimson Spider Emblem */}
      {/* Upper Legs */}
      <path d="M68 72 L46 58 L38 40" stroke="url(#saRedGrad)" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M92 72 L114 58 L122 40" stroke="url(#saRedGrad)" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      {/* Mid-Upper Legs */}
      <path d="M66 80 L40 72 L28 58" stroke="url(#saRedGrad)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M94 80 L120 72 L132 58" stroke="url(#saRedGrad)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      {/* Mid-Lower Legs */}
      <path d="M66 88 L42 94 L32 114" stroke="url(#saRedGrad)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M94 88 L118 94 L128 114" stroke="url(#saRedGrad)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      {/* Lower Legs */}
      <path d="M69 96 L52 112 L50 130" stroke="url(#saRedGrad)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M91 96 L108 112 L110 130" stroke="url(#saRedGrad)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />

      {/* Head & Abdomen */}
      <polygon points="80,55 92,69 80,82 68,69" fill="url(#saRedGrad)" />
      <polygon points="80,76 96,95 80,122 64,95" fill="url(#saRedGrad)" />

      {/* Expressive Sharp White Eyes */}
      <polygon points="62,64 76,71 67,75" fill="#f5f8ff" />
      <polygon points="98,64 84,71 93,75" fill="#f5f8ff" />
    </svg>
  );
}
