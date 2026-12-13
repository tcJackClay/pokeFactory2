import { useMemo, useState } from 'react';
import { getDexSpeciesById } from '@rogue/battle-adapter';
import { getAbilityZh, getNatureZh, getSpeciesZh, getTypeZh } from '@rogue/assets';
import { hasHubUpgrade } from '@rogue/core';
import type { PlayerProfile, SafariMonRecord } from '@rogue/shared';
import { Check, Crown, Sparkles, Star, Trash2, Volume2, X } from 'lucide-react';
import { ItemSprite } from '../components/ItemSprite';
import { PokemonSprite } from '../components/PokemonSprite';
import { TypeBadge } from '../components/TypeBadge';
import { WfBanner, WfSegment } from '../components/WfUi';
import { battleAudio } from '../utils/battleAudio';

type BoxTab = 'regular' | 'legends';
type SortMode = 'recent' | 'iv' | 'shiny';

const IV_META: Array<{ key: keyof SafariMonRecord['ivs']; label: string }> = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: '攻击' },
  { key: 'def', label: '防御' },
  { key: 'spa', label: '特攻' },
  { key: 'spd', label: '特防' },
  { key: 'spe', label: '速度' },
];

interface PcBoxPageProps {
  profile: PlayerProfile | null;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onGoAdventure: () => void;
}

function getIvTotal(ivs: SafariMonRecord['ivs']): number {
  return ivs.hp + ivs.atk + ivs.def + ivs.spa + ivs.spd + ivs.spe;
}

/**
 * PC Storage Box (电脑): Manages the player's actually owned individual Pokémon
 * (stored pokéball, nature, ability, 6x 0-31 IVs, set default starter / daycare partner, release).
 * Distinct from Pokédex (图鉴), which is the read-only species encyclopedia & collection tracker.
 */
