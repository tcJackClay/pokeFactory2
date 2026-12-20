import { useEffect, useMemo, useState } from 'react';
import { getDexSpeciesById, getSpeciesTutorMoves } from '@rogue/battle-adapter/battle';
import { isLegendaryOrMythicalSpecies } from '@rogue/battle-adapter/dex';
import { getMoveDescZh, getMoveZh, getSpeciesZh, getTypeZh } from '@rogue/assets/client';
import {
  EVO_ITEMS_CATALOG,
  getHubShopDiscount,
  getMaxPartySize,
  getShopPriceMultiplier,
  hasHubUpgrade,
  NON_BERRY_HELD_ITEMS,
  RESTSTOP_DAYCARE_PHONE_PRICE,
  TM_CATALOG,
} from '@rogue/core';
import type { PlayerProfile, RunState } from '@rogue/shared';
import { BookOpen, Package, PhoneCall, Trash2 } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { MonPickerStrip } from './MonPickerStrip';
import { MoveOptionRow } from './MoveOptionRow';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { UniqueBadge } from './UniqueBadge';
import { NoticeBar, WfEmptyState, WfModal, WfSearchInput, WfSegment, type NoticeTone } from './WfUi';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';

interface ReststopServicesModalProps {
  profile: PlayerProfile;
  run: RunState;
  nodeId: string;
  reststopSubType?: string;
  allowPhone?: boolean;
  onRunUpdated: (run: RunState, profile?: PlayerProfile) => void;
  onClose: () => void;
}

