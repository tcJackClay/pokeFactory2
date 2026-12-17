import type { AchievementUnlockNotice, PlayerProfile, QuestDefinition, RunState } from '@rogue/shared';
import { TOWN_DISTRICTS_CATALOG, isTownDistrictUnlocked } from './hubUpgrades.js';

export type QuestEventType =
  | 'RUN_START'
  | 'RUN_END'
  | 'EARN_BADGE'
  | 'ENTER_HALL_OF_FAME'
  | 'MON_CAUGHT'
  | 'SHINY_CAUGHT'
  | 'LEGEND_CAUGHT'
  | 'MAP_SPECIFIC_EVENT'
  | 'ANY_BATTLE_END'
  | 'TRAINER_BATTLE_START'
  | 'MON_FAINTED'
  | 'POKEDEX_UPDATE'
  | 'EXIT_ENCOUNTER'
  | 'MISC_UPDATE';

const STARTER_FAMILIES = new Set([
  'bulbasaur', 'ivysaur', 'venusaur', 'charmander', 'charmeleon', 'charizard', 'squirtle', 'wartortle', 'blastoise',
  'chikorita', 'bayleef', 'meganium', 'cyndaquil', 'quilava', 'typhlosion', 'totodile', 'croconaw', 'feraligatr',
  'treecko', 'grovyle', 'sceptile', 'torchic', 'combusken', 'blaziken', 'mudkip', 'marshtomp', 'swampert',
  'turtwig', 'grotle', 'torterra', 'chimchar', 'monferno', 'infernape', 'piplup', 'prinplup', 'empoleon',
  'snivy', 'servine', 'serperior', 'tepig', 'pignite', 'emboar', 'oshawott', 'dewott', 'samurott',
  'chespin', 'quilladin', 'chesnaught', 'fennekin', 'braixen', 'delphox', 'froakie', 'frogadier', 'greninja',
  'rowlet', 'dartrix', 'decidueye', 'litten', 'torracat', 'incineroar', 'popplio', 'brionne', 'primarina',
  'grookey', 'thwackey', 'rillaboom', 'scorbunny', 'raboot', 'cinderace', 'sobble', 'drizzile', 'inteleon',
  'sprigatito', 'floragato', 'meowscarada', 'fuecoco', 'crocalor', 'skeledirge', 'quaxly', 'quaxwell', 'quaquaval',
  'pikachu', 'raichu', 'eevee', 'vaporeon', 'jolteon', 'flareon', 'espeon', 'umbreon', 'leafeon', 'glaceon', 'sylveon',
]);

export interface QuestEvalContext {
  roomType?: string;
  profile?: PlayerProfile;
  isLegendarySpecies?: (speciesId: string) => boolean;
  getSpeciesBst?: (speciesId: string) => number;
  getSpeciesLineageIds?: (speciesId: string) => string[];
}

const MONEY_REWARD_MAP: Record<string, number> = {
  QUEST_REWARD_SMALL_MONEY: 1000,
  QUEST_REWARD_MEDIUM_MONEY: 2000,
  QUEST_REWARD_LARGE_MONEY: 5000,
  QUEST_REWARD_LARGEST_MONEY: 20000,
};

const BUILD_REWARD_MAP: Record<string, number> = {
  QUEST_REWARD_SMALL_BUILD_AMOUNT: 3,
  QUEST_REWARD_MEDIUM_BUILD_AMOUNT: 8,
  QUEST_REWARD_LARGE_BUILD_AMOUNT: 15,
};

const DIFFICULTY_RANK: Record<string, number> = {
  EASY: 0,
  AVERAGE: 1,
  HARD: 2,
  BRUTAL: 3,
  CUSTOM: 2,
};

export interface QuestSpeciesReward {
  speciesId: string;
  shiny: boolean;
}

export interface QuestDirectItemReward {
  itemKey: string;
  count: number;
  kind: 'ball' | 'heal' | 'held_item' | 'key_item';
}

