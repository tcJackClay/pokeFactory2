interface ShrineAltarStageArtProps {
  variantId?: 'sacred_ash' | 'war_altar' | 'vitality_spring' | 'relic_altar';
  titleZh: string;
}

const SHRINE_PALETTE: Record<
  NonNullable<ShrineAltarStageArtProps['variantId']>,
  { core: string; edge: string; halo: string; pillBorder: string; pillText: string }
> = {
  sacred_ash: {
    core: '#fef08a',
    edge: '#f59e0b',
    halo: 'rgba(250,204,21,0.34)',
    pillBorder: 'border-amber-300/60',
    pillText: 'text-amber-200',
  },
  war_altar: {
    core: '#fda4af',
    edge: '#e11d48',
    halo: 'rgba(244,63,94,0.36)',
    pillBorder: 'border-rose-300/60',
    pillText: 'text-rose-200',
  },
  vitality_spring: {
    core: '#a7f3d0',
    edge: '#10b981',
    halo: 'rgba(52,211,153,0.34)',
    pillBorder: 'border-emerald-300/60',
    pillText: 'text-emerald-200',
  },
  relic_altar: {
    core: '#fde68a',
    edge: '#d97706',
    halo: 'rgba(245,158,11,0.34)',
    pillBorder: 'border-amber-300/60',
    pillText: 'text-amber-100',
  },
};

