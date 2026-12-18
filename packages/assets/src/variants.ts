import pokedexVariantsData from '../data/pokedex_variants.json' with { type: 'json' };
import type { PokedexVariantDefinition } from '@rogue/shared';

export const POKEDEX_VARIANTS: PokedexVariantDefinition[] =
  pokedexVariantsData as PokedexVariantDefinition[];

export function getPokedexVariantByKey(key?: string): PokedexVariantDefinition {
  return (
    POKEDEX_VARIANTS.find((v) => v.key === key) ??
    POKEDEX_VARIANTS.find((v) => v.key === 'POKEDEX_VARIANT_ROGUE_MODERN') ??
    POKEDEX_VARIANTS[0]
  );
}
