(function (global) {
  'use strict';

  let ctx = global;
  const BATTERY_KEY = 'mega-battery';
  const MAX_ENERGY = 100;
  const CALIBRATE_COST = 50;   // One-time energy cost to unlock a Mega Stone for battle overdrive
  const BATTLE_COST = 20;      // Energy spent per battle Mega Evolution trigger
  const RECOVERY_PER_MIN = 2;  // Game-time energy recovery (+2 energy per active minute)
  const MAX_STEP_MS = 10 * 60_000; // Cap single tick step so energy strictly tracks active game time

  const battleTriggered = new WeakSet();
  let tickTimer = null;

  function ensureState() {
    const S = ctx.Game?.S;
    if (!S) return null;
    if (!S.megaEnergy || typeof S.megaEnergy !== 'object') {
      S.megaEnergy = {
        val: MAX_ENERGY,
        max: MAX_ENERGY,
        at: Date.now(),
        gymOnly: false,
        unlockedGems: {},
      };
    }
    S.megaEnergy.max = MAX_ENERGY;
    S.megaEnergy.unlockedGems ||= {};
    S.megaActive ||= {};
    return S.megaEnergy;
  }

  function isUnlocked() {
    if (ctx.Mega?.open?.()) return true;
    return !!ctx.HELD_ITEMS?.regionUnlocked?.('kalos');
  }

  function isMegaHeld(heldId) {
    return typeof heldId === 'string' && heldId.startsWith('mega:');
  }

  function gemKeyFromHeld(heldId) {
    return isMegaHeld(heldId) ? heldId.slice(5) : null;
  }

  function heldFromGemKey(gemKey) {
    return `mega:${gemKey}`;
  }

  // Tick active game-time Mega Energy recovery (+2 / active minute)
  function tickGameTime(now = Date.now()) {
    const st = ensureState();
    if (!st) return 0;
    const prev = st.at || now;
    const dt = Math.max(0, Math.min(MAX_STEP_MS, now - prev));
    st.at = now;
    if (st.val < st.max && dt > 0) {
      const gain = (dt / 60_000) * RECOVERY_PER_MIN;
      st.val = Math.min(st.max, Math.round((st.val + gain) * 100) / 100);
    }
    return Math.floor(st.val);
  }

  function getEnergy(now = Date.now()) {
    return tickGameTime(now);
  }

  function addEnergy(amount) {
    const st = ensureState();
    if (!st) return 0;
    tickGameTime();
    st.val = Math.min(st.max, Math.max(0, st.val + (Number(amount) || 0)));
    ctx.Game?.save?.();
    return Math.floor(st.val);
  }

  function spendEnergy(amount) {
    const st = ensureState();
    if (!st) return false;
    tickGameTime();
    if (st.val < amount) return false;
    st.val = Math.max(0, Math.round((st.val - amount) * 100) / 100);
    ctx.Game?.save?.();
    return true;
  }

  function isGymOnly() {
    return !!ensureState()?.gymOnly;
  }

  function setGymOnly(on) {
    const st = ensureState();
    if (!st) return false;
    st.gymOnly = !!on;
    ctx.Game?.save?.();
    return st.gymOnly;
  }

  function isGemCalibrated(gemKey) {
    return !!ensureState()?.unlockedGems?.[gemKey];
  }

  function hasGemInPool(gemKey) {
    if (!gemKey) return false;
    if (ctx.Mega?.ready) return !!ctx.Mega.ready(gemKey, false);
    const pool = ctx.Game?.S?.mega?.g?.[gemKey];
    if (Array.isArray(pool)) return (pool[0] || 0) > 0;
    return false;
  }

  function gemsForSpecies(speciesId) {
    const baseId = ctx.FORMS?.baseOf ? ctx.FORMS.baseOf(+speciesId) : +speciesId;
    if (ctx.Mega?.gemsFor) return ctx.Mega.gemsFor(baseId) || [];
    const list = ctx.MEGA_GEMS || [];
    return list.filter(g => {
      const b = ctx.FORMS?.baseOf ? ctx.FORMS.baseOf(g.mega) : g.mega;
      return b === baseId;
    });
  }

  function gemInfo(gemKey) {
    if (ctx.Mega?.byKey?.[gemKey]) return ctx.Mega.byKey[gemKey];
    return (ctx.MEGA_GEMS || []).find(g => g.key === gemKey) || null;
  }

  function gemDisplayName(gemKey) {
    return ctx.UI?.itemName?.(gemKey) || ctx.ITEM_NAMES?.[gemKey] || gemKey;
  }

  // Spend one-time energy (50) to unlock/calibrate a Mega Stone for Special Held Item battle overdrive
  function calibrateGem(gemKey) {
    if (!isUnlocked()) return { ok: false, error: 'locked', msg: '推进至「卡洛斯地区 (Gen VI)」后解锁 Mega 特殊携带道具！' };
    if (!gemInfo(gemKey)) return { ok: false, error: 'invalid' };
    const st = ensureState();
    if (st.unlockedGems[gemKey]) return { ok: true, already: true };
    if (!spendEnergy(CALIBRATE_COST)) {
      return { ok: false, error: 'no_energy', msg: `Mega 超频能量不足（首次解封需要 ${CALIBRATE_COST} 点能量）！` };
    }
    st.unlockedGems[gemKey] = true;
    ctx.Game?.save?.();
    ctx.Cloud?.touch?.();
    return { ok: true, gemKey, energy: Math.floor(st.val) };
  }

  // Equip Mega Stone into mon's Held Item slot (works for both Normal & Shiny!)
  function equipMegaStone(monUid, gemKey) {
    const Game = ctx.Game;
    if (!Game) return { ok: false, error: 'no_game' };
    if (!isUnlocked()) return { ok: false, error: 'locked', msg: '推进至「卡洛斯地区 (Gen VI)」后解锁 Mega 特殊道具装备！' };
    const mon = Game.getMon(monUid);
    if (!mon) return { ok: false, error: 'not_found' };
    const gem = gemInfo(gemKey);
    if (!gem) return { ok: false, error: 'invalid_gem' };
    const baseId = ctx.FORMS?.baseOf ? ctx.FORMS.baseOf(mon.id) : mon.id;
    const gemBase = ctx.FORMS?.baseOf ? ctx.FORMS.baseOf(gem.mega) : gem.mega;
    if (baseId !== gemBase) return { ok: false, error: 'wrong_species', msg: '该 Mega 石与此宝可梦物种不匹配！' };

    const targetHeld = heldFromGemKey(gemKey);
    if (mon.held === targetHeld) return { ok: true, same: true };

    // Auto-calibrate on first equip if not yet unlocked (consumes CALIBRATE_COST energy)
    if (!isGemCalibrated(gemKey)) {
      const cal = calibrateGem(gemKey);
      if (!cal.ok) return cal;
    }

    // Verify player owns an available copy of this universal Mega Stone (not already equipped on another mon)
    const equippedElsewhere = (Game.S?.mons || []).some(m => m && m.uid !== mon.uid && m.held === targetHeld);
    if (!hasGemInPool(gemKey) || equippedElsewhere) {
      return { ok: false, error: 'no_gem', msg: `尚未持有可用的 ${gemDisplayName(gemKey)}！` };
    }

    // If mon was wearing a regular Held Item, return it cleanly to bag
    if (mon.held && !isMegaHeld(mon.held) && ctx.HELD_ITEMS?.BY_ID?.[mon.held]) {
      ctx.HELD_ITEMS.addToBag(mon.held, 1);
    }

    mon.held = targetHeld;
    Game.save?.();
    ctx.Cloud?.touch?.();
    return { ok: true, mon, gemKey, name: gemDisplayName(gemKey) };
  }

  function unequipMegaStone(monUid) {
    const Game = ctx.Game;
    const mon = Game?.getMon?.(monUid);
    if (!mon || !isMegaHeld(mon.held)) return { ok: false };
    revertMon(mon);
    const oldGem = gemKeyFromHeld(mon.held);
    mon.held = null;
    Game.save?.();
    ctx.Cloud?.touch?.();
    return { ok: true, oldGem };
  }

  // Classify whether a battle counts as Gym / High-Difficulty
  function isHardBattle(battle) {
    if (!battle) return false;
    return !!(
      battle.kind === 'gym' ||
      battle.league ||
      battle.boss ||
      battle.zone ||
      battle.megaRaid ||
      battle.raid ||
      battle.kind === 'static' ||
      battle.coop
    );
  }

  // Check & trigger Mega Evolution at battle start (max 1 Mega per team per battle!)
  function onBattleStart(battle) {
    if (!battle || !isUnlocked() || battleTriggered.has(battle)) return null;
    battleTriggered.add(battle);

    // Ensure no stale Mega form lingers before evaluating
    revertAll();
    const st = ensureState();
    if (!st) return null;
    tickGameTime();

    // Respect "Only Gym / High-Difficulty Trigger" switch!
    if (st.gymOnly && !isHardBattle(battle)) return null;

    const Game = ctx.Game;
    const teamUids = Game?.activeTeam ? Game.activeTeam() : (Game?.S?.team || []);
    for (const uid of teamUids) {
      const mon = Game.getMon ? Game.getMon(uid) : (Game.S?.mons || []).find(m => m.uid === uid);
      if (!mon || !isMegaHeld(mon.held) || Game.curHp(mon) <= 0) continue;
      const gemKey = gemKeyFromHeld(mon.held);
      const gem = gemInfo(gemKey);
      if (!gem || !isGemCalibrated(gemKey)) continue;
      const baseId = ctx.FORMS?.baseOf ? ctx.FORMS.baseOf(mon.id) : mon.id;
      const gemBase = ctx.FORMS?.baseOf ? ctx.FORMS.baseOf(gem.mega) : gem.mega;
      if (baseId !== gemBase) continue;

      if (!spendEnergy(BATTLE_COST)) return null;

      // Temporarily transform mon into its Mega form for this battle!
      const oldMax = Math.max(1, Game.maxHp(mon));
      const oldCur = Game.curHp(mon);
      const ratio = oldCur / oldMax;
      Game.S.megaActive[mon.uid] = mon.id;
      mon.id = gem.mega;
      const newMax = Math.max(1, Game.maxHp(mon));
      mon.hp = Math.max(1, Math.min(newMax, Math.round(newMax * ratio)));

      const nm = Game.DEX?.[gem.mega]?.name || gemDisplayName(gemKey);
      const abKey = ctx.ABILITIES?.abilityOf?.(mon);
      const abName = abKey ? ctx.ABILITIES?.defOf?.(abKey)?.name : null;
      ctx.UI?.toast?.(
        `💎 超频启动！${nm} 超级进化（耗能 -${BATTLE_COST}，剩 ${Math.floor(st.val)}/${st.max}${abName ? ` · 特性【${abName}】` : ''}）！`,
        ctx.UI?.monSrc?.(gem.mega, !!mon.shiny),
        'reward'
      );
      return { uid: mon.uid, gemKey, baseId, megaId: gem.mega, energyLeft: Math.floor(st.val) };
    }
    return null;
  }

  function revertMon(mon) {
    const S = ctx.Game?.S;
    if (!mon || !S?.megaActive?.[mon.uid]) return false;
    const baseId = S.megaActive[mon.uid];
    delete S.megaActive[mon.uid];
    const Game = ctx.Game;
    const oldMax = Math.max(1, Game?.maxHp?.(mon) || 1);
    const oldCur = Game?.curHp ? Game.curHp(mon) : (mon.hp || 0);
    const ratio = oldCur / oldMax;
    mon.id = baseId;
    if (Game?.maxHp && mon.hp != null) {
      const newMax = Math.max(1, Game.maxHp(mon));
      mon.hp = oldCur <= 0 ? 0 : Math.max(1, Math.min(newMax, Math.round(newMax * ratio)));
    }
    return true;
  }

  function revertAll() {
    const S = ctx.Game?.S;
    if (!S?.megaActive) return 0;
    let count = 0;
    for (const uid of Object.keys(S.megaActive)) {
      const mon = ctx.Game?.getMon ? ctx.Game.getMon(uid) : (S.mons || []).find(m => m.uid === uid);
      if (mon && revertMon(mon)) count++;
      else delete S.megaActive[uid];
    }
    if (count > 0) ctx.Game?.save?.();
    return count;
  }

  // Reward bonus Mega Energy on winning Mega Chapter / Gym / Boss fights
  function onBattleWin(battle) {
    revertAll();
    if (!isUnlocked() || !battle) return 0;
    if (battle.megaRaid || battle.kind === 'gym' || battle.league || battle.boss) {
      return addEnergy(15);
    }
    return 0;
  }

  // Render sleek Energy Bar + "Only Gym/Hard Trigger" switch for Screens.gems & Equip modal
  function energyBarHTML() {
    if (!isUnlocked()) return '';
    const energy = getEnergy();
    const pct = Math.min(100, Math.round((energy / MAX_ENERGY) * 100));
    const gymOnly = isGymOnly();
    return `<div class="mg-energy-bar" style="padding:10px 12px;margin:8px 0 10px;border-radius:10px;background:rgba(192,132,252,.12);border:1px solid rgba(192,132,252,.38)">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:5px">
        <b>💎 Mega 超频能量（特殊携带道具模式）</b>
        <span><b>${energy} / ${MAX_ENERGY}</b> <small style="opacity:.78">(游戏时间 +${RECOVERY_PER_MIN}/分 · 单场 -${BATTLE_COST})</small></span>
      </div>
      <div style="height:8px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden;margin-bottom:8px"><i style="display:block;height:100%;width:${pct}%;background:linear-gradient(90deg,#c084fc,#f472b6)"></i></div>
      <label class="la-chk" style="margin:0"><input type="checkbox" data-mg-gym-only="1" ${gymOnly ? 'checked' : ''}><span>仅道馆与高难战触发 Mega（勾选后普通路人/野外战斗不触发、不消耗能量）</span></label>
    </div>`;
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    if (ctx.ITEM_NAMES) {
      ctx.ITEM_NAMES[BATTERY_KEY] = 'Mega 超频电池 (+50 能量)';
    }
    // Revert any lingering mid-battle Mega transform on startup
    try { revertAll(); } catch {}
    if (!tickTimer && typeof setInterval !== 'undefined') {
      tickTimer = setInterval(() => {
        if (typeof document === 'undefined' || !document.hidden) tickGameTime();
      }, 30_000);
    }
  }

  global.MEGA_GEAR = {
    BATTERY_KEY,
    MAX_ENERGY,
    CALIBRATE_COST,
    BATTLE_COST,
    RECOVERY_PER_MIN,
    bind,
    isUnlocked,
    isMegaHeld,
    gemKeyFromHeld,
    heldFromGemKey,
    tickGameTime,
    getEnergy,
    addEnergy,
    spendEnergy,
    isGymOnly,
    setGymOnly,
    isGemCalibrated,
    hasGemInPool,
    gemsForSpecies,
    gemInfo,
    gemDisplayName,
    calibrateGem,
    equipMegaStone,
    unequipMegaStone,
    isHardBattle,
    onBattleStart,
    revertMon,
    revertAll,
    onBattleWin,
    energyBarHTML,
  };
})(window);
