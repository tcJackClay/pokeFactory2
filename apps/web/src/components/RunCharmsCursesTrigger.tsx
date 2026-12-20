import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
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
    return {
      id,
      count: counts.get(id) ?? 1,
      nameZh: meta?.nameZh ?? id,
      descZh: meta?.descZh ?? id,
      stackable: Boolean(meta?.stackable),
    };
  });
}

export interface RunCharmsCursesTriggerProps {
  activeCharms?: string[];
  activeCurses?: string[];
  variant?: 'bar' | 'overlay';
  className?: string;
}

export function RunCharmsCursesTrigger({
  activeCharms,
  activeCurses,
  variant = 'bar',
  className = '',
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
    const items: Array<{ label: string; tone: 'good' | 'bad' }> = [];
    const shopMult = getShopPriceMultiplier(activeCharms, activeCurses);
    if (Math.abs(shopMult - 1) > 0.001) {
      items.push({
        label: `商店价 ${Math.round(shopMult * 100)}%`,
        tone: shopMult < 1 ? 'good' : 'bad',
      });
    }
    const catchMult = getCatchRateCharmMultiplier(activeCharms, activeCurses);
    if (Math.abs(catchMult - 1) > 0.001) {
      items.push({
        label: `捕获率 ${Math.round(catchMult * 100)}%`,
        tone: catchMult > 1 ? 'good' : 'bad',
      });
    }
    const ivDelta = getWildIvCharmDelta(activeCharms, activeCurses);
    if (ivDelta !== 0) {
      items.push({
        label: `野生个体 ${ivDelta > 0 ? `+${ivDelta}` : ivDelta}`,
        tone: ivDelta > 0 ? 'good' : 'bad',
      });
    }
    const wildDelta = getWildCountCharmDelta(activeCharms, activeCurses);
    if (wildDelta !== 0) {
      items.push({
        label: `野生点位 ${wildDelta > 0 ? `+${wildDelta}` : wildDelta}`,
        tone: wildDelta > 0 ? 'good' : 'bad',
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
    dialog.showModal();
  };

  const triggerClass =
    variant === 'overlay'
      ? `inline-flex h-[22px] shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-slate-950/80 px-1.5 text-[10px] font-black shadow backdrop-blur-[2px] transition hover:border-white/35 active:scale-95 ${className}`
      : `inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--wf-border-card)] bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[9.5px] font-black text-[var(--wf-ink-muted)] transition hover:border-[color:var(--skin-accent)] active:scale-95 ${className}`;

  const charmTone = variant === 'overlay' ? 'text-emerald-400' : 'text-[#10b981]';
  const curseTone = variant === 'overlay' ? 'text-rose-400' : 'text-[#e11d48]';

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
            <h1 id={titleId} className="text-sm font-black text-[var(--wf-ink)]">
              护符与诅咒
            </h1>
            <span className="font-pixel-num inline-flex items-center gap-1.5 rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-black">
              <span className="inline-flex items-center gap-0.5 text-[#10b981]">
                <CharmFlatIcon className="h-2.5 w-2.5" />
                {charmTotal}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[#e11d48]">
                <CurseFlatIcon className="h-2.5 w-2.5" />
                {curseTotal}
              </span>
            </span>
          </div>
          <form method="dialog">
            <button
              type="submit"
              autoFocus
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
                      : 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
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
                      {item.count > 1 && (
                        <span className="font-pixel-num shrink-0 rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                          ×{item.count}
                        </span>
                      )}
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
                      {item.count > 1 && (
                        <span className="font-pixel-num shrink-0 rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-black text-rose-700 dark:text-rose-300">
                          ×{item.count}
                        </span>
                      )}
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
