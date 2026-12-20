import { getSelectableNodeIds } from '@rogue/core';
import {
  count, ids, record, textId, validContest, validMon, validParty,
  type EnterNodeResponse, type GameshowRoundData, type GameshowSessionView, type HoneyTreeData, type NodeEventOption,
  type RogueMonInstance, type RouteRandomanOffer, type RouteTrainerSpot, type RunState,
  type ShopItemDefinition, type SignScoutReport,
} from '@rogue/shared';

const optionalText = (...values: unknown[]) => values.every(v => v == null || typeof v === 'string');
const optionalNumber = (...values: unknown[]) => values.every(v => v == null || Number.isFinite(v));
const optionalBool = (...values: unknown[]) => values.every(v => v == null || typeof v === 'boolean');
const amount = (v?: { id: string; count: number }) => !!v && textId(v.id) && count(v.count);
const exchange = (v?: RouteRandomanOffer) => !v || (textId(v.id) && typeof v.greetingZh === 'string' && (v.offerMon == null || validMon(v.offerMon)));
const trainer = (v: Pick<RouteTrainerSpot, 'enemyTeam' | 'enemyName' | 'doubles' | 'trainerSprite'>) =>
  !!v && validParty(v.enemyTeam) && textId(v.enemyName) && typeof v.doubles === 'boolean' && optionalText(v.trainerSprite);
const routeTrainer = (v: RouteTrainerSpot) => trainer(v) && textId(v.id) && count(v.rewardMoney) &&
  optionalText(v.specialtyType, v.trainerPokeballSlug, v.rivalDialogueZh) && optionalNumber(v.evadeChance, v.rivalEncounterIndex);

export function validRentalOrder(selected: RogueMonInstance[], locked: RogueMonInstance[]) {
  return validParty(selected) && validParty(locked) && selected.length === 3 && locked.length === 3 &&
    selected.every(mon => locked.some(saved => saved.uid === mon.uid && saved.speciesId === mon.speciesId));
}

export function validScout(s: Partial<SignScoutReport>) {
  return !!s && optionalText(s.bossName, s.stageLabel, s.specialtyType, s.weatherLabelZh, s.trainerSprite) &&
    optionalNumber(s.teamSize, s.leadCost, s.aceCost) && optionalBool(s.revealedLead, s.revealedAce) &&
    [s.leadMon, s.aceMon].every(m => m == null || (textId(m.speciesId) && Number.isFinite(m.dexNum) &&
      textId(m.name) && count(m.level) && ids(m.types)));
}

export function validHoneyTree(t: HoneyTreeData) {
  const match = t?.matchingInfo;
  return !!t && validMon(t.attractedMon) && optionalText(t.activeBaitType) &&
    (t.activeBaitTypes == null || ids(t.activeBaitTypes)) && optionalBool(t.usedPaidBait) &&
    optionalNumber(t.singleCost, t.dualCost) &&
    (match == null || (count(match.exactDualCount) && count(match.unionCount)));
}

const QUIZ_MODES = ['bst', 'spe', 'atk', 'spa', 'def', 'hp', 'silhouette', 'cry', 'ability'];
const QUIZ_THEMES = ['silhouette', 'cry', 'stat', 'ability'];

function validQuizRound(r: GameshowRoundData, maxRounds = 3) {
  return !!r && count(r.roundIndex) && r.roundIndex < maxRounds && textId(r.title) && typeof r.desc === 'string' &&
    QUIZ_MODES.includes(r.mode) && count(r.rewardMoney) && typeof r.prizeSummaryZh === 'string' &&
    optionalText(r.promptSpeciesId, r.promptAbilityNameZh, r.nextPrizeSummaryZh) && optionalNumber(r.promptDexNum) &&
    Array.isArray(r.options) && r.options.length > 0 && r.options.every(o => o &&
      [o.id, o.label].every(textId) && optionalText(o.speciesId) && optionalNumber(o.dexNum) &&
      (o.types == null || ids(o.types)));
}

