(function (global) {
  'use strict';

  const STAT_COLORS = {
    atk: '#ef4444',
    def: '#f59e0b',
    spa: '#3b82f6',
    spd: '#10b981',
    spe: '#a855f7',
    neutral: '#94a3b8',
  };

  const STAT_LABELS = {
    'zh-Hans': { hp: 'HP', atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度' },
    'zh-Hant': { hp: 'HP', atk: '攻擊', def: '防禦', spa: '特攻', spd: '特防', spe: '速度' },
    en: { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' },
    fr: { hp: 'PV', atk: 'Atq', def: 'Déf', spa: 'Atq.S', spd: 'Déf.S', spe: 'Vit' },
    ja: { hp: 'HP', atk: 'こうげき', def: 'ぼうぎょ', spa: 'とくこう', spd: 'とくぼう', spe: 'すばやさ' },
    ko: { hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' },
    es: { hp: 'PS', atk: 'Atq', def: 'Def', spa: 'At.Esp', spd: 'Def.Esp', spe: 'Vel' },
    de: { hp: 'KP', atk: 'Ang', def: 'Vert', spa: 'SpA', spd: 'SpV', spe: 'Init' },
  };

  // Standard 25 Pokémon Natures (20 with +10%/-10%, 5 neutral)
  const LIST = [
    { key: 'lonely',  up: 'atk', dn: 'def', names: { 'zh-Hans': '怕寂寞', 'zh-Hant': '怕寂寞', en: 'Lonely',  fr: 'Solo',    ja: 'さみしがり', ko: '외로움', es: 'Huraña',   de: 'Solo' } },
    { key: 'brave',   up: 'atk', dn: 'spe', names: { 'zh-Hans': '勇敢',   'zh-Hant': '勇敢',   en: 'Brave',   fr: 'Brave',   ja: 'ゆうかん',   ko: '용감',   es: 'Audaz',    de: 'Mutig' } },
    { key: 'adamant', up: 'atk', dn: 'spa', names: { 'zh-Hans': '固执',   'zh-Hant': '固執',   en: 'Adamant', fr: 'Rigide',  ja: 'いじっぱり', ko: '고집',   es: 'Firme',    de: 'Hart' } },
    { key: 'naughty', up: 'atk', dn: 'spd', names: { 'zh-Hans': '顽皮',   'zh-Hant': '頑皮',   en: 'Naughty', fr: 'Mauvais', ja: 'やんちゃ',   ko: '개구쟁이', es: 'Pícara', de: 'Frech' } },

    { key: 'bold',    up: 'def', dn: 'atk', names: { 'zh-Hans': '大胆',   'zh-Hant': '大膽',   en: 'Bold',    fr: 'Assuré',  ja: 'ずぶとい',   ko: '대담',   es: 'Osada',    de: 'Kühn' } },
    { key: 'relaxed', up: 'def', dn: 'spe', names: { 'zh-Hans': '悠闲',   'zh-Hant': '悠閒',   en: 'Relaxed', fr: 'Relax',   ja: 'のんき',     ko: '무사태평', es: 'Plácida', de: 'Locker' } },
    { key: 'impish',  up: 'def', dn: 'spa', names: { 'zh-Hans': '淘气',   'zh-Hant': '淘氣',   en: 'Impish',  fr: 'Malin',   ja: 'わんぱく',   ko: '장난꾸러기', es: 'Agitada', de: 'Pfiffig' } },
    { key: 'lax',     up: 'def', dn: 'spd', names: { 'zh-Hans': '乐天',   'zh-Hant': '樂天',   en: 'Lax',     fr: 'Lâche',   ja: 'のうてんき', ko: '촐랑',   es: 'Floja',    de: 'Lasch' } },

    { key: 'modest',  up: 'spa', dn: 'atk', names: { 'zh-Hans': '内敛',   'zh-Hant': '內斂',   en: 'Modest',  fr: 'Modeste', ja: 'ひかえめ',   ko: '조심',   es: 'Modesta',  de: 'Mäßig' } },
    { key: 'mild',    up: 'spa', dn: 'def', names: { 'zh-Hans': '慢吞吞', 'zh-Hant': '慢吞吞', en: 'Mild',    fr: 'Doux',    ja: 'おっとり',   ko: '의젓',   es: 'Afable',   de: 'Mild' } },
    { key: 'quiet',   up: 'spa', dn: 'spe', names: { 'zh-Hans': '冷静',   'zh-Hant': '冷靜',   en: 'Quiet',   fr: 'Discret', ja: 'れいせい',   ko: '냉정',   es: 'Mansa',    de: 'Ruhig' } },
    { key: 'rash',    up: 'spa', dn: 'spd', names: { 'zh-Hans': '马虎',   'zh-Hant': '馬虎',   en: 'Rash',    fr: 'Foufou',  ja: 'うっかりや', ko: '덜렁',   es: 'Alocada',  de: 'Hitzig' } },

    { key: 'calm',    up: 'spd', dn: 'atk', names: { 'zh-Hans': '温和',   'zh-Hant': '溫和',   en: 'Calm',    fr: 'Calme',   ja: 'おだやか',   ko: '차분',   es: 'Serena',   de: 'Still' } },
    { key: 'gentle',  up: 'spd', dn: 'def', names: { 'zh-Hans': '温顺',   'zh-Hant': '溫順',   en: 'Gentle',  fr: 'Gentil',  ja: 'おとなしい', ko: '얌전',   es: 'Amable',   de: 'Zart' } },
    { key: 'sassy',   up: 'spd', dn: 'spe', names: { 'zh-Hans': '自大',   'zh-Hant': '自大',   en: 'Sassy',   fr: 'Malpoli', ja: 'なまいき',   ko: '건방',   es: 'Grosera',  de: 'Forsch' } },
    { key: 'careful', up: 'spd', dn: 'spa', names: { 'zh-Hans': '慎重',   'zh-Hant': '慎重',   en: 'Careful', fr: 'Prudent', ja: 'しんちょう', ko: '신중',   es: 'Cauta',    de: 'Sacht' } },

    { key: 'timid',   up: 'spe', dn: 'atk', names: { 'zh-Hans': '胆小',   'zh-Hant': '膽小',   en: 'Timid',   fr: 'Timide',  ja: 'おくびょう', ko: '겁쟁이', es: 'Miedosa',  de: 'Scheu' } },
    { key: 'hasty',   up: 'spe', dn: 'def', names: { 'zh-Hans': '急躁',   'zh-Hant': '急躁',   en: 'Hasty',   fr: 'Pressé',  ja: 'せっかち',   ko: '성급',   es: 'Activa',   de: 'Hastig' } },
    { key: 'jolly',   up: 'spe', dn: 'spa', names: { 'zh-Hans': '爽朗',   'zh-Hant': '爽朗',   en: 'Jolly',   fr: 'Jovial',  ja: 'ようき',     ko: '명랑',   es: 'Alegre',   de: 'Froh' } },
    { key: 'naive',   up: 'spe', dn: 'spd', names: { 'zh-Hans': '天真',   'zh-Hant': '天真',   en: 'Naive',   fr: 'Naïf',    ja: 'むじゃき',   ko: '천진난만', es: 'Ingenua', de: 'Naiv' } },

    // Neutral natures
    { key: 'serious', up: null,  dn: null,  names: { 'zh-Hans': '认真',   'zh-Hant': '認真',   en: 'Serious', fr: 'Sérieux', ja: 'まじめ',     ko: '성실',   es: 'Seria',    de: 'Ernst' } },
    { key: 'hardy',   up: null,  dn: null,  names: { 'zh-Hans': '勤奋',   'zh-Hant': '勤奮',   en: 'Hardy',   fr: 'Hardi',   ja: 'がんばりや', ko: '노력',   es: 'Fuerte',   de: 'Robust' } },
    { key: 'docile',  up: null,  dn: null,  names: { 'zh-Hans': '坦率',   'zh-Hant': '坦率',   en: 'Docile',  fr: 'Docile',  ja: 'すなお',     ko: '온순',   es: 'Dócil',    de: 'Sanft' } },
    { key: 'bashful', up: null,  dn: null,  names: { 'zh-Hans': '害羞',   'zh-Hant': '害羞',   en: 'Bashful', fr: 'Pudique', ja: 'てれや',     ko: '수줍음', es: 'Tímida',   de: 'Zaghaft' } },
    { key: 'quirky',  up: null,  dn: null,  names: { 'zh-Hans': '浮躁',   'zh-Hant': '浮躁',   en: 'Quirky',  fr: 'Bizarre', ja: 'きまぐれ',   ko: '변덕',   es: 'Rara',     de: 'Kauzig' } },
  ];

  // 21 Mints: all 20 stat-modifying natures + Serious Mint (resets to neutral)
  const MINT_KEYS = LIST.filter(n => n.up || n.key === 'serious').map(n => n.key);
  const BY_KEY = Object.fromEntries(LIST.map(n => [n.key, n]));
  const MINT_PRICE = 25000;

  const UI_TEXT = {
    'zh-Hans': {
      nature: '性格',
      unlockedNone: '未解锁',
      tapHint: '点击使用薄荷解锁或修改性格',
      neutral: '无属性修正',
      mintSuffix: '薄荷',
      mintShopTitle: '性格薄荷',
      mintShopHint: '在宝可梦详情卡中点击「性格」使用，解锁或修改性格（+10% / -10%）',
      mintDescMod: (u, d) => `赋予宝可梦该性格：${u} +10%，${d} -10%。`,
      mintDescNeutral: '将宝可梦性格调整为无修正（全属性 ×1.0）。',
      modalTitle: '性格薄荷',
      current: '当前性格',
      owned: '拥有',
      use: '使用',
      buy: '去商店',
      applied: (mon, nat) => `${mon} 的性格已变更为「${nat}」！`,
      sameNature: '当前已是该性格',
      noMint: '暂无该薄荷，可前往商店购买',
      close: '关闭',
      statBoost: '+10%',
      statDrop: '-10%',
    },
    'zh-Hant': {
      nature: '性格',
      unlockedNone: '未解鎖',
      tapHint: '點擊使用薄荷解鎖或修改性格',
      neutral: '無屬性修正',
      mintSuffix: '薄荷',
      mintShopTitle: '性格薄荷',
      mintShopHint: '在寶可夢詳情卡中點擊「性格」使用，解鎖或修改性格（+10% / -10%）',
      mintDescMod: (u, d) => `賦予寶可夢該性格：${u} +10%，${d} -10%。`,
      mintDescNeutral: '將寶可夢性格調整為無修正（全屬性 ×1.0）。',
      modalTitle: '性格薄荷',
      current: '目前性格',
      owned: '擁有',
      use: '使用',
      buy: '前往商店',
      applied: (mon, nat) => `${mon} 的性格已變更為「${nat}」！`,
      sameNature: '目前已是該性格',
      noMint: '尚無此薄荷，可前往商店購買',
      close: '關閉',
      statBoost: '+10%',
      statDrop: '-10%',
    },
    en: {
      nature: 'Nature',
      unlockedNone: 'Locked',
      tapHint: 'Click to unlock or change Nature using a Mint',
      neutral: 'No stat change',
      mintSuffix: ' Mint',
      mintShopTitle: 'Nature Mints',
      mintShopHint: 'Use from a Pokémon card to unlock or change its Nature (+10% / -10%)',
      mintDescMod: (u, d) => `Sets Nature: ${u} +10%, ${d} -10%.`,
      mintDescNeutral: 'Sets Nature to neutral (no stat modifier).',
      modalTitle: 'Nature Mints',
      current: 'Current Nature',
      owned: 'Owned',
      use: 'Use',
      buy: 'Shop',
      applied: (mon, nat) => `${mon}'s Nature is now ${nat}!`,
      sameNature: 'Already has this Nature',
      noMint: 'None owned — buy in Shop',
      close: 'Close',
      statBoost: '+10%',
      statDrop: '-10%',
    },
    fr: {
      nature: 'Nature',
      unlockedNone: 'Verrouillée',
      tapHint: 'Cliquer pour débloquer ou changer la Nature avec un Aromate',
      neutral: 'Sans modificateur',
      mintSuffix: ' (Aromate)',
      mintShopTitle: 'Aromates de Nature',
      mintShopHint: 'Utilise-les sur la fiche d’un Pokémon pour débloquer sa Nature (+10 % / -10 %)',
      mintDescMod: (u, d) => `Donne cette Nature : ${u} +10 %, ${d} -10 %.`,
      mintDescNeutral: 'Rend la Nature neutre (aucun modificateur).',
      modalTitle: 'Aromates de Nature',
      current: 'Nature actuelle',
      owned: 'Possédés',
      use: 'Utiliser',
      buy: 'Boutique',
      applied: (mon, nat) => `${mon} a maintenant la Nature ${nat} !`,
      sameNature: 'Déjà cette Nature',
      noMint: 'Aucun en stock — achète-en à la Boutique',
      close: 'Fermer',
      statBoost: '+10 %',
      statDrop: '-10 %',
    },
  };

  // Bound to app.js internal sandbox proxy `a` via registerItems(..., appScope)
  let ctx = global;

  function getLang() {
    const l = ctx.I18n?.lang || ctx.LANG_PICK?.lang || global.LANG_PICK?.lang || 'zh-Hans';
    return UI_TEXT[l] ? l : (l.startsWith('zh') ? 'zh-Hans' : 'en');
  }

  function ui() {
    return UI_TEXT[getLang()] || UI_TEXT.en;
  }

  function statLabel(stat) {
    const l = ctx.I18n?.lang || ctx.LANG_PICK?.lang || global.LANG_PICK?.lang || 'zh-Hans';
    const map = STAT_LABELS[l] || STAT_LABELS[getLang()] || STAT_LABELS.en;
    return map[stat] || stat;
  }

  function nameOf(key) {
    const n = BY_KEY[key];
    if (!n) return ui().unlockedNone;
    const l = ctx.I18n?.lang || ctx.LANG_PICK?.lang || global.LANG_PICK?.lang || 'zh-Hans';
    return n.names[l] || n.names[getLang()] || n.names.en;
  }

  function mintId(key) {
    return `mint-${key}`;
  }

  function keyFromMint(itemId) {
    if (typeof itemId !== 'string' || !itemId.startsWith('mint-')) return null;
    const k = itemId.slice(5);
    return BY_KEY[k] ? k : null;
  }

  function mintName(key) {
    const n = BY_KEY[key];
    if (!n) return key;
    const l = getLang();
    const nm = nameOf(key);
    if (l === 'fr') return `Aromate ${nm}`;
    return nm + ui().mintSuffix;
  }

  function mintDesc(key) {
    const n = BY_KEY[key];
    if (!n || !n.up) return ui().mintDescNeutral;
    return ui().mintDescMod(statLabel(n.up), statLabel(n.dn));
  }

  function mult(natureKey, stat) {
    if (!natureKey || stat === 'hp') return 1;
    const n = BY_KEY[natureKey];
    if (!n || !n.up) return 1;
    if (n.up === stat) return 1.1;
    if (n.dn === stat) return 0.9;
    return 1;
  }

  function valid(key) {
    return typeof key === 'string' && !!BY_KEY[key];
  }

  function effectText(key) {
    const n = BY_KEY[key];
    if (!n) return '';
    if (!n.up) return ui().neutral;
    return `+${statLabel(n.up)} / −${statLabel(n.dn)}`;
  }

  function tileHTML(mon) {
    const t = ui();
    const esc = ctx.UI?.esc || (s => String(s));
    const n = mon?.nature ? BY_KEY[mon.nature] : null;
    if (!n) {
      return `<button type="button" class="dc-fact gt-tile nat-tile nat-locked" data-nat="1" title="${esc(t.tapHint)}">${esc(t.nature)}<b><span class="nat-none">${esc(t.unlockedNone)}</span><small class="nat-hint">🌿</small></b></button>`;
    }
    const sub = n.up
      ? `<small class="nat-sub"><i class="up">+${esc(statLabel(n.up))}</i> <i class="dn">−${esc(statLabel(n.dn))}</i></small>`
      : `<small class="nat-sub neu">${esc(t.neutral)}</small>`;
    return `<button type="button" class="dc-fact gt-tile nat-tile" data-nat="1" title="${esc(t.tapHint)}">${esc(t.nature)}<b>${esc(nameOf(n.key))}${sub}</b></button>`;
  }

  function barPart(mon, stat, baseVal) {
    if (!mon?.nature || stat === 'hp') return null;
    const m = mult(mon.nature, stat);
    if (m === 1) return null;
    const scaled = Math.round(baseVal * m * 1e4) / 1e4;
    return m > 1
      ? ['gt-up', baseVal, scaled]
      : ['gt-dn', scaled, baseVal];
  }

  function applyMint(monUid, natureKey) {
    const Game = ctx.Game;
    if (!Game || !valid(natureKey)) return { ok: false, error: 'invalid' };
    const mon = Game.getMon(monUid);
    if (!mon) return { ok: false, error: 'not_found' };
    if (mon.lease) return { ok: false, error: 'leased' };
    const item = mintId(natureKey);
    if (Game.itemCount(item) <= 0) return { ok: false, error: 'no_item' };
    if (mon.nature === natureKey) return { ok: false, error: 'same' };
    Game.addItem(item, -1);
    mon.nature = natureKey;
    Game.save();
    ctx.Cloud?.touch?.();
    return { ok: true, mon, nature: natureKey };
  }

  function openMintModal(monUid) {
    const Game = ctx.Game;
    const UI = ctx.UI;
    if (!Game || !UI) return Promise.resolve(false);
    const mon = Game.getMon(monUid);
    if (!mon) return Promise.resolve(false);
    if (mon.lease) {
      UI.toast?.('🚀 总部租赁神兽不可消耗私人薄荷！升至权限 Lv.3 后可在「总部武器库」免费切换性格芯片。', null, 'info');
      return Promise.resolve(false);
    }

    const t = ui();
    const esc = UI.esc;
    const curNat = mon.nature && BY_KEY[mon.nature] ? BY_KEY[mon.nature] : null;
    const curLabel = curNat
      ? `<b>${esc(nameOf(curNat.key))}</b> <span class="nat-eff">${esc(effectText(curNat.key))}</span>`
      : `<b class="nat-none">${esc(t.unlockedNone)}</b>`;

    const cardsHTML = MINT_KEYS.map(k => {
      const n = BY_KEY[k];
      const id = mintId(k);
      const count = Game.itemCount(id);
      const isCur = mon.nature === k;
      const color = STAT_COLORS[n.up || 'neutral'];
      const eff = n.up
        ? `<span class="up">+${esc(statLabel(n.up))} 10%</span><span class="dn">−${esc(statLabel(n.dn))} 10%</span>`
        : `<span class="neu">${esc(t.neutral)}</span>`;
      const actBtn = isCur
        ? `<span class="mint-tag cur">✓</span>`
        : count > 0
          ? `<button type="button" class="btn small gold mint-use" data-nat="${k}">${esc(t.use)}</button>`
          : `<button type="button" class="btn small ghost mint-shop" data-item="${id}">${esc(t.buy)}</button>`;
      return `<div class="mint-card${count > 0 ? ' has' : ''}${isCur ? ' cur' : ''}" style="--mc:${color}">
        <div class="mint-top">
          <img src="assets/items/${id}.svg" alt="">
          <div class="mint-info">
            <b>${esc(mintName(k))}</b>
            <div class="mint-eff">${eff}</div>
          </div>
          <span class="mint-qty">×${count}</span>
        </div>
        <div class="mint-act">${actBtn}</div>
      </div>`;
    }).join('');

    const body = `<div class="dexcard v2 mint-modal">
      <div class="dc-head">
        <h2>🌿 ${esc(t.modalTitle)} · ${UI.monName(mon)}</h2>
        <div class="dc-sum"><button class="dc-x" aria-label="${esc(t.close)}"><i class="dc-x-ic"></i></button></div>
      </div>
      <div class="mint-cur">${esc(t.current)}：${curLabel}</div>
      <div class="mint-grid">${cardsHTML}</div>
    </div>`;

    return UI.modal({
      className: 'dexcard-modal mint-modal-wrap',
      body,
      actions: [],
      onOpen(el, close) {
        el.querySelector('.dc-x')?.addEventListener('click', () => close(false));
        el.querySelectorAll('.mint-use').forEach(btn => {
          btn.addEventListener('click', () => {
            const k = btn.dataset.nat;
            const res = applyMint(monUid, k);
            if (res.ok) {
              ctx.Sfx?.buy?.();
              UI.toast(t.applied(Game.DEX[mon.id]?.name || '', nameOf(k)), `assets/items/${mintId(k)}.svg`);
              ctx.App?.refresh?.();
              close(true);
            } else {
              ctx.Sfx?.error?.();
            }
          });
        });
        el.querySelectorAll('.mint-shop').forEach(btn => {
          btn.addEventListener('click', () => {
            const item = btn.dataset.item;
            close('shop');
            ctx.Screens?.shop?.open?.(item);
          });
        });
      },
    });
  }

  function bindContext(appScope) {
    if (appScope) ctx = appScope;
  }

  function registerItems(CONFIG, ITEM_NAMES, appScope) {
    if (appScope) ctx = appScope;
    if (ITEM_NAMES) {
      for (const k of MINT_KEYS) {
        ITEM_NAMES[mintId(k)] = mintName(k);
      }
    }
    if (CONFIG && Array.isArray(CONFIG.SHOP)) {
      const existing = new Set(CONFIG.SHOP.map(x => x.id));
      for (const k of MINT_KEYS) {
        const id = mintId(k);
        if (existing.has(id)) continue;
        CONFIG.SHOP.push({
          id,
          kind: 'item',
          cat: 'mint',
          price: MINT_PRICE,
          qty: true,
          desc: mintDesc(k),
        });
      }
    }
  }

  function refreshLocalizedNames() {
    if (ctx.ITEM_NAMES) {
      for (const k of MINT_KEYS) ctx.ITEM_NAMES[mintId(k)] = mintName(k);
    }
    if (ctx.CONFIG?.SHOP) {
      for (const entry of ctx.CONFIG.SHOP) {
        const k = keyFromMint(entry.id);
        if (k) entry.desc = mintDesc(k);
      }
    }
  }

  global.NATURES = {
    LIST,
    MINT_KEYS,
    BY_KEY,
    MINT_PRICE,
    STAT_COLORS,
    bindContext,
    ui,
    statLabel,
    nameOf,
    mintId,
    keyFromMint,
    mintName,
    mintDesc,
    effectText,
    mult,
    valid,
    tileHTML,
    barPart,
    applyMint,
    openMintModal,
    registerItems,
    refreshLocalizedNames,
  };
})(window);