const GBA_SHOP_ITEM_TO_WEB_KEY: Record<string, string> = {
  ITEM_MASTER_BALL: 'master-ball',
  ITEM_ESCAPE_ROPE: 'escape-rope',
  ITEM_SITRUS_BERRY: 'sitrusberry',
  ITEM_LUM_BERRY: 'lumberry',
  ITEM_STARF_BERRY: 'starfberry',
  ITEM_SOUL_DEW: 'souldew',
  ITEM_TAPUNIUM_Z: 'tapuniumz',
  ITEM_SILK_SCARF: 'silkscarf',
  ITEM_BLACK_BELT: 'blackbelt',
  ITEM_SHARP_BEAK: 'sharpbeak',
  ITEM_POISON_BARB: 'poisonbarb',
  ITEM_SOFT_SAND: 'softsand',
  ITEM_HARD_STONE: 'hardstone',
  ITEM_SILVER_POWDER: 'silverpowder',
  ITEM_SPELL_TAG: 'spelltag',
  ITEM_METAL_COAT: 'metalcoat',
  ITEM_CHARCOAL: 'charcoal',
  ITEM_MYSTIC_WATER: 'mysticwater',
  ITEM_MIRACLE_SEED: 'miracleseed',
  ITEM_MAGNET: 'magnet',
  ITEM_TWISTED_SPOON: 'twistedspoon',
  ITEM_NEVER_MELT_ICE: 'nevermeltice',
  ITEM_DRAGON_FANG: 'dragonfang',
  ITEM_BLACK_GLASSES: 'blackglasses',
  ITEM_CHILAN_BERRY: 'chilanberry',
  ITEM_CHOPLE_BERRY: 'chopleberry',
  ITEM_COBA_BERRY: 'cobaberry',
  ITEM_KEBIA_BERRY: 'kebiaberry',
  ITEM_SHUCA_BERRY: 'shucaberry',
  ITEM_CHARTI_BERRY: 'chartiberry',
  ITEM_TANGA_BERRY: 'tangaberry',
  ITEM_KASIB_BERRY: 'kasibberry',
  ITEM_BABIRI_BERRY: 'babiriberry',
  ITEM_OCCA_BERRY: 'occaberry',
  ITEM_PASSHO_BERRY: 'passhoberry',
  ITEM_RINDO_BERRY: 'rindoberry',
  ITEM_WACAN_BERRY: 'wacanberry',
  ITEM_PAYAPA_BERRY: 'payapaberry',
  ITEM_YACHE_BERRY: 'yacheberry',
  ITEM_HABAN_BERRY: 'habanberry',
  ITEM_COLBUR_BERRY: 'colburberry',
  ITEM_ROSELI_BERRY: 'roseliberry',
};

const GBA_HUB_UPGRADE_TO_WEB: Record<string, import('@rogue/shared').HubUpgradeId> = {
  HUB_UPGRADE_SAFARI_ZONE_LEGENDS_CAVE: 'hub_safari_legends',
  HUB_UPGRADE_LAB_UNIQUE_MON_LAB: 'town_lab_unique_mon',
  HUB_UPGRADE_LAB_UNIQUE_TYPINGS: 'town_lab_unique_mon',
};

export function normalizeGbaItemConst(raw: string): string {
  if (GBA_SHOP_ITEM_TO_WEB_KEY[raw]) return GBA_SHOP_ITEM_TO_WEB_KEY[raw];
  const teraMatch = /^ITEM_([A-Z]+)_TERA_SHARD$/.exec(raw);
  if (teraMatch) return `terashard_${teraMatch[1].toLowerCase()}`;
  const zMatch = /^ITEM_([A-Z]+IUM_Z)$/.exec(raw);
  if (zMatch) return zMatch[1].toLowerCase().replace(/_/g, '');
  if (raw.endsWith('_BALL')) {
    return raw.replace(/^ITEM_/, '').toLowerCase().replace(/_/g, '-');
  }
  return raw.replace(/^ITEM_/, '').toLowerCase().replace(/_/g, '');
}

