import { useEffect, useRef, useState } from 'react';
import { getAbilityZh, getTypeZh } from '@rogue/assets/client';
import type { StarterBlindBoxOption, StarterTriangleResult } from '@rogue/battle-adapter';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { WfModal } from './WfUi';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';
import { preloadPokemonSprites } from '../utils/spriteCache';

interface InitialStarterModalProps {
  pokedexVariant: string;
  profileId?: string;
  patchMode?: boolean;
  mode: 'initial_adopt' | 'embark_random';
  inline?: boolean;
  onClaim: (choice: StarterBlindBoxOption, unchosenSpeciesIds: string[]) => Promise<void>;
  onClose?: () => void;
  cancelLabel?: string;
  onFallbackEmbark?: () => Promise<void>;
  fallbackEmbarkLabel?: string;
}

/**
 * Authentic Emerald Rogue 3-Pokéball Starter Selection (mirrors src/starter_choose.c):
 * - mode='initial_adopt': First-time Prof Lab adoption when PC Box is empty (permanent registration).
 * - mode='embark_random': One-shot 3-ball preview before launch. Closing (× / Esc / cancel) returns
 *   safely to departure prep WITHOUT starting a run; only explicit claim or fallback-embark starts a run.
 */
export function InitialStarterModal({
  pokedexVariant,
  profileId,
  patchMode,
  mode,
  inline = false,
  onClaim,
  onClose,
  cancelLabel,
  onFallbackEmbark,
  fallbackEmbarkLabel,
}: InitialStarterModalProps) {
  const isInitialAdopt = mode === 'initial_adopt';
  const [roll, setRoll] = useState<StarterTriangleResult | null>(null);
  const [revealedIndices, setRevealedIndices] = useState<number[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [claiming, setClaiming] = useState(false);
  const [openingPhase, setOpeningPhase] = useState<Record<number, 'shake' | 'burst' | 'silhouette'>>({});
  const [scheduledIndices, setScheduledIndices] = useState<number[]>([]);
  const revealTimersRef = useRef<number[]>([]);

  const clearRevealTimers = () => {
    for (const t of revealTimersRef.current) window.clearTimeout(t);
    revealTimersRef.current = [];
  };
  useEffect(() => clearRevealTimers, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    setRevealedIndices([]);
    setSelectedIdx(null);
    setOpeningPhase({});
    setScheduledIndices([]);
    clearRevealTimers();
    const qs = new URLSearchParams({ pokedexVariant });
    if (profileId) qs.set('profileId', profileId);
    apiFetch(`/api/starters/roll?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (alive && data) {
          const parsed = data as StarterTriangleResult;
          setRoll(parsed);
          preloadPokemonSprites(
            parsed.starters.map((mon) => ({
              speciesId: mon.speciesId,
              dexNum: mon.dexNum,
              shiny: mon.shiny,
              variant: 'sky-gen9' as const,
            }))
          );
        }
      })
      .catch(() => {
        if (alive) setLoadError('精灵球加载失败，请检查网络后重试');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [pokedexVariant, profileId, patchMode, retryKey]);

  const reducedMotion =
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  /** Shake 300ms, burst 200ms, silhouette 250ms (cry), then reveal. Pure presentation of the already-rolled result. */
  const openBall = (idx: number, delay = 0, select = true) => {
    if (!roll || revealedIndices.includes(idx) || openingPhase[idx] || scheduledIndices.includes(idx)) return;
    setScheduledIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
    const mon = roll.starters[idx];
    const schedule = (ms: number, fn: () => void) => {
      revealTimersRef.current.push(window.setTimeout(fn, ms));
    };
    const finish = () => {
      setOpeningPhase((prev) => {
        const next = { ...prev };
        delete next[idx];
        return next;
      });
      setScheduledIndices((prev) => prev.filter((i) => i !== idx));
      setRevealedIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
      if (select) setSelectedIdx(idx);
    };
    if (reducedMotion) {
      schedule(delay, () => {
        if (mon) battleAudio.playCry(mon.speciesId);
        finish();
      });
      return;
    }
    schedule(delay, () => setOpeningPhase((p) => ({ ...p, [idx]: 'shake' })));
    schedule(delay + 300, () => setOpeningPhase((p) => ({ ...p, [idx]: 'burst' })));
    schedule(delay + 500, () => {
      setOpeningPhase((p) => ({ ...p, [idx]: 'silhouette' }));
      if (mon) battleAudio.playCry(mon.speciesId);
    });
    schedule(delay + 750, finish);
  };

  const handleTapBall = (idx: number) => {
    if (!roll) return;
    if (!revealedIndices.includes(idx)) {
      openBall(idx);
      return;
    }
    setSelectedIdx(idx);
  };

  const unopened = roll
    ? roll.starters
        .map((_, i) => i)
        .filter((i) => !revealedIndices.includes(i) && !openingPhase[i] && !scheduledIndices.includes(i))
    : [];
  const openAll = () => {
    unopened.forEach((idx, n) => openBall(idx, n * 180, n === unopened.length - 1 && selectedIdx === null));
  };
  const allRevealed = Boolean(roll) && revealedIndices.length === (roll?.starters.length ?? 0);
  const topBst = roll ? Math.max(...roll.starters.map((s) => s.bst)) : 0;

  const selectedMon = roll && selectedIdx !== null ? roll.starters[selectedIdx] : null;
  const canClaim = Boolean(selectedMon) && (!isInitialAdopt || allRevealed);

  const content = (
    <>
      {/* 3 Mystery Pokeballs / Inline First-Adopt Candidates */}
        {loading ? (
          <div className="my-6 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
            正在准备精灵球…
          </div>
        ) : !roll ? (
          <div className="my-5 flex flex-col items-center gap-2.5 text-center">
            <p className="text-xs font-bold text-[#e11d48] dark:text-[#fda4af]">{loadError ?? '精灵球加载失败，请重试'}</p>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="wf-btn wf-btn-cyan h-9 px-4 text-xs"
            >
              重新加载
            </button>
          </div>
        ) : (
          <>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {roll.starters.map((mon, idx) => {
                const revealed = revealedIndices.includes(idx);
                const selected = selectedIdx === idx;
                const phase = openingPhase[idx];
                const tier = mon.shiny ? 'shiny' : mon.bst === topBst && roll.starters.some((s) => s.bst !== topBst) ? 'top' : 'base';
                return (
                  <button
                    key={`${mon.speciesId}-${idx}`}
                    type="button"
                    onClick={() => handleTapBall(idx)}
                    disabled={Boolean(phase) || scheduledIndices.includes(idx)}
                    aria-label={revealed ? `${mon.zhName}${mon.shiny ? '，闪光' : ''}` : `精灵球 ${idx + 1}，点击拆开`}
                    className={`relative flex min-h-[136px] flex-col items-center justify-center overflow-hidden rounded-xl border bg-[var(--wf-bg-card)] px-1.5 py-2 text-center transition active:scale-95 ${
                      selected
                        ? 'border-[color:var(--skin-accent)] ring-2 ring-[color:var(--skin-accent)]/35'
                        : revealed && tier === 'shiny'
                          ? 'border-[#f59e0b] ring-2 ring-[#fbbf24]/40'
                          : revealed && tier === 'top'
                            ? 'border-[#fb923c]/80'
                            : revealed
                              ? 'border-transparent hover:border-[var(--wf-border-panel)]'
                              : 'border-[#ff9421]/65 hover:border-[#ff9421]'
                    }`}
                  >
                    {revealed && tier === 'shiny' && (
                      <span aria-hidden="true" className="anim-shiny-burst pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(253,224,71,0.45),transparent_65%)]" />
                    )}
                    {!revealed && phase !== 'silhouette' ? (
                      <>
                        <span
                          className={`relative inline-flex ${
                            phase === 'shake' ? 'anim-ball-shake' : phase === 'burst' ? 'anim-ball-burst' : 'anim-ball-float'
                          }`}
                        >
                          <ItemSprite itemKey="poke-ball" className="h-14 w-14" />
                        </span>
                        {phase === 'burst' && (
                          <span aria-hidden="true" className="anim-flash pointer-events-none absolute inset-0 bg-amber-200/80 dark:bg-amber-100/70" />
                        )}
                        <span className="mt-1.5 text-[10.5px] font-black text-[#c2410c] dark:text-[#fdba74]">
                          {phase || scheduledIndices.includes(idx) ? '…' : `精灵球 ${idx + 1}`}
                        </span>
                      </>
                    ) : (
                      <>
                        {revealed && mon.shiny && (
                          <ShinyIcon className="absolute right-1.5 top-1.5 h-4 w-4" pulse />
                        )}
                        {revealed && tier === 'top' && (
                          <span className="absolute left-1.5 top-1.5 rounded-full bg-[#fb923c]/18 px-1.5 py-0.5 text-[10px] font-black text-[#c2410c] dark:text-[#fdba74]">
                            高种族
                          </span>
                        )}
                        <PokemonSprite
                          speciesId={mon.speciesId}
                          dexNum={mon.dexNum}
                          shiny={mon.shiny}
                          variant="sky-gen9"
                          priority="eager"
                          className={`h-20 w-20 object-contain ${
                            phase === 'silhouette' ? 'brightness-0 opacity-80' : revealed ? 'anim-reveal-pop' : ''
                          }`}
                        />
                        <span className="mt-0.5 max-w-full truncate text-xs font-black text-[var(--wf-ink)]">
                          {phase === 'silhouette' ? '？？？' : mon.zhName}
                        </span>
                        <span className="text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                          {phase === 'silhouette' ? '' : mon.types.map((t) => getTypeZh(t)).join('/')}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {unopened.length > 1 && (
              <button
                type="button"
                onClick={openAll}
                className="mx-auto mt-2 block text-[11px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)] underline-offset-2 hover:underline"
              >
                全部拆开
              </button>
            )}

            {/* Compact Selected Info (hairline strip, zero nested card) */}
            {selectedMon && (
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  {selectedMon.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                  <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                    {selectedMon.zhName}
                  </span>
                  <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    #{String(selectedMon.dexNum).padStart(3, '0')}
                  </span>
                </div>
                <div className="shrink-0 whitespace-nowrap text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  {selectedMon.ability && (
                    <>
                      <strong className="text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                        {getAbilityZh(selectedMon.ability, selectedMon.ability)}
                      </strong>
                      {' · '}
                    </>
                  )}
                  BST <strong className="font-pixel-num text-[#c2410c] dark:text-[#fdba74]">{selectedMon.bst}</strong>
                </div>
              </div>
            )}

            {/* Actions: Closing / Cancel NEVER launches a run; only explicit embark CTAs do */}
            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                disabled={!canClaim || claiming}
                onClick={async () => {
                  if (!selectedMon || !roll) return;
                  setClaiming(true);
                  try {
                    battleAudio.playCaptureSuccess();
                    const unchosen = roll.starters
                      .filter((_, i) => i !== selectedIdx)
                      .map((s) => s.speciesId);
                    await onClaim(selectedMon, unchosen);
                  } finally {
                    setClaiming(false);
                  }
                }}
                className={`wf-btn h-11 w-full text-xs ${
                  canClaim && !claiming ? 'wf-btn-gold' : 'wf-btn-slate'
                }`}
              >
                {claiming
                  ? isInitialAdopt
                    ? '正在领养…'
                    : '正在出发…'
                  : isInitialAdopt && !allRevealed
                    ? `请先拆开全部精灵球 ${revealedIndices.length}/${roll.starters.length}`
                    : selectedMon
                      ? isInitialAdopt
                        ? `领养「${selectedMon.zhName}」`
                        : `选定「${selectedMon.zhName}」出发`
                      : '点击精灵球拆开'}
              </button>

              {!isInitialAdopt && (onFallbackEmbark || onClose) && (
                <div className="flex items-center gap-1.5">
                  {onClose && (
                    <button
                      type="button"
                      disabled={claiming}
                      onClick={onClose}
                      className="wf-btn wf-btn-slate h-10 shrink-0 px-3 text-xs"
                    >
                      {cancelLabel ?? '返回'}
                    </button>
                  )}
                  {onFallbackEmbark && (
                    <button
                      type="button"
                      disabled={claiming}
                      onClick={async () => {
                        setClaiming(true);
                        try {
                          await onFallbackEmbark();
                        } finally {
                          setClaiming(false);
                        }
                      }}
                      className="wf-btn wf-btn-cyan h-10 flex-1 text-xs"
                    >
                      {fallbackEmbarkLabel ?? '带原搭档出发'}
                    </button>
                  )}
                </div>
              )}

              {isInitialAdopt && (
                <p className="pt-1 text-center text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  免费非商业粉丝同人项目 · 宝可梦版权归 Nintendo / GAME FREAK / The Pokémon Company 所有
                </p>
              )}
            </div>
          </>
        )}
    </>
  );

  if (inline) {
    return (
      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-black text-[var(--wf-ink)]">
            <ItemSprite itemKey="poke-ball" alt="精灵球" className="h-5 w-5" />
            <span>选择首位搭档</span>
          </div>
          <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
            三选一永久收录
          </span>
        </div>
        {content}
      </div>
    );
  }

  return (
    <WfModal
      variant="dialog"
      title={isInitialAdopt ? '选择首位搭档' : '随机搭档'}
      onClose={onClose}
      closeOnBackdrop={false}
      closeDisabled={claiming}
      panelClassName="max-w-[390px] p-3.5"
    >
      {content}
    </WfModal>
  );
}
