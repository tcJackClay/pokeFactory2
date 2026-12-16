import { useMemo, useState } from 'react';
import { getDexSpeciesById, getMonRelearnableMoves } from '@rogue/battle-adapter';
import { getCategoryZh, getMoveZh, getSpeciesZh, getTypeZh } from '@rogue/assets';
import {
  getMaxPartySize,
  hasHubUpgrade,
  RESTSTOP_DAYCARE_PHONE_PRICE,
  RESTSTOP_MOVE_RELEARNER_PRICE,
} from '@rogue/core';
import type { PlayerProfile, RunState } from '@rogue/shared';
import { BookOpen, PhoneCall, X } from 'lucide-react';
import { PokemonSprite } from './PokemonSprite';
import { WfSegment } from './WfUi';
import { battleAudio } from '../utils/battleAudio';

interface ReststopServicesModalProps {
  profile: PlayerProfile;
  run: RunState;
  nodeId: string;
  allowPhone?: boolean;
  onRunUpdated: (run: RunState) => void;
  onClose: () => void;
}

export function ReststopServicesModal({
  profile,
  run,
  nodeId,
  allowPhone = true,
  onRunUpdated,
  onClose,
}: ReststopServicesModalProps) {
  const phoneUnlocked = allowPhone && hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_phone');
  const relearnUnlocked = hasHubUpgrade(profile.hubUpgrades, 'hub_move_relearner');
  const [tab, setTab] = useState<'phone' | 'relearn'>(phoneUnlocked ? 'phone' : 'relearn');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Daycare Phone state (unlocked via Town Daycare upgrade, remains paid in-run)
  const [replaceUid, setReplaceUid] = useState<string>('');
  const [safariQuery, setSafariQuery] = useState('');
  const phoneUsed = Boolean(run.daycarePhoneUsedNodes?.includes(nodeId));
  const phoneCost = RESTSTOP_DAYCARE_PHONE_PRICE;
  const maxParty = getMaxPartySize(run.activeCurses);
  const partyFull = run.party.length >= maxParty;

  const safariChoices = useMemo(() => {
    const pcMons = profile.safariMons ?? [];
    const ids = Array.from(
      new Set(pcMons.length > 0 ? pcMons.map((m) => m.speciesId) : (profile.safariSpeciesIds ?? []))
    );
    const shinySet = new Set([
      ...(profile.shinySafariSpeciesIds ?? []),
      ...pcMons.filter((m) => m.shiny).map((m) => m.speciesId),
    ]);
    return ids.map((id) => {
      const dex = getDexSpeciesById(id);
      return {
        id,
        dexNum: dex?.num ?? 0,
        zhName: getSpeciesZh(id, dex?.name ?? id),
        shiny: shinySet.has(id),
      };
    });
  }, [profile.safariSpeciesIds, profile.shinySafariSpeciesIds]);

  const filteredSafariChoices = useMemo(() => {
    const kw = safariQuery.trim().toLowerCase();
    return kw
      ? safariChoices.filter(
          (sp) => sp.zhName.toLowerCase().includes(kw) || sp.id.toLowerCase().includes(kw)
        )
      : safariChoices;
  }, [safariChoices, safariQuery]);

  // Move Relearner state (unlocked via Town Square Move Tutor upgrade, remains paid in-run)
  const [selectedMonUid, setSelectedMonUid] = useState<string>(run.party[0]?.uid ?? '');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(0);
  const relearnCost = RESTSTOP_MOVE_RELEARNER_PRICE;
  const activeMon = run.party.find((m) => m.uid === selectedMonUid) ?? run.party[0];
  const relearnableMoves = useMemo(
    () => (activeMon ? getMonRelearnableMoves(activeMon) : []),
    [activeMon]
  );

  const handleCallDaycare = async (speciesId: string) => {
    if (busy || phoneUsed) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/runs/${profile.id}/daycare-phone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId,
          speciesId,
          replaceMonUid: partyFull ? replaceUid : undefined,
        }),
      });
      const data = (await res.json()) as { run?: RunState; error?: string };
      if (!res.ok || !data.run) {
        setFeedback(data.error || '呼叫培育屋失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onRunUpdated(data.run);
      setFeedback(`已召唤 ${getSpeciesZh(speciesId, speciesId)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRelearn = async (moveId: string) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/runs/${profile.id}/relearn-move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monUid: activeMon.uid,
          moveId,
          replaceSlotIndex: selectedSlotIdx,
        }),
      });
      const data = (await res.json()) as { run?: RunState; error?: string };
      if (!res.ok || !data.run) {
        setFeedback(data.error || '招式回忆失败');
        return;
      }
      battleAudio.playHeal();
      onRunUpdated(data.run);
      setFeedback(`已回忆「${getMoveZh(moveId, moveId)}」`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="wf-panel flex max-h-[85dvh] w-full max-w-[430px] flex-col !rounded-b-none !rounded-t-3xl p-4 text-[var(--wf-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <h3 className="flex items-center gap-2 text-sm font-black text-[var(--wf-ink)]">
            <span>休息站服务</span>
            <span className="font-pixel-num text-xs font-black text-[#e0760c]">₽{run.money}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="wf-btn wf-btn-slate h-8 w-8 !rounded-lg p-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {phoneUnlocked && relearnUnlocked && (
          <WfSegment
            size="sm"
            value={tab}
            onChange={(v) => {
              setTab(v);
              setFeedback(null);
            }}
            options={[
              { id: 'phone', label: '培育屋电话', activeTone: 'emerald' },
              { id: 'relearn', label: '招式回忆', activeTone: 'cyan' },
            ]}
            className="mb-2.5"
          />
        )}

        {feedback && (
          <div className="mb-2 rounded-xl bg-[#1fc3b3]/15 px-3 py-1.5 text-xs font-black text-[var(--wf-mint-dark)]">
            {feedback}
          </div>
        )}

        {tab === 'phone' ? (
          <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto">
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--wf-ink-muted)]">
              <span className="flex items-center gap-1">
                <PhoneCall className="h-3.5 w-3.5 text-[#14998c]" />
                {phoneUsed ? '本站已使用' : `召唤 Lv.${Math.max(8, run.levelCap - 2)}`}
              </span>
              {!phoneUsed && (
                <span className="font-pixel-num font-black text-[#e0760c]">
                  ₽{phoneCost}
                </span>
              )}
            </div>

            {partyFull && !phoneUsed && (
              <div className="border-t border-[var(--wf-border-card)] pt-2">
                <div className="text-[11px] font-black text-[#e0760c]">选择替换队友</div>
                <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
                  {run.party.map((m) => (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => setReplaceUid(replaceUid === m.uid ? '' : m.uid)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-black ${
                        replaceUid === m.uid
                          ? 'wf-keep-white bg-[#ff9421] text-white'
                          : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
                      }`}
                    >
                      {getSpeciesZh(m.speciesId, m.name)} Lv.{m.level}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {safariChoices.length > 9 && (
              <input
                type="search"
                value={safariQuery}
                onChange={(e) => setSafariQuery(e.target.value)}
                placeholder={`搜索搭档 (${safariChoices.length})...`}
                className="h-8 w-full rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-semibold text-[var(--wf-ink)] outline-none focus:border-[#1fc3b3]"
              />
            )}

            {filteredSafariChoices.length === 0 ? (
              <div className="py-6 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                暂无可召唤搭档
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 pb-2">
                {filteredSafariChoices.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    disabled={phoneUsed || busy || (partyFull && !replaceUid) || run.money < phoneCost}
                    onClick={() => handleCallDaycare(sp.id)}
                    className="flex flex-col items-center rounded-xl bg-[var(--wf-bg-card)] p-2 text-center active:scale-95 disabled:opacity-40"
                  >
                    <PokemonSprite
                      speciesId={sp.id}
                      dexNum={sp.dexNum || undefined}
                      shiny={sp.shiny}
                      variant="gen5"
                      className="h-12 w-12"
                    />
                    <span className="mt-1 truncate text-[11px] font-black text-[var(--wf-ink)]">
                      {sp.shiny ? '★' : ''}
                      {sp.zhName}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto">
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--wf-ink-muted)]">
              <span className="flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5 text-[#0284c7]" />
                升级表招式
              </span>
              <span className="font-pixel-num font-black text-[#e0760c]">
                ₽{relearnCost}
              </span>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {run.party.map((m) => (
                <button
                  key={m.uid}
                  type="button"
                  onClick={() => {
                    setSelectedMonUid(m.uid);
                    setSelectedSlotIdx(0);
                  }}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-black ${
                    activeMon?.uid === m.uid
                      ? 'wf-keep-white bg-[#1fc3b3] text-white'
                      : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
                  }`}
                >
                  {getSpeciesZh(m.speciesId, m.name)} Lv.{m.level}
                </button>
              ))}
            </div>

            {activeMon && activeMon.moves.length >= 4 && (
              <div>
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">替换槽位</div>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {activeMon.moves.map((mv, idx) => (
                    <button
                      key={mv.id + idx}
                      type="button"
                      onClick={() => setSelectedSlotIdx(idx)}
                      className={`rounded-lg px-2 py-1.5 text-left text-[11px] font-black transition ${
                        selectedSlotIdx === idx
                          ? 'bg-[#e6faf7] text-[#128a7e] ring-2 ring-[#1fc3b3]'
                          : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
                      }`}
                    >
                      {getMoveZh(mv.id, mv.name)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="divide-y divide-[var(--wf-border-card)] pb-2">
              {relearnableMoves.length === 0 ? (
                <div className="py-6 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                  暂无可回忆招式
                </div>
              ) : (
                relearnableMoves.map((mv) => (
                  <div
                    key={mv.id}
                    className="flex items-center justify-between gap-2 py-2 first:pt-0"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black text-[var(--wf-ink)]">
                        {getMoveZh(mv.id, mv.name)}
                      </div>
                      <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                        {getTypeZh(mv.type)} · {getCategoryZh(mv.category)}{' '}
                        {mv.basePower > 0 ? `威 ${mv.basePower}` : ''} · PP {mv.maxPp}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || run.money < relearnCost}
                      onClick={() => handleRelearn(mv.id)}
                      className="wf-btn wf-btn-cyan h-8 shrink-0 !rounded-lg px-3 text-[11px]"
                    >
                      ₽{relearnCost}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
