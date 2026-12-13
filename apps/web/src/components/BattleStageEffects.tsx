import type { BattleBiomeId } from './battleStageThemes';

interface BattleStageEffectsProps {
  biomeId: BattleBiomeId;
  weather?: string;
  terrain?: string;
}

const BIOME_PARTICLES: Record<
  BattleBiomeId,
  Array<{ left: string; top: string; size: number; color: string; delay: string; dur: string; anim: string }>
> = {
  meadow: [
    { left: '12%', top: '74%', size: 3, color: '#6ee7b7', delay: '0s', dur: '4.2s', anim: 'animate-pixel-float' },
    { left: '28%', top: '58%', size: 4, color: '#fde047', delay: '0.8s', dur: '5.1s', anim: 'animate-pixel-float' },
    { left: '48%', top: '78%', size: 3, color: '#34d399', delay: '1.6s', dur: '4.6s', anim: 'animate-pixel-float' },
    { left: '66%', top: '64%', size: 4, color: '#fef08a', delay: '0.4s', dur: '5.4s', anim: 'animate-pixel-float' },
    { left: '84%', top: '70%', size: 3, color: '#6ee7b7', delay: '2.1s', dur: '4.8s', anim: 'animate-pixel-float' },
  ],
  cavern: [
    { left: '10%', top: '88%', size: 4, color: '#fb923c', delay: '0s', dur: '3.2s', anim: 'animate-pixel-ember' },
    { left: '26%', top: '92%', size: 3, color: '#facc15', delay: '0.6s', dur: '2.9s', anim: 'animate-pixel-ember' },
    { left: '44%', top: '86%', size: 4, color: '#f97316', delay: '1.3s', dur: '3.5s', anim: 'animate-pixel-ember' },
    { left: '64%', top: '94%', size: 3, color: '#fde047', delay: '0.3s', dur: '3.1s', anim: 'animate-pixel-ember' },
    { left: '82%', top: '88%', size: 4, color: '#ef4444', delay: '1.8s', dur: '2.8s', anim: 'animate-pixel-ember' },
  ],
  coastal: [
    { left: '14%', top: '76%', size: 3, color: '#7dd3fc', delay: '0s', dur: '4.5s', anim: 'animate-pixel-float' },
    { left: '34%', top: '56%', size: 4, color: '#e0f2fe', delay: '0.9s', dur: '3.8s', anim: 'animate-pixel-twinkle' },
    { left: '54%', top: '72%', size: 3, color: '#38bdf8', delay: '1.4s', dur: '4.8s', anim: 'animate-pixel-float' },
    { left: '74%', top: '54%', size: 4, color: '#bae6fd', delay: '0.5s', dur: '4.1s', anim: 'animate-pixel-twinkle' },
    { left: '88%', top: '68%', size: 3, color: '#67e8f9', delay: '1.9s', dur: '4.6s', anim: 'animate-pixel-float' },
  ],
  hideout: [
    { left: '16%', top: '68%', size: 3, color: '#fb7185', delay: '0s', dur: '3.0s', anim: 'animate-pixel-twinkle' },
    { left: '40%', top: '52%', size: 3, color: '#f43f5e', delay: '0.8s', dur: '2.6s', anim: 'animate-pixel-twinkle' },
    { left: '64%', top: '64%', size: 4, color: '#fda4af', delay: '1.5s', dur: '3.2s', anim: 'animate-pixel-twinkle' },
    { left: '84%', top: '48%', size: 3, color: '#f43f5e', delay: '0.4s', dur: '2.8s', anim: 'animate-pixel-twinkle' },
  ],
  gym: [
    { left: '18%', top: '38%', size: 3, color: '#c7d2fe', delay: '0s', dur: '4.2s', anim: 'animate-pixel-twinkle' },
    { left: '46%', top: '30%', size: 4, color: '#fde68a', delay: '1.1s', dur: '3.8s', anim: 'animate-pixel-twinkle' },
    { left: '74%', top: '36%', size: 3, color: '#a5b4fc', delay: '0.6s', dur: '4.5s', anim: 'animate-pixel-twinkle' },
    { left: '88%', top: '48%', size: 3, color: '#fef08a', delay: '1.7s', dur: '4.0s', anim: 'animate-pixel-float' },
  ],
  sanctum: [
    { left: '10%', top: '24%', size: 4, color: '#fde047', delay: '0s', dur: '2.8s', anim: 'animate-pixel-twinkle' },
    { left: '28%', top: '42%', size: 3, color: '#e879f9', delay: '0.7s', dur: '3.4s', anim: 'animate-pixel-twinkle' },
    { left: '48%', top: '22%', size: 4, color: '#fef08a', delay: '1.4s', dur: '3.0s', anim: 'animate-pixel-twinkle' },
    { left: '68%', top: '36%', size: 3, color: '#c084fc', delay: '0.3s', dur: '3.6s', anim: 'animate-pixel-twinkle' },
    { left: '84%', top: '24%', size: 4, color: '#facc15', delay: '1.8s', dur: '2.9s', anim: 'animate-pixel-twinkle' },
  ],
};

function resolveWeatherKind(weather?: string): 'rain' | 'sun' | 'sand' | 'snow' | null {
  if (!weather) return null;
  const w = weather.toLowerCase();
  if (w.includes('rain') || w.includes('primordial')) return 'rain';
  if (w.includes('sun') || w.includes('desolate')) return 'sun';
  if (w.includes('sand')) return 'sand';
  if (w.includes('snow') || w.includes('hail')) return 'snow';
  return null;
}

