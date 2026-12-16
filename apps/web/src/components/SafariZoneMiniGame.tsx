import { useState } from 'react';
import { getSpeciesZh } from '@rogue/assets';
import {
  hasHubUpgrade,
  SAFARI_BALL_BUY_PRICE,
  SAFARI_MAX_BALLS,
} from '@rogue/core';
import type { PlayerProfile, SafariZoneArea } from '@rogue/shared';
import { Lock, RefreshCw, Sparkles } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { battleAudio } from '../utils/battleAudio';

interface SafariZoneMiniGameProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onGoPcBox: () => void;
}

export function SafariZoneMiniGame({
  profile,
  onProfileUpdated,
  onGoPcBox,
}: SafariZoneMiniGameProps) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const hasLegendsCave = hasHubUpgrade(profile.hubUpgrades, 'hub_safari_legends');
  const session = profile.safariSession;
  const activeArea: SafariZoneArea = session?.area ?? 'grass';
  const roamers = session?.roamers ?? [];
  const enc = session?.activeEncounter ?? null;
  const balls = profile.safariBalls ?? 0;
  const highIvBlocks = profile.pokeblocks?.highIv ?? 0;
  const shinyBlocks = profile.pokeblocks?.shiny ?? 0;

  const callSafariApi = async (
    endpoint: string,
    body: Record<string, unknown>,
    sound?: 'catch' | 'heal'
  ) => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/safari/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setErr(data.error || '操作失败');
        return;
      }
      if (sound === 'catch') battleAudio.playCaptureSuccess();
      else if (sound === 'heal') battleAudio.playHeal();
      onProfileUpdated(data.profile);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      {/* Top Bar: Area switcher + Safari Balls + quick buy */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--wf-border-card)] pb-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => callSafariApi('refresh', { area: 'grass' })}
            className={`rounded-lg px-2 py-1 text-[10.5px] font-black transition ${
              activeArea === 'grass'
                ? 'wf-keep-white bg-[#1fc3b3] text-white'
                : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
            }`}
          >
            原野草丛
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!hasLegendsCave) {
                setErr('需在上方切换「升级」建造「传说洞窟」');
                return;
              }
              void callSafariApi('refresh', { area: 'legends_cave' });
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-black transition ${
              !hasLegendsCave
                ? 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-60'
                : activeArea === 'legends_cave'
                  ? 'wf-keep-white bg-[#ff9421] text-white'
                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
            }`}
          >
            {!hasLegendsCave && <Lock className="h-2.5 w-2.5" />}
            传说洞窟
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-pixel-num inline-flex items-center gap-1 text-[11px] font-black text-[var(--wf-ink)]">
            <ItemSprite itemKey="pokeball" className="h-4 w-4" />
            {balls}/{SAFARI_MAX_BALLS}
          </span>
          {balls < SAFARI_MAX_BALLS && (
            <button
              type="button"
              disabled={busy || profile.money < SAFARI_BALL_BUY_PRICE}
              onClick={() => callSafariApi('buy-balls', { quantity: 1 }, 'heal')}
              className="wf-btn wf-btn-gold h-6 !rounded-md px-2 text-[10px]"
            >
              +1球 ₽{SAFARI_BALL_BUY_PRICE}
            </button>
          )}
        </div>
      </div>

      {err && (
        <div className="rounded-lg bg-rose-500/12 px-2.5 py-1 text-[10.5px] font-bold text-rose-600">
          {err}
        </div>
      )}

      {/* Active Encounter vs Roaming Selection */}
      {enc && enc.status === 'ACTIVE' ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <PokemonSprite
              speciesId={enc.speciesId}
              dexNum={enc.dexNum}
              shiny={enc.shiny}
              variant="gen5"
              className="h-16 w-16 shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                  {enc.shiny && <span className="mr-0.5 text-[#f59e0b]">★</span>}
                  {getSpeciesZh(enc.speciesId, enc.name)}
                </span>
                <span className="font-pixel-num shrink-0 rounded-full bg-[#1fc3b3]/15 px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
                  保底 {enc.guaranteedBestIvs}V
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] font-black">
                <div>
                  <div className="flex justify-between">
                    <span className="text-[var(--wf-ink-muted)]">捕获率</span>
                    <span className="font-pixel-num text-[#128a7e]">{enc.catchRate}%</span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                    <div
                      className="h-full rounded-full bg-[#1fc3b3] transition-all"
                      style={{ width: `${enc.catchRate}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between">
                    <span className="text-[var(--wf-ink-muted)]">警惕度</span>
                    <span
                      className={`font-pixel-num ${
                        enc.alertness >= 60 ? 'text-rose-500' : 'text-[#e0760c]'
                      }`}
                    >
                      {enc.alertness}%
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        enc.alertness >= 60 ? 'bg-rose-500' : 'bg-[#ff9421]'
                      }`}
                      style={{ width: `${enc.alertness}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="text-[11px] font-bold text-[var(--wf-ink-muted)]">{enc.lastLogZh}</p>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={busy || balls <= 0}
              onClick={() => callSafariApi('action', { action: 'ball' }, 'catch')}
              className="wf-btn wf-btn-emerald h-9 gap-1.5 !rounded-xl text-xs"
            >
              <ItemSprite itemKey="pokeball" className="h-4 w-4" />
              <span>扔原野球 ({balls})</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => callSafariApi('action', { action: 'mud' })}
              className="wf-btn wf-btn-gold h-9 !rounded-xl text-xs"
            >
              丢泥巴 (+捕获)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => callSafariApi('action', { action: 'bait' }, 'heal')}
              className="wf-btn wf-btn-cyan h-8 !rounded-xl text-[11px]"
            >
              树果诱饵 (-警惕)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => callSafariApi('action', { action: 'flee' })}
              className="wf-btn wf-btn-slate h-8 !rounded-xl text-[11px]"
            >
              返回草丛
            </button>
          </div>

          {(highIvBlocks > 0 || shinyBlocks > 0) && (
            <div className="flex items-center gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
              {highIvBlocks > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => callSafariApi('action', { action: 'block_high_iv' }, 'heal')}
                  className="wf-btn wf-btn-cyan h-7 flex-1 gap-1 !rounded-lg text-[10.5px]"
                >
                  <Sparkles className="h-3 w-3" />
                  投高V方块 ×{highIvBlocks}
                </button>
              )}
              {shinyBlocks > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => callSafariApi('action', { action: 'block_shiny' }, 'heal')}
                  className="wf-btn wf-btn-gold h-7 flex-1 gap-1 !rounded-lg text-[10.5px]"
                >
                  <Sparkles className="h-3 w-3" />
                  投闪光方块 ×{shinyBlocks}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {enc && enc.status !== 'ACTIVE' && (
            <div
              className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold ${
                enc.status === 'CAUGHT'
                  ? 'bg-[#1fc3b3]/15 text-[#128a7e]'
                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
              }`}
            >
              <span className="min-w-0 flex-1">{enc.lastLogZh}</span>
              {enc.status === 'CAUGHT' && (
                <button
                  type="button"
                  onClick={onGoPcBox}
                  className="shrink-0 font-black text-[#0284c7]"
                >
                  看电脑 →
                </button>
              )}
            </div>
          )}

          {roamers.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-2 text-center">
              <span className="text-[11px] font-bold text-[var(--wf-ink-muted)]">
                点击探索刷出 3 只漫游宝可梦（含高V/闪光机会）
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => callSafariApi('refresh', { area: activeArea })}
                className="wf-btn wf-btn-emerald h-9 gap-1.5 px-4 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                进入{activeArea === 'legends_cave' ? '传说洞窟' : '原野草丛'}
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                {roamers.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    disabled={busy}
                    onClick={() => callSafariApi('encounter', { roamId: r.id })}
                    className="flex flex-col items-center rounded-xl bg-[var(--wf-bg-card)] px-1.5 py-2 text-center transition active:scale-95"
                  >
                    <PokemonSprite
                      speciesId={r.speciesId}
                      dexNum={r.dexNum}
                      shiny={r.shiny}
                      variant="gen5"
                      className="h-12 w-12"
                    />
                    <span className="mt-0.5 max-w-full truncate text-[11px] font-black text-[var(--wf-ink)]">
                      {r.shiny && <span className="text-[#f59e0b]">★</span>}
                      {getSpeciesZh(r.speciesId, r.name)}
                    </span>
                    <span className="font-pixel-num text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                      {r.rarity === 'legendary'
                        ? '传说'
                        : r.rarity === 'pseudo'
                          ? '准神'
                          : `${r.baseCatchRate}%`}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => callSafariApi('refresh', { area: activeArea })}
                  className="wf-btn wf-btn-slate h-7 gap-1 !rounded-lg px-2.5 text-[10.5px]"
                >
                  <RefreshCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} />
                  换一批草丛
                </button>
                <button
                  type="button"
                  onClick={onGoPcBox}
                  className="text-[11px] font-black text-[#14998c]"
                >
                  电脑编队 →
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
