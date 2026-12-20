import { useEffect, useState } from 'react';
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

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    setRevealedIndices([]);
    setSelectedIdx(null);
    const qs = new URLSearchParams({ pokedexVariant });
    if (profileId) qs.set('profileId', profileId);
    apiFetch(`/api/starters/roll?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (alive && data) {
          const parsed = data as StarterTriangleResult;
          setRoll(parsed);
          if (inline && isInitialAdopt) {
            setRevealedIndices(parsed.starters.map((_, i) => i));
            setSelectedIdx(0);
          }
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
  }, [pokedexVariant, profileId, retryKey]);

  const handleTapBall = (idx: number) => {
    if (!roll) return;
    if (!revealedIndices.includes(idx)) {
      setRevealedIndices((prev) => [...prev, idx]);
      const mon = roll.starters[idx];
      if (mon) {
        battleAudio.playCry(mon.speciesId);
      }
    }
    setSelectedIdx(idx);
  };

  const selectedMon = roll && selectedIdx !== null ? roll.starters[selectedIdx] : null;

  const content = (
    <>
      {/* 3 Mystery Pokeballs / Inline First-Adopt Candidates */}
        {loading ? (
          <div className="my-6 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
            正在准备精灵球…
          </div>
        ) : !roll ? (
          <div className="my-5 flex flex-col items-center gap-2.5 text-center">
            <p className="text-xs font-bold text-[#e11d48]">{loadError ?? '精灵球加载失败，请重试'}</p>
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
                return (
                  <button
                    key={`${mon.speciesId}-${idx}`}
                    type="button"
                    onClick={() => handleTapBall(idx)}
                    className={`wf-card wf-card-interactive relative flex min-h-[136px] flex-col items-center justify-center px-1.5 py-2 text-center active:scale-95 ${
                      selected
                        ? '!border-[#1fc3b3] ring-2 ring-[#1fc3b3]/35'
                        : revealed
                          ? ''
                          : '!border-[#ff9421]/75'
                    }`}
                  >
                    {!revealed ? (
                      <>
                        <ItemSprite itemKey="poke-ball" className="h-14 w-14" />
                        <span className="mt-1.5 text-[10.5px] font-black text-[#e0760c]">
                          精灵球 {idx + 1}
                        </span>
                      </>
                    ) : (
                      <>
                        {mon.shiny && (
                          <ShinyIcon className="absolute right-1.5 top-1.5 h-4 w-4" pulse />
                        )}
                        <PokemonSprite
                          speciesId={mon.speciesId}
                          dexNum={mon.dexNum}
                          shiny={mon.shiny}
                          variant="sky-gen9"
                          priority="eager"
                          className="h-20 w-20 object-contain"
                        />
                        <span className="mt-0.5 max-w-full truncate text-xs font-black text-[var(--wf-ink)]">
                          {mon.zhName}
                        </span>
                        <span className="text-[10px] font-black text-[#14998c]">
                          {mon.types.map((t) => getTypeZh(t)).join('/')}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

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
                  <strong className="text-[#14998c]">{getAbilityZh(selectedMon.ability, selectedMon.ability)}</strong>
                  {' · '}BST <strong className="font-pixel-num text-[#e0760c]">{selectedMon.bst}</strong>
                </div>
              </div>
            )}

            {/* Actions: Closing / Cancel NEVER launches a run; only explicit embark CTAs do */}
            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                disabled={!selectedMon || claiming}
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
                  selectedMon && !claiming ? 'wf-btn-gold' : 'wf-btn-slate'
                }`}
              >
                {claiming
                  ? '正在领养…'
                  : selectedMon
                    ? isInitialAdopt
                      ? `领养「${selectedMon.zhName}」`
                      : `选定「${selectedMon.zhName}」出发`
                    : '点击精灵球查看'}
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
                      {cancelLabel ?? '取消返回'}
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
