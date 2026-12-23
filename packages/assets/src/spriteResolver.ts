import trainerSpritesData from '../data/trainer_sprites.json' with { type: 'json' };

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
 * Authoritative La-Base-de-Sky PBS form-index filenames (`<SPECIES>_<N>`) for Z-A / Champions
 * Mega forms that lack Showdown `gen5-back` (and often `gen5` front) sprites.
 * Verified against `PBS/pokemon_forms.txt` and live Front / Front shiny / Back / Back shiny CDN trees.
 */
const SKY_ALT_FORM_NAMES: Record<string, string> = {
  'absol-megaz': 'ABSOL_2',
  'barbaracle-mega': 'BARBARACLE_1',
  'baxcalibur-mega': 'BAXCALIBUR_1',
  'darkrai-mega': 'DARKRAI_1',
  'dragalge-mega': 'DRAGALGE_1',
  'eelektross-mega': 'EELEKTROSS_1',
  'falinks-mega': 'FALINKS_1',
  'garchomp-megaz': 'GARCHOMP_2',
  'golisopod-mega': 'GOLISOPOD_1',
  'lucario-megaz': 'LUCARIO_2',
  'magearna-mega': 'MAGEARNA_2',
  'magearna-originalmega': 'MAGEARNA_3',
  'malamar-mega': 'MALAMAR_1',
  'pyroar-mega': 'PYROAR_1',
  'raichu-megax': 'RAICHU_2',
  'raichu-megay': 'RAICHU_3',
  'scolipede-mega': 'SCOLIPEDE_1',
  'scrafty-mega': 'SCRAFTY_1',
  'staraptor-mega': 'STARAPTOR_1',
  'zeraora-mega': 'ZERAORA_1',
  'zygarde-mega': 'ZYGARDE_4',
};

/**
 * Exact alias map for forms that share an identical sprite with another Showdown slug.
 */
const EXACT_SPRITE_SLUG_ALIASES: Record<string, string> = {
  toxtricitylowkeygmax: 'toxtricity-gmax',
  rockruffdusk: 'rockruff',
  ribombeetotem: 'ribombee',
};

/**
 * Preferred pre-Mega / form-preserving fallback slugs when a brand-new Mega sprite
 * is not yet published on Showdown CDN.
 */
const ALT_FORM_FALLBACK_SLUGS: Record<string, string[]> = {
  'zygarde-mega': ['zygarde-complete', 'zygarde'],
  'magearna-originalmega': ['magearna-original', 'magearna'],
};

/**
 * Narrow species-scoped alternate form rules so base species like `marshadow`, `regice`,
 * `doublade`, and `yanmega` are NEVER falsely hyphenated into 404 slugs (`mar-shadow`, etc.).
 */
