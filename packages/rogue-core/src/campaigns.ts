import type {
  CampaignDefinition,
  CampaignId,
  CardContractStatus,
  RogueMonInstance,
  RunScoreBaseItem,
  RunScoreBreakdown,
  RunScoreModifierItem,
  RunState,
} from '@rogue/shared';
import { getCharacterCardById } from './characterCards.js';
import { resolveGenerationByVariantKey } from './generations.js';

export const CAMPAIGNS_CATALOG: CampaignDefinition[] = [
  {
    id: 'standard',
    nameZh: '自由肉鸽冒险',
    badgeZh: '标准',
    descZh: '无强制限制，自由搭配机制、赛制与冲榜流派。',
    scoreBonusPct: 0,
    scoreMultiplier: 1.0,
    forcedCurses: [],
  },
  {
    id: 'classic',
    nameZh: '大赛规则',
    badgeZh: '+25% 积分',
    descZh: '遵循官方对战大赛规则，战斗中禁用背包恢复道具。',
    scoreBonusPct: 0.25,
    scoreMultiplier: 1.25,
    forcedCurses: ['curse_no_battle_heal'],
  },
  {
    id: 'gauntlet',
    nameZh: '神仙打架',
    badgeZh: '+35% 积分',
    descZh: '搭档 Lv.50 起步，跳过发育直接高强连战！',
    scoreBonusPct: 0.35,
    scoreMultiplier: 1.35,
    forcedCurses: ['curse_wild_tough'],
    starterLevelOverride: 50,
  },
  {
    id: 'pokeball_limit',
    nameZh: '三球入魂',
    badgeZh: '+45% 积分',
    descZh: '开局仅 3 颗精灵球且物价上涨，每球必争。',
    scoreBonusPct: 0.45,
    scoreMultiplier: 1.45,
    forcedCurses: ['curse_shop_tax'],
    maxPokeballsOverride: 3,
  },
  {
    id: 'low_bst',
    nameZh: '怪物猎人',
    badgeZh: '+60% 积分',
    descZh: '狩猎小队上限 4 只，全图敌人强化！',
    scoreBonusPct: 0.6,
    scoreMultiplier: 1.6,
    forcedCurses: ['curse_party_limit', 'curse_party_limit', 'curse_wild_tough'],
  },
  {
    id: 'nuzlocke_iron',
    nameZh: '一命铁人',
    badgeZh: '+85% 积分',
    descZh: '濒死永久放生 + 战斗禁药 + 强敌压阵。',
    scoreBonusPct: 0.85,
    scoreMultiplier: 1.85,
    forcedCurses: ['curse_release_fainted', 'curse_no_battle_heal', 'curse_wild_tough'],
  },
  {
    id: 'one_hp',
    nameZh: '地狱全开',
    badgeZh: '+115% 积分',
    descZh: '减员、禁药、通胀、放生、强敌全开！',
    scoreBonusPct: 1.15,
    scoreMultiplier: 2.15,
    forcedCurses: [
      'curse_party_limit',
      'curse_no_battle_heal',
      'curse_shop_tax',
      'curse_release_fainted',
      'curse_wild_tough',
    ],
  },
];

export function getCampaignById(id?: string): CampaignDefinition {
  return CAMPAIGNS_CATALOG.find((c) => c.id === id) ?? CAMPAIGNS_CATALOG[0];
}

/**
 * Evaluates live & end-of-run status for the 6 single-rule Prestige Contracts (distinct scaling & rewards):
 * - Cynthia (rainbow_pure): Zero type overlap all run -> +3% per distinct type (up to +36%)
 * - Lance (dragon_flight): Dragon/Flying lineage all run -> +5% per living mon (up to +30%)
 * - Steven (mineral_guard): Steel/Rock lineage all run -> +5% per item-holding living mon (up to +30%)
 * - Red (kanto_origin): Gen 1 Kanto non-legendary (#001-#151, incl. baby pre-evos) all run -> +35%
 * - Leon (small_squad): maxPartySizeReached <= 3 all run -> +40%
 * - Wally (low_bst): maxMonBstUsed <= 450 all run -> +45%
 */
