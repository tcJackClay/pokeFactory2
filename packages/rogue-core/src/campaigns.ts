import type {
  CampaignDefinition,
  CampaignId,
  CardContractStatus,
  RunScoreBaseItem,
  RunScoreBreakdown,
  RunScoreModifierItem,
  RunState,
} from '@rogue/shared';
import { getCharacterCardById } from './characterCards.js';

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
    descZh: '4 人狩猎小队上限（最多带 4 只），全图敌人强化！',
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
 * Evaluates live & end-of-run status for the 6 Prestige Leaderboard Contracts (FULL-RUN anti-cheese):
 * - Cynthia (rainbow_pure): FULL-RUN zero overlap across BOTH primary+secondary types; >=4 living -> +3% per distinct type (up to +36% for 12 types)
 * - Lance (dragon_flight): FULL-RUN Dragon/Flying lineage; >=4 living all Dragon (+35%) or all Dragon/Flying (+25%)
 * - Steven (mineral_guard): FULL-RUN Steel/Rock/Ground lineage; >=4 living all Steel or all Rock (+35%), mixed (+25%)
 * - Red (no_legend_deathless): 0 legendaries/mythicals all run + 0 faints (+35%; 1 faint = +15%)
 * - Leon (small_squad): maxPartySizeReached <= 3 (+35%; <= 4 = +20%)
 * - Wally (low_bst): >=4 living & maxMonBstUsed <= 450 (+35%; <= 480 = +20%)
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

