import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  countEffectStacks,
  getCatchRateCharmMultiplier,
  getCharmCurseMeta,
  getMaxPartySize,
  getShopPriceMultiplier,
  getWildCountCharmDelta,
  getWildIvCharmDelta,
} from '@rogue/core';
import { X } from 'lucide-react';
import { CharmFlatIcon, CurseFlatIcon } from './BattleIcons';

export interface AggregatedRunEffect {
  id: string;
  count: number;
  nameZh: string;
  descZh: string;
  stackable: boolean;
  effectiveLabel: string | null;
}

export function formatStackedEffectSummary(id: string, count: number): string | null {
  if (count <= 0) return null;
  if (id === 'charm_extra_life') return `剩余 ${count} 次`;
  if (id === 'curse_party_limit') return `上限 ${Math.max(1, 6 - Math.min(5, count))} 只`;
  if (count <= 1) return null;
  switch (id) {
    case 'charm_shop_discount':
      return `累计 -${count * 50}%`;
    case 'charm_catching':
      return `累计 +${count * 200}%`;
    case 'charm_flinch':
      return `当前 ${Math.min(90, count * 15)}%`;
    case 'charm_crit':
      return `当前 +${count} 级`;
    case 'charm_shed_skin':
      return `当前 ${Math.min(90, count * 25)}%`;
    case 'charm_wild_iv':
      return `累计 +${count * 20}`;
    case 'charm_grace': {
      const mult = (1 + count * 0.75).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
      return `触发 ×${mult}`;
    }
    case 'charm_wild_count':
      return `累计 +${count * 2} 点`;
    case 'charm_priority':
      return `当前 ${Math.min(90, count * 15)}%`;
    case 'charm_endure':
      return `当前 ${Math.min(90, count * 40)}%`;
    case 'charm_adaptability':
      return `本系 +${Math.min(150, count * 50)}%`;
    case 'curse_shop_tax':
      return `累计 +${count * 40}%`;
    case 'curse_catching':
      return `累计 -${count * 40}%`;
    case 'curse_flinch':
      return `当前 ${Math.min(90, count * 10)}%`;
    case 'curse_crit':
      return `当前 +${count} 级`;
    case 'curse_shed_skin':
      return `当前 ${Math.min(90, count * 15)}%`;
    case 'curse_wild_iv':
      return `累计 -${count * 20}`;
    case 'curse_grace': {
      const mult = (1 + count * 0.5).toFixed(1).replace(/\.0$/, '');
      return `敌触发 ×${mult}`;
    }
    case 'curse_wild_count':
      return `累计 -${count} 点`;
    case 'curse_priority':
      return `当前 ${Math.min(90, count * 10)}%`;
    case 'curse_adaptability':
      return `敌本系 +${Math.min(150, count * 50)}%`;
    default:
      return null;
  }
}

export function aggregateRunEffects(ids: string[] | undefined): AggregatedRunEffect[] {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const counts = new Map<string, number>();
  const order: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string' || !raw) continue;
    const prev = counts.get(raw) ?? 0;
    if (prev === 0) order.push(raw);
    counts.set(raw, prev + 1);
  }
  return order.map((id) => {
    const meta = getCharmCurseMeta(id);
    const count = counts.get(id) ?? 1;
    return {
      id,
      count,
      nameZh: meta?.nameZh ?? id,
      descZh: meta?.descZh ?? id,
      stackable: Boolean(meta?.stackable),
      effectiveLabel: formatStackedEffectSummary(id, count),
    };
  });
}

export interface RunCharmsCursesTriggerProps {
  activeCharms?: string[];
  activeCurses?: string[];
  variant?: 'bar' | 'overlay';
  className?: string;
  onOpenChange?: (open: boolean) => void;
}