export function validQuizSession(s: GameshowSessionView, length: number) {
  if (!s || !count(s.currentRound) || s.currentRound >= length || !count(s.wins) || s.wins > length ||
      !['choosing_mode', 'playing', 'won_round', 'won_all', 'lost', 'claimed'].includes(s.status) ||
      (s.selectedTheme != null && !QUIZ_THEMES.includes(s.selectedTheme)) ||
      !optionalBool(s.swappedAudioOnce) ||
      (s.tierPrizes != null && (!Array.isArray(s.tierPrizes) || !s.tierPrizes.every(textId))) ||
      (s.currentRoundData != null && !validQuizRound(s.currentRoundData, length)) ||
      typeof s.currentPrizeZh !== 'string' || !optionalText(s.nextPrizeZh)) return false;
  const feedback = s.lastResult;
  if (feedback == null) return s.status === 'choosing_mode' || s.status === 'playing' || s.status === 'claimed';
  return count(feedback.roundIndex) && feedback.roundIndex < length && typeof feedback.correct === 'boolean' &&
    [feedback.pickedId, feedback.correctId, feedback.correctLabel, feedback.correctSpeciesId].every(textId) &&
    Number.isFinite(feedback.correctDexNum) && Array.isArray(feedback.details) &&
    feedback.details.every(d => d && [d.id, d.label, d.speciesId].every(textId) && Number.isFinite(d.dexNum) &&
      typeof d.statText === 'string' && typeof d.isCorrect === 'boolean');
}

// Keep the server's order, but never use its response to unlock or hide a branch.
export function validChoices(run: RunState, choices: unknown): choices is string[] {
  if (!ids(choices) || !choices.length) return false;
  const expected = new Set(getSelectableNodeIds(run));
  return choices.length === expected.size && new Set(choices).size === choices.length &&
    choices.every(id => expected.has(id) && !run.completedNodeIds.includes(id));
}

export function validShopHistory(run: RunState, nodeId: string) {
  const history = run.shopBoughtRareByNode;
  return history == null || (record(history) && (history[nodeId] == null || ids(history[nodeId])));
}

export function validShop(item: ShopItemDefinition) {
  if (!item || !textId(item.id) || typeof item.itemKey !== 'string' || !textId(item.nameZh) ||
      typeof item.descZh !== 'string' || !count(item.price) ||
      !['ball', 'heal', 'service', 'held_item', 'tm', 'tr', 'daycare', 'evo_item', 'gimmick_item', 'form_item']
        .includes(item.category) || !optionalText(item.discountBadgeZh) || !optionalNumber(item.basePrice) ||
      !optionalBool(item.soldOut, item.isRare)) return false;
  const meta = item.meta;
  return meta == null || (record(meta) && optionalText(meta.moveType, meta.natureName, meta.daycareAction,
    meta.gimmickKind, meta.teraType, meta.usageMode, meta.targetSpeciesId) && optionalNumber(meta.movePower) &&
    optionalBool(meta.reusable));
}

function validOption(option: NodeEventOption) {
  return !!option && textId(option.id) && textId(option.label) && typeof option.desc === 'string' &&
    optionalNumber(option.moneyDelta, option.hpPercentDelta) &&
    optionalText(option.grantHeldItem, option.grantSpeciesId, option.grantCharmId, option.grantCurseId) &&
    [option.grantBall, option.grantHeal].every(v => v == null || amount(v));
}

// These fields choose different renderers in AdventureMapPage. A response may
// contain extra metadata but must never select a second, unvalidated renderer.
const roomFields = [
  'routeExplore', 'hideoutRaid', 'catchingContest', 'catchingContestSettled', 'honeyTree', 'encounter',
  'shopItems', 'gameshowRounds', 'gameshowSession', 'eventOptions', 'darkDealOffers', 'signScout',
  'labOffers', 'shrineContract', 'reststopRandoman', 'reststopRival',
] as const;