export function evaluateCardLeaderboardContract(run: RunState): CardContractStatus {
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
            ? `全程破戒（曾撞属性：${brokenTypes.join('/')}）`
            : '中途出现属性重叠，契约已失效',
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
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh: `存在重复属性（${Array.from(dupTypes).map(typeNameZh).join('/')}）`,
      };
    }
    const livingTypes = new Set<string>();
    for (const m of living) {
      for (const t of m.types ?? []) {
        if (t) livingTypes.add(t);
      }
    }
    const typeCount = livingTypes.size;
    if (living.length < 4) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0,
        statusZh: `全程零重叠保持中（${typeCount} 种属性，满 4 只生效）`,
      };
    }
    const bonusPct = Number(Math.min(0.36, typeCount * 0.03).toFixed(4));
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct,
      statusZh: `全程零重叠 · ${typeCount} 种属性（+${Math.round(bonusPct * 100)}%）`,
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
        statusZh: '曾入队非龙/飞行系宝可梦，契约失效',
      };
    }
    if (living.length === 0) {
      return { hasContract: true, contractId, labelZh, intact: false, bonusPct: 0, statusZh: '无存活宝可梦' };
    }
    const allLivingDragon = living.every((m) => (m.types ?? []).includes('Dragon'));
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
          statusZh: '队内存在未具备龙/飞行属性的宝可梦',
        };
      }
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0,
        statusZh: '进化链合规（终局须进化出龙/飞行属性）',
      };
    }
    if (living.length < 4) {
      const pureTag = allLivingDragon && !run.stats?.pureDragonContractBroken ? '纯龙' : '龙/飞';
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0,
        statusZh: `${pureTag}血脉保持中（满 4 只生效，当前 ${living.length} 只）`,
      };
    }
    if (allLivingDragon && !run.stats?.pureDragonContractBroken) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0.35,
        statusZh: `全程纯龙血脉（${living.length} 只，+35%）`,
      };
    }
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct: 0.25,
      statusZh: `全程御龙飞翼（${living.length} 只龙/飞，+25%）`,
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
        statusZh: '曾入队非钢/岩/地面系宝可梦，契约失效',
      };
    }
    if (living.length === 0) {
      return { hasContract: true, contractId, labelZh, intact: false, bonusPct: 0, statusZh: '无存活宝可梦' };
    }
    const allLivingSteel = living.every((m) => (m.types ?? []).includes('Steel'));
    const allLivingRock = living.every((m) => (m.types ?? []).includes('Rock'));
    const allLivingMineral = living.every((m) =>
      (m.types ?? []).some((t) => t === 'Steel' || t === 'Rock' || t === 'Ground')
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
          statusZh: '队内存在未具备钢/岩/地面属性的宝可梦',
        };
      }
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0,
        statusZh: '进化链合规（终局须进化出钢/岩/地面属性）',
      };
    }
    if (living.length < 4) {
      const pureTag =
        allLivingSteel && !run.stats?.pureSteelContractBroken
          ? '纯钢'
          : allLivingRock && !run.stats?.pureRockContractBroken
            ? '纯岩'
            : '钢/岩/地';
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0,
        statusZh: `${pureTag}矿脉保持中（满 4 只生效，当前 ${living.length} 只）`,
      };
    }
    if (allLivingSteel && !run.stats?.pureSteelContractBroken) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0.35,
        statusZh: `全程纯钢铁壁（${living.length} 只，+35%）`,
      };
    }
    if (allLivingRock && !run.stats?.pureRockContractBroken) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0.35,
        statusZh: `全程纯岩矿脉（${living.length} 只，+35%）`,
      };
    }
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct: 0.25,
      statusZh: `全程钢/岩/地矿脉（${living.length} 只，+25%）`,
    };
  }

  if (contractId === 'no_legend_deathless') {
    const usedLegend = Boolean(run.stats?.usedLegendInRun);
    const faints = Math.max(0, run.stats?.faintedCount ?? 0);
    if (usedLegend) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: false,
        bonusPct: 0,
        statusZh: '已携带过传说/幻兽，契约失效',
      };
    }
    if (faints === 0) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0.35,
        statusZh: '0 传说 · 0 阵亡完美保持（+35%）',
      };
    }
    if (faints === 1) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0.15,
        statusZh: '0 传说 · 1 次阵亡（降档 +15%）',
      };
    }
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: false,
      bonusPct: 0,
      statusZh: `阵亡达 ${faints} 次（≥2 次契约失效）`,
    };
  }

  if (contractId === 'small_squad') {
    const maxReached = Math.max(run.stats?.maxPartySizeReached ?? 0, party.length);
    if (maxReached <= 3) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0.35,
        statusZh: `全程 ≤3 人精兵（最高 ${maxReached} 只，+35%）`,
      };
    }
    if (maxReached <= 4) {
      return {
        hasContract: true,
        contractId,
        labelZh,
        intact: true,
        bonusPct: 0.2,
        statusZh: `全程 ≤4 人精简（最高 ${maxReached} 只，+20%）`,
      };
    }
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: false,
      bonusPct: 0,
      statusZh: `同行人数曾达 ${maxReached} 只（>4 只失效）`,
    };
  }

  // low_bst (Wally)
  const maxBst = run.stats?.maxMonBstUsed ?? 0;
  if (maxBst > 480) {
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: false,
      bonusPct: 0,
      statusZh: `曾入队高种族宝可梦（BST ${maxBst} > 480）`,
    };
  }
  if (living.length < 4) {
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct: 0,
      statusZh: `低种族保持中（最高 BST ${maxBst || '—'}，满 4 只生效）`,
    };
  }
  if (maxBst <= 450) {
    return {
      hasContract: true,
      contractId,
      labelZh,
      intact: true,
      bonusPct: 0.35,
      statusZh: `全程 BST ≤450 逆袭（最高 ${maxBst}，+35%）`,
    };
  }
  return {
    hasContract: true,
    contractId,
    labelZh,
    intact: true,
    bonusPct: 0.2,
    statusZh: `全程 BST ≤480 逆袭（最高 ${maxBst}，+20%）`,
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
  const catchPts = countedCatch * 100 + countedShiny * 500 + countedLegend * 600;
  if (catchPts > 0) {
    const parts = [`捕${countedCatch}`];
    if (countedShiny > 0) parts.push(`闪${countedShiny}`);
    if (countedLegend > 0) parts.push(`传${countedLegend}`);
    baseItems.push({ labelZh: '捕获与稀有', points: catchPts, detailZh: parts.join(' · ') });
  }

  if (isVictory) {
    if (faintedCount === 0) {
      baseItems.push({ labelZh: '完美无损通关', points: 3000, detailZh: '0 阵亡' });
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

  // Explicit Pokémon Death Penalty (-500 per faint, capped at -6,000)
  if (faintedCount > 0) {
    const deathPenalty = -Math.min(6000, faintedCount * 500);
    baseItems.push({
      labelZh: '宝可梦阵亡扣分',
      points: deathPenalty,
      detailZh: `${faintedCount} 次 × -500`,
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
  } else if (run.difficulty === 'HARD') {
    difficultyMult = 1.3;
    difficultyLabelZh = '困难';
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

  if (run.battleFormat === 'DOUBLES') {
    additiveModifiers.push({ labelZh: '双打 2v2', deltaPct: 0.15 });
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
      labelZh: `契约·${contractStatus.labelZh}`,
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