export function RunCharmsCursesTrigger({
  activeCharms,
  activeCurses,
  variant = 'bar',
  className = '',
  onOpenChange,
}: RunCharmsCursesTriggerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);

  const charmTotal = activeCharms?.length ?? 0;
  const curseTotal = activeCurses?.length ?? 0;
  const hasEffects = charmTotal > 0 || curseTotal > 0;

  const charms = useMemo(() => aggregateRunEffects(activeCharms), [activeCharms]);
  const curses = useMemo(() => aggregateRunEffects(activeCurses), [activeCurses]);

  const netStats = useMemo(() => {
    if (charmTotal === 0 && curseTotal === 0) return [];
    const items: Array<{ label: string; tone: 'good' | 'bad' | 'neutral' }> = [];
    const shopMult = getShopPriceMultiplier(activeCharms, activeCurses);
    const hasShopPair =
      countEffectStacks(activeCharms, 'charm_shop_discount') > 0 &&
      countEffectStacks(activeCurses, 'curse_shop_tax') > 0;
    if (Math.abs(shopMult - 1) > 0.001) {
      items.push({
        label: `商店价 ${Math.round(shopMult * 100)}%`,
        tone: shopMult < 1 ? 'good' : 'bad',
      });
    } else if (hasShopPair) {
      items.push({ label: '商店价 100%（抵消）', tone: 'neutral' });
    }
    const catchMult = getCatchRateCharmMultiplier(activeCharms, activeCurses);
    const hasCatchPair =
      countEffectStacks(activeCharms, 'charm_catching') > 0 &&
      countEffectStacks(activeCurses, 'curse_catching') > 0;
    if (Math.abs(catchMult - 1) > 0.001) {
      items.push({
        label: `捕获率 ${Math.round(catchMult * 100)}%`,
        tone: catchMult > 1 ? 'good' : 'bad',
      });
    } else if (hasCatchPair) {
      items.push({ label: '捕获率 100%（抵消）', tone: 'neutral' });
    }
    const ivDelta = getWildIvCharmDelta(activeCharms, activeCurses);
    const hasIvPair =
      countEffectStacks(activeCharms, 'charm_wild_iv') > 0 &&
      countEffectStacks(activeCurses, 'curse_wild_iv') > 0;
    if (ivDelta !== 0) {
      items.push({
        label: `野生个体 ${ivDelta > 0 ? `+${ivDelta}` : ivDelta}`,
        tone: ivDelta > 0 ? 'good' : 'bad',
      });
    } else if (hasIvPair) {
      items.push({ label: '野生个体 ±0（抵消）', tone: 'neutral' });
    }
    const wildDelta = getWildCountCharmDelta(activeCharms, activeCurses);
    const hasWildPair =
      countEffectStacks(activeCharms, 'charm_wild_count') > 0 &&
      countEffectStacks(activeCurses, 'curse_wild_count') > 0;
    if (wildDelta !== 0) {
      items.push({
        label: `野生点位 ${wildDelta > 0 ? `+${wildDelta}` : wildDelta}`,
        tone: wildDelta > 0 ? 'good' : 'bad',
      });
    } else if (hasWildPair) {
      items.push({ label: '野生点位 ±0（抵消）', tone: 'neutral' });
    }
    const extraLives = countEffectStacks(activeCharms, 'charm_extra_life');
    if (extraLives > 0) {
      items.push({
        label: `圣灰复活 ×${extraLives}`,
        tone: 'good',
      });
    }
    const maxParty = getMaxPartySize(activeCurses);
    if (maxParty < 6) {
      items.push({
        label: `队位上限 ${maxParty}`,
        tone: 'bad',
      });
    }
    return items;
  }, [activeCharms, activeCurses, charmTotal, curseTotal]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      dialog.returnValue = '';
      setOpen(false);
      onOpenChange?.(false);
    };
    dialog.addEventListener('close', onClose);

    // Fallback for browsers without <dialog closedby="any"> (e.g. Safari)
    let cleanupLightDismiss: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupLightDismiss = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', onClose);
      cleanupLightDismiss?.();
    };
  }, [hasEffects]);

  if (!hasEffects) return null;

  const openDialog = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    setOpen(true);
    onOpenChange?.(true);
    dialog.showModal();
  };

  const triggerClass =
    variant === 'overlay'
      ? `inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-white/25 bg-slate-950/82 px-2 text-[10px] font-black shadow backdrop-blur-[2px] transition hover:border-white/45 active:scale-95 ${className}`
      : `inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--wf-border-panel)] bg-[var(--wf-pill-bg)] px-2.5 py-1 text-[10px] font-black text-[var(--wf-ink)] shadow-[0_1px_0_var(--wf-border-panel)] transition hover:border-[color:var(--skin-accent)] active:translate-y-[1px] active:shadow-none ${className}`;

  const charmTone = variant === 'overlay' ? 'text-emerald-400' : 'text-[#059669] dark:text-emerald-400';
  const curseTone = variant === 'overlay' ? 'text-rose-400' : 'text-[#e11d48] dark:text-rose-400';

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
        }}
        title={`查看护符 ${charmTotal} · 诅咒 ${curseTotal}`}
        aria-label={`查看当前护符 ${charmTotal} 层、诅咒 ${curseTotal} 层`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={triggerClass}
      >
        {charmTotal > 0 && (
          <span className={`inline-flex items-center gap-0.5 ${charmTone}`}>
            <CharmFlatIcon className="h-3 w-3" />
            <span className="font-pixel-num">{charmTotal}</span>
          </span>
        )}
        {curseTotal > 0 && (
          <span className={`inline-flex items-center gap-0.5 ${curseTone}`}>
            <CurseFlatIcon className="h-3 w-3" />
            <span className="font-pixel-num">{curseTotal}</span>
          </span>
        )}
      </button>

      <dialog
        ref={dialogRef}
        className="wf-native-dialog text-left"
        aria-labelledby={titleId}
        {...({ closedby: 'any' } as Record<string, string>)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <h2 id={titleId} className="text-sm font-black text-[var(--wf-ink)]">
              护符与诅咒
            </h2>
            <span className="font-pixel-num inline-flex items-center gap-1.5 rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-black">
              <span className="inline-flex items-center gap-0.5 text-[#059669] dark:text-emerald-400">
                <CharmFlatIcon className="h-2.5 w-2.5" />
                {charmTotal}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[#e11d48] dark:text-rose-400">
                <CurseFlatIcon className="h-2.5 w-2.5" />
                {curseTotal}
              </span>
            </span>
          </div>
          <form method="dialog">
            <button
              type="submit"
              aria-label="关闭护符与诅咒弹窗"
              className="wf-btn wf-btn-slate grid h-8 w-8 place-items-center !rounded-lg p-0"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
          {netStats.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {netStats.map((stat) => (
                <span
                  key={stat.label}
                  className={`font-pixel-num rounded-lg border px-2 py-0.5 text-[10.5px] font-black ${
                    stat.tone === 'good'
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : stat.tone === 'bad'
                        ? 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        : 'border-[var(--wf-border-card)] bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                  }`}
                >
                  {stat.label}
                </span>
              ))}
            </div>
          )}

          {charms.length > 0 && (
            <section className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-black text-[#059669] dark:text-emerald-400">
                <span className="inline-flex items-center gap-1">
                  <CharmFlatIcon className="h-3.5 w-3.5" />
                  <span>护符</span>
                </span>
                <span className="font-pixel-num text-[10.5px]">{charmTotal} 层</span>
              </div>
              <div className="space-y-1.5">
                {charms.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-[var(--wf-ink)]">{item.nameZh}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        {item.effectiveLabel && (
                          <span className="font-pixel-num rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-emerald-700 dark:text-emerald-300">
                            {item.effectiveLabel}
                          </span>
                        )}
                        {item.count > 1 && item.id !== 'charm_extra_life' && (
                          <span className="font-pixel-num rounded-md bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-black text-emerald-800 dark:text-emerald-200">
                            ×{item.count}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] font-semibold leading-snug text-[var(--wf-ink-muted)]">
                      {item.descZh}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {curses.length > 0 && (
            <section className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-black text-[#e11d48] dark:text-rose-400">
                <span className="inline-flex items-center gap-1">
                  <CurseFlatIcon className="h-3.5 w-3.5" />
                  <span>诅咒</span>
                </span>
                <span className="font-pixel-num text-[10.5px]">{curseTotal} 层</span>
              </div>
              <div className="space-y-1.5">
                {curses.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-rose-500/30 bg-rose-500/[0.06] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-[var(--wf-ink)]">{item.nameZh}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        {item.effectiveLabel && (
                          <span className="font-pixel-num rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-rose-700 dark:text-rose-300">
                            {item.effectiveLabel}
                          </span>
                        )}
                        {item.count > 1 && (
                          <span className="font-pixel-num rounded-md bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-black text-rose-800 dark:text-rose-200">
                            ×{item.count}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] font-semibold leading-snug text-[var(--wf-ink-muted)]">
                      {item.descZh}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </dialog>
    </>
  );
}
