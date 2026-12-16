import type { BattleTimedEffect } from '@rogue/shared';
import { withBase } from '../utils/basePath';

interface BattleFieldHazardsProps {
  side: 'enemy' | 'player';
  sideEffects?: BattleTimedEffect[];
  hazardLabels?: string[];
}

function getLayers(
  id: string,
  zhName: string,
  sideEffects?: BattleTimedEffect[],
  hazardLabels?: string[]
): number {
  const found = sideEffects?.find((e) => e.id === id);
  if (found) return Math.max(1, found.layers ?? 1);
  if (hazardLabels?.some((h) => h.includes(zhName))) {
    const match = hazardLabels.find((h) => h.includes(zhName))?.match(/(\d+)/);
    return match ? Math.max(1, Number(match[1])) : 1;
  }
  return 0;
}

/**
 * Renders authentic La-Base-de-Sky ground entry hazard sprites (`stealth_rock.png`,
 * `spikes.png`, `toxic_spikes.png`, `sticky_web.png`) directly on the battle platform
 * beneath the active Pokémon, mirroring Pokémon Showdown's on-field hazard visibility.
 */
export function BattleFieldHazards({
  side,
  sideEffects,
  hazardLabels,
}: BattleFieldHazardsProps) {
  const stealthRock = getLayers('stealthrock', '隐形岩', sideEffects, hazardLabels);
  const spikes = Math.min(3, getLayers('spikes', '撒菱', sideEffects, hazardLabels));
  const toxicSpikes = Math.min(2, getLayers('toxicspikes', '毒菱', sideEffects, hazardLabels));
  const stickyWeb = getLayers('stickyweb', '黏黏网', sideEffects, hazardLabels);

  const hasScreen =
    sideEffects?.some((e) => e.id === 'reflect' || e.id === 'lightscreen' || e.id === 'auroraveil') ??
    false;

  if (!stealthRock && !spikes && !toxicSpikes && !stickyWeb && !hasScreen) {
    return null;
  }

  const spikePositions =
    side === 'enemy'
      ? [
          { left: '14%', bottom: '2px' },
          { left: '34%', bottom: '-2px' },
          { left: '24%', bottom: '6px' },
        ]
      : [
          { left: '10%', bottom: '-1px' },
          { left: '30%', bottom: '-4px' },
          { left: '20%', bottom: '5px' },
        ];

  const toxicPositions =
    side === 'enemy'
      ? [
          { right: '14%', bottom: '1px' },
          { right: '30%', bottom: '-2px' },
        ]
      : [
          { right: '12%', bottom: '-2px' },
          { right: '28%', bottom: '4px' },
        ];

  const rockPositions =
    side === 'enemy'
      ? [
          { left: '6%', bottom: '16px' },
          { right: '6%', bottom: '18px' },
          { left: '46%', bottom: '24px' },
        ]
      : [
          { left: '4%', bottom: '18px' },
          { right: '6%', bottom: '20px' },
          { left: '46%', bottom: '26px' },
        ];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-[15] h-14 overflow-visible"
    >
      {/* Sticky Web draped across the platform */}
      {stickyWeb > 0 && (
        <img
          src={withBase('/sky-ui/hazards/sticky_web.png')}
          alt=""
          className="pixelated absolute bottom-0 left-1/2 w-24 -translate-x-1/2 object-contain opacity-85 drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
        />
      )}

      {/* Subtle translucent barrier arc for Reflect / Light Screen / Aurora Veil */}
      {hasScreen && (
        <div
          className={`absolute bottom-2 left-1/2 h-11 w-24 -translate-x-1/2 rounded-t-full border-t-2 border-x ${
            side === 'enemy'
              ? 'border-rose-300/60 bg-rose-400/10'
              : 'border-sky-300/60 bg-sky-400/10'
          }`}
        />
      )}

      {/* Stealth Rock hovering/embedded stones */}
      {stealthRock > 0 &&
        rockPositions.map((pos, idx) => (
          <img
            key={`sr-${idx}`}
            src={withBase('/sky-ui/hazards/stealth_rock.png')}
            alt=""
            className="pixelated absolute h-4 w-4 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
            style={pos}
          />
        ))}

      {/* Spikes (1~3 layers) */}
      {Array.from({ length: spikes }, (_, idx) => (
        <img
          key={`sp-${idx}`}
          src={withBase('/sky-ui/hazards/spikes.png')}
          alt=""
          className="pixelated absolute h-3.5 w-3.5 object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.7)]"
          style={spikePositions[idx]}
        />
      ))}

      {/* Toxic Spikes (1~2 layers) */}
      {Array.from({ length: toxicSpikes }, (_, idx) => (
        <img
          key={`tsp-${idx}`}
          src={withBase('/sky-ui/hazards/toxic_spikes.png')}
          alt=""
          className="pixelated absolute h-3.5 w-3.5 object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.7)]"
          style={toxicPositions[idx]}
        />
      ))}
    </div>
  );
}
