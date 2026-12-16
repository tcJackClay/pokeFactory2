import { useState } from 'react';
import { getSpeciesZh } from '@rogue/assets';
import {
  BAKERY_TREATS_CATALOG,
  hasHubUpgrade,
  POKEBLOCK_RECIPES_CATALOG,
} from '@rogue/core';
import type { BakeryTreatId, PlayerProfile, PokeblockKind, StatBlock } from '@rogue/shared';
import { Sparkles } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { battleAudio } from '../utils/battleAudio';

interface TownBakeryPanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

const STAT_ROWS: Array<{ key: keyof StatBlock; label: string }> = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: '攻击' },
  { key: 'def', label: '防御' },
  { key: 'spa', label: '特攻' },
  { key: 'spd', label: '特防' },
  { key: 'spe', label: '速度' },
];

export function TownBakeryPanel({ profile, onProfileUpdated }: TownBakeryPanelProps) {
  const hasBakery = hasHubUpgrade(profile.hubUpgrades, 'town_market_bakery');
  const hasBlender = hasHubUpgrade(profile.hubUpgrades, 'town_market_blender');

  const pcMons = profile.safariMons ?? [];
  const defaultMonUid =
    pcMons.find((m) => m.speciesId === profile.preferredStarterSpeciesId)?.uid ??
    pcMons[0]?.uid ??
    '';
  const [selectedUid, setSelectedUid] = useState<string>(defaultMonUid);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const activeMon = pcMons.find((m) => m.uid === selectedUid) ?? pcMons[0];
  const berries = profile.hubBerries ?? 0;
  const highIvBlocks = profile.pokeblocks?.highIv ?? 0;
  const shinyBlocks = profile.pokeblocks?.shiny ?? 0;

  const cupcake = BAKERY_TREATS_CATALOG[0];
  const pie = BAKERY_TREATS_CATALOG[1];
  const weakenTea = BAKERY_TREATS_CATALOG[2];

  const handleBake = async (stat: keyof StatBlock, treatId: BakeryTreatId) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/bakery/bake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, stat, treatId }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '烘焙失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      const statLabel = STAT_ROWS.find((r) => r.key === stat)?.label ?? stat;
      const tMeta = BAKERY_TREATS_CATALOG.find((t) => t.id === treatId);
      setNotice(
        `${getSpeciesZh(activeMon.speciesId, activeMon.name)} ${statLabel} ${
          (tMeta?.deltaIv ?? 0) > 0 ? `+${tMeta?.deltaIv}` : tMeta?.deltaIv
        } IV！`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleBlend = async (kind: PokeblockKind) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/market/blend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '压制失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setNotice(`已压制 ${kind === 'high_iv' ? '高V方块' : '闪光方块'} ×1（可在原野区投饵）`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      {/* Stock Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2 text-[11px] font-black">
        <span className="font-pixel-num inline-flex items-center gap-1 text-emerald-600">
          <ItemSprite itemKey="sitrusberry" className="h-4 w-4" />
          树果仓 {berries}
        </span>
        {hasBlender && (
          <span className="font-pixel-num inline-flex items-center gap-2 text-[10.5px] text-[#0284c7]">
            <span>高V方块 {highIvBlocks}</span>
            <span>闪光方块 {shinyBlocks}</span>
          </span>
        )}
      </div>

      {notice && (
        <div className="rounded-lg bg-[#1fc3b3]/15 px-2.5 py-1 text-[10.5px] font-black text-[#128a7e]">
          {notice}
        </div>
      )}

      {/* Bakery: Out-of-Run IV Baking */}
      {hasBakery && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-black text-[var(--wf-ink)]">树果烘焙坊（永久改电脑个体）</span>
            <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
              蛋糕 3果·₽500 · 大派 15果·₽2500
            </span>
          </div>

          {pcMons.length === 0 ? (
            <div className="py-2 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
              电脑暂无宝可梦，先去冒险或原野区收服搭档吧
            </div>
          ) : (
            <>
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {pcMons.map((m) => (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => setSelectedUid(m.uid)}
                    className={`flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-black transition ${
                      activeMon?.uid === m.uid
                        ? 'wf-keep-white bg-[#1fc3b3] text-white'
                        : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    <PokemonSprite
                      speciesId={m.speciesId}
                      dexNum={m.dexNum}
                      shiny={m.shiny}
                      variant="gen5"
                      className="h-5 w-5"
                    />
                    <span>{getSpeciesZh(m.speciesId, m.name)}</span>
                  </button>
                ))}
              </div>

              {activeMon && (
                <div className="divide-y divide-[var(--wf-border-card)]">
                  {STAT_ROWS.map(({ key, label }) => {
                    const val = activeMon.ivs[key];
                    const canPlus1 =
                      !busy && val < 31 && berries >= cupcake.berryCost && profile.money >= cupcake.moneyCost;
                    const canPlus5 =
                      !busy && val < 31 && berries >= pie.berryCost && profile.money >= pie.moneyCost;
                    const canMinus5 =
                      !busy && val > 0 && berries >= weakenTea.berryCost && profile.money >= weakenTea.moneyCost;
                    return (
                      <div key={key} className="flex items-center justify-between gap-2 py-1.5">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span className="w-7 shrink-0 text-[11px] font-black text-[var(--wf-ink)]">
                            {label}
                          </span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                val >= 31 ? 'bg-[#1fc3b3]' : val >= 25 ? 'bg-[#0284c7]' : 'bg-[#ff9421]'
                              }`}
                              style={{ width: `${Math.round((val / 31) * 100)}%` }}
                            />
                          </div>
                          <span
                            className={`font-pixel-num w-6 shrink-0 text-right text-[11px] font-black ${
                              val >= 31 ? 'text-[#128a7e]' : 'text-[var(--wf-ink)]'
                            }`}
                          >
                            {val}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={!canPlus1}
                            onClick={() => handleBake(key, 'cupcake')}
                            title="树果蛋糕：3树果 + ₽500 → +1 IV"
                            className={`wf-btn h-6 !rounded-md px-1.5 text-[10px] ${
                              canPlus1 ? 'wf-btn-emerald' : 'wf-btn-slate'
                            }`}
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            disabled={!canPlus5}
                            onClick={() => handleBake(key, 'pie')}
                            title="树果大派：15树果 + ₽2500 → +5 IV"
                            className={`wf-btn h-6 !rounded-md px-1.5 text-[10px] ${
                              canPlus5 ? 'wf-btn-gold' : 'wf-btn-slate'
                            }`}
                          >
                            +5
                          </button>
                          <button
                            type="button"
                            disabled={!canMinus5}
                            onClick={() => handleBake(key, 'weaken_tea')}
                            title="清淡果茶：3树果 + ₽500 → -5 IV（压0速/0攻）"
                            className="wf-btn wf-btn-slate h-6 !rounded-md px-1.5 text-[10px]"
                          >
                            -5
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Pokéblock Blender */}
      {hasBlender && (
        <div
          className={`flex flex-col gap-1.5 ${
            hasBakery ? 'border-t border-[var(--wf-border-card)] pt-2' : ''
          }`}
        >
          <span className="flex items-center gap-1 text-[11px] font-black text-[var(--wf-ink)]">
            <Sparkles className="h-3.5 w-3.5 text-[#0284c7]" />
            方块搅拌机（原野区诱饵）
          </span>
          <div className="divide-y divide-[var(--wf-border-card)]">
            {POKEBLOCK_RECIPES_CATALOG.map((r) => {
              const canCraft = !busy && berries >= r.berryCost && profile.money >= r.moneyCost;
              return (
                <div key={r.id} className="flex items-center justify-between gap-2 py-1.5">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-[var(--wf-ink)]">{r.nameZh}</div>
                    <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">{r.descZh}</div>
                  </div>
                  <button
                    type="button"
                    disabled={!canCraft}
                    onClick={() => handleBlend(r.id)}
                    className={`wf-btn shrink-0 flex-col px-2.5 py-1 text-[10px] ${
                      canCraft ? 'wf-btn-cyan' : 'wf-btn-slate'
                    }`}
                  >
                    <span>压制</span>
                    <span className="font-pixel-num text-[9px]">
                      {r.berryCost}果·₽{r.moneyCost}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