const TYPE_ZH_LOCAL: Record<string, string> = {
  Normal: '一般',
  Fire: '火',
  Water: '水',
  Electric: '电',
  Grass: '草',
  Ice: '冰',
  Fighting: '格斗',
  Poison: '毒',
  Ground: '地面',
  Flying: '飞行',
  Psychic: '超能',
  Bug: '虫',
  Rock: '岩石',
  Ghost: '幽灵',
  Dragon: '龙',
  Dark: '恶',
  Steel: '钢',
  Fairy: '妖精',
};

function typeNameZh(t: string): string {
  return TYPE_ZH_LOCAL[t] ?? t;
}

export interface EvaluateCardContractOptions {
  /** Optional resolver returning effective combat BST (including held Mega Stone / battle forms). */
  getEffectiveBst?: (mon: RogueMonInstance) => number;
}

export function evaluateCardLeaderboardContract(
  run: RunState,
  opts?: EvaluateCardContractOptions
): CardContractStatus {
  const card = run.equippedCardId ? getCharacterCardById(run.equippedCardId) : null;
  if (!card?.leaderboardContract) {
    return { hasContract: false, labelZh: '', intact: false, bonusPct: 0, statusZh: '' };
  }

  const contractId = card.leaderboardContract;
  const labelZh = `${card.nameZh}·${card.leaderboardContractLabelZh ?? card.passiveTagZh}`;
  const party = run.party ?? [];
  const living = party.filter((m) => m.currentHp > 0);

  if (contractId === 'rainbow_pure') {
    if (run.stats?.rainbowContractBroken) {
      const brokenTypes = (run.stats.rainbowBrokenTypes ?? []).map(typeNameZh);
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh:
          brokenTypes.length > 0
            ? `已失效 · 撞上${brokenTypes.join('/')}系`
            : '已失效 · 属性重样',
      };
    }
    const seenAll = new Set<string>();
    const dupTypes = new Set<string>();
    for (const m of party) {
      for (const t of m.types ?? []) {
        if (!t) continue;
        if (seenAll.has(t)) dupTypes.add(t);
        else seenAll.add(t);
      }
    }
    if (dupTypes.size > 0) {
      const dupText = Array.from(dupTypes).map(typeNameZh).join('/');
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh:
          run.status === 'ACTIVE'
            ? `重样${dupText}系 · 战前放生可保留`
            : `已失效 · 撞上${dupText}系`,
      };
    }
    const livingTypes = new Set<string>();
    for (const m of living) {
      for (const t of m.types ?? []) {
        if (t) livingTypes.add(t);
      }
    }
    const typeCount = livingTypes.size;
    const bonusPct = Number(Math.min(0.36, typeCount * 0.03).toFixed(4));
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct,
      statusZh: `${typeCount} 属性零重样 +${Math.round(bonusPct * 100)}%`,
    };
  }

  if (contractId === 'dragon_flight') {
    if (run.stats?.dragonFlightContractBroken) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh: '已失效 · 混入非龙/飞同伴',
      };
    }
    if (living.length === 0) {
      return { hasContract: true, contractId, labelZh, intact: false, bonusPct: 0, statusZh: '暂无存活同伴' };
    }
    const allLivingDragonOrFly = living.every((m) =>
      (m.types ?? []).some((t) => t === 'Dragon' || t === 'Flying')
    );
    const hasLatchedServerTracking = run.stats?.dragonFlightContractBroken !== undefined;
    if (!allLivingDragonOrFly) {
      if (!hasLatchedServerTracking || run.status !== 'ACTIVE') {
        return {
          hasContract: true,
          contractId,
          labelZh,
          intact: false,
          bonusPct: 0,
          statusZh: '已失效 · 含非龙/飞同伴',
        };
      }
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0,
        statusZh: '含非龙/飞同伴 · 战前进化或放生可保留',
      };
    }
    const bonusPct = Number(Math.min(0.3, living.length * 0.05).toFixed(4));
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct,
      statusZh: `${living.length} 只龙翼成阵 +${Math.round(bonusPct * 100)}%`,
    };
  }

  if (contractId === 'mineral_guard') {
    if (run.stats?.mineralContractBroken) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh: '已失效 · 混入非钢/岩同伴',
      };
    }
    if (living.length === 0) {
      return { hasContract: true, contractId, labelZh, intact: false, bonusPct: 0, statusZh: '暂无存活同伴' };
    }
    const allLivingMineral = living.every((m) =>
      (m.types ?? []).some((t) => t === 'Steel' || t === 'Rock')
    );
    const hasLatchedServerTracking = run.stats?.mineralContractBroken !== undefined;
    if (!allLivingMineral) {
      if (!hasLatchedServerTracking || run.status !== 'ACTIVE') {
        return {
          hasContract: true,
          contractId,
          labelZh,
          intact: false,
          bonusPct: 0,
          statusZh: '已失效 · 含非钢/岩同伴',
        };
      }
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0,
        statusZh: '含非钢/岩同伴 · 战前进化或放生可保留',
      };
    }
    const equippedCount = living.filter((m) => Boolean(m.item)).length;
    const bonusPct = Number(Math.min(0.3, equippedCount * 0.05).toFixed(4));
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct,
      statusZh:
        equippedCount > 0
          ? `${equippedCount}/${living.length} 只携宝 +${Math.round(bonusPct * 100)}%`
          : '佩戴携带物叠分 · 每只 +5%',
    };
  }

  if (contractId === 'kanto_origin') {
    if (resolveGenerationByVariantKey(run.pokedexVariant).id === 'gen1') {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh: '未激活 · 需非 Gen 1 世代',
      };
    }
    const usedLegend = Boolean(run.stats?.usedLegendInRun);
    if (usedLegend) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh: '已失效 · 借用了传说',
      };
    }
    if (run.stats?.kantoOriginContractBroken) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh: '已失效 · 混入非关都同伴',
      };
    }
    if (living.length === 0) {
      return { hasContract: true, contractId, labelZh, intact: false, bonusPct: 0, statusZh: '暂无存活同伴' };
    }
    const regionalRe = /(alola|galar|hisui|paldea)$/i;
    const allLivingKanto = living.every(
      (m) => m.dexNum >= 1 && m.dexNum <= 151 && !regionalRe.test(m.speciesId)
    );
    const hasLatchedServerTracking = run.stats?.kantoOriginContractBroken !== undefined;
    if (!allLivingKanto) {
      if (!hasLatchedServerTracking || run.status !== 'ACTIVE') {
        return {
          hasContract: true,
          contractId,
          labelZh,
          intact: false,
          bonusPct: 0,
          statusZh: '已失效 · 含非关都同伴',
        };
      }
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0,
        statusZh: '含非关都同伴 · 战前调整可保留',
      };
    }
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct: 0.35,
      statusZh: '关都初代出征中 +35%',
    };
  }

  if (contractId === 'small_squad') {
    const npcMaxReached = run.stats?.maxPartySizeReached ?? 0;
    if (npcMaxReached > 3) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh: `已失效 · 队伍曾达 ${npcMaxReached} 只`,
      };
    }
    if (party.length > 3) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh:
          run.status === 'ACTIVE'
            ? `队内 ${party.length} 只 · 战前放生至 ≤3 只可保留`
            : `已失效 · 队伍达 ${party.length} 只`,
      };
    }
    const displayCount = Math.max(npcMaxReached, party.length);
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct: 0.4,
      statusZh: `${displayCount} 人精兵出征 +40%`,
    };
  }

  // low_bst (Wally)
  const npcMaxBst = run.stats?.maxMonBstUsed ?? 0;
  if (npcMaxBst > 450) {
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: false,
      bonusPct: 0,
      statusZh: `已失效 · 曾携种族 ${npcMaxBst}`,
    };
  }
  let curPartyMaxBst = 0;
  for (const m of party) {
    const monBst = opts?.getEffectiveBst ? opts.getEffectiveBst(m) : (m.bst ?? 0);
    if (monBst > curPartyMaxBst) curPartyMaxBst = monBst;
  }
  if (curPartyMaxBst > 450) {
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: false,
      bonusPct: 0,
      statusZh:
        run.status === 'ACTIVE'
          ? `含种族 ${curPartyMaxBst} · 战前放生或卸 Mega 石可保留`
          : `已失效 · 含种族 ${curPartyMaxBst}`,
    };
  }
  const displayMaxBst = Math.max(npcMaxBst, curPartyMaxBst);
  return {
    hasContract: true,
    contractId,
    labelZh,
    intact: true,
    bonusPct: 0.45,
    statusZh: `全员 ≤450 · 最高 ${displayMaxBst || '—'} +45%`,
  };
}