function resolveTerrainColor(terrain?: string): string | null {
  if (!terrain) return null;
  const t = terrain.toLowerCase();
  if (t.includes('electric')) return '#facc15';
  if (t.includes('grassy')) return '#34d399';
  if (t.includes('psychic')) return '#f472b6';
  if (t.includes('misty')) return '#f9a8d4';
  return null;
}

export function BattleStageEffects({ biomeId, weather, terrain }: BattleStageEffectsProps) {
  const particles = BIOME_PARTICLES[biomeId] ?? BIOME_PARTICLES.meadow;
  const weatherKind = resolveWeatherKind(weather);
  const terrainColor = resolveTerrainColor(terrain);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Crisp Pixel Sky Clouds (Daylight Biomes) or Pixel Stars (Dark Biomes) */}
      {biomeId === 'meadow' || biomeId === 'coastal' ? (
        <>
          <svg
            viewBox="0 0 40 14"
            shapeRendering="crispEdges"
            className="pixelated absolute left-[12%] top-[12%] h-5 w-16 opacity-80"
          >
            <rect x="8" y="2" width="16" height="4" fill="#ffffff" />
            <rect x="4" y="4" width="28" height="6" fill="#ffffff" />
            <rect x="2" y="6" width="34" height="4" fill="#e0f2fe" />
            <rect x="6" y="10" width="26" height="2" fill="#bae6fd" />
          </svg>
          <svg
            viewBox="0 0 32 12"
            shapeRendering="crispEdges"
            className="pixelated absolute right-[20%] top-[8%] h-4 w-12 opacity-75"
          >
            <rect x="6" y="2" width="14" height="4" fill="#ffffff" />
            <rect x="2" y="4" width="24" height="4" fill="#ffffff" />
            <rect x="4" y="8" width="20" height="2" fill="#bae6fd" />
          </svg>
        </>
      ) : (
        <>
          <span className="absolute left-[14%] top-[10%] h-[2px] w-[2px] bg-white/55" />
          <span className="absolute left-[36%] top-[7%] h-[2px] w-[2px] bg-white/40" />
          <span className="absolute left-[58%] top-[12%] h-[3px] w-[3px] bg-amber-200/60" />
          <span className="absolute left-[78%] top-[8%] h-[2px] w-[2px] bg-white/45" />
        </>
      )}

      {/* Biome Ambient Crisp Pixel Squares (NO blur glow) */}
      {particles.map((p, idx) => (
        <span
          key={`${biomeId}-${idx}`}
          className={`absolute ${p.anim}`}
          style={{
            left: p.left,
            top: p.top,
            width: `${p.size}px`,
            height: `${p.size}px`,
            backgroundColor: p.color,
            animationDelay: p.delay,
            animationDuration: p.dur,
          }}
        />
      ))}

      {/* Dynamic Weather Overlays (strict flat pixel geometry) */}
      {weatherKind === 'rain' && (
        <div className="absolute inset-0">
          {Array.from({ length: 12 }, (_, i) => (
            <span
              key={`rain-${i}`}
              className="animate-weather-rain absolute -top-6 w-[2px] bg-sky-300"
              style={{
                left: `${(i * 9 + 4) % 98}%`,
                height: `${12 + (i % 3) * 6}px`,
                animationDelay: `${(i * 0.13) % 1.1}s`,
                animationDuration: `${0.65 + (i % 3) * 0.15}s`,
              }}
            />
          ))}
        </div>
      )}

      {weatherKind === 'sun' && (
        <svg
          viewBox="0 0 24 24"
          shapeRendering="crispEdges"
          className="pixelated absolute right-4 top-8 h-12 w-12 opacity-75"
        >
          <rect x="8" y="4" width="8" height="16" fill="#fde047" />
          <rect x="4" y="8" width="16" height="8" fill="#fde047" />
          <rect x="6" y="6" width="12" height="12" fill="#facc15" />
          <rect x="8" y="8" width="8" height="8" fill="#fef08a" />
        </svg>
      )}

      {weatherKind === 'sand' && (
        <div className="absolute inset-0">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={`sand-${i}`}
              className="animate-weather-sand absolute h-[3px] bg-amber-300"
              style={{
                top: `${12 + i * 8}%`,
                left: '-10%',
                width: `${8 + (i % 3) * 6}px`,
                animationDelay: `${(i * 0.17) % 1.3}s`,
                animationDuration: `${0.85 + (i % 3) * 0.2}s`,
              }}
            />
          ))}
        </div>
      )}

      {weatherKind === 'snow' && (
        <div className="absolute inset-0">
          {Array.from({ length: 12 }, (_, i) => (
            <span
              key={`snow-${i}`}
              className="animate-weather-snow absolute -top-3 bg-cyan-100"
              style={{
                left: `${(i * 8.5 + 3) % 96}%`,
                width: `${i % 2 === 0 ? 3 : 4}px`,
                height: `${i % 2 === 0 ? 3 : 4}px`,
                animationDelay: `${(i * 0.23) % 2.2}s`,
                animationDuration: `${2.2 + (i % 3) * 0.5}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Flat Stepped Terrain Floor Trim */}
      {terrainColor && (
        <div className="absolute inset-x-0 bottom-0 flex flex-col">
          <div className="h-[2px] w-full opacity-55" style={{ backgroundColor: terrainColor }} />
          <div className="h-[4px] w-full opacity-25" style={{ backgroundColor: terrainColor }} />
        </div>
      )}
    </div>
  );
}
