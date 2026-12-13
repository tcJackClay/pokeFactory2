import type { BattleBiomeTheme } from './battleStageThemes';

interface PixelGroundPadProps {
  biome: BattleBiomeTheme;
  className?: string;
}

/**
 * Solid 16-bit concentric stepped-pixel battle platform (zero blur, zero gradient).
 */
export function PixelGroundPad({ biome, className = 'h-8 w-32' }: PixelGroundPadProps) {
  return (
    <svg
      viewBox="0 0 64 18"
      shapeRendering="crispEdges"
      className={`pixelated pointer-events-none ${className}`}
      aria-hidden="true"
    >
      {/* Outer dark ink silhouette */}
      <rect x="14" y="0" width="36" height="18" fill="#0b0e17" />
      <rect x="8" y="2" width="48" height="14" fill="#0b0e17" />
      <rect x="4" y="4" width="56" height="10" fill="#0b0e17" />
      <rect x="2" y="6" width="60" height="6" fill="#0b0e17" />

      {/* Outer biome rim */}
      <rect x="14" y="2" width="36" height="14" fill={biome.padRim} />
      <rect x="8" y="4" width="48" height="10" fill={biome.padRim} />
      <rect x="4" y="6" width="56" height="6" fill={biome.padRim} />

      {/* Main turf/stone fill */}
      <rect x="16" y="4" width="32" height="10" fill={biome.padMain} />
      <rect x="10" y="6" width="44" height="6" fill={biome.padMain} />

      {/* Inner lighter plateau */}
      <rect x="20" y="6" width="24" height="6" fill={biome.padInner} />
      <rect x="16" y="7" width="32" height="4" fill={biome.padInner} />

      {/* Crisp 2px pixel texture speckles */}
      <rect x="14" y="6" width="2" height="2" fill={biome.padSpeckle} />
      <rect x="46" y="10" width="2" height="2" fill={biome.padSpeckle} />
      <rect x="26" y="12" width="4" height="1" fill={biome.padSpeckle} />
      <rect x="38" y="5" width="3" height="1" fill={biome.padSpeckle} />

      {/* Hard-edge pixel sprite contact shadow */}
      <rect x="20" y="8" width="24" height="3" fill="#0b0e17" fillOpacity="0.55" />
      <rect x="24" y="7" width="16" height="5" fill="#0b0e17" fillOpacity="0.45" />
    </svg>
  );
}
