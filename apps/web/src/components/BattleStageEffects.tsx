import type { BattleTimedEffect } from '@rogue/shared';
import type { BattleBiomeId } from './battleStageThemes';

interface BattleStageEffectsProps {
  biomeId: BattleBiomeId;
  weather?: string;
  terrain?: string;
  pseudoWeathers?: BattleTimedEffect[];
}

interface AmbientMote {
  left: string;
  top: string;
  size: number;
  color: string;
  glow: string;
  delay: string;
  dur: string;
  anim: string;
}

const BIOME_MOTES: Record<BattleBiomeId, AmbientMote[]> = {
  meadow: [
    { left: '12%', top: '72%', size: 4, color: '#a7f3d0', glow: 'rgba(110,231,183,0.8)', delay: '0s', dur: '4.2s', anim: 'animate-pixel-float' },
    { left: '29%', top: '56%', size: 5, color: '#fef08a', glow: 'rgba(253,224,71,0.75)', delay: '0.8s', dur: '5.1s', anim: 'animate-pixel-float' },
    { left: '51%', top: '76%', size: 4, color: '#6ee7b7', glow: 'rgba(52,211,153,0.75)', delay: '1.6s', dur: '4.6s', anim: 'animate-pixel-float' },
    { left: '70%', top: '62%', size: 5, color: '#fef9c3', glow: 'rgba(254,240,138,0.8)', delay: '0.4s', dur: '5.4s', anim: 'animate-pixel-float' },
    { left: '86%', top: '68%', size: 4, color: '#a7f3d0', glow: 'rgba(110,231,183,0.75)', delay: '2.1s', dur: '4.8s', anim: 'animate-pixel-float' },
  ],
  sunset_route: [
    { left: '14%', top: '66%', size: 5, color: '#fde68a', glow: 'rgba(251,191,36,0.85)', delay: '0.2s', dur: '4.6s', anim: 'animate-pixel-float' },
    { left: '34%', top: '48%', size: 4, color: '#fdba74', glow: 'rgba(249,115,22,0.8)', delay: '1.1s', dur: '5.0s', anim: 'animate-pixel-float' },
    { left: '58%', top: '60%', size: 5, color: '#fef08a', glow: 'rgba(250,204,21,0.85)', delay: '0.6s', dur: '4.4s', anim: 'animate-pixel-twinkle' },
    { left: '82%', top: '52%', size: 4, color: '#fed7aa', glow: 'rgba(251,146,60,0.8)', delay: '1.7s', dur: '5.2s', anim: 'animate-pixel-float' },
  ],
  forest: [
    { left: '15%', top: '64%', size: 5, color: '#6ee7b7', glow: 'rgba(52,211,153,0.85)', delay: '0s', dur: '4.4s', anim: 'animate-pixel-float' },
    { left: '38%', top: '46%', size: 4, color: '#d9f99d', glow: 'rgba(163,230,53,0.75)', delay: '0.9s', dur: '5.0s', anim: 'animate-pixel-twinkle' },
    { left: '62%', top: '70%', size: 5, color: '#a7f3d0', glow: 'rgba(16,185,129,0.85)', delay: '1.5s', dur: '4.7s', anim: 'animate-pixel-float' },
    { left: '84%', top: '54%', size: 4, color: '#bef264', glow: 'rgba(163,230,53,0.75)', delay: '0.5s', dur: '4.2s', anim: 'animate-pixel-twinkle' },
  ],
  cavern: [
    { left: '14%', top: '76%', size: 4, color: '#7dd3fc', glow: 'rgba(56,189,248,0.85)', delay: '0s', dur: '3.4s', anim: 'animate-pixel-twinkle' },
    { left: '36%', top: '52%', size: 5, color: '#bae6fd', glow: 'rgba(125,211,252,0.85)', delay: '0.7s', dur: '4.1s', anim: 'animate-pixel-float' },
    { left: '64%', top: '66%', size: 4, color: '#67e8f9', glow: 'rgba(34,211,238,0.85)', delay: '1.3s', dur: '3.6s', anim: 'animate-pixel-twinkle' },
    { left: '85%', top: '44%', size: 5, color: '#e0f2fe', glow: 'rgba(186,230,253,0.9)', delay: '0.4s', dur: '4.5s', anim: 'animate-pixel-twinkle' },
  ],
  volcano: [
    { left: '10%', top: '88%', size: 5, color: '#fb923c', glow: 'rgba(249,115,22,0.9)', delay: '0s', dur: '3.0s', anim: 'animate-pixel-ember' },
    { left: '26%', top: '92%', size: 4, color: '#fde047', glow: 'rgba(250,204,21,0.9)', delay: '0.6s', dur: '2.7s', anim: 'animate-pixel-ember' },
    { left: '46%', top: '86%', size: 5, color: '#f97316', glow: 'rgba(234,88,12,0.9)', delay: '1.3s', dur: '3.3s', anim: 'animate-pixel-ember' },
    { left: '66%', top: '94%', size: 4, color: '#fef08a', glow: 'rgba(253,224,71,0.9)', delay: '0.3s', dur: '2.9s', anim: 'animate-pixel-ember' },
    { left: '84%', top: '88%', size: 5, color: '#ef4444', glow: 'rgba(239,68,68,0.9)', delay: '1.8s', dur: '2.6s', anim: 'animate-pixel-ember' },
  ],
  coastal: [
    { left: '14%', top: '74%', size: 4, color: '#bae6fd', glow: 'rgba(125,211,252,0.85)', delay: '0s', dur: '4.4s', anim: 'animate-pixel-float' },
    { left: '34%', top: '54%', size: 5, color: '#f0f9ff', glow: 'rgba(224,242,254,0.95)', delay: '0.9s', dur: '3.6s', anim: 'animate-pixel-twinkle' },
    { left: '54%', top: '72%', size: 4, color: '#7dd3fc', glow: 'rgba(56,189,248,0.85)', delay: '1.4s', dur: '4.6s', anim: 'animate-pixel-float' },
    { left: '76%', top: '52%', size: 5, color: '#e0f2fe', glow: 'rgba(186,230,253,0.9)', delay: '0.5s', dur: '3.9s', anim: 'animate-pixel-twinkle' },
    { left: '88%', top: '66%', size: 4, color: '#67e8f9', glow: 'rgba(34,211,238,0.85)', delay: '1.9s', dur: '4.5s', anim: 'animate-pixel-float' },
  ],
  tundra: [
    { left: '12%', top: '34%', size: 4, color: '#ecfeff', glow: 'rgba(165,243,252,0.9)', delay: '0s', dur: '3.8s', anim: 'animate-pixel-twinkle' },
    { left: '32%', top: '58%', size: 5, color: '#a5f3fc', glow: 'rgba(34,211,238,0.85)', delay: '0.8s', dur: '4.4s', anim: 'animate-pixel-float' },
    { left: '56%', top: '42%', size: 4, color: '#e0e7ff', glow: 'rgba(199,210,254,0.9)', delay: '1.4s', dur: '3.4s', anim: 'animate-pixel-twinkle' },
    { left: '78%', top: '62%', size: 5, color: '#cffafe', glow: 'rgba(103,232,249,0.85)', delay: '0.5s', dur: '4.6s', anim: 'animate-pixel-float' },
  ],
  hideout: [
    { left: '16%', top: '68%', size: 4, color: '#fb7185', glow: 'rgba(244,63,94,0.85)', delay: '0s', dur: '2.8s', anim: 'animate-pixel-twinkle' },
    { left: '40%', top: '52%', size: 4, color: '#fda4af', glow: 'rgba(251,113,133,0.85)', delay: '0.8s', dur: '2.5s', anim: 'animate-pixel-twinkle' },
    { left: '64%', top: '64%', size: 5, color: '#f43f5e', glow: 'rgba(225,29,72,0.9)', delay: '1.5s', dur: '3.0s', anim: 'animate-pixel-twinkle' },
    { left: '84%', top: '48%', size: 4, color: '#fda4af', glow: 'rgba(244,63,94,0.85)', delay: '0.4s', dur: '2.7s', anim: 'animate-pixel-twinkle' },
  ],
  gym: [
    { left: '18%', top: '38%', size: 4, color: '#c7d2fe', glow: 'rgba(165,180,252,0.9)', delay: '0s', dur: '3.8s', anim: 'animate-pixel-twinkle' },
    { left: '46%', top: '30%', size: 5, color: '#fef08a', glow: 'rgba(253,224,71,0.9)', delay: '1.1s', dur: '3.4s', anim: 'animate-pixel-twinkle' },
    { left: '74%', top: '36%', size: 4, color: '#a5b4fc', glow: 'rgba(129,140,248,0.9)', delay: '0.6s', dur: '4.1s', anim: 'animate-pixel-twinkle' },
    { left: '88%', top: '48%', size: 4, color: '#fef9c3', glow: 'rgba(254,240,138,0.85)', delay: '1.7s', dur: '3.9s', anim: 'animate-pixel-float' },
  ],
  sanctum: [
    { left: '10%', top: '24%', size: 5, color: '#fde047', glow: 'rgba(250,204,21,0.95)', delay: '0s', dur: '2.6s', anim: 'animate-pixel-twinkle' },
    { left: '28%', top: '42%', size: 4, color: '#e879f9', glow: 'rgba(217,70,239,0.9)', delay: '0.7s', dur: '3.2s', anim: 'animate-pixel-twinkle' },
    { left: '48%', top: '22%', size: 5, color: '#fef9c3', glow: 'rgba(254,240,138,0.95)', delay: '1.4s', dur: '2.8s', anim: 'animate-pixel-twinkle' },
    { left: '68%', top: '36%', size: 4, color: '#c084fc', glow: 'rgba(168,85,247,0.9)', delay: '0.3s', dur: '3.4s', anim: 'animate-pixel-twinkle' },
    { left: '84%', top: '24%', size: 5, color: '#facc15', glow: 'rgba(250,204,21,0.95)', delay: '1.8s', dur: '2.7s', anim: 'animate-pixel-twinkle' },
  ],
  graveyard: [
    { left: '12%', top: '68%', size: 5, color: '#a855f7', glow: 'rgba(168,85,247,0.95)', delay: '0s', dur: '3.6s', anim: 'animate-pixel-float' },
    { left: '30%', top: '54%', size: 4, color: '#5eead4', glow: 'rgba(94,234,212,0.85)', delay: '0.9s', dur: '4.4s', anim: 'animate-pixel-float' },
    { left: '54%', top: '72%', size: 5, color: '#c084fc', glow: 'rgba(192,132,252,0.9)', delay: '1.6s', dur: '3.8s', anim: 'animate-pixel-twinkle' },
    { left: '74%', top: '58%', size: 4, color: '#f43f5e', glow: 'rgba(244,63,94,0.85)', delay: '0.4s', dur: '4.1s', anim: 'animate-pixel-float' },
    { left: '88%', top: '66%', size: 4, color: '#a855f7', glow: 'rgba(168,85,247,0.9)', delay: '2.1s', dur: '4.6s', anim: 'animate-pixel-float' },
  ],
};