/**
 * Fair, anti-farming, additive-pool adventure score calculator with explicit death penalty
 * and 5 Champion Prestige Leaderboard Contracts.
 */
export function calculateRunScoreBreakdown(run: RunState): RunScoreBreakdown {
  const campaign = getCampaignById(run.campaignId);
  const isVictory = run.status === 'VICTORY';
  const badges = Math.max(0, run.badges ?? 0);
  const battlesWon = Math.max(0, run.stats?.battlesWon ?? 0);
  const monsCaught = Math.max(0, run.stats?.monsCaught ?? 0);
  const shinyCaught = Math.max(0, run.stats?.shinyCaught ?? 0);
  const legendsCaught = Math.max(0, run.stats?.legendsCaught ?? 0);
  const faintedCount = Math.max(0, run.stats?.faintedCount ?? 0);

  // 1. Base Score Components (strictly capped to prevent wild grass farming)
  const baseItems: RunScoreBaseItem[] = [];

  const badgePts = badges * 1000;
  if (badgePts > 0) {
    baseItems.push({ labelZh: '推进关卡', points: badgePts, detailZh: `${badges} 关 × 1,000` });
  }
  if (isVictory) {
    baseItems.push({ labelZh: '名人堂通关', points: 6000 });
  }

  const maxCountedBattles = Math.max(6, (badges + 1) * 3);
  const countedBattles = Math.min(battlesWon, maxCountedBattles);
  const battlePts = countedBattles * 120;
  if (battlePts > 0) {
    baseItems.push({
      labelZh: '实战胜场',
      points: battlePts,
      detailZh:
        battlesWon > maxCountedBattles
          ? `${countedBattles}/${maxCountedBattles} 场封顶`
          : `${countedBattles} 场 × 120`,
    });
  }

  const countedCatch = Math.min(monsCaught, 12);
  const countedShiny = Math.min(shinyCaught, 3);
  const countedLegend = Math.min(legendsCaught, 3);
  const catchPts = countedCatch * 100 + countedShiny * 300 + countedLegend * 300;
  if (catchPts > 0) {
    const parts = [`捕获 ${countedCatch}`];
    if (countedShiny > 0) parts.push(`闪光 ${countedShiny}`);
    if (countedLegend > 0) parts.push(`传说 ${countedLegend}`);
    baseItems.push({ labelZh: '捕获与稀有', points: catchPts, detailZh: parts.join(' · ') });
  }

  if (isVictory) {
    if (faintedCount === 0) {
      baseItems.push({ labelZh: '完美无损通关', points: 3000 });
    }
    const party = run.party ?? [];
    const living = party.filter((m) => m.currentHp > 0);
    if (party.length >= 4 && living.length === party.length) {
      baseItems.push({ labelZh: '终局全员存活', points: 800, detailZh: `${living.length} 只健在` });
    }
    const uniquePrimary = Math.min(
      6,
      new Set(living.map((m) => m.types?.[0]).filter(Boolean)).size
    );
    if (uniquePrimary > 0) {
      baseItems.push({
        labelZh: '多属性构筑',
        points: uniquePrimary * 200,
        detailZh: `${uniquePrimary} 种主属性`,
      });
    }
  }

  // Explicit Pokémon Death Penalty (-800 per faint, capped at -8,000)
  if (faintedCount > 0) {
    const deathPenalty = -Math.min(8000, faintedCount * 800);
    baseItems.push({
      labelZh: '宝可梦阵亡扣分',
      points: deathPenalty,
      detailZh: `${faintedCount} 次 × -800`,
    });
  }

  // Flat per-Legendary combat deduction (-1,000 per distinct Legendary/Mythical deployed in NPC battles, capped at 6)
  const legendUsedCount = Math.min(
    6,
    Array.isArray(run.stats?.usedLegendUids)
      ? new Set(run.stats.usedLegendUids.filter(Boolean)).size
      : run.stats?.usedLegendInRun
        ? 1
        : 0
  );
  if (legendUsedCount > 0) {
    baseItems.push({
      labelZh: '传说参战扣分',
      points: -(legendUsedCount * 1000),
      detailZh: `${legendUsedCount} 只 × -1,000`,
    });
  }

  // Flat base deduction for custom fixed-seed runs (stays ranked so players can retry & master seeds)
  if (run.usedCustomSeed) {
    baseItems.push({
      labelZh: '自定义固定种子',
      points: -3000,
    });
  }

  const rawBaseSum = baseItems.reduce((sum, it) => sum + it.points, 0);
  const baseTotal = Math.max(badges > 0 || battlesWon > 0 ? 500 : 100, rawBaseSum);

  // 2. Difficulty Multiplier
  let difficultyMult = 1.0;
  let difficultyLabelZh = '普通';
  if (run.difficulty === 'EASY') {
    difficultyMult = 0.75;
    difficultyLabelZh = '简单';
  } else if (run.difficulty === 'BRUTAL') {
    difficultyMult = 1.65;
    difficultyLabelZh = '残酷';
  }

  // 3. Unified Additive Multiplier Pool (Special Challenge + Rule Modifiers + Prestige Card Contract)
  const additiveModifiers: RunScoreModifierItem[] = [];

  if (campaign.scoreBonusPct > 0) {
    additiveModifiers.push({ labelZh: `特殊挑战·${campaign.nameZh}`, deltaPct: campaign.scoreBonusPct });
  }

  const enabledGimmicksCount = run.enabledGimmicks?.length ?? 0;
  if (run.enemyGimmicksEnabled && enabledGimmicksCount > 0) {
    additiveModifiers.push({ labelZh: '敌方机制解放', deltaPct: 0.25 });
  } else if (enabledGimmicksCount > 0 && !run.enemyGimmicksEnabled) {
    const playerOnlyPenalty = -Math.min(0.15, enabledGimmicksCount * 0.05);
    additiveModifiers.push({ labelZh: `我方独享机制(${enabledGimmicksCount})`, deltaPct: playerOnlyPenalty });
  }

  if (run.configLab?.bagWipe) {
    additiveModifiers.push({ labelZh: '裸包开局', deltaPct: 0.15 });
  }
  if (run.configLab?.evGain === false) {
    additiveModifiers.push({ labelZh: '关闭性格 EV', deltaPct: 0.05 });
  }

  // Extra in-run curses beyond campaign's forcedCurses (Dark Deal / Shrine)
  const extraCursesCount = Math.max(0, (run.activeCurses?.length ?? 0) - campaign.forcedCurses.length);
  if (extraCursesCount > 0) {
    const curseBonus = Math.min(0.32, extraCursesCount * 0.08);
    additiveModifiers.push({ labelZh: `局内诅咒(${Math.min(4, extraCursesCount)})`, deltaPct: curseBonus });
  }

  // Assist rule penalties
  if (run.configLab?.overLevel) {
    additiveModifiers.push({ labelZh: '允许超限等级', deltaPct: -0.25 });
  }
  const hasReleaseCurse = Boolean(run.activeCurses?.includes('curse_release_fainted'));
  if (run.configLab?.releaseOnFaint === false && !hasReleaseCurse) {
    additiveModifiers.push({ labelZh: '关闭濒死放生', deltaPct: -0.15 });
  }

  // Champion Prestige Card Contract (only awards bonus on VICTORY)
  const contractStatus = evaluateCardLeaderboardContract(run);
  if (isVictory && contractStatus.hasContract && contractStatus.intact && contractStatus.bonusPct > 0) {
    additiveModifiers.push({
      labelZh: `试炼·${contractStatus.labelZh}`,
      deltaPct: contractStatus.bonusPct,
    });
  }

  const rawPoolMult = 1.0 + additiveModifiers.reduce((sum, m) => sum + m.deltaPct, 0);
  const additivePoolMult = Math.max(0.5, Number(rawPoolMult.toFixed(4)));
  const totalMult = Number((difficultyMult * additivePoolMult).toFixed(4));
  const finalScore = Math.max(100, Math.round(baseTotal * totalMult));

  return {
    baseItems,
    baseTotal,
    difficultyMult,
    difficultyLabelZh,
    additiveModifiers,
    additivePoolMult,
    totalMult,
    finalScore,
    ...(contractStatus.hasContract ? { contractStatus } : {}),
  };
}

export function calculateRunScore(run: RunState): number {
  return calculateRunScoreBreakdown(run).finalScore;
}
