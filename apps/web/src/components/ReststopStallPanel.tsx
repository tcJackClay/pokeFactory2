import { useEffect, useMemo, useState } from 'react';
import {
  getDexSpeciesById,
  getItemEvolutionsForMon,
  getSpeciesTutorMoves,
} from '@rogue/battle-adapter/battle';
import { isLegendaryOrMythicalSpecies } from '@rogue/battle-adapter/dex';
import { getMoveDescZh, getMoveZh, getNatureZh, getSpeciesZh, getTypeZh } from '@rogue/assets/client';
import {
  buildTutorExcludeSet,
  EVO_ITEMS_CATALOG,
  getHubShopDiscount,
  getMaxPartySize,
  getShopPriceMultiplier,
  NON_BERRY_HELD_ITEMS,
  RESTSTOP_DAYCARE_PHONE_PRICE,
  TM_CATALOG,
} from '@rogue/core';
import type { PlayerProfile, RunState } from '@rogue/shared';
import { Package, PhoneCall, Zap } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { MonPickerStrip } from './MonPickerStrip';
import { MoveOptionRow } from './MoveOptionRow';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { SkyCategoryBadge, TypeBadge } from './TypeBadge';
import { UniqueBadge } from './UniqueBadge';
import { WfEmptyState, WfSearchInput, WfSegment, type NoticeTone } from './WfUi';
import { SafariCapacityWarning } from './SafariDeparture';
import { returnsToSafari } from '../utils/safariDeparture';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';

export type ReststopStallKind = 'tutor' | 'courier' | 'phone';

interface ReststopStallPanelProps {
  profile: PlayerProfile;
  run: RunState;
  nodeId: string;
  stallKind: ReststopStallKind;
  selectedMonUid?: string;
  onRunUpdated: (run: RunState, profile?: PlayerProfile) => void;
  onFeedback: (text: string, tone: NoticeTone) => void;
}