export function ShrineAltarStageArt({ variantId = 'sacred_ash', titleZh }: ShrineAltarStageArtProps) {
  const pal = SHRINE_PALETTE[variantId] ?? SHRINE_PALETTE.sacred_ash;
  return (
    <div className="relative z-10 flex flex-1 flex-col items-center justify-center pb-2">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-28 w-28 rounded-full blur-xl"
        style={{ background: `radial-gradient(circle, ${pal.halo} 0%, transparent 72%)` }}
      />
      <svg
        viewBox="0 0 120 96"
        aria-hidden="true"
        className="relative h-24 w-28 drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]"
      >
        <defs>
          <linearGradient id={`shrine-gem-${variantId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.core} />
            <stop offset="100%" stopColor={pal.edge} />
          </linearGradient>
        </defs>
        {/* Sacred Halo Ring */}
        <circle cx="60" cy="34" r="24" fill="none" stroke={pal.core} strokeOpacity="0.32" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="60" cy="34" r="18" fill="none" stroke={pal.core} strokeOpacity="0.5" strokeWidth="1" />
        {/* Floating Sacred Crystal */}
        <g className="animate-sprite-idle">
          <polygon points="60,11 73,34 60,55 47,34" fill={`url(#shrine-gem-${variantId})`} />
          <polygon points="60,11 66,34 60,55 54,34" fill="#ffffff" fillOpacity="0.28" />
          <polygon points="60,11 73,34 60,34" fill="#ffffff" fillOpacity="0.18" />
        </g>
        {/* Carved Stone Altar Pedestal */}
        <ellipse cx="60" cy="79" rx="36" ry="7" fill="#0f172a" fillOpacity="0.65" />
        <polygon points="34,76 86,76 80,66 40,66" fill="#3b2f5c" stroke="#c4b5fd" strokeOpacity="0.45" strokeWidth="1" />
        <rect x="42" y="61" width="36" height="6" rx="2" fill="#4c3d73" stroke="#e9d5ff" strokeOpacity="0.5" strokeWidth="1" />
        <rect x="52" y="69" width="16" height="3" rx="1.5" fill={pal.core} fillOpacity="0.85" />
      </svg>
      <span
        className={`-mt-1 rounded-full border bg-[#0d121d]/85 px-3 py-0.5 text-[11px] font-black shadow-lg ${pal.pillBorder} ${pal.pillText}`}
      >
        {titleZh}
      </span>
    </div>
  );
}

interface DarkDealGraveyardStageArtProps {
  striking?: boolean;
}

export function DarkDealGraveyardStageArt({ striking = false }: DarkDealGraveyardStageArtProps) {
  return (
    <>
      {/* Graveyard Silhouette Scene Layer */}
      <svg
        viewBox="0 0 360 180"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
      >
        <defs>
          <radialGradient id="gy-moon-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e9d5ff" stopOpacity="0.55" />
            <stop offset="45%" stopColor="#a855f7" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#0f0a1e" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="gy-mist" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0" />
            <stop offset="100%" stopColor="#3b0764" stopOpacity="0.52" />
          </linearGradient>
        </defs>

        {/* Cold Crescent Moon */}
        <circle cx="294" cy="42" r="42" fill="url(#gy-moon-glow)" />
        <path
          d="M300 22 A18 18 0 1 0 308 54 A14 14 0 1 1 300 22 Z"
          fill="#f3e8ff"
          fillOpacity="0.9"
        />

        {/* Distant Dead Trees */}
        <path
          d="M28 180 L34 114 L18 86 M34 114 L52 92 M31 132 L14 118 M36 126 L56 112"
          stroke="#0c0817"
          strokeWidth="4.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M332 180 L326 118 L344 92 M326 118 L308 98 M329 136 L348 122"
          stroke="#0c0817"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />

        {/* Graveyard Rolling Hill & Crooked Tombstones */}
        <path d="M0 148 Q95 130 180 144 Q265 132 360 148 L360 180 L0 180 Z" fill="#0d091a" />
        {/* Left Tombstones */}
        <path d="M46 154 L46 122 Q58 112 70 122 L70 154 Z" fill="#1e1633" stroke="#4c1d95" strokeOpacity="0.5" strokeWidth="1" />
        <line x1="58" y1="124" x2="58" y2="138" stroke="#6b21a8" strokeOpacity="0.55" strokeWidth="1.5" />
        <line x1="53" y1="129" x2="63" y2="129" stroke="#6b21a8" strokeOpacity="0.55" strokeWidth="1.5" />
        <path d="M88 156 L92 132 Q100 126 108 134 L105 156 Z" fill="#171029" />
        {/* Right Tombstones */}
        <path d="M254 156 L251 130 Q261 122 270 131 L272 156 Z" fill="#171029" />
        <path d="M290 154 L290 118 Q304 108 318 118 L318 154 Z" fill="#1e1633" stroke="#4c1d95" strokeOpacity="0.5" strokeWidth="1" />
        <line x1="304" y1="121" x2="304" y2="136" stroke="#6b21a8" strokeOpacity="0.55" strokeWidth="1.5" />
        <line x1="299" y1="126" x2="309" y2="126" stroke="#6b21a8" strokeOpacity="0.55" strokeWidth="1.5" />

        {/* Low Ground Mist */}
        <rect x="0" y="128" width="360" height="52" fill="url(#gy-mist)" />
      </svg>

      {/* Center Shadowed Pact-Keeper Silhouette (Angular Gothic Wraith) */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center pb-2">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-24 w-24 rounded-full blur-xl"
          style={{
            background: striking
              ? 'radial-gradient(circle, rgba(244,63,94,0.72) 0%, transparent 72%)'
              : 'radial-gradient(circle, rgba(168,85,247,0.38) 0%, transparent 72%)',
          }}
        />
        <svg
          viewBox="0 0 120 90"
          aria-hidden="true"
          className="relative h-22 w-28 drop-shadow-[0_10px_18px_rgba(0,0,0,0.9)]"
        >
          {/* Pointed Hood & Broad Angular Cloak */}
          <polygon
            points="60,6 44,24 38,34 18,78 44,74 60,82 76,74 102,78 82,34 76,24"
            fill="#090612"
            stroke="#a855f7"
            strokeOpacity="0.52"
            strokeWidth="1.2"
          />
          {/* Inner Hood Shadow */}
          <polygon points="60,15 47,30 51,42 69,42 73,30" fill="#030208" />
          {/* Sharp Slanted Glowing Eyes */}
          <polygon
            points="52,31 58,33 53,35"
            fill={striking ? '#fef08a' : '#f43f5e'}
          />
          <polygon
            points="68,31 62,33 67,35"
            fill={striking ? '#fef08a' : '#f43f5e'}
          />
          {/* Three Floating Pact Orbs */}
          <circle cx="24" cy="50" r="3.4" fill="#c084fc" fillOpacity="0.9" />
          <circle cx="60" cy="60" r="3.8" fill="#f43f5e" fillOpacity="0.95" />
          <circle cx="96" cy="50" r="3.4" fill="#c084fc" fillOpacity="0.9" />
        </svg>
        <span className="rounded-full border border-purple-400/50 bg-[#0b0716]/85 px-3 py-0.5 text-[11px] font-black text-purple-200 shadow-lg">
          {striking ? '契约已成…' : '幽冥契约'}
        </span>
      </div>

      {/* Thunderstrike Lightning Flash Overlay */}
      {striking && (
        <div
          aria-hidden="true"
          className="animate-impact-flash pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-white/70"
        >
          <svg viewBox="0 0 120 180" className="h-full w-32 drop-shadow-[0_0_16px_rgba(255,255,255,0.95)]">
            <polyline
              points="72,0 48,62 66,68 38,144 58,92 42,88 64,0"
              fill="#ffffff"
              stroke="#e879f9"
              strokeWidth="2.5"
            />
          </svg>
        </div>
      )}
    </>
  );
}
