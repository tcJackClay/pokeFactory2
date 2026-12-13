import { useMemo, useState } from 'react';
import { getDexSpeciesById, getMonRelearnableMoves } from '@rogue/battle-adapter';
import { getCategoryZh, getMoveZh, getSpeciesZh, getTypeZh } from '@rogue/assets';
import { getMaxPartySize, hasHubUpgrade } from '@rogue/core';
import type { PlayerProfile, RunState } from '@rogue/shared';
import { BookOpen, PhoneCall, X } from 'lucide-react';
import { PokemonSprite } from './PokemonSprite';
import { battleAudio } from '../utils/battleAudio';

const FALLBACK_SAFARI = ['treecko', 'torchic', 'mudkip', 'pikachu', 'eevee', 'riolu'];

interface ReststopServicesModalProps {
  profile: PlayerProfile;
  run: RunState;
  nodeId: string;
  onRunUpdated: (run: RunState) => void;
  onClose: () => void;
}

export function ReststopServicesModal({
  profile,
  run,
  nodeId,
  onRunUpdated,
  onClose,
}: ReststopServicesModalProps) {
  const [tab, setTab] = useState<'phone' | 'relearn'>('phone');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Daycare Phone state
  const [replaceUid, setReplaceUid] = useState<string>('');
  const phoneUsed = Boolean(run.daycarePhoneUsedNodes?.includes(nodeId));
  const freePhone = hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_phone');
  const phoneCost = freePhone ? 0 : 600;
  const maxParty = getMaxPartySize(run.activeCurses);
  const partyFull = run.party.length >= maxParty;

  const safariChoices = useMemo(() => {
    const ids = Array.from(new Set([...FALLBACK_SAFARI, ...(profile.safariSpeciesIds ?? [])]));
    const shinySet = new Set(profile.shinySafariSpeciesIds ?? []);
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

  // Move Relearner state
  const [selectedMonUid, setSelectedMonUid] = useState<string>(run.party[0]?.uid ?? '');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(0);
  const freeRelearn = hasHubUpgrade(profile.hubUpgrades, 'hub_move_relearner');
  const relearnCost = freeRelearn ? 0 : 300;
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
      setFeedback(`已成功召唤 ${getSpeciesZh(speciesId, speciesId)} 加入队伍！`);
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
      setFeedback(`已让 ${getSpeciesZh(activeMon.speciesId, activeMon.name)} 回忆「${getMoveZh(moveId, moveId)}」！`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-[430px] flex-col rounded-t-3xl border-t border-[var(--ui-border-strong)] bg-[var(--ui-surface)] p-4 text-[var(--ui-text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-2">
          <h3 className="text-sm font-black text-[var(--ui-text)]">休息站服务 · ₽{run.money}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-inset)] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('phone');
              setFeedback(null);
            }}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
              tab === 'phone' ? 'theme-keep-dark bg-emerald-500 text-slate-950' : 'text-[var(--ui-text-secondary)]'
            }`}
          >
            <PhoneCall className="h-3.5 w-3.5" />
            培育屋电话
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('relearn');
              setFeedback(null);
            }}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
              tab === 'relearn' ? 'theme-keep-dark bg-sky-500 text-slate-950' : 'text-[var(--ui-text-secondary)]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            招式回忆
          </button>
        </div>

        {feedback && (
          <div className="mb-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-3 py-1.5 text-xs font-bold text-emerald-500">
            {feedback}
          </div>
        )}

        {tab === 'phone' ? (
          <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto">
            <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-inset)] p-2.5 text-[11px] text-[var(--ui-text-secondary)]">
              {phoneUsed ? (
                <span className="font-bold text-amber-500">本站已使用过电话，下一休息站自动充能。</span>
              ) : (
                <span>
                  召唤 1 只 Lv.{Math.max(8, run.levelCap - 2)} 原野区伙伴入队（
                  {freePhone ? (
                    <strong className="text-emerald-500">无线电话 · 免费</strong>
                  ) : (
                    <strong className="text-amber-500">₽{phoneCost}</strong>
                  )}
                  ）。
                </span>
              )}
            </div>

            {partyFull && !phoneUsed && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5">
                <div className="text-[11px] font-bold text-amber-500">选择要替换的队友：</div>
                <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
                  {run.party.map((m) => (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => setReplaceUid(replaceUid === m.uid ? '' : m.uid)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        replaceUid === m.uid
                          ? 'theme-keep-dark bg-amber-400 text-slate-950'
                          : 'border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]'
                      }`}
                    >
                      {getSpeciesZh(m.speciesId, m.name)} Lv.{m.level}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 pb-2">
              {safariChoices.slice(0, 24).map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  disabled={phoneUsed || busy || (partyFull && !replaceUid) || run.money < phoneCost}
                  onClick={() => handleCallDaycare(sp.id)}
                  className="flex flex-col items-center rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-2 text-center active:opacity-80 disabled:opacity-40"
                >
                  <PokemonSprite
                    speciesId={sp.id}
                    dexNum={sp.dexNum || undefined}
                    shiny={sp.shiny}
                    variant="gen5"
                    className="h-12 w-12"
                  />
                  <span className="mt-1 truncate text-[11px] font-bold text-[var(--ui-text)]">
                    {sp.shiny ? '★' : ''}
                    {sp.zhName}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto">
            <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-inset)] p-2.5 text-[11px] text-[var(--ui-text-secondary)]">
              从升级表重学已错过招式（
              {freeRelearn ? (
                <strong className="text-emerald-500">免费</strong>
              ) : (
                <strong className="text-amber-500">₽{relearnCost}</strong>
              )}
              ）。
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {run.party.map((m) => (
                <button
                  key={m.uid}
                  type="button"
                  onClick={() => setSelectedMonUid(m.uid)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    activeMon?.uid === m.uid
                      ? 'theme-keep-dark bg-sky-500 text-slate-950'
                      : 'border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]'
                  }`}
                >
                  {getSpeciesZh(m.speciesId, m.name)} Lv.{m.level}
                </button>
              ))}
            </div>

            {activeMon && activeMon.moves.length >= 4 && (
              <div>
                <div className="text-[10px] font-bold text-[var(--ui-text-muted)]">选择替换招式：</div>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {activeMon.moves.map((mv, idx) => (
                    <button
                      key={mv.id + idx}
                      type="button"
                      onClick={() => setSelectedSlotIdx(idx)}
                      className={`rounded-lg border px-2 py-1 text-left text-[11px] font-bold ${
                        selectedSlotIdx === idx
                          ? 'border-sky-400 bg-sky-500/15 text-[var(--ui-text)]'
                          : 'border-[var(--ui-border)] bg-[var(--ui-surface-inset)] text-[var(--ui-text-secondary)]'
                      }`}
                    >
                      {getMoveZh(mv.id, mv.name)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5 pb-2">
              {relearnableMoves.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--ui-border)] py-6 text-center text-xs text-[var(--ui-text-muted)]">
                  当前等级暂无可回忆招式
                </div>
              ) : (
                relearnableMoves.map((mv) => (
                  <div
                    key={mv.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-[var(--ui-text)]">
                        {getMoveZh(mv.id, mv.name)}
                      </div>
                      <div className="text-[10px] text-[var(--ui-text-muted)]">
                        {getTypeZh(mv.type)} · {getCategoryZh(mv.category)}{' '}
                        {mv.basePower > 0 ? `威力 ${mv.basePower}` : ''} · PP {mv.maxPp}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || run.money < relearnCost}
                      onClick={() => handleRelearn(mv.id)}
                      className="h-8 shrink-0 rounded-lg bg-sky-500 px-3 text-[11px] font-extrabold text-slate-950 active:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      {freeRelearn ? '免费回忆' : `₽${relearnCost}`}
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