const SCOPED_FORM_RULES: Array<[RegExp, string]> = [
  [/^(calyrex)(ice|shadow)$/, '$1-$2'],
  [/^(aegislash)(blade)$/, '$1-$2'],
  [/^(rotom)(wash|heat|frost|fan|mow)$/, '$1-$2'],
  [/^(deoxys)(attack|defense|speed)$/, '$1-$2'],
  [/^(shaymin)(sky)$/, '$1-$2'],
  [/^(lycanroc)(midnight|dusk)$/, '$1-$2'],
  [/^(necrozma)(duskmane|dawnwings|dusk|dawn|ultra)$/, '$1-$2'],
  [/^(kyurem)(black|white)$/, '$1-$2'],
  [/^(kyogre|groudon)(primal)$/, '$1-$2'],
  [/^(hoopa)(unbound)$/, '$1-$2'],
  [/^(giratina|dialga|palkia)(origin)$/, '$1-$2'],
  [/^(tornadus|thundurus|landorus|enamorus)(therian)$/, '$1-$2'],
  [/^(zacian|zamazenta)(crowned)$/, '$1-$2'],
  [/^(urshifu)(rapidstrikegmax|rapidstrike)$/, '$1-$2'],
  [/^(ursaluna)(bloodmoon)$/, '$1-$2'],
  [/^(ogerpon)(wellspringtera|hearthflametera|cornerstonetera|tealtera|hearthflame|wellspring|cornerstone)$/, '$1-$2'],
  [/^(burmy|wormadam)(sandy|trash)$/, '$1-$2'],
  [/^(castform)(sunny|rainy|snowy)$/, '$1-$2'],
  [/^(cherrim)(sunshine)$/, '$1-$2'],
  [/^(darmanitan)(galarzen|zen)$/, '$1-$2'],
  [/^(meloetta)(pirouette)$/, '$1-$2'],
  [/^(zygarde)(10|complete)$/, '$1-$2'],
  [/^(oricorio)(pompom|pau|sensu)$/, '$1-$2'],
  [/^(toxtricity)(lowkey)$/, '$1-$2'],
  [/^(indeedee|meowstic|basculegion|oinkologne)(f)$/, '$1-$2'],
  [/^(palafin)(hero)$/, '$1-$2'],
  [/^(terapagos)(terastal|stellar)$/, '$1-$2'],
  [/^(mimikyu)(bustedtotem|busted|totem)$/, '$1-$2'],
  [/^(wishiwashi)(school)$/, '$1-$2'],
  [/^(eiscue)(noice)$/, '$1-$2'],
  [/^(morpeko)(hangry)$/, '$1-$2'],
  [/^(minior)(meteor|orange|yellow|green|blue|indigo|violet)$/, '$1-$2'],
  [/^(greninja)(ash|bond)$/, '$1-$2'],
  [/^(cramorant)(gulping|gorging)$/, '$1-$2'],
  [/^(tauros)(paldeacombat|paldeablaze|paldeaaqua)$/, '$1-$2'],
  [/^(keldeo)(resolute)$/, '$1-$2'],
  [/^(basculin)(bluestriped|whitestriped)$/, '$1-$2'],
  [/^(dudunsparce)(threesegment)$/, '$1-$2'],
  [/^(maushold)(four)$/, '$1-$2'],
  [/^(meowstic)(mmega|fmega)$/, '$1-$2'],
  [/^(tatsugiri)(curlymega|droopymega|stretchymega|droopy|stretchy)$/, '$1-$2'],
  [/^(magearna)(originalmega|original)$/, '$1-$2'],
  [/^(floette)(eternal)$/, '$1-$2'],
  [/^(arceus|silvally)(bug|dark|dragon|electric|fairy|fighting|fire|flying|ghost|grass|ground|ice|poison|psychic|rock|steel|water)$/, '$1-$2'],
  [/^(genesect)(douse|shock|burn|chill)$/, '$1-$2'],
  [/^(eternatus)(eternamax)$/, '$1-$2'],
  [/^(zarude)(dada)$/, '$1-$2'],
  [/^(gimmighoul)(roaming)$/, '$1-$2'],
  [/^(squawkabilly)(blue|yellow|white)$/, '$1-$2'],
  [/^(sinistea|polteageist)(antique)$/, '$1-$2'],
  [/^(poltchageist)(artisan)$/, '$1-$2'],
  [/^(sinistcha)(masterpiece)$/, '$1-$2'],
  [/^(pumpkaboo|gourgeist)(small|large|super)$/, '$1-$2'],
  [/^(pichu)(spikyeared)$/, '$1-$2'],
  [/^(pikachu)(cosplay|rockstar|belle|popstar|phd|libre|original|hoenn|sinnoh|unova|kalos|alola|partner|starter|world)$/, '$1-$2'],
  [/^(eevee)(starter)$/, '$1-$2'],
  [/^(raticate|marowak)(alolatotem)$/, '$1-$2'],
  [/^(gumshoos|vikavolt|araquanid|lurantis|salazzle|togedemaru|kommoo)(totem)$/, '$1-$2'],
  [/^(shellos|gastrodon)(east)$/, '$1-$2'],
  [/^(deerling|sawsbuck)(summer|autumn|winter)$/, '$1-$2'],
  [/^(vivillon)(icysnow|polar|tundra|continental|garden|elegant|modern|marine|archipelago|highplains|sandstorm|river|monsoon|savanna|sun|ocean|jungle|fancy|pokeball)$/, '$1-$2'],
  [/^(alcremie)(rubycream|matchacream|mintcream|lemoncream|saltedcream|rubyswirl|caramelswirl|rainbowswirl)$/, '$1-$2'],
];

