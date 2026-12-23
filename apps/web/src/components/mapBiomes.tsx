import { memo, useMemo } from 'react';

export type MapBiomeId = 'meadow' | 'coast' | 'canyon' | 'snow' | 'victory' | 'hall';

export interface MapBiomeMeta {
  id: MapBiomeId;
  labelZh: string;
}

const BIOMES: Record<MapBiomeId, MapBiomeMeta> = {
  meadow: { id: 'meadow', labelZh: '草野' },
  coast: { id: 'coast', labelZh: '海岸' },
  canyon: { id: 'canyon', labelZh: '岩谷' },
  snow: { id: 'snow', labelZh: '雪原' },
  victory: { id: 'victory', labelZh: '冠军之路' },
  hall: { id: 'hall', labelZh: '殿堂' },
};

/** Stage → biome. Gyms 1-2 meadow, 3-4 coast, 5-6 canyon, 7-8 snow, Elite Four victory road, Champion hall. */
export function getMapBiome(stage: number, victoryLap = 0, seasonalEventId?: string): MapBiomeMeta {
  if (seasonalEventId === 'christmas_2026') return BIOMES.snow;
  if (victoryLap > 0 || stage >= 12) return BIOMES.hall;
  if (stage >= 8) return BIOMES.victory;
  if (stage >= 6) return BIOMES.snow;
  if (stage >= 4) return BIOMES.canyon;
  if (stage >= 2) return BIOMES.coast;
  return BIOMES.meadow;
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Obstacle {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
}

interface DecorItem {
  kind: number;
  x: number;
  y: number;
  scale: number;
  flip: boolean;
}

const INK_1 = { fill: 'var(--biome-ink-1)' };
const INK_2 = { fill: 'var(--biome-ink-2)' };
const INK_3 = { fill: 'var(--biome-ink-3)' };
const LINE_1 = { stroke: 'var(--biome-ink-1)', fill: 'none' };
const LINE_2 = { stroke: 'var(--biome-ink-2)', fill: 'none' };

/** Each glyph is drawn around (0,0) within roughly a 24x24 box. */
function Glyph({ biome, kind }: { biome: MapBiomeId; kind: number }) {
  switch (biome) {
    case 'meadow':
      if (kind === 0)
        return (
          <g>
            <rect x={-1.5} y={2} width={3} height={8} rx={1} style={INK_3} />
            <circle cx={0} cy={-2} r={7} style={INK_1} />
            <circle cx={-4} cy={1} r={4.5} style={INK_2} />
          </g>
        );
      if (kind === 1)
        return (
          <g>
            <circle cx={-4} cy={2} r={4.5} style={INK_2} />
            <circle cx={3} cy={1} r={5.5} style={INK_1} />
          </g>
        );
      return (
        <g>
          <circle cx={-3} cy={0} r={1.8} style={INK_3} />
          <circle cx={2} cy={-2} r={1.8} style={INK_2} />
          <circle cx={3} cy={3} r={1.6} style={INK_3} />
        </g>
      );
    case 'coast':
      if (kind === 0)
        return <path d="M -10 0 Q -5 -4 0 0 T 10 0" strokeWidth={2} strokeLinecap="round" style={LINE_1} />;
      if (kind === 1)
        return (
          <g>
            <ellipse cx={0} cy={2} rx={8} ry={4.5} style={INK_3} />
            <ellipse cx={-2} cy={0} rx={4} ry={2.5} style={INK_2} />
          </g>
        );
      return <path d="M -6 3 L 0 -5 L 6 3 Z" style={INK_2} />;
    case 'canyon':
      if (kind === 0) return <path d="M -10 6 L -6 -4 L 1 -7 L 8 -2 L 10 6 Z" style={INK_1} />;
      if (kind === 1)
        return (
          <g>
            <circle cx={-4} cy={3} r={2.4} style={INK_2} />
            <circle cx={2} cy={4} r={1.8} style={INK_3} />
            <circle cx={5} cy={1} r={1.4} style={INK_2} />
          </g>
        );
      return <path d="M -11 5 L -4 -3 L 2 2 L 6 -5 L 11 5" strokeWidth={2} strokeLinejoin="round" style={LINE_2} />;
    case 'snow':
      if (kind === 0)
        return (
          <g>
            <path d="M 0 -10 L 7 0 L -7 0 Z" style={INK_1} />
            <path d="M 0 -5 L 8 5 L -8 5 Z" style={INK_1} />
            <rect x={-1.5} y={5} width={3} height={4} style={INK_3} />
          </g>
        );
      if (kind === 1)
        return (
          <g strokeWidth={1.6} strokeLinecap="round" style={LINE_2}>
            <line x1={-6} y1={0} x2={6} y2={0} />
            <line x1={-3} y1={-5.2} x2={3} y2={5.2} />
            <line x1={3} y1={-5.2} x2={-3} y2={5.2} />
          </g>
        );
      return <ellipse cx={0} cy={2} rx={9} ry={3} style={INK_3} />;
    case 'victory':
      if (kind === 0)
        return (
          <g>
            <rect x={-1.5} y={-2} width={3} height={11} rx={1} style={INK_3} />
            <circle cx={0} cy={-5} r={3.2} style={INK_1} />
          </g>
        );
      if (kind === 1) return <rect x={-7} y={-4} width={14} height={8} rx={1.5} style={INK_2} />;
      return (
        <g>
          <rect x={-0.8} y={-9} width={1.6} height={18} style={INK_3} />
          <path d="M 0.8 -9 L 9 -6 L 0.8 -3 Z" style={INK_1} />
        </g>
      );
    case 'hall':
    default:
      if (kind === 0)
        return (
          <g>
            <rect x={-4} y={-9} width={8} height={18} rx={1} style={INK_2} />
            <rect x={-6} y={-11} width={12} height={3} rx={1} style={INK_1} />
            <rect x={-6} y={8} width={12} height={3} rx={1} style={INK_1} />
          </g>
        );
      if (kind === 1)
        return <path d="M 0 -7 L 2 -2 L 7 -2 L 3 1.5 L 4.5 7 L 0 3.8 L -4.5 7 L -3 1.5 L -7 -2 L -2 -2 Z" style={INK_1} />;
      return <rect x={-5} y={-5} width={10} height={10} rx={1} transform="rotate(45)" style={INK_3} />;
  }
}

interface MapBiomeDecorProps {
  biome: MapBiomeId;
  seedKey: string;
  width: number;
  height: number;
  obstacles: Obstacle[];
}

/** Static, seeded terrain decorations drawn behind trails and nodes. Zero network assets. */
export const MapBiomeDecor = memo(function MapBiomeDecor({
  biome,
  seedKey,
  width,
  height,
  obstacles,
}: MapBiomeDecorProps) {
  const items = useMemo<DecorItem[]>(() => {
    const rand = mulberry32(hashSeed(`${seedKey}:${biome}`));
    const target = Math.round((width * height) / 5200);
    const out: DecorItem[] = [];
    let attempts = 0;
    while (out.length < target && attempts < target * 12) {
      attempts++;
      const x = 10 + rand() * (width - 20);
      const y = 12 + rand() * (height - 24);
      const blocked = obstacles.some(
        (o) => Math.abs(o.x - x) < o.halfW + 12 && Math.abs(o.y - y) < o.halfH + 12
      );
      if (blocked) continue;
      if (out.some((d) => Math.hypot(d.x - x, d.y - y) < 26)) continue;
      out.push({
        kind: Math.floor(rand() * 3),
        x,
        y,
        scale: 0.8 + rand() * 0.5,
        flip: rand() > 0.5,
      });
    }
    return out;
  }, [biome, seedKey, width, height, obstacles]);

  return (
    <g aria-hidden="true">
      {items.map((d, i) => (
        <g
          key={i}
          transform={`translate(${d.x.toFixed(1)} ${d.y.toFixed(1)}) scale(${(d.flip ? -1 : 1) * d.scale} ${d.scale})`}
        >
          <Glyph biome={biome} kind={d.kind} />
        </g>
      ))}
    </g>
  );
});