export function computeQuestRewards(quest: QuestDefinition): {
  money: number;
  supplies: number;
  rewardSpecies: QuestSpeciesReward[];
  shopItemIds: string[];
  directItems: QuestDirectItemReward[];
  hubUpgrades: import('@rogue/shared').HubUpgradeId[];
  flags: string[];
} {
  let money = 0;
  let supplies = 0;
  const rewardSpecies: QuestSpeciesReward[] = [];
  const shopItemIds = new Set<string>();
  const directItems: QuestDirectItemReward[] = [];
  const hubUpgrades = new Set<import('@rogue/shared').HubUpgradeId>();
  const flags = new Set<string>();

  for (const r of quest.rewards) {
    if (typeof r.money === 'string') {
      money += MONEY_REWARD_MAP[r.money] ?? 1000;
    } else if (typeof r.money === 'number') {
      money += r.money;
    }

    if (r.item === 'ITEM_BUILDING_SUPPLIES' && quest.category !== 'CHALLENGE') {
      if (typeof r.count === 'string') {
        supplies += BUILD_REWARD_MAP[r.count] ?? 3;
      } else if (typeof r.count === 'number') {
        supplies += Math.min(15, r.count);
      }
    } else if (typeof r.item === 'string' && r.item.startsWith('ITEM_') && r.item !== 'ITEM_BUILDING_SUPPLIES') {
      const key = normalizeGbaItemConst(r.item);
      const count = typeof r.count === 'number' ? Math.max(1, r.count) : 1;
      const isKey =
        r.item === 'ITEM_REVEAL_GLASS' ||
        r.item === 'ITEM_GRACIDEA' ||
        r.item === 'ITEM_METEORITE' ||
        r.item === 'ITEM_ZYGARDE_CUBE' ||
        r.item === 'ITEM_PRISON_BOTTLE' ||
        r.item === 'ITEM_BATTLE_CHECKER';
      const isBall = key.endsWith('-ball');
      if (r.item !== 'ITEM_POKEBLOCK_SHINY') {
        directItems.push({
          itemKey: key,
          count,
          kind: isKey ? 'key_item' : isBall ? 'ball' : 'held_item',
        });
      }
    }

    if (typeof r.shop_item === 'string' && r.shop_item.startsWith('ITEM_')) {
      shopItemIds.add(normalizeGbaItemConst(r.shop_item));
    }

    if (typeof r.hub_upgrade === 'string' && GBA_HUB_UPGRADE_TO_WEB[r.hub_upgrade]) {
      hubUpgrades.add(GBA_HUB_UPGRADE_TO_WEB[r.hub_upgrade]);
    }

    if (typeof r.flag === 'string' && r.flag.startsWith('FLAG_') && r.flag !== 'FLAG_ROGUE_STUB') {
      flags.add(r.flag);
    }

    if (typeof r.species === 'string' && r.species.startsWith('SPECIES_')) {
      const speciesId = r.species
        .replace(/^SPECIES_/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      if (speciesId && speciesId !== 'none') {
        rewardSpecies.push({
          speciesId,
          shiny: Boolean(r.shiny),
        });
      }
    }
  }

  if (money === 0 && supplies === 0 && shopItemIds.size === 0 && directItems.length === 0 && hubUpgrades.size === 0) {
    money = quest.category === 'CHALLENGE' ? 1000 : 500;
    supplies = quest.category === 'CHALLENGE' ? 0 : 3;
  }

  return {
    money,
    supplies,
    rewardSpecies,
    shopItemIds: Array.from(shopItemIds),
    directItems,
    hubUpgrades: Array.from(hubUpgrades),
    flags: Array.from(flags),
  };
}

function eventMatchesTriggerList(event: QuestEventType, triggersOn: string[]): boolean {
  if (triggersOn.includes(event)) return true;
  if (event === 'MON_CAUGHT' && (triggersOn.includes('ANY_MON_CAUGHT') || triggersOn.includes('MON_NON_SHINY_CAUGHT'))) {
    return true;
  }
  if (event === 'SHINY_CAUGHT' && (triggersOn.includes('MON_SHINY_CAUGHT') || triggersOn.includes('ANY_MON_CAUGHT'))) {
    return true;
  }
  if (event === 'LEGEND_CAUGHT' && triggersOn.includes('MON_LEGEND_CAUGHT')) {
    return true;
  }
  return false;
}

function evaluateCondition(
  condition: string,
  params: string[],
  event: QuestEventType,
  run: RunState,
  ctx?: QuestEvalContext
): boolean {
  const p0 = params[0] ?? '';

  switch (condition) {
    case 'Always':
      return true;

    case 'CurrentlyInRoomType':
    case 'InAdventureEncounterType': {
      const expectedRoom = p0.replace(/^ADVPATH_ROOM_/, '');
      return Boolean(ctx?.roomType && ctx.roomType === expectedRoom);
    }

    case 'CurrentEvilTeamIs': {
      if (!run.evilTeamId) return false;
      return params.some((raw) => {
        const norm = raw
          .replace(/^TEAM_NUM_/, 'TEAM_')
          .replace(/^TEAM_(KANTO|JOHTO)_ROCKET$/, 'TEAM_ROCKET');
        return run.evilTeamId === norm;
      });
    }

    case 'IsPokedexVariant':
      return Boolean(run.pokedexVariant && params.includes(run.pokedexVariant));

    case 'IsConfigRangeEqualToAny': {
      if (p0 === 'CONFIG_RANGE_BATTLE_FORMAT') {
        const expected = params.slice(1).map((x) => x.replace(/^BATTLE_FORMAT_/, ''));
        return expected.includes(run.battleFormat);
      }
      if (p0 === 'CONFIG_RANGE_DIFFICULTY_PRESET') {
        const expected = params.slice(1).map((x) => x.replace(/^DIFFICULTY_LEVEL_/, ''));
        return expected.includes(run.difficulty);
      }
      if (p0 === 'CONFIG_RANGE_GAME_MODE_NUM') {
        const expected = params.slice(1);
        if (expected.includes('ROGUE_GAME_MODE_GAUNTLET')) {
          return run.campaignId === 'gauntlet';
        }
      }
      return false;
    }

    case 'DifficultyGreaterThan': {
      if (event === 'EARN_BADGE') {
        const gymPlus = /ROGUE_GYM_START_DIFFICULTY\s*\+\s*(\d+)/.exec(p0);
        if (gymPlus) return run.badges >= Number(gymPlus[1]) + 1;
        if (p0.includes('ROGUE_GYM_MID_DIFFICULTY')) {
          const minus = /-\s*(\d+)/.exec(p0);
          return run.badges >= Math.max(1, 5 - (minus ? Number(minus[1]) : 0));
        }
        if (p0.includes('ROGUE_ELITE_START_DIFFICULTY')) {
          const minus = /-\s*(\d+)/.exec(p0);
          if (minus) return run.badges >= Math.max(1, 9 - Number(minus[1]));
          const plus = /\+\s*(\d+)/.exec(p0);
          if (plus) return run.badges >= 9 + Number(plus[1]);
          return run.badges >= 9;
        }
        if (p0.includes('ROGUE_CHAMP_START_DIFFICULTY')) return run.badges >= 13;
      }
      const rank = DIFFICULTY_RANK[run.difficulty] ?? 1;
      const req = p0.includes('BRUTAL') ? 3 : p0.includes('HARD') ? 2 : p0.includes('AVERAGE') ? 1 : 0;
      return rank >= req;
    }

    case 'PartyContainsOnlyShinys':
      return run.party.length > 0 && run.party.every((m) => m.shiny);

    case 'PartyContainsOnlyLegendaries':
      return (
        run.party.length > 0 &&
        Boolean(ctx?.isLegendarySpecies) &&
        run.party.every((m) => ctx!.isLegendarySpecies!(m.speciesId))
      );

    case 'PartyContainsLegendary':
      return Boolean(ctx?.isLegendarySpecies) && run.party.some((m) => ctx!.isLegendarySpecies!(m.speciesId));

    case 'PartyContainsOnlyUniqueTypes': {
      if (run.party.length < 2) return false;
      const seenTypes = new Set<string>();
      for (const m of run.party) {
        for (const t of m.types) {
          if (seenTypes.has(t)) return false;
          seenTypes.add(t);
        }
      }
      return true;
    }

    case 'PartyContainsInitialPartner': {
      if (!run.initialStarterSpeciesId) return false;
      const baseId = run.initialStarterSpeciesId;
      return run.party.some((m) => {
        if (m.speciesId === baseId) return true;
        const lineage = ctx?.getSpeciesLineageIds?.(m.speciesId) ?? [];
        return lineage.includes(baseId);
      });
    }

    case 'PartyMaxBSTLessThan': {
      const limit = Number(p0) || 450;
      if (!ctx?.getSpeciesBst || run.party.length === 0) return false;
      return run.party.every((m) => ctx.getSpeciesBst!(m.speciesId) < limit);
    }

    case 'PartyContainsAllSpecies': {
      const targets = params
        .filter((p) => p.startsWith('SPECIES_'))
        .map((p) => p.replace(/^SPECIES_/, '').toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (targets.length === 0) return false;
      return targets.every((t) => run.party.some((m) => m.speciesId.includes(t)));
    }

    case 'PokedexEntryCountGreaterThan': {
      const minCount = Number(p0) || 10;
      return (ctx?.profile?.safariSpeciesIds.length ?? 0) >= minCount;
    }

    case 'PokedexShinyEntryCountGreaterThan': {
      const minCount = Number(p0) || 1;
      return (ctx?.profile?.shinySafariSpeciesIds?.length ?? 0) >= minCount;
    }

    case 'PlayerMoneyGreaterThan': {
      const minMoney = Number(p0) || 10000;
      return run.money >= minMoney || (ctx?.profile?.money ?? 0) >= minMoney;
    }

    case 'TotalMoneySpentGreaterThan': {
      const minSpent = Number(p0) || 5000;
      return (run.stats.totalMoneySpent ?? 0) >= minSpent;
    }

    case 'RunTimerLessThanMins': {
      const limitMins = Number(p0) || 45;
      const elapsedMins = (Date.now() - new Date(run.startedAt).getTime()) / 60000;
      return elapsedMins > 0 && elapsedMins <= limitMins;
    }

    case 'HasCompletedQuestOR': {
      const completed = new Set(ctx?.profile?.completedQuests ?? []);
      return params
        .filter((q) => q.startsWith('QUEST_'))
        .some((q) => completed.has(q.replace(/^QUEST_(?:ID_)?/, '').toLowerCase()));
    }

    case 'HasBuiltAllAreas': {
      const p = ctx?.profile;
      if (!p) return false;
      return TOWN_DISTRICTS_CATALOG.every((d) =>
        isTownDistrictUnlocked(p.townDistricts, p.hubUpgrades, d.id)
      );
    }

    case 'RandomanWasUsed':
    case 'RandomanWasActive':
    case 'LastRandomanWasFullParty':
      return (run.randomanUsedNodes?.length ?? 0) > 0;

    case 'PartyContainsOnlyStarters':
      return run.party.length > 0 && run.party.every((m) => STARTER_FAMILIES.has(m.speciesId));

    case 'SpeciesMasteryComplete': {
      const targets = params
        .filter((p) => p.startsWith('SPECIES_'))
        .map((p) => p.replace(/^SPECIES_/, '').toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (targets.length === 0) return false;
      const mastered = new Set(ctx?.profile?.masteredSpeciesIds ?? []);
      for (const m of run.party) mastered.add(m.speciesId);
      return targets.every((t) => mastered.has(t));
    }

    case 'CanUnlockFinalQuest':
    case 'IsFinalQuestConditionMet': {
      const p = ctx?.profile;
      if (!p) return false;
      return (p.hallOfFameCount ?? 0) >= 1 && (p.completedQuests?.length ?? 0) >= 10;
    }

    case 'BagContainsItemsOR':
    case 'BagContainsItemsAND': {
      const hasFrontierItem = (token: string): boolean => {
        if (token === 'ITEM_MEGA_RING') return Boolean(run.enabledGimmicks?.includes('mega'));
        if (token === 'ITEM_Z_POWER_RING') return Boolean(run.enabledGimmicks?.includes('zmove'));
        if (token === 'ITEM_DYNAMAX_BAND') return Boolean(run.enabledGimmicks?.includes('dynamax'));
        if (token === 'ITEM_TERA_ORB') return Boolean(run.enabledGimmicks?.includes('tera'));
        if (token === 'ITEM_HEALING_FLASK') return Boolean(run.healingFlaskEnabled);
        return false;
      };
      const items = params.filter((p) => p.startsWith('ITEM_'));
      if (items.length === 0) return false;
      return condition === 'BagContainsItemsAND'
        ? items.every(hasFrontierItem)
        : items.some(hasFrontierItem);
    }

    default: {
      // Backwards-compatible Mon Mastery species match on Hall of Fame
      if (event === 'ENTER_HALL_OF_FAME') {
        const speciesParam = params.find((p) => p.startsWith('SPECIES_'));
        if (speciesParam) {
          const targetId = speciesParam.replace(/^SPECIES_/, '').toLowerCase().replace(/[^a-z0-9]/g, '');
          return run.party.some((m) => m.speciesId.includes(targetId));
        }
      }
      return false;
    }
  }
}

const MONOTYPE_MASTER_MAP: Record<string, string> = {
  normal_master: 'Normal',
  fire_master: 'Fire',
  water_master: 'Water',
  grass_master: 'Grass',
  electric_master: 'Electric',
  ice_master: 'Ice',
  fighting_master: 'Fighting',
  poison_master: 'Poison',
  ground_master: 'Ground',
  flying_master: 'Flying',
  psychic_master: 'Psychic',
  bug_master: 'Bug',
  rock_master: 'Rock',
  ghost_master: 'Ghost',
  dragon_master: 'Dragon',
  dark_master: 'Dark',
  steel_master: 'Steel',
  fairy_master: 'Fairy',
};

const REGION_STYLE_PREFIX_MAP: Record<string, string> = {
  kanto_style: 'KANTO',
  johto_style: 'JOHTO',
  hoenn_style: 'HOENN',
  sinnoh_style: 'SINNOH',
  unova_style: 'UNOVA',
  kalos_style: 'KALOS',
  alola_style: 'ALOLA',
  galar_style: 'GALAR',
  paldea_style: 'PALDEA',
};

function matchesEmptyTriggerTemplateQuest(
  quest: QuestDefinition,
  event: QuestEventType,
  run: RunState
): boolean {
  if (event !== 'ENTER_HALL_OF_FAME') return false;
  if (run.party.length === 0) return false;

  const targetType = MONOTYPE_MASTER_MAP[quest.id];
  if (targetType) {
    return run.party.every((m) => m.types.includes(targetType));
  }

  const regionKey = REGION_STYLE_PREFIX_MAP[quest.id];
  if (regionKey && run.pokedexVariant) {
    return run.pokedexVariant.toUpperCase().includes(regionKey);
  }
  return false;
}

function markQuestFailedInRun(run: RunState, questId: string): void {
  const list = run.failedQuestIds ?? [];
  if (!list.includes(questId)) {
    run.failedQuestIds = [...list, questId];
  }
}

function hasViolatedChallengeGuards(
  quest: QuestDefinition,
  run: RunState,
  ctx?: QuestEvalContext
): boolean {
  for (const trig of quest.triggers) {
    const triggersOn = trig.on ?? [];
    // If quest forbids fainting (MON_FAINTED -> FAIL) and any mon fainted this run
    if (triggersOn.includes('MON_FAINTED') && trig.pass === 'FAIL' && (run.stats.faintedCount ?? 0) > 0) {
      return true;
    }
    // Re-check RUN_START / party-level FAIL conditions at Hall of Fame
    if (
      (trig.pass === 'FAIL' || trig.fail === 'FAIL') &&
      (triggersOn.includes('RUN_START') ||
        triggersOn.includes('ANY_BATTLE_END') ||
        triggersOn.includes('TRAINER_BATTLE_START'))
    ) {
      const condResult = evaluateCondition(trig.condition, trig.params ?? [], 'RUN_START', run, ctx);
      if (trig.pass === 'FAIL' && condResult) return true;
      if (trig.fail === 'FAIL' && !condResult) return true;
    }
  }
  return false;
}

function matchesQuestTrigger(
  quest: QuestDefinition,
  event: QuestEventType,
  run: RunState,
  ctx?: QuestEvalContext
): boolean {
  if (run.failedQuestIds?.includes(quest.id)) return false;
  // P0 guard: double_trouble strictly requires DOUBLES format (missing from extracted JSON trigger)
  if (quest.id === 'double_trouble' && run.battleFormat !== 'DOUBLES') return false;

  if (!quest.triggers || quest.triggers.length === 0) {
    return matchesEmptyTriggerTemplateQuest(quest, event, run);
  }

  const relevant = quest.triggers.filter((t) => eventMatchesTriggerList(event, t.on ?? []));
  if (relevant.length === 0) return false;

  // Ordered pipeline evaluation: honors fail: "BREAK" / "FAIL" and pass: "FAIL" / "SUCCESS"
  for (let i = 0; i < relevant.length; i++) {
    const trig = relevant[i];
    const passed = evaluateCondition(trig.condition, trig.params ?? [], event, run, ctx);
    if (!passed) {
      if (trig.fail === 'FAIL') {
        markQuestFailedInRun(run, quest.id);
        return false;
      }
      if (trig.fail === 'BREAK') {
        return false;
      }
      continue;
    }

    if (trig.pass === 'FAIL') {
      markQuestFailedInRun(run, quest.id);
      return false;
    }

    if (trig.pass === 'SUCCESS') {
      // Guard against free Hall of Fame unlock when challenge FAIL rules were violated
      if (event === 'ENTER_HALL_OF_FAME' && hasViolatedChallengeGuards(quest, run, ctx)) {
        markQuestFailedInRun(run, quest.id);
        return false;
      }
      return true;
    }

    if (!trig.pass) {
      const hasFurtherGuards = relevant.slice(i + 1).some((r) => r.fail === 'BREAK' || r.fail === 'FAIL');
      if (!hasFurtherGuards) {
        if (event === 'ENTER_HALL_OF_FAME' && hasViolatedChallengeGuards(quest, run, ctx)) {
          markQuestFailedInRun(run, quest.id);
          return false;
        }
        return true;
      }
    }
  }

  return false;
}

/**
 * Evaluates all quests against a triggered adventure event and returns newly unlocked achievements.
 */
export function evaluateQuestUnlocks(
  allQuests: QuestDefinition[],
  alreadyCompleted: Set<string>,
  event: QuestEventType,
  run: RunState,
  ctx?: QuestEvalContext
): AchievementUnlockNotice[] {
  const newlyUnlocked: AchievementUnlockNotice[] = [];

  for (const quest of allQuests) {
    if (alreadyCompleted.has(quest.id)) continue;
    if (matchesQuestTrigger(quest, event, run, ctx)) {
      const { money, supplies } = computeQuestRewards(quest);
      newlyUnlocked.push({
        questId: quest.id,
        nameZh: quest.nameZh,
        descriptionZh: quest.descriptionZh,
        rewardMoney: money,
        rewardSupplies: supplies,
      });
    }
  }

  return newlyUnlocked;
}