export function PcBoxPage({ profile, onProfileUpdated, onGoAdventure }: PcBoxPageProps) {
  const [boxTab, setBoxTab] = useState<BoxTab>('regular');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<SafariMonRecord | null>(null);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const hasLegendsCave = hasHubUpgrade(profile?.hubUpgrades, 'hub_safari_legends');
  const hasDaycarePartner = hasHubUpgrade(profile?.hubUpgrades, 'hub_daycare_partner');

  const storedMons = useMemo<SafariMonRecord[]>(() => {
    const raw = profile?.safariMons ?? [];
    if (raw.length > 0) return raw;
    // Fallback for legacy saves that only stored safariSpeciesIds
    const shinySet = new Set(profile?.shinySafariSpeciesIds ?? []);
    return (profile?.safariSpeciesIds ?? []).map((spId) => {
      const dex = getDexSpeciesById(spId);
      return {
        uid: `legacy-${spId}`,
        speciesId: spId,
        dexNum: dex?.num ?? 0,
        name: dex?.name ?? spId,
        nature: 'Hardy',
        ability: dex?.abilities?.['0'] ?? '',
        ivs: { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
        shiny: shinySet.has(spId),
        pokeball: 'poke-ball',
        isLegendary: false,
        caughtAt: '',
      };
    });
  }, [profile?.safariMons, profile?.safariSpeciesIds, profile?.shinySafariSpeciesIds]);

  const regularMons = useMemo(() => storedMons.filter((m) => !m.isLegendary), [storedMons]);
  const legendMons = useMemo(() => storedMons.filter((m) => m.isLegendary), [storedMons]);
  const preferredStarter = profile?.preferredStarterSpeciesId ?? storedMons[0]?.speciesId;
  const preferredPartner = profile?.preferredDaycarePartnerId;

  const filteredMons = useMemo(() => {
    const base = boxTab === 'legends' ? legendMons : regularMons;
    const kw = query.trim().toLowerCase();
    const list = base.filter((m) => {
      if (!kw) return true;
      const zh = getSpeciesZh(m.speciesId, m.name).toLowerCase();
      const dex = getDexSpeciesById(m.speciesId);
      return (
        zh.includes(kw) ||
        m.speciesId.includes(kw) ||
        getNatureZh(m.nature).includes(kw) ||
        (dex?.types ?? []).some((t) => getTypeZh(t).includes(kw) || t.toLowerCase().includes(kw))
      );
    });
    const sorted = [...list];
    if (sortMode === 'iv') {
      sorted.sort((a, b) => getIvTotal(b.ivs) - getIvTotal(a.ivs));
    } else if (sortMode === 'shiny') {
      sorted.sort((a, b) => Number(b.shiny) - Number(a.shiny) || getIvTotal(b.ivs) - getIvTotal(a.ivs));
    } else {
      sorted.reverse();
    }
    return sorted;
  }, [boxTab, legendMons, regularMons, query, sortMode]);

  const handleSelectRole = async (role: 'starter' | 'partner', speciesId: string) => {
    if (!profile || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/pc-select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, speciesId }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setFeedback(data.error || '设置失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      setFeedback(role === 'starter' ? '已设为冒险搭档' : '已更新培育同伴');
    } finally {
      setBusy(false);
    }
  };

  const handleRelease = async (mon: SafariMonRecord) => {
    if (!profile || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/pc-release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: mon.uid }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setFeedback(data.error || '放生失败');
        return;
      }
      onProfileUpdated(data.profile);
      setSelected(null);
      setConfirmRelease(false);
    } finally {
      setBusy(false);
    }
  };

  const starterRecord = storedMons.find((m) => m.speciesId === preferredStarter);

  return (
    <div className="relative flex flex-col gap-2.5 px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {/* Mint-Teal Active Departure Ribbon (PartyPage style) */}
      <WfBanner
        eyebrow="PC STORAGE · 出发整备"
        title={
          starterRecord
            ? `${starterRecord.shiny ? '★ ' : ''}${getSpeciesZh(starterRecord.speciesId, starterRecord.name)}`
            : '尚未领养初始伙伴'
        }
        subtitle={
          preferredPartner
            ? `培育搭档：${getSpeciesZh(preferredPartner, preferredPartner)} · 共存 ${storedMons.length} 只`
            : `电脑库存 ${storedMons.length} 只（常规 ${regularMons.length} / 传说 ${legendMons.length}）`
        }
        rightSlot={
          <button
            type="button"
            onClick={onGoAdventure}
            className="wf-btn wf-btn-gold px-3 py-1.5 text-xs"
          >
            去出发 →
          </button>
        }
        bottomSlot={
          starterRecord && (
            <div className="flex items-center gap-2 rounded-xl bg-white/95 px-2.5 py-1.5 text-[#243447] shadow-xs">
              <PokemonSprite
                speciesId={starterRecord.speciesId}
                dexNum={starterRecord.dexNum || undefined}
                shiny={starterRecord.shiny}
                variant="sky-gen9"
                className="h-10 w-10 shrink-0 object-contain"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[10.5px]">
                  <span className="wf-keep-white rounded bg-[#ff9421] px-1.5 py-0.5 text-[8.5px] font-black text-white">
                    ★ 当前搭档
                  </span>
                  <span className="font-black text-[#243447]">
                    {getNatureZh(starterRecord.nature)}
                  </span>
                  <span className="font-pixel-num font-black text-[#14998c]">
                    IV {getIvTotal(starterRecord.ivs)}/186
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[10px] font-bold text-[#5f7185]">
                  {starterRecord.ability
                    ? `特性：${getAbilityZh(starterRecord.ability, starterRecord.ability)}`
                    : '点击下方宝可梦卡片查看个体或更换搭档'}
                </div>
              </div>
            </div>
          )
        }
      />

      {/* Box Selector & Filter Panel */}
      <div className="wf-panel space-y-2 p-2.5">
        <WfSegment
          size="sm"
          value={boxTab}
          onChange={setBoxTab}
          options={[
            { id: 'regular', label: '常规盒子', badge: regularMons.length, activeTone: 'cyan' },
            { id: 'legends', label: '👑 传说盒子', badge: legendMons.length, activeTone: 'gold' },
          ]}
        />

        <div className="flex items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索已收服个体（名称 / 性格 / 属性）"
            className="h-8 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[#1fc3b3] focus:outline-none"
          />
          <button
            type="button"
            onClick={() =>
              setSortMode((m) => (m === 'recent' ? 'iv' : m === 'iv' ? 'shiny' : 'recent'))
            }
            className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
          >
            {sortMode === 'recent' ? '最新' : sortMode === 'iv' ? '高个体' : '闪光'}
          </button>
        </div>
      </div>

      {/* Box Grid */}
      {filteredMons.length === 0 ? (
        <div className="wf-panel border-dashed px-4 py-10 text-center">
          <p className="text-xs font-bold text-[var(--wf-ink-muted)]">
            {boxTab === 'legends'
              ? hasLegendsCave
                ? '尚未收服传说宝可梦'
                : '在「城镇 → 原野区」升级传说洞窟，或在冒险中收服传说宝可梦存入此盒'
              : '电脑盒子为空，在冒险中收服的宝可梦个体将永久存入此处'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {filteredMons.map((mon) => {
            const ivTotal = getIvTotal(mon.ivs);
            const isStarter = preferredStarter === mon.speciesId;
            const isPartner = preferredPartner === mon.speciesId;
            return (
              <button
                key={mon.uid}
                type="button"
                onClick={() => {
                  setSelected(mon);
                  setConfirmRelease(false);
                  setFeedback(null);
                  battleAudio.playCry(mon.speciesId);
                }}
                className={`wf-card wf-card-interactive relative flex flex-col items-center p-2 text-center active:scale-[0.98] ${
                  isStarter
                    ? '!border-[#1fc3b3] ring-1 ring-[#1fc3b3]/35'
                    : isPartner
                      ? '!border-[#ff9421] ring-1 ring-[#ff9421]/35'
                      : ''
                }`}
              >
                <div className="absolute left-1.5 top-1.5">
                  <ItemSprite itemKey={mon.pokeball || 'poke-ball'} className="h-4 w-4" />
                </div>
                <div className="absolute right-1.5 top-1.5 flex items-center gap-0.5">
                  {mon.shiny && <Sparkles className="h-3 w-3 text-[#f59e0b]" />}
                  {isStarter && (
                    <span className="wf-keep-white rounded bg-[#1fc3b3] px-1 text-[8px] font-black text-white">
                      搭档
                    </span>
                  )}
                  {!isStarter && isPartner && (
                    <span className="wf-keep-white rounded bg-[#ff9421] px-1 text-[8px] font-black text-white">
                      同伴
                    </span>
                  )}
                </div>

                <PokemonSprite
                  speciesId={mon.speciesId}
                  dexNum={mon.dexNum || undefined}
                  shiny={mon.shiny}
                  variant="sky-gen9"
                  className="mt-1 h-15 w-15 object-contain"
                />
                <span className="mt-0.5 line-clamp-1 text-[11px] font-black text-[var(--wf-ink)]">
                  {getSpeciesZh(mon.speciesId, mon.name)}
                </span>
                <span className="text-[9px] font-bold text-[var(--wf-ink-muted)]">
                  {getNatureZh(mon.nature)}
                </span>
                <span className="font-pixel-num mt-0.5 text-[9.5px] font-black text-[#e0760c]">
                  IV {ivTotal}/186
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Individual Pokémon Inspection & PC Management Modal */}
      {selected && (() => {
        const dex = getDexSpeciesById(selected.speciesId);
        const ivTotal = getIvTotal(selected.ivs);
        const isStarter = preferredStarter === selected.speciesId;
        const isPartner = preferredPartner === selected.speciesId;
        const canRelease = (profile?.safariMons?.length ?? 0) > 1 && !selected.uid.startsWith('legacy-');

        return (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-[#0f172a]/55 p-3 backdrop-blur-[2px] md:items-center"
            onClick={() => setSelected(null)}
          >
            <div
              className="wf-panel w-full max-w-[410px] p-4 text-[var(--wf-ink)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ItemSprite itemKey={selected.pokeball || 'poke-ball'} className="h-5 w-5" />
                  <div>
                    <h3 className="text-base font-black text-[var(--wf-ink)]">
                      {selected.shiny ? '★ ' : ''}
                      {getSpeciesZh(selected.speciesId, selected.name)}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                      <span>性格：{getNatureZh(selected.nature)}</span>
                      {selected.ability && (
                        <>
                          <span>·</span>
                          <span>特性：{getAbilityZh(selected.ability, selected.ability)}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => battleAudio.playCry(selected.speciesId)}
                    className="wf-btn wf-btn-cyan h-8 w-8 !rounded-lg p-0"
                    aria-label="播放叫声"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="wf-btn wf-btn-slate h-8 w-8 !rounded-lg p-0"
                    aria-label="关闭"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="wf-card mt-3 flex items-center gap-3 p-2.5">
                <PokemonSprite
                  speciesId={selected.speciesId}
                  dexNum={selected.dexNum || undefined}
                  shiny={selected.shiny}
                  variant="sky-gen9"
                  className="h-20 w-20 shrink-0 object-contain"
                />
                <div className="flex flex-1 flex-col gap-1">
                  <div className="flex flex-wrap gap-1">
                    {(dex?.types ?? []).map((t) => (
                      <TypeBadge key={t} type={t} size="xs" />
                    ))}
                  </div>
                  <div className="font-pixel-num text-xs font-black text-[#e0760c]">
                    个体值总和：{ivTotal} / 186
                  </div>
                  {selected.caughtAt && (
                    <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      存入时间：{new Date(selected.caughtAt).toLocaleDateString()}
                    </div>
                  )}
                </div>
              </div>

              {/* Exact 6-Stat 0~31 IV Bars */}
              <div className="mt-3 flex flex-col gap-1.5">
                {IV_META.map((st) => {
                  const val = selected.ivs[st.key];
                  const pct = Math.round((val / 31) * 100);
                  const isMax = val >= 31;
                  return (
                    <div key={st.key} className="flex items-center gap-2 text-xs">
                      <span className="w-8 shrink-0 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                        {st.label}
                      </span>
                      <span
                        className={`font-pixel-num w-9 shrink-0 text-right text-[11px] font-black ${
                          isMax ? 'text-[#e0760c]' : 'text-[var(--wf-ink)]'
                        }`}
                      >
                        {isMax ? '31 V' : val}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                        <div
                          className={`h-full rounded-full ${isMax ? 'bg-[#ff9421]' : 'bg-[#1fc3b3]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {feedback && (
                <div className="mt-3 rounded-xl border border-[#99e6dc] bg-[#e6faf7] px-3 py-1.5 text-center text-xs font-black text-[#127a70]">
                  {feedback}
                </div>
              )}

              {/* PC Box Actions */}
              <div className="mt-3.5 flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy || isStarter}
                    onClick={() => handleSelectRole('starter', selected.speciesId)}
                    className={`wf-btn h-10 gap-1 text-xs ${
                      isStarter ? 'wf-btn-slate' : 'wf-btn-gold'
                    }`}
                  >
                    {isStarter ? <Check className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />}
                    <span>{isStarter ? '当前搭档' : '设为搭档'}</span>
                  </button>

                  {hasDaycarePartner ? (
                    <button
                      type="button"
                      disabled={busy || isStarter}
                      onClick={() =>
                        handleSelectRole('partner', isPartner ? '' : selected.speciesId)
                      }
                      className={`wf-btn h-10 gap-1 text-xs ${
                        isPartner ? 'wf-btn-slate' : 'wf-btn-cyan'
                      }`}
                    >
                      <span>{isPartner ? '取消培育搭档' : '设为培育搭档'}</span>
                    </button>
                  ) : (
                    <div className="wf-card flex h-10 items-center justify-center px-2 text-center text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      建培育屋解锁第 2 搭档
                    </div>
                  )}
                </div>

                {canRelease && !confirmRelease && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmRelease(true)}
                    className="wf-btn wf-btn-danger h-9 gap-1 text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>放生此个体</span>
                  </button>
                )}

                {canRelease && confirmRelease && (
                  <div className="wf-card border-[#fb7185] p-2.5 text-center">
                    <p className="text-[11px] font-bold text-[#be123c]">
                      确认放生？该个体将移出电脑，图鉴登录记录永久保留。
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmRelease(false)}
                        className="wf-btn wf-btn-slate h-8 text-xs"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRelease(selected)}
                        className="wf-btn wf-btn-danger h-8 text-xs"
                      >
                        确认放生
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