export function validRoom(data: EnterNodeResponse, run: RunState) {
  const fields = (...allowed: (typeof roomFields)[number][]) =>
    roomFields.every(key => data[key] === undefined || allowed.includes(key));
  const event = (key: 'labOffers' | 'signScout' | 'darkDealOffers' | 'shrineContract') =>
    fields('eventOptions', key) && Array.isArray(data.eventOptions) && data.eventOptions.length > 0 &&
    data.eventOptions.every(validOption);
  const key = data.node.id;
  if (!optionalText(data.eventTitle, data.eventDesc)) return false;
  switch (data.roomType) {
    case 'PASS':
      return fields() && data.passCompleted === true && !!data.updatedRun?.completedNodeIds.includes(key) &&
        validChoices(run, data.selectableNodeIds);
    case 'ROUTE': {
      const r = data.routeExplore;
      const berry = r?.berryTree;
      return fields('routeExplore') && !!r && textId(r.routeTitle) && textId(r.difficultyLabel) &&
        optionalText(r.weatherHint) && optionalNumber(r.nodeDepth) && (r.ecologyTypes == null || ids(r.ecologyTypes)) &&
        Array.isArray(r.wildSpots) && r.wildSpots.every(w => w && textId(w.id) && validMon(w.mon) && optionalBool(w.isRare, w.isRoamer)) &&
        Array.isArray(r.trainerSpots) && r.trainerSpots.every(routeTrainer) &&
        (r.gatekeeperRival == null || routeTrainer(r.gatekeeperRival)) &&
        Array.isArray(r.groundItems) && r.groundItems.every(item => item && textId(item.id) && count(item.count) &&
          ['ball', 'heal', 'held_item', 'tm', 'tr', 'evo_item', 'money'].includes(item.kind) &&
          typeof item.itemKey === 'string' && textId(item.nameZh) && typeof item.descZh === 'string') &&
        (berry == null || ([berry.id, berry.berryKey, berry.nameZh].every(textId) && typeof berry.descZh === 'string' &&
          (berry.count == null || count(berry.count)))) && exchange(r.randoman);
    }
    case 'TEAM_HIDEOUT': {
      const raid = data.hideoutRaid;
      const box = raid?.supplyBox;
      return fields('hideoutRaid') && !!raid && textId(raid.teamNameZh) &&
        [raid.grunt, raid.boss].every(v => trainer(v) && count(v.rewardMoney) && optionalText(v.introZh)) &&
        optionalText(raid.clearRewardZh, raid.healNoteZh, raid.boss.specialtyType, raid.boss.initialWeather,
          raid.boss.initialTerrain, raid.boss.weatherLabelZh) &&
        !!box && textId(box.nameZh) && typeof box.descZh === 'string' && amount(box.grantBall) && amount(box.grantHeal);
    }
    case 'HONEY_TREE':
      return fields('honeyTree') && !!data.honeyTree && validHoneyTree(data.honeyTree);
    case 'CATCHING_CONTEST': {
      const locked = run.catchingContestByNode?.[key];
      const result = data.catchingContestSettled;
      return fields('catchingContest', 'catchingContestSettled') && !!data.catchingContest &&
        (data.contestCheckpointVersion === undefined || (data.contestCheckpointVersion === 1 && !!data.updatedRun && !!locked)) &&
        validContest(data.catchingContest, result, run, key) &&
        (!locked || (JSON.stringify(locked.data) === JSON.stringify(data.catchingContest) &&
          JSON.stringify(locked.settledResult) === JSON.stringify(result)));
    }
    case 'RESTSTOP':
      return fields('shopItems', 'reststopRandoman', 'reststopRival') && validShopHistory(run, key) &&
        optionalText(data.reststopSubType) &&
        optionalBool(data.reststopAutoHealed, data.reststopFlaskRefilled) &&
        exchange(data.reststopRandoman) &&
        (data.reststopRival == null || routeTrainer(data.reststopRival)) &&
        (data.reststopCourierDelivered == null || (record(data.reststopCourierDelivered) &&
          textId(data.reststopCourierDelivered.itemKey) && textId(data.reststopCourierDelivered.nameZh) &&
          count(data.reststopCourierDelivered.quantity) && data.reststopCourierDelivered.quantity > 0)) &&
        Array.isArray(data.shopItems) && data.shopItems.every(validShop);
    case 'GAMESHOW': {
      const rounds = data.gameshowRounds;
      return fields('gameshowRounds', 'gameshowSession') && Array.isArray(rounds) &&
        rounds.every(r => validQuizRound(r, 3)) &&
        (data.gameshowSession != null ? validQuizSession(data.gameshowSession, 3) : rounds.length > 0);
    }
    case 'LAB':
      return event('labOffers') && optionalBool(data.labHasFallen) && Array.isArray(data.labOffers) && data.labOffers.every(validMon);
    case 'SIGN':
      return event('signScout') && !!data.signScout && validScout(data.signScout) && count(data.signScout.teamSize) &&
        textId(data.signScout.stageLabel) && textId(data.signScout.bossName);
    case 'DARK_DEAL':
      return event('darkDealOffers') && Array.isArray(data.darkDealOffers) && data.darkDealOffers.every(o =>
        o && [o.id, o.charmId, o.charmNameZh, o.curseId, o.curseNameZh].every(textId) &&
        typeof o.charmDescZh === 'string' && typeof o.curseDescZh === 'string' && optionalNumber(o.curseBonusPct));
    case 'SHRINE': {
      const s = data.shrineContract;
      return event('shrineContract') && !!s && textId(s.grantCharmId) && textId(s.grantCharmNameZh) &&
        [s.grantCharmDescZh, s.costCurseId, s.costCurseNameZh, s.costCurseDescZh].every(t => typeof t === 'string') &&
        optionalNumber(s.ivBonusAll) && optionalText(s.variantId, s.titleZh, s.bonusSummaryZh, s.bonusItemsZh) &&
        optionalBool(s.alreadyOwned, s.healsParty);
    }
    case 'BATTLE_SIM':
    case 'WILD_DEN':
    case 'LEGENDARY':
    case 'BOSS':
    case 'MINIBOSS': {
      const enc = data.encounter;
      if (!fields('encounter') || !enc || !trainer(enc) || !optionalText(enc.specialtyType, enc.trainerPokeballSlug,
        enc.initialWeather, enc.initialTerrain, enc.weatherLabelZh)) return false;
      if (data.roomType !== 'BATTLE_SIM') {
        const wild = data.roomType === 'WILD_DEN' || data.roomType === 'LEGENDARY';
        return enc.kind === (wild ? 'WILD' : 'BOSS') && enc.rentalParty == null;
      }
      const saved = run.battleSimStateByNode?.[key];
      const wager = enc.battleSimWagerPreview;
      return enc.kind === 'TRAINER' && !!enc.rentalParty && validRentalOrder(enc.rentalParty, saved?.rentalParty ?? enc.rentalParty) &&
        (!saved || (enc.enemyTeam.length === saved.enemyTeam.length && enc.enemyTeam.every((m, i) =>
          saved.enemyTeam[i]?.uid === m.uid && saved.enemyTeam[i].speciesId === m.speciesId))) &&
        (wager == null || ([wager.moneyWin, wager.moneyLosePct, wager.ivWinDelta, wager.ivLoseDelta,
          wager.itemWinBonusMoney, wager.itemLoseCount].every(Number.isFinite) && textId(wager.itemPrizeId) &&
          textId(wager.itemPrizeNameZh) && (!saved || saved.itemPrizeId === wager.itemPrizeId)));
    }
  }
}
