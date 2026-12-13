export type SpriteVariant = 'sky-gen9' | 'sky-gen9-back' | 'gen5' | 'gen5-back' | 'ani' | 'ani-back' | 'dex' | 'official';

export interface SpriteRequest {
  /** Pokémon Showdown species id, e.g. "pikachu", "charizardmegax", "vulpixalola" */
  speciesId: string;
  /** National Pokédex number for PokéAPI fallback */
  dexNum?: number;
  shiny?: boolean;
  variant?: SpriteVariant;
}

const SKY_BASE =
  'https://raw.githubusercontent.com/SkyFangames/La-Base-de-Sky/main/LA%20BASE%20DE%20SKY/Graphics/Pokemon';
const SHOWDOWN_BASE = 'https://play.pokemonshowdown.com/sprites';
const POKEAPI_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';

const SKY_SPECIAL_NAMES: Record<string, string> = {
  nidoranf: 'NIDORANfE',
  nidoranm: 'NIDORANmA',
  typenull: 'TYPENULL',
  jangmoo: 'JANGMOO',
  hakamoo: 'HAKAMOO',
  kommoo: 'KOMMOO',
};

/**
 * Normalizes a species name or id to Showdown sprite filename format.
 * Example: "Charizard-Mega-X" -> "charizard-megax", "mr-mime" -> "mrmime"
 */
export function normalizeShowdownSpriteId(speciesId: string): string {
  return speciesId.toLowerCase().replace(/[^a-z0-9-]/g, '');
}

/**
 * Normalizes a species id to Pokémon Essentials / La-Base-de-Sky uppercase filename format.
 */
export function normalizeSkySpriteId(speciesId: string): string {
  const compact = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (SKY_SPECIAL_NAMES[compact]) return SKY_SPECIAL_NAMES[compact];
  return compact.toUpperCase();
}

/**
 * Returns an ordered fallback chain of online sprite URLs:
 * Primary: La-Base-de-Sky Gen 9 pixel sprites (Front/Back/Shiny)
 * Fallback: Showdown Gen 5 pixel sprites -> Showdown dex -> PokéAPI pixel sprites.
 */
export function getPokemonSpriteUrls(req: SpriteRequest): string[] {
  const id = normalizeShowdownSpriteId(req.speciesId);
  const skyName = normalizeSkySpriteId(req.speciesId);
  const shiny = Boolean(req.shiny);
  const variant = req.variant ?? 'sky-gen9';
  const isBack = variant === 'sky-gen9-back' || variant === 'gen5-back' || variant === 'ani-back';
  const urls: string[] = [];

  if (variant === 'official' && req.dexNum) {
    urls.push(
      shiny
        ? `${POKEAPI_BASE}/pokemon/other/official-artwork/shiny/${req.dexNum}.png`
        : `${POKEAPI_BASE}/pokemon/other/official-artwork/${req.dexNum}.png`
    );
  }

  // Primary pixel-art source: La-Base-de-Sky Gen 9 pixel sprites
  if (variant !== 'official') {
    const skyFolder = isBack
      ? shiny
        ? 'Back%20shiny'
        : 'Back'
      : shiny
        ? 'Front%20shiny'
        : 'Front';
    urls.push(`${SKY_BASE}/${skyFolder}/${skyName}.png`);
    urls.push(`${SKY_BASE}/${skyFolder}/${skyName}.PNG`);
  }

  // Pixel-art fallback: Showdown Gen 5 pixel sprites
  const gen5Folder = isBack ? (shiny ? 'gen5-back-shiny' : 'gen5-back') : shiny ? 'gen5-shiny' : 'gen5';
  urls.push(`${SHOWDOWN_BASE}/${gen5Folder}/${id}.png`);

  if (variant === 'ani' || variant === 'ani-back') {
    const aniFolder = isBack ? (shiny ? 'ani-back-shiny' : 'ani-back') : shiny ? 'ani-shiny' : 'ani';
    urls.push(`${SHOWDOWN_BASE}/${aniFolder}/${id}.gif`);
  }

  urls.push(`${SHOWDOWN_BASE}/${shiny ? 'dex-shiny' : 'dex'}/${id}.png`);

  if (req.dexNum) {
    const sub = isBack ? (shiny ? 'back/shiny' : 'back') : shiny ? 'shiny' : '';
    urls.push(`${POKEAPI_BASE}/pokemon/${sub ? `${sub}/` : ''}${req.dexNum}.png`);
  }

  return Array.from(new Set(urls));
}

const ITEM_SLUG_MAP: Record<string, string> = {
  leftovers: 'leftovers',
  lifeorb: 'life-orb',
  focussash: 'focus-sash',
  choiceband: 'choice-band',
  choicespecs: 'choice-specs',
  choicescarf: 'choice-scarf',
  assaultvest: 'assault-vest',
  eviolite: 'eviolite',
  rockyhelmet: 'rocky-helmet',
  expertbelt: 'expert-belt',
  weaknesspolicy: 'weakness-policy',
  heavydutyboots: 'heavy-duty-boots',
  sitrusberry: 'sitrus-berry',
  lumberry: 'lum-berry',
  blacksludge: 'black-sludge',
  airballoon: 'air-balloon',
  pokeball: 'poke-ball',
  greatball: 'great-ball',
  ultraball: 'ultra-ball',
  masterball: 'master-ball',
  quickball: 'quick-ball',
  duskball: 'dusk-ball',
  timerball: 'timer-ball',
  potion: 'potion',
  superpotion: 'super-potion',
  hyperpotion: 'hyper-potion',
  fullrestore: 'full-restore',
  revive: 'revive',
  maxether: 'max-ether',
  healall: 'full-restore',
  ivboost: 'gold-bottle-cap',
  levelcap: 'rare-candy',
};

export function getItemSpriteUrl(itemSlug: string): string {
  const raw = itemSlug.toLowerCase().trim();
  if (raw.startsWith('tm-')) {
    return `${POKEAPI_BASE}/items/${raw}.png`;
  }
  const compact = raw.replace(/[^a-z0-9]/g, '').replace(/^item/, '');
  const mapped = ITEM_SLUG_MAP[compact];
  if (mapped) {
    return `${POKEAPI_BASE}/items/${mapped}.png`;
  }
  const slug = raw.replace(/_/g, '-').replace(/\s+/g, '-').replace(/^item-/, '');
  return `${POKEAPI_BASE}/items/${slug}.png`;
}

export function getTrainerSpriteUrl(trainerSlug: string): string {
  const slug = trainerSlug.toLowerCase().replace(/[^a-z0-9-]/g, '');
  return `${SHOWDOWN_BASE}/trainers/${slug}.png`;
}