function resolveWeatherKind(weather?: string): 'rain' | 'sun' | 'sand' | 'snow' | 'wind' | null {
  if (!weather) return null;
  const w = weather.toLowerCase();
  if (w.includes('rain') || w.includes('primordial')) return 'rain';
  if (w.includes('sun') || w.includes('desolate')) return 'sun';
  if (w.includes('sand')) return 'sand';
  if (w.includes('snow') || w.includes('hail')) return 'snow';
  if (w.includes('deltastream') || w.includes('wind')) return 'wind';
  return null;
}

function resolveTerrainColor(terrain?: string): string | null {
  if (!terrain) return null;
  const t = terrain.toLowerCase();
  if (t.includes('electric')) return '#facc15';
  if (t.includes('grassy')) return '#34d399';
  if (t.includes('psychic')) return '#c026d3';
  if (t.includes('misty')) return '#f9a8d4';
  return null;
}

export function BattleStageEffects({ biomeId, weather, terrain, pseudoWeathers }: BattleStageEffectsProps) {
  const motes = BIOME_MOTES[biomeId] ?? BIOME_MOTES.meadow;
  const weatherKind = resolveWeatherKind(weather);
  const terrainColor = resolveTerrainColor(terrain);
  const hasTrickRoom = Boolean(pseudoWeathers?.some((p) => p.id === 'trickroom'));

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Biome-Specific Atmospheric Lighting Layer */}
      {(biomeId === 'meadow' || biomeId === 'forest') && (
        <>
          <div
            className="absolute -top-8 left-[10%] h-[140%] w-24 rotate-[24deg] opacity-30"
            style={{
              background:
                biomeId === 'forest'
                  ? 'linear-gradient(180deg, rgba(167,243,208,0.45) 0%, transparent 78%)'
                  : 'linear-gradient(180deg, rgba(254,249,195,0.5) 0%, transparent 76%)',
            }}
          />
          <div
            className="absolute -top-8 left-[38%] h-[140%] w-16 rotate-[24deg] opacity-20"
            style={{
              background: 'linear-gradient(180deg, rgba(255,255,255,0.45) 0%, transparent 75%)',
            }}
          />
        </>
      )}

      {biomeId === 'sunset_route' && (
        <div
          className="absolute inset-x-0 top-0 h-[55%] opacity-55"
          style={{
            background:
              'radial-gradient(circle at 68% 36%, rgba(254,215,170,0.48) 0%, rgba(251,146,60,0.18) 38%, transparent 70%)',
          }}
        />
      )}

      {biomeId === 'volcano' && (
        <div
          className="absolute inset-x-0 bottom-0 h-16 opacity-65"
          style={{
            background:
              'linear-gradient(0deg, rgba(249,115,22,0.34) 0%, rgba(234,88,12,0.1) 50%, transparent 100%)',
          }}
        />
      )}

      {biomeId === 'tundra' && (
        <div
          className="absolute -inset-x-6 top-[6%] h-14 -rotate-6 opacity-45 blur-[6px]"
          style={{
            background:
              'linear-gradient(90deg, transparent 5%, rgba(34,211,238,0.45) 32%, rgba(167,139,250,0.4) 64%, transparent 95%)',
          }}
        />
      )}

      {biomeId === 'gym' && (
        <>
          <div
            className="absolute -top-10 left-[14%] h-[140%] w-24 rotate-[18deg] opacity-25"
            style={{
              background: 'linear-gradient(180deg, rgba(224,231,255,0.65) 0%, transparent 78%)',
            }}
          />
          <div
            className="absolute -top-10 right-[14%] h-[140%] w-24 -rotate-[18deg] opacity-25"
            style={{
              background: 'linear-gradient(180deg, rgba(224,231,255,0.65) 0%, transparent 78%)',
            }}
          />
        </>
      )}

      {biomeId === 'hideout' && (
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, transparent 0px, transparent 5px, rgba(244,63,94,0.22) 5px, rgba(244,63,94,0.22) 6px)',
          }}
        />
      )}

      {biomeId === 'sanctum' && (
        <div
          className="absolute inset-0 opacity-50"
          style={{
            background:
              'radial-gradient(ellipse at 28% 26%, rgba(192,132,252,0.28) 0%, transparent 48%), radial-gradient(ellipse at 74% 30%, rgba(250,204,21,0.18) 0%, transparent 45%)',
          }}
        />
      )}

      {/* Soft Luminous Ambient Particles */}
      {motes.map((p, idx) => (
        <span
          key={`${biomeId}-${idx}`}
          className={`absolute rounded-full ${p.anim}`}
          style={{
            left: p.left,
            top: p.top,
            width: `${p.size}px`,
            height: `${p.size}px`,
            backgroundColor: p.color,
            boxShadow: `0 0 ${p.size * 2}px ${p.glow}`,
            animationDelay: p.delay,
            animationDuration: p.dur,
          }}
        />
      ))}

      {/* Dynamic Weather Overlays */}
      {weatherKind === 'rain' && (
        <div className="absolute inset-0 bg-sky-950/15">
          {Array.from({ length: 16 }, (_, i) => (
            <span
              key={`rain-${i}`}
              className="animate-weather-rain absolute -top-6 w-[1.5px] rounded-full bg-gradient-to-b from-transparent via-sky-200/80 to-sky-100"
              style={{
                left: `${(i * 6.5 + 3) % 98}%`,
                height: `${14 + (i % 3) * 7}px`,
                animationDelay: `${(i * 0.11) % 1.0}s`,
                animationDuration: `${0.58 + (i % 3) * 0.12}s`,
              }}
            />
          ))}
        </div>
      )}

      {weatherKind === 'sun' && (
        <div
          className="absolute -right-8 -top-8 h-36 w-36 rounded-full opacity-70"
          style={{
            background:
              'radial-gradient(circle, rgba(254,249,195,0.85) 0%, rgba(250,204,21,0.38) 38%, transparent 72%)',
          }}
        />
      )}

      {weatherKind === 'sand' && (
        <div className="absolute inset-0 bg-amber-950/15">
          {Array.from({ length: 12 }, (_, i) => (
            <span
              key={`sand-${i}`}
              className="animate-weather-sand absolute h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-200/85 to-transparent"
              style={{
                top: `${10 + i * 7.5}%`,
                left: '-12%',
                width: `${18 + (i % 3) * 12}px`,
                animationDelay: `${(i * 0.15) % 1.2}s`,
                animationDuration: `${0.75 + (i % 3) * 0.18}s`,
              }}
            />
          ))}
        </div>
      )}

      {weatherKind === 'snow' && (
        <div className="absolute inset-0 bg-cyan-950/10">
          {Array.from({ length: 14 }, (_, i) => {
            const sz = i % 2 === 0 ? 3 : 4.5;
            return (
              <span
                key={`snow-${i}`}
                className="animate-weather-snow absolute -top-3 rounded-full bg-white/90 shadow-[0_0_5px_rgba(224,242,254,0.9)]"
                style={{
                  left: `${(i * 7.4 + 3) % 96}%`,
                  width: `${sz}px`,
                  height: `${sz}px`,
                  animationDelay: `${(i * 0.21) % 2.1}s`,
                  animationDuration: `${2.1 + (i % 3) * 0.45}s`,
                }}
              />
            );
          })}
        </div>
      )}

      {weatherKind === 'wind' && (
        <div className="absolute inset-0 bg-emerald-950/12">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={`wind-${i}`}
              className="animate-weather-sand absolute h-[2px] rounded-full bg-gradient-to-r from-transparent via-teal-200/90 to-emerald-100/80"
              style={{
                top: `${8 + i * 8.8}%`,
                left: '-14%',
                width: `${28 + (i % 3) * 16}px`,
                animationDelay: `${(i * 0.13) % 1.0}s`,
                animationDuration: `${0.62 + (i % 3) * 0.14}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Trick Room Spatial Warp Grid Overlay */}
      {hasTrickRoom && (
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(168,85,247,0.34) 0px, rgba(168,85,247,0.34) 1px, transparent 1px, transparent 16px), repeating-linear-gradient(-45deg, rgba(192,132,252,0.28) 0px, rgba(192,132,252,0.28) 1px, transparent 1px, transparent 16px)',
            boxShadow: 'inset 0 0 28px rgba(139,92,246,0.45)',
          }}
        />
      )}

      {/* Luminous Terrain Floor Aura */}
      {terrainColor && (
        <div
          className="absolute inset-x-0 bottom-0 h-7 opacity-45"
          style={{
            background: `linear-gradient(0deg, ${terrainColor}88 0%, ${terrainColor}22 55%, transparent 100%)`,
          }}
        >
          <div className="h-[2px] w-full opacity-80" style={{ backgroundColor: terrainColor }} />
        </div>
      )}
    </div>
  );
}