export function ReststopStallPanel({
  profile,
  run,
  nodeId,
  stallKind,
  selectedMonUid: externalSelectedMonUid,
  onRunUpdated,
  onFeedback,
}: ReststopStallPanelProps) {
  const [busy, setBusy] = useState(false);

  // Daycare Phone state
  const [replaceUid, setReplaceUid] = useState<string>('');
  const [safariQuery, setSafariQuery] = useState('');
  const phoneUsed = Boolean(run.daycarePhoneUsedNodes?.includes(nodeId));
  const phoneCost = RESTSTOP_DAYCARE_PHONE_PRICE;
  const maxParty = getMaxPartySize(run.activeCurses);
  const partyFull = run.party.length >= maxParty;

  const safariChoices = useMemo(() => {
    const pcMons = profile.safariMons ?? [];
    if (pcMons.length > 0) {
      return pcMons.map((rec) => {
        const dex = getDexSpeciesById(rec.speciesId);
        const ivSum = rec.ivs
          ? rec.ivs.hp + rec.ivs.atk + rec.ivs.def + rec.ivs.spa + rec.ivs.spd + rec.ivs.spe
          : undefined;
        return {
          uid: rec.uid,
          id: rec.speciesId,
          dexNum: dex?.num ?? rec.dexNum ?? 0,
          zhName: getSpeciesZh(rec.speciesId, dex?.name ?? rec.name ?? rec.speciesId),
          shiny: Boolean(rec.shiny),
          uniqueMeta: rec.uniqueMeta,
          natureZh: rec.nature ? getNatureZh(rec.nature) : undefined,
          ivSum,
          isLegend: isLegendaryOrMythicalSpecies(rec.speciesId),
        };
      });
    }
    const ids = Array.from(new Set(profile.safariSpeciesIds ?? []));
    return ids.map((id) => {
      const dex = getDexSpeciesById(id);
      return {
        uid: undefined as string | undefined,
        id,
        dexNum: dex?.num ?? 0,
        zhName: getSpeciesZh(id, dex?.name ?? id),
        shiny: false,
        uniqueMeta: undefined,
        natureZh: undefined as string | undefined,
        ivSum: undefined as number | undefined,
        isLegend: isLegendaryOrMythicalSpecies(id),
      };
    });
  }, [profile.safariMons, profile.safariSpeciesIds]);

  const filteredSafariChoices = useMemo(() => {
    const kw = safariQuery.trim().toLowerCase();
    return kw
      ? safariChoices.filter(
          (sp) => sp.zhName.toLowerCase().includes(kw) || sp.id.toLowerCase().includes(kw)
        )
      : safariChoices;
  }, [safariChoices, safariQuery]);

  // Special + Egg Move Tutor state (target Pokémon driven directly by shared top RunHudHeader Party Strip)
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(0);
  const [tutorQuery, setTutorQuery] = useState('');
  const [confirmTutorId, setConfirmTutorId] = useState<string | null>(null);
  const [confirmCourierKey, setConfirmCourierKey] = useState<string | null>(null);
  const [confirmPhoneKey, setConfirmPhoneKey] = useState<string | null>(null);
  const activeMon =
    (externalSelectedMonUid ? run.party.find((m) => m.uid === externalSelectedMonUid) : undefined) ??
    run.party[0];
  const hubDiscount = getHubShopDiscount(profile.townDistricts, profile.hubUpgrades);
  const priceMult = getShopPriceMultiplier(run.activeCharms, run.activeCurses) * hubDiscount;
  const maxStageTier: 1 | 2 | 3 = run.stage <= 2 ? 1 : run.stage <= 4 ? 2 : 3;

  useEffect(() => {
    setSelectedSlotIdx(0);
    setConfirmTutorId(null);
  }, [activeMon?.uid]);

  useEffect(() => {
    const moveCount = activeMon?.moves.length ?? 0;
    if (moveCount > 0 && selectedSlotIdx >= moveCount) {
      setSelectedSlotIdx(moveCount - 1);
    }
  }, [activeMon?.moves.length, selectedSlotIdx]);

  const tutorMoves = useMemo(() => {
    const excludeSet = buildTutorExcludeSet(run.runTrPool);
    const raw = activeMon ? getSpeciesTutorMoves(activeMon, excludeSet, Boolean(run.patchMode)) : [];
    const kw = tutorQuery.trim().toLowerCase();
    if (!kw) return raw;
    return raw.filter(
      (mv) =>
        getMoveZh(mv.id, mv.name).toLowerCase().includes(kw) ||
        mv.id.includes(kw) ||
        getTypeZh(mv.type).includes(kw)
    );
  }, [activeMon, run.runTrPool, run.patchMode, tutorQuery]);

  // Item Courier state (GBA Rogue_Encounter_DayCare full-catalog order delivered at next Reststop)
  const [courierCat, setCourierCat] = useState<'held_item' | 'evo_item' | 'tm'>('held_item');
  const [courierQuery, setCourierQuery] = useState('');
  const courierUsed = Boolean(run.courierOrder || run.courierUsedNodes?.includes(nodeId));
  const partyEvoMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const mon of run.party) {
      const monZh = getSpeciesZh(mon.speciesId, mon.name);
      for (const pair of getItemEvolutionsForMon(mon.speciesId, Boolean(run.patchMode))) {
        const list = map.get(pair.itemId);
        if (list) {
          if (!list.includes(monZh)) list.push(monZh);
        } else {
          map.set(pair.itemId, [monZh]);
        }
      }
    }
    return map;
  }, [run.party, run.patchMode]);

  const courierItems = useMemo(() => {
    const kw = courierQuery.trim().toLowerCase();
    const raw =
      courierCat === 'evo_item'
        ? EVO_ITEMS_CATALOG.map((e) => {
            const fitNames = partyEvoMap.get(e.id);
            return {
              key: e.id,
              spriteKey: e.id,
              nameZh: e.nameZh,
              descZh: e.descZh,
              price: Math.max(100, Math.round(e.price * priceMult)),
              tier: 1 as 1 | 2 | 3,
              ownedTm: false,
              ownedQty: run.bag.evoItems?.[e.id] ?? 0,
              fitLabel:
                fitNames && fitNames.length > 0
                  ? fitNames.length === 1
                    ? `可进化·${fitNames[0]}`
                    : `可进化·${fitNames[0]}等${fitNames.length}只`
                  : undefined,
            };
          })
        : courierCat === 'tm'
          ? TM_CATALOG.map((t) => ({
              key: t.moveId,
              spriteKey: `tm-${(t.type || 'normal').toLowerCase()}`,
              nameZh: t.nameZh,
              descZh: t.descZh.replace(/（永久复用）$/, ''),
              price: Math.max(100, Math.round(t.price * priceMult)),
              tier: t.tier,
              ownedTm: (run.bag.tms?.[t.moveId] ?? 0) > 0,
              ownedQty: 0,
              fitLabel: undefined as string | undefined,
            }))
          : NON_BERRY_HELD_ITEMS.map((h) => ({
              key: h.id,
              spriteKey: h.id,
              nameZh: h.nameZh,
              descZh: h.descZh,
              price: Math.max(100, Math.round(h.price * priceMult)),
              tier: h.tier,
              ownedTm: false,
              ownedQty: run.bag.heldItems?.[h.id] ?? 0,
              fitLabel: undefined as string | undefined,
            }));
    const filtered = kw
      ? raw.filter(
          (it) =>
            it.nameZh.toLowerCase().includes(kw) ||
            it.descZh.toLowerCase().includes(kw) ||
            it.key.includes(kw)
        )
      : raw;
    return [...filtered].sort((a, b) => {
      const rank = (it: typeof a) => {
        if (it.tier > maxStageTier) return 30 + it.tier;
        if (it.ownedTm) return 20;
        if (it.fitLabel) return 0;
        return 10;
      };
      return rank(a) - rank(b);
    });
  }, [courierCat, priceMult, courierQuery, run.bag.tms, run.bag.heldItems, run.bag.evoItems, maxStageTier, partyEvoMap]);

  const handleCallDaycare = async (speciesId: string, monUid?: string) => {
    if (busy || phoneUsed) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/runs/${profile.id}/daycare-phone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId,
          speciesId,
          ...(monUid ? { monUid } : {}),
          replaceMonUid: partyFull ? replaceUid : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { run?: RunState; profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.run) {
        onFeedback(data.error || '呼叫培育屋失败', 'error');
        return;
      }
      battleAudio.playCaptureSuccess();
      onRunUpdated(data.run, data.profile);
      onFeedback(`已召唤 ${getSpeciesZh(speciesId, speciesId)}`, 'success');
    } catch {
      onFeedback('网络异常，请稍后重试', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTutorLearn = async (moveId: string) => {
    if (busy || !activeMon) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/runs/${profile.id}/tutor-move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId,
          monUid: activeMon.uid,
          moveId,
          replaceSlotIndex: selectedSlotIdx,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { run?: RunState; error?: string };
      if (!res.ok || !data.run) {
        onFeedback(data.error || '教学失败', 'error');
        return;
      }
      battleAudio.playHeal();
      onRunUpdated(data.run);
      onFeedback(`已学会「${getMoveZh(moveId, moveId)}」`, 'success');
    } catch {
      onFeedback('网络异常，请稍后重试', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCourierOrder = async (itemKey: string) => {
    if (busy || courierUsed) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/runs/${profile.id}/courier-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId, category: courierCat, itemKey }),
      });
      const data = (await res.json().catch(() => ({}))) as { run?: RunState; order?: { nameZh: string }; error?: string };
      if (!res.ok || !data.run) {
        onFeedback(data.error || '下单失败', 'error');
        return;
      }
      battleAudio.playCaptureSuccess();
      onRunUpdated(data.run);
      onFeedback(`已订购「${data.order?.nameZh ?? itemKey}」`, 'success');
    } catch {
      onFeedback('网络异常，请稍后重试', 'error');
    } finally {
      setBusy(false);
    }
  };

  const selectedReplaceMon = replaceUid ? run.party.find((m) => m.uid === replaceUid) : undefined;

  if (stallKind === 'phone') {
    return (
      <div className="wf-panel flex flex-col gap-2.5 p-3">
        <div className="flex items-center justify-between text-[11px] font-bold text-[var(--wf-ink-muted)]">
          <span className="flex items-center gap-1">
            <PhoneCall className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)]" />
            {phoneUsed ? '本站已使用' : `召唤 Lv.${Math.max(5, run.levelCap - 5)}`}
          </span>
          {!phoneUsed && <span className="font-pixel-num font-black text-[#c2410c] dark:text-[#fdba74]">₽{phoneCost}</span>}
        </div>

        {partyFull && !phoneUsed && (
          <div className="border-t border-[var(--wf-border-card)] pt-2">
            <div className="flex items-center justify-between gap-2 text-[11px] font-black">
              <span className="text-[#c2410c] dark:text-[#fdba74]">选择替换队友</span>
              {selectedReplaceMon && (
                <span className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  将替换 {getSpeciesZh(selectedReplaceMon.speciesId, selectedReplaceMon.name)}
                </span>
              )}
            </div>
            <MonPickerStrip
              className="mt-1.5"
              showSprite={false}
              activeTone="gold"
              items={run.party.map((m) => ({
                uid: m.uid,
                speciesId: m.speciesId,
                name: m.name,
                suffix: ` Lv.${m.level}`,
              }))}
              selectedUid={replaceUid}
              onSelect={(uid) => setReplaceUid(replaceUid === uid ? '' : uid)}
            />
            {selectedReplaceMon && returnsToSafari(run, selectedReplaceMon) && (
              <SafariCapacityWarning profile={profile} legendary={isLegendaryOrMythicalSpecies(selectedReplaceMon.speciesId)} />
            )}
          </div>
        )}

        {safariChoices.length > 9 && (
          <WfSearchInput
            value={safariQuery}
            onChange={setSafariQuery}
            placeholder={`搜索搭档 · ${safariChoices.length}`}
          />
        )}

        <div className="grid grid-cols-3 content-start gap-2">
          {filteredSafariChoices.length === 0 ? (
            <div className="col-span-3">
              <WfEmptyState>未找到匹配的永久搭档</WfEmptyState>
            </div>
          ) : (
            filteredSafariChoices.map((sp) => {
              const legendLocked = sp.isLegend && run.stage < 4;
              const speciesBlocked = Boolean(
                run.activeCurses?.includes('curse_species_clause') &&
                  run.party.some((m) => m.speciesId === sp.id && m.uid !== replaceUid)
              );
              const disabled =
                phoneUsed ||
                busy ||
                (partyFull && !replaceUid) ||
                run.money < phoneCost ||
                legendLocked ||
                speciesBlocked;
              const choiceKey = sp.uid ?? sp.id;
              const isConfirmingPhone = confirmPhoneKey === choiceKey;
              return (
                <button
                  key={choiceKey}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (!isConfirmingPhone) {
                      setConfirmPhoneKey(choiceKey);
                      return;
                    }
                    setConfirmPhoneKey(null);
                    void handleCallDaycare(sp.id, sp.uid);
                  }}
                  className={`relative flex w-full min-w-0 flex-col items-center rounded-xl p-2 text-center transition active:scale-95 disabled:opacity-45 ${
                    isConfirmingPhone
                      ? 'bg-[#ff9421]/18 ring-2 ring-[#ff9421]'
                      : 'bg-[var(--wf-bg-card)]'
                  }`}
                >
                  {sp.uniqueMeta && (
                    <UniqueBadge
                      rarity={sp.uniqueMeta.rarity}
                      iconOnly
                      compact
                      className="absolute right-1.5 top-1.5"
                    />
                  )}
                  <PokemonSprite
                    speciesId={sp.id}
                    dexNum={sp.dexNum || undefined}
                    shiny={sp.shiny}
                    costumeId={sp.uniqueMeta?.exoticTemplateId}
                    variant="gen5"
                    className="h-12 w-12"
                  />
                  <span className="mt-1 inline-flex w-full items-center justify-center gap-0.5 truncate text-[11px] font-black text-[var(--wf-ink)]">
                    {sp.shiny && <ShinyIcon className="h-3 w-3 shrink-0" />}
                    <span className="truncate">{isConfirmingPhone ? `确认 ₽${phoneCost}` : sp.zhName}</span>
                  </span>
                  {(sp.natureZh || sp.ivSum !== undefined) && (
                    <span className="mt-0.5 w-full truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      {[sp.natureZh, sp.ivSum !== undefined ? `IV ${sp.ivSum}` : undefined].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  {(legendLocked || speciesBlocked) && (
                    <span className="mt-0.5 rounded bg-rose-500/15 px-1 text-[10px] font-black text-rose-600 dark:text-rose-400">
                      {legendLocked ? '第5关解锁' : '同种限制'}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  if (stallKind === 'courier') {
    return (
      <div className="wf-panel flex flex-col gap-2.5 p-3">
        <div className="flex items-center justify-between text-[11px] font-bold text-[var(--wf-ink-muted)]">
          <span className="flex items-center gap-1">
            <Package className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)]" />
            {run.courierOrder
              ? `待派送：${run.courierOrder.nameZh} · 下站签收`
              : courierUsed
                ? '本站已订购'
                : '下单后下站签收'}
          </span>
        </div>

        <WfSegment
          size="sm"
          value={courierCat}
          onChange={(next) => {
            setCourierCat(next);
            setCourierQuery('');
            setConfirmCourierKey(null);
          }}
          options={[
            { id: 'held_item', label: '携带物', badge: NON_BERRY_HELD_ITEMS.length, activeTone: 'cyan' },
            { id: 'evo_item', label: '进化石', activeTone: 'cyan' },
            { id: 'tm', label: '永久TM', activeTone: 'cyan' },
          ]}
        />

        <WfSearchInput
          value={courierQuery}
          onChange={setCourierQuery}
          placeholder="搜道具名或效果..."
        />

        <div className="divide-y divide-[var(--wf-border-card)]">
          {courierItems.length === 0 ? (
            <WfEmptyState>没有匹配的快递道具</WfEmptyState>
          ) : (
            courierItems.map((it) => {
              const stageLocked = it.tier > maxStageTier;
              const disabled = busy || courierUsed || it.ownedTm || stageLocked || run.money < it.price;
              return (
                <div key={it.key} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <ItemSprite itemKey={it.spriteKey} className="h-6 w-6 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="truncate text-xs font-black text-[var(--wf-ink)]">{it.nameZh}</span>
                        {it.fitLabel && (
                          <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-black leading-none text-emerald-700 dark:text-emerald-300">
                            {it.fitLabel}
                          </span>
                        )}
                        {it.ownedQty > 0 && (
                          <span className="font-pixel-num shrink-0 rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9px] font-bold leading-none text-[var(--wf-ink-muted)]">
                            持有×{it.ownedQty}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-[10px] font-bold leading-snug text-[var(--wf-ink-muted)]">{it.descZh}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (confirmCourierKey !== it.key) {
                        setConfirmCourierKey(it.key);
                        return;
                      }
                      setConfirmCourierKey(null);
                      void handleCourierOrder(it.key);
                    }}
                    className={`wf-btn h-8 shrink-0 !rounded-lg px-2.5 text-[11px] ${
                      it.ownedTm || stageLocked
                        ? 'wf-btn-slate'
                        : confirmCourierKey === it.key
                          ? 'wf-btn-gold'
                          : 'wf-btn-cyan'
                    }`}
                  >
                    {it.ownedTm
                      ? '已拥有'
                      : stageLocked
                        ? `第${it.tier === 2 ? 4 : 6}关`
                        : confirmCourierKey === it.key
                          ? `确认 ₽${it.price}`
                          : `₽${it.price}`}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="wf-panel flex flex-col gap-2.5 p-3">
      {activeMon && (
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-black text-[var(--wf-ink)]">
              <span className="truncate">{getSpeciesZh(activeMon.speciesId, activeMon.name)}</span>
              <span className="font-pixel-num text-[10px] text-[color:var(--skin-accent-strong)]">
                Lv.{activeMon.level}
              </span>
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            {activeMon.moves.map((mv, idx) => {
              const willReplace = activeMon.moves.length >= 4 && selectedSlotIdx === idx;
              return (
                <button
                  key={mv.id + idx}
                  type="button"
                  aria-pressed={willReplace}
                  onClick={() => {
                    setSelectedSlotIdx(idx);
                    setConfirmTutorId(null);
                  }}
                  className={`flex min-w-0 flex-col rounded-lg px-2 py-1.5 text-left text-[var(--wf-ink-muted)] transition active:scale-[0.98] ${
                    willReplace
                      ? 'bg-[color:var(--skin-accent)]/12 ring-2 ring-[color:var(--skin-accent)]'
                      : 'bg-[var(--wf-bg-card)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-black text-[var(--wf-ink)]">
                    <span className="flex min-w-0 items-center gap-1">
                      <TypeBadge type={mv.type} size="xs" iconOnly />
                      <span className="truncate">{getMoveZh(mv.id, mv.name)}</span>
                    </span>
                    {willReplace && (
                      <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/20 px-1 py-[1px] text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                        替换
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    <SkyCategoryBadge category={mv.category} size="xs" />
                    {mv.basePower > 0 && (
                      <span className="font-pixel-num inline-flex items-center gap-0.5 text-[var(--wf-ink)]">
                        <Zap className="h-2.5 w-2.5 text-[#f59e0b]" aria-label="威力" />
                        {mv.basePower}
                      </span>
                    )}
                    <span className="font-pixel-num">PP {mv.maxPp}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <WfSearchInput
        value={tutorQuery}
        onChange={(q) => {
          setTutorQuery(q);
          setConfirmTutorId(null);
        }}
        placeholder="搜招式或属性…"
      />

      <div className="divide-y divide-[var(--wf-border-card)]">
        {tutorMoves.length === 0 ? (
          <WfEmptyState>暂无可教学招式</WfEmptyState>
        ) : (
          tutorMoves.map((mv) => {
            const cost = Math.max(100, Math.round(mv.price * priceMult));
            const desc = getMoveDescZh(mv.id);
            const isConfirming = confirmTutorId === mv.id;
            const replaceSlotMove = activeMon && activeMon.moves.length >= 4 ? activeMon.moves[selectedSlotIdx] : null;
            return (
              <MoveOptionRow
                key={mv.id}
                nameZh={getMoveZh(mv.id, mv.name)}
                badge={
                  <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/15 px-1 text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                    {mv.source === 'egg' ? '蛋招' : '教学'}
                  </span>
                }
                type={mv.type}
                category={mv.category}
                power={mv.basePower}
                pp={mv.maxPp}
                desc={desc}
                action={
                  <button
                    type="button"
                    disabled={busy || run.money < cost}
                    onClick={() => {
                      if (!isConfirming) {
                        setConfirmTutorId(mv.id);
                        return;
                      }
                      setConfirmTutorId(null);
                      void handleTutorLearn(mv.id);
                    }}
                    className={`wf-btn h-8 shrink-0 !rounded-lg px-2.5 text-[11px] ${
                      isConfirming ? 'wf-btn-gold' : 'wf-btn-cyan'
                    }`}
                  >
                    {isConfirming
                      ? replaceSlotMove
                        ? `替${getMoveZh(replaceSlotMove.id, replaceSlotMove.name).slice(0, 3)} ₽${cost}`
                        : `确认 ₽${cost}`
                      : `₽${cost}`}
                  </button>
                }
              />
            );
          })
        )}
      </div>
    </div>
  );
}