const GENERIC_FORM_SUFFIX_REGEX =
  /^(.*?)(alola|galar|hisui|paldea|megax|megay|megaz|mega|gmax)$/;

/** Base species whose names legitimately end with a generic form suffix (e.g. `yanmega`). */
const BASE_SPECIES_FORM_EXCLUSIONS = new Set<string>(['yanmega']);

function matchAlternateFormSlug(cleanNoHyphen: string): string | null {
  if (BASE_SPECIES_FORM_EXCLUSIONS.has(cleanNoHyphen)) return null;
  for (const [re, repl] of SCOPED_FORM_RULES) {
    if (re.test(cleanNoHyphen)) {
      return cleanNoHyphen.replace(re, repl);
    }
  }
  const m = GENERIC_FORM_SUFFIX_REGEX.exec(cleanNoHyphen);
  if (m && m[1].length >= 3) {
    return `${m[1]}-${m[2]}`;
  }
  return null;
}

/**
 * Normalizes a species name or id to Showdown hyphenated sprite filename format.
 * Example: "raichualola" -> "raichu-alola", "Charizard-Mega-X" -> "charizard-megax", "Ho-Oh" -> "hooh"
 */
export function normalizeShowdownSpriteId(speciesId: string): string {
  const compact = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (EXACT_SPRITE_SLUG_ALIASES[compact]) {
    return EXACT_SPRITE_SLUG_ALIASES[compact];
  }
  return matchAlternateFormSlug(compact) ?? compact;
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
 * Primary: La-Base-de-Sky Gen 9 pixel sprites for base forms (skips Sky for regional/alt forms to avoid 404s)
 * Fallback: Showdown Gen 5 hyphenated pixel sprites -> ani/dex -> pre-Mega/base pixel fallback -> PokéAPI.
 */
export function getPokemonSpriteUrls(req: SpriteRequest): string[] {
  const id = normalizeShowdownSpriteId(req.speciesId);
  const isAltForm = id.includes('-');
  const skyName = normalizeSkySpriteId(id);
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

  // Primary pixel-art source: La-Base-de-Sky Gen 9 pixel sprites (base forms + verified alt-form Sky overrides)
  const skyAltName = SKY_ALT_FORM_NAMES[id];
  if (variant !== 'official' && (!isAltForm || skyAltName)) {
    const skyFolder = isBack
      ? shiny
        ? 'Back%20shiny'
        : 'Back'
      : shiny
        ? 'Front%20shiny'
        : 'Front';
    urls.push(`${SKY_BASE}/${skyFolder}/${skyAltName ?? skyName}.png`);
  }

  // Pixel-art fallback: Showdown Gen 5 pixel sprites
  const gen5Folder = isBack ? (shiny ? 'gen5-back-shiny' : 'gen5-back') : shiny ? 'gen5-shiny' : 'gen5';
  urls.push(`${SHOWDOWN_BASE}/${gen5Folder}/${id}.png`);

  if (variant === 'ani' || variant === 'ani-back') {
    const aniFolder = isBack ? (shiny ? 'ani-back-shiny' : 'ani-back') : shiny ? 'ani-shiny' : 'ani';
    urls.push(`${SHOWDOWN_BASE}/${aniFolder}/${id}.gif`);
  }

  if (isAltForm && isBack) {
    // For back-facing alt/Mega forms without a gen5-back sprite (e.g. Z-A/Champions Megas):
    // try animated back -> gen5 front pixel -> dex -> animated front BEFORE downgrading to base form.
    urls.push(`${SHOWDOWN_BASE}/${shiny ? 'ani-back-shiny' : 'ani-back'}/${id}.gif`);
    urls.push(`${SHOWDOWN_BASE}/${shiny ? 'gen5-shiny' : 'gen5'}/${id}.png`);
  }

  urls.push(`${SHOWDOWN_BASE}/${shiny ? 'dex-shiny' : 'dex'}/${id}.png`);

  // For alt/Mega forms (e.g. new Champions/Z-A Megas whose gen5/dex PNGs are not yet published),
  // fall back to Showdown animated sprites BEFORE downgrading to base form.
  if (isAltForm) {
    urls.push(`${SHOWDOWN_BASE}/${shiny ? 'ani-shiny' : 'ani'}/${id}.gif`);

    // Safe Showdown form/base pixel fallback (covers brand-new Z-A Megas not yet on Showdown CDN
    // even when dexNum is omitted, preventing gray #? placeholder boxes).
    const fallbackSlugs = ALT_FORM_FALLBACK_SLUGS[id] ?? [id.split('-')[0]];
    for (const fbSlug of fallbackSlugs) {
      if (!fbSlug || fbSlug === id) continue;
      if (isBack) {
        urls.push(`${SHOWDOWN_BASE}/${shiny ? 'gen5-back-shiny' : 'gen5-back'}/${fbSlug}.png`);
      }
      urls.push(`${SHOWDOWN_BASE}/${shiny ? 'gen5-shiny' : 'gen5'}/${fbSlug}.png`);
    }
  }

  if (req.dexNum) {
    const sub = isBack ? (shiny ? 'back/shiny' : 'back') : shiny ? 'shiny' : '';
    urls.push(`${POKEAPI_BASE}/pokemon/${sub ? `${sub}/` : ''}${req.dexNum}.png`);
  }

  return Array.from(new Set(urls));
}

const ITEM_SLUG_MAP: Record<string, string> = {
  // Core competitive held items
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
  blacksludge: 'black-sludge',
  airballoon: 'air-balloon',
  amuletcoin: 'amulet-coin',
  shellbell: 'shell-bell',
  widelens: 'wide-lens',
  quickclaw: 'quick-claw',
  scopelens: 'scope-lens',
  kingsrock: 'kings-rock',
  muscleband: 'muscle-band',
  wiseglasses: 'wise-glasses',
  metronome: 'metronome',
  lightclay: 'light-clay',
  whiteherb: 'white-herb',
  mentalherb: 'mental-herb',
  powerherb: 'power-herb',
  mirrorherb: 'mirror-herb',
  heatrock: 'heat-rock',
  damprock: 'damp-rock',
  smoothrock: 'smooth-rock',
  icyrock: 'icy-rock',
  lightball: 'light-ball',
  thickclub: 'thick-club',
  leek: 'leek',
  deepseatooth: 'deep-sea-tooth',
  deepseascale: 'deep-sea-scale',
  flameorb: 'flame-orb',
  toxicorb: 'toxic-orb',
  loadeddice: 'loaded-dice',
  safetygoggles: 'safety-goggles',
  clearamulet: 'clear-amulet',
  covertcloak: 'covert-cloak',
  throatspray: 'throat-spray',
  redcard: 'red-card',
  ejectbutton: 'eject-button',
  ejectpack: 'eject-pack',
  shedshell: 'shed-shell',
  smokeball: 'smoke-ball',
  machobrace: 'macho-brace',
  everstone: 'everstone',
  electricseed: 'electric-seed',
  grassyseed: 'grassy-seed',
  psychicseed: 'psychic-seed',
  mistyseed: 'misty-seed',
  boosterenergy: 'booster-energy',
  // 18 Type Boosters
  silkscarf: 'silk-scarf',
  charcoal: 'charcoal',
  mysticwater: 'mystic-water',
  miracleseed: 'miracle-seed',
  magnet: 'magnet',
  nevermeltice: 'never-melt-ice',
  blackbelt: 'black-belt',
  poisonbarb: 'poison-barb',
  softsand: 'soft-sand',
  sharpbeak: 'sharp-beak',
  twistedspoon: 'twisted-spoon',
  silverpowder: 'silver-powder',
  hardstone: 'hard-stone',
  spelltag: 'spell-tag',
  dragonfang: 'dragon-fang',
  blackglasses: 'black-glasses',
  metalcoat: 'metal-coat',
  fairyfeather: 'fairy-feather',
  // Berries
  razzberry: 'razz-berry',
  sitrusberry: 'sitrus-berry',
  lumberry: 'lum-berry',
  chestoberry: 'chesto-berry',
  leppaberry: 'leppa-berry',
  liechiberry: 'liechi-berry',
  petayaberry: 'petaya-berry',
  salacberry: 'salac-berry',
  starfberry: 'starf-berry',
  chilanberry: 'chilan-berry',
  occaberry: 'occa-berry',
  passhoberry: 'passho-berry',
  wacanberry: 'wacan-berry',
  rindoberry: 'rindo-berry',
  yacheberry: 'yache-berry',
  chopleberry: 'chople-berry',
  kebiaberry: 'kebia-berry',
  shucaberry: 'shuca-berry',
  cobaberry: 'coba-berry',
  payapaberry: 'payapa-berry',
  tangaberry: 'tanga-berry',
  chartiberry: 'charti-berry',
  kasibberry: 'kasib-berry',
  habanberry: 'haban-berry',
  colburberry: 'colbur-berry',
  babiriberry: 'babiri-berry',
  roseliberry: 'roseli-berry',
  // Rare Legend/Form Held Items (Swords, Shields, Orbs, Masks, Drives, Plates, Memories)
  rustedsword: 'rusted-sword',
  rustedshield: 'rusted-shield',
  souldew: 'soul-dew',
  adamantcrystal: 'adamant-crystal',
  lustrousglobe: 'lustrous-globe',
  griseouscore: 'griseous-core',
  adamantorb: 'adamant-orb',
  lustrousorb: 'lustrous-orb',
  griseousorb: 'griseous-orb',
  redorb: 'red-orb',
  blueorb: 'blue-orb',
  charizarditex: 'charizardite-x',
  charizarditey: 'charizardite-y',
  mewtwonitex: 'mewtwonite-x',
  mewtwonitey: 'mewtwonite-y',
  raichunitex: 'raichunite-x',
  raichunitey: 'raichunite-y',
  absolitez: 'absolite-z',
  garchompitez: 'garchompite-z',
  lucarionitez: 'lucarionite-z',
  wellspringmask: 'wellspring-mask',
  hearthflamemask: 'hearthflame-mask',
  cornerstonemask: 'cornerstone-mask',
  burndrive: 'burn-drive',
  chilldrive: 'chill-drive',
  dousedrive: 'douse-drive',
  shockdrive: 'shock-drive',
  flameplate: 'flame-plate',
  splashplate: 'splash-plate',
  zapplate: 'zap-plate',
  meadowplate: 'meadow-plate',
  icicleplate: 'icicle-plate',
  fistplate: 'fist-plate',
  toxicplate: 'toxic-plate',
  earthplate: 'earth-plate',
  skyplate: 'sky-plate',
  mindplate: 'mind-plate',
  insectplate: 'insect-plate',
  stoneplate: 'stone-plate',
  spookyplate: 'spooky-plate',
  dracoplate: 'draco-plate',
  dreadplate: 'dread-plate',
  ironplate: 'iron-plate',
  pixieplate: 'pixie-plate',
  firememory: 'fire-memory',
  watermemory: 'water-memory',
  electricmemory: 'electric-memory',
  grassmemory: 'grass-memory',
  icememory: 'ice-memory',
  fightingmemory: 'fighting-memory',
  poisonmemory: 'poison-memory',
  groundmemory: 'ground-memory',
  flyingmemory: 'flying-memory',
  psychicmemory: 'psychic-memory',
  bugmemory: 'bug-memory',
  rockmemory: 'rock-memory',
  ghostmemory: 'ghost-memory',
  dragonmemory: 'dragon-memory',
  darkmemory: 'dark-memory',
  steelmemory: 'steel-memory',
  fairymemory: 'fairy-memory',
  // Balls, Heals, Evo Items & Utility
  pokeball: 'poke-ball',
  greatball: 'great-ball',
  ultraball: 'ultra-ball',
  masterball: 'master-ball',
  quickball: 'quick-ball',
  duskball: 'dusk-ball',
  timerball: 'timer-ball',
  netball: 'net-ball',
  diveball: 'dive-ball',
  nestball: 'nest-ball',
  repeatball: 'repeat-ball',
  luxuryball: 'luxury-ball',
  healball: 'heal-ball',
  beastball: 'beast-ball',
  potion: 'potion',
  superpotion: 'super-potion',
  hyperpotion: 'hyper-potion',
  maxpotion: 'max-potion',
  fullrestore: 'full-restore',
  fullheal: 'full-heal',
  revive: 'revive',
  maxrevive: 'max-revive',
  ether: 'ether',
  maxether: 'max-ether',
  maxelixir: 'max-elixir',
  ppup: 'pp-up',
  rarecandy: 'rare-candy',
  abilitycapsule: 'ability-capsule',
  abilitypatch: 'ability-patch',
  healall: 'full-restore',
  ivboost: 'gold-bottle-cap',
  levelcap: 'rare-candy',
  evostone: 'shiny-stone',
  evostoneuniversal: 'shiny-stone',
  linkcable: 'linking-cord',
  blackaugurite: 'black-augurite',
  peatblock: 'peat-block',
  auspiciousarmor: 'auspicious-armor',
  maliciousarmor: 'malicious-armor',
  leaderscrest: 'leaders-crest',
  gimmighoulcoin: 'gimmighoul-coin',
  syrupyapple: 'syrupy-apple',
  metalalloy: 'metal-alloy',
  unremarkableteacup: 'unremarkable-teacup',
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
  const slug = raw
    .replace(/'/g, '')
    .replace(/_/g, '-')
    .replace(/\s+/g, '-')
    .replace(/^item-/, '');
  return `${POKEAPI_BASE}/items/${slug}.png`;
}

const TRAINER_SPRITE_BY_ID: Record<string, string> =
  (trainerSpritesData as { byTrainerId: Record<string, string>; aliases: Record<string, string> }).byTrainerId ?? {};
const TRAINER_SPRITE_ALIASES: Record<string, string> =
  (trainerSpritesData as { byTrainerId: Record<string, string>; aliases: Record<string, string> }).aliases ?? {};

/**
 * Resolves any trainer ID or slug to a guaranteed-existing local GBA transparent PNG slug
 * under /trainers/<slug>.png (zero external CDN 404/ORB failures).
 */
export function resolveLocalTrainerSpriteKey(trainerIdOrSlug?: string | null, fallback = 'cooltrainer_m'): string {
  if (trainerIdOrSlug) {
    const raw = trainerIdOrSlug.trim();
    if (TRAINER_SPRITE_BY_ID[raw]) return TRAINER_SPRITE_BY_ID[raw];
    const lower = raw.toLowerCase();
    if (TRAINER_SPRITE_BY_ID[lower]) return TRAINER_SPRITE_BY_ID[lower];
    if (TRAINER_SPRITE_ALIASES[lower]) return TRAINER_SPRITE_ALIASES[lower];
    const clean = lower.replace(/[^a-z0-9_-]/g, '');
    if (TRAINER_SPRITE_ALIASES[clean]) return TRAINER_SPRITE_ALIASES[clean];
    const compact = lower.replace(/[^a-z0-9]/g, '');
    if (TRAINER_SPRITE_ALIASES[compact]) return TRAINER_SPRITE_ALIASES[compact];
  }
  const fb = fallback.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return TRAINER_SPRITE_ALIASES[fb] ?? 'cooltrainer_m';
}

export function getTrainerSpriteUrl(trainerSlugOrId: string): string {
  const localKey = resolveLocalTrainerSpriteKey(trainerSlugOrId);
  return `/trainers/${localKey}.png`;
}