export function ReststopServicesModal({
  profile,
  run,
  nodeId,
  reststopSubType = 'FULL',
  allowPhone = true,
  onRunUpdated,
  onClose,
}: ReststopServicesModalProps) {
  const isDaycare = reststopSubType === 'DAYCARE' || reststopSubType === 'FULL';
  const isBattle = reststopSubType === 'BATTLE' || reststopSubType === 'FULL';
  const phoneUnlocked = allowPhone && isDaycare && hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_phone');
  const courierAvailable = isDaycare;
  const tutorAvailable = isBattle;

  const availableTabs: Array<{ id: 'tutor' | 'phone' | 'courier'; label: string; activeTone: 'cyan' | 'emerald' | 'gold' }> = [];
  if (tutorAvailable) availableTabs.push({ id: 'tutor', label: '蛋/教学·忘招', activeTone: 'cyan' });
  if (courierAvailable) availableTabs.push({ id: 'courier', label: '道具快递', activeTone: 'gold' });
  if (phoneUnlocked) availableTabs.push({ id: 'phone', label: '培育屋电话', activeTone: 'emerald' });

  const [tab, setTab] = useState<'tutor' | 'phone' | 'courier'>(availableTabs[0]?.id ?? 'tutor');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; tone: NoticeTone } | null>(null);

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
        return {
          uid: rec.uid,
          id: rec.speciesId,
          dexNum: dex?.num ?? rec.dexNum ?? 0,
          zhName: getSpeciesZh(rec.speciesId, dex?.name ?? rec.name ?? rec.speciesId),
          shiny: Boolean(rec.shiny),
          uniqueMeta: rec.uniqueMeta,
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

  // Special + Egg Move Tutor & Move Deleter state
  const [selectedMonUid, setSelectedMonUid] = useState<string>(run.party[0]?.uid ?? '');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(0);
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);
  const [tutorQuery, setTutorQuery] = useState('');
  const activeMon = run.party.find((m) => m.uid === selectedMonUid) ?? run.party[0];
  const hubDiscount = getHubShopDiscount(profile.townDistricts, profile.hubUpgrades);
  const priceMult = getShopPriceMultiplier(run.activeCharms, run.activeCurses) * hubDiscount;
  const maxStageTier: 1 | 2 | 3 = run.stage <= 2 ? 1 : run.stage <= 4 ? 2 : 3;

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === tab)) {
      setTab(availableTabs[0].id);
    }
  }, [availableTabs, tab]);

  useEffect(() => {
    const moveCount = activeMon?.moves.length ?? 0;
    if (moveCount > 0 && selectedSlotIdx >= moveCount) {
      setSelectedSlotIdx(moveCount - 1);
    }
  }, [activeMon?.moves.length, selectedSlotIdx]);
  const tutorMoves = useMemo(() => {
    const raw = activeMon ? getSpeciesTutorMoves(activeMon) : [];
    const kw = tutorQuery.trim().toLowerCase();
    if (!kw) return raw;
    return raw.filter(
      (mv) =>
        getMoveZh(mv.id, mv.name).toLowerCase().includes(kw) ||
        mv.id.includes(kw) ||
        getTypeZh(mv.type).includes(kw)
    );
  }, [activeMon, tutorQuery]);

  // Item Courier state (GBA Rogue_Encounter_DayCare full-catalog order delivered at next Reststop)
  const [courierCat, setCourierCat] = useState<'held_item' | 'evo_item' | 'tm'>('held_item');
  const [courierQuery, setCourierQuery] = useState('');
  const courierUsed = Boolean(run.courierOrder || run.courierUsedNodes?.includes(nodeId));
  const courierItems = useMemo(() => {
    const kw = courierQuery.trim().toLowerCase();
    const raw =
      courierCat === 'evo_item'
        ? EVO_ITEMS_CATALOG.map((e) => ({
            key: e.id,
            spriteKey: e.id,
            nameZh: e.nameZh,
            descZh: e.descZh,
            price: Math.max(100, Math.round(e.price * priceMult)),
            tier: 1 as 1 | 2 | 3,
            ownedTm: false,
          }))
        : courierCat === 'tm'
          ? TM_CATALOG.map((t) => ({
              key: t.moveId,
              spriteKey: `tm-${(t.type || 'normal').toLowerCase()}`,
              nameZh: `${t.nameZh} [TM]`,
              descZh: t.descZh,
              price: Math.max(100, Math.round(t.price * priceMult)),
              tier: t.tier,
              ownedTm: (run.bag.tms?.[t.moveId] ?? 0) > 0,
            }))
          : NON_BERRY_HELD_ITEMS.map((h) => ({
              key: h.id,
              spriteKey: h.id,
              nameZh: h.nameZh,
              descZh: h.descZh,
              price: Math.max(100, Math.round(h.price * priceMult)),
              tier: h.tier,
              ownedTm: false,
            }));
    if (!kw) return raw;
    return raw.filter(
      (it) =>
        it.nameZh.toLowerCase().includes(kw) ||
        it.descZh.toLowerCase().includes(kw) ||
        it.key.includes(kw)
    );
  }, [courierCat, priceMult, courierQuery, run.bag.tms]);

  const handleCallDaycare = async (speciesId: string, monUid?: string) => {
    if (busy || phoneUsed) return;
    setBusy(true);
    setFeedback(null);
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
        setFeedback({ text: data.error || '呼叫培育屋失败', tone: 'error' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onRunUpdated(data.run, data.profile);
      setFeedback({ text: `已召唤 ${getSpeciesZh(speciesId, speciesId)}`, tone: 'success' });
    } catch {
      setFeedback({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleTutorLearn = async (moveId: string) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setFeedback(null);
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
        setFeedback({ text: data.error || '教学失败', tone: 'error' });
        return;
      }
      battleAudio.playHeal();
      onRunUpdated(data.run);
      setFeedback({ text: `已学会「${getMoveZh(moveId, moveId)}」`, tone: 'success' });
    } catch {
      setFeedback({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMove = async (slotIndex: number) => {
    if (busy || !activeMon || activeMon.moves.length <= 1) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/runs/${profile.id}/delete-move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, slotIndex }),
      });
      const data = (await res.json().catch(() => ({}))) as { run?: RunState; error?: string };
      if (!res.ok || !data.run) {
        setFeedback({ text: data.error || '忘招失败', tone: 'error' });
        return;
      }
      onRunUpdated(data.run);
      setFeedback({ text: '已遗忘该招式', tone: 'success' });
    } catch {
      setFeedback({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleCourierOrder = async (itemKey: string) => {
    if (busy || courierUsed) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/runs/${profile.id}/courier-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId, category: courierCat, itemKey }),
      });
      const data = (await res.json().catch(() => ({}))) as { run?: RunState; order?: { nameZh: string }; error?: string };
      if (!res.ok || !data.run) {
        setFeedback({ text: data.error || '下单失败', tone: 'error' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onRunUpdated(data.run);
      setFeedback({ text: `已订购「${data.order?.nameZh ?? itemKey}」，下个休息站自动签收！`, tone: 'success' });
    } catch {
      setFeedback({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <WfModal
      variant="sheet"
      onClose={onClose}
      panelClassName="h-[min(82dvh,620px)] max-h-[85dvh]"
      title={
        <>
          <span>休息站服务</span>
          <span className="font-pixel-num text-xs font-black text-[#e0760c]">₽{run.money}</span>
        </>
      }
    >

        {availableTabs.length > 1 && (
          <WfSegment
            size="sm"
            value={tab}
            onChange={(v) => {
              setTab(v);
              setFeedback(null);
            }}
            options={availableTabs}
            className="mb-2.5 shrink-0"
          />
        )}

        {feedback && (
          <NoticeBar tone={feedback.tone} variant="inline" className="mb-2 shrink-0">
            {feedback.text}
          </NoticeBar>
        )}

        {tab === 'phone' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
            <div className="flex shrink-0 items-center justify-between text-[11px] font-bold text-[var(--wf-ink-muted)]">
              <span className="flex items-center gap-1">
                <PhoneCall className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)]" />
                {phoneUsed ? '本站已使用' : `召唤 Lv.${Math.max(5, run.levelCap - 5)}`}
              </span>
              {!phoneUsed && <span className="font-pixel-num font-black text-[#e0760c]">₽{phoneCost}</span>}
            </div>

            {partyFull && !phoneUsed && (
              <div className="shrink-0 border-t border-[var(--wf-border-card)] pt-2">
                <div className="text-[11px] font-black text-[#e0760c]">选择替换队友</div>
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
              </div>
            )}

            {safariChoices.length > 9 && (
              <WfSearchInput
                value={safariQuery}
                onChange={setSafariQuery}
                placeholder={`搜索搭档 (${safariChoices.length})...`}
                className="shrink-0"
              />
            )}

            <div className="grid min-h-0 flex-1 grid-cols-3 content-start gap-2 overflow-y-auto pb-2">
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
                  return (
                    <button
                      key={sp.uid ?? sp.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleCallDaycare(sp.id, sp.uid)}
                      className="relative flex w-full min-w-0 flex-col items-center rounded-xl bg-[var(--wf-bg-card)] p-2 text-center active:scale-95 disabled:opacity-45"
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
                        variant="gen5"
                        className="h-12 w-12"
                      />
                      <span className="mt-1 inline-flex w-full items-center justify-center gap-0.5 truncate text-[11px] font-black text-[var(--wf-ink)]">
                        {sp.shiny && <ShinyIcon className="h-3 w-3 shrink-0" />}
                        <span className="truncate">{sp.zhName}</span>
                      </span>
                      {(legendLocked || speciesBlocked) && (
                        <span className="mt-0.5 rounded bg-rose-500/15 px-1 text-[8.5px] font-black text-rose-500">
                          {legendLocked ? '第5关解锁' : '同种限制'}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'courier' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
            <div className="flex shrink-0 items-center justify-between text-[11px] font-bold text-[var(--wf-ink-muted)]">
              <span className="flex items-center gap-1">
                <Package className="h-3.5 w-3.5 text-[#e0760c]" />
                {run.courierOrder
                  ? `待派送：${run.courierOrder.nameZh}（下站签收）`
                  : courierUsed
                    ? '本站已订购'
                    : '全目录订购，下个休息站自动签收'}
              </span>
            </div>

            <WfSegment
              size="sm"
              value={courierCat}
              onChange={(next) => {
                setCourierCat(next);
                setCourierQuery('');
              }}
              className="shrink-0"
              options={[
                { id: 'held_item', label: `携带物(${NON_BERRY_HELD_ITEMS.length})`, activeTone: 'gold' },
                { id: 'evo_item', label: '进化石', activeTone: 'emerald' },
                { id: 'tm', label: '永久TM', activeTone: 'cyan' },
              ]}
            />

            <WfSearchInput
              value={courierQuery}
              onChange={setCourierQuery}
              placeholder="搜道具名或效果（如 剩饭 / 讲究 / 披带 / 命玉）…"
              className="shrink-0"
            />

            <div className="min-h-0 flex-1 divide-y divide-[var(--wf-border-card)] overflow-y-auto pb-2">
              {courierItems.length === 0 ? (
                <WfEmptyState>没有匹配的快递道具</WfEmptyState>
              ) : (
                courierItems.map((it) => {
                  const stageLocked = it.tier > maxStageTier;
                  const disabled = busy || courierUsed || it.ownedTm || stageLocked || run.money < it.price;
                  return (
                    <div key={it.key} className="flex items-center justify-between gap-2 py-2 first:pt-0">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <ItemSprite itemKey={it.spriteKey} className="h-6 w-6 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-black text-[var(--wf-ink)]">{it.nameZh}</div>
                          <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">{it.descZh}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleCourierOrder(it.key)}
                        className={`wf-btn h-8 shrink-0 !rounded-lg px-2.5 text-[11px] ${
                          it.ownedTm || stageLocked ? 'wf-btn-slate' : 'wf-btn-gold'
                        }`}
                      >
                        {it.ownedTm
                          ? '已拥有'
                          : stageLocked
                            ? `第${it.tier === 2 ? 4 : 6}关`
                            : `₽${it.price}`}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'tutor' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
            <div className="flex shrink-0 items-center justify-between text-[11px] font-bold text-[var(--wf-ink-muted)]">
              <span className="flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5 text-[#0284c7]" />
                蛋招式 / 特殊教学 · 点垃圾桶可忘招
              </span>
            </div>

            <MonPickerStrip
              showSprite={false}
              items={run.party.map((m) => ({
                uid: m.uid,
                speciesId: m.speciesId,
                name: m.name,
                suffix: ` Lv.${m.level}`,
              }))}
              selectedUid={activeMon?.uid}
              onSelect={(uid) => {
                setSelectedMonUid(uid);
                setSelectedSlotIdx(0);
                setConfirmDeleteIdx(null);
              }}
            />

            {activeMon && (
              <div className="shrink-0">
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  {activeMon.moves.length < 4
                    ? '当前配招（还有空位将自动追加 / 右侧忘招）'
                    : '当前配招（点选替换位 / 右侧忘招）'}
                </div>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {activeMon.moves.map((mv, idx) => (
                    <div
                      key={mv.id + idx}
                      className={`flex items-center justify-between rounded-lg px-2 py-1 text-[11px] font-black transition ${
                        activeMon.moves.length >= 4 && selectedSlotIdx === idx
                          ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)] ring-2 ring-[color:var(--skin-accent)]'
                          : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedSlotIdx(idx)}
                        className="min-w-0 flex-1 truncate text-left"
                      >
                        {getMoveZh(mv.id, mv.name)}
                      </button>
                      {activeMon.moves.length > 1 && (
                        confirmDeleteIdx === idx ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setConfirmDeleteIdx(null);
                              void handleDeleteMove(idx);
                            }}
                            className="ml-1 shrink-0 rounded bg-rose-500 px-1.5 py-0.5 text-[9.5px] font-black text-white"
                          >
                            确认忘
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteIdx(idx)}
                            className="ml-1 text-rose-500 hover:text-rose-600"
                            title="遗忘招式"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <WfSearchInput
              value={tutorQuery}
              onChange={setTutorQuery}
              placeholder="搜蛋招/教学招式或属性…"
              className="shrink-0"
            />

            <div className="min-h-0 flex-1 divide-y divide-[var(--wf-border-card)] overflow-y-auto pb-2">
              {tutorMoves.length === 0 ? (
                <WfEmptyState>
                  暂无可教学的蛋/特殊招式（升级招式请在「整备」免费回忆）
                </WfEmptyState>
              ) : (
                tutorMoves.map((mv) => {
                  const cost = Math.max(100, Math.round(mv.price * priceMult));
                  const desc = getMoveDescZh(mv.id);
                  return (
                    <MoveOptionRow
                      key={mv.id}
                      nameZh={getMoveZh(mv.id, mv.name)}
                      badge={
                        <span className="shrink-0 rounded bg-[#0284c7]/15 px-1 text-[9px] font-black text-[#0284c7]">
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
                          onClick={() => handleTutorLearn(mv.id)}
                          className="wf-btn wf-btn-cyan h-8 shrink-0 !rounded-lg px-3 text-[11px]"
                        >
                          ₽{cost}
                        </button>
                      }
                    />
                  );
                })
              )}
            </div>
          </div>
        )}
    </WfModal>
  );
}
