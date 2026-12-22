import { useEffect, useRef, useState } from 'react';
import { GENERATIONS_CATALOG } from '@rogue/core';
import type { RunState } from '@rogue/shared';
import { Compass, Scroll, Skull } from 'lucide-react';
import { TrainerAvatar } from './TrainerAvatar';
import { getMapBiome } from './mapBiomes';

interface EmbarkRevealOverlayProps {
  run: RunState;
  cardNameZh?: string;
  onDone: () => void;
}

const DIFFICULTY_ZH: Record<string, string> = { EASY: '简单', AVERAGE: '普通', BRUTAL: '残酷' };

/**
 * Embark omen cards: pure presentation of information already fixed in the started run
 * (generation, first biome, rival team, rules). Never generates or changes run data.
 * Tap anywhere: first tap flips all cards, second tap enters the map.
 */
export function EmbarkRevealOverlay({ run, cardNameZh, onDone }: EmbarkRevealOverlayProps) {
  const [shown, setShown] = useState(0);
  const timers = useRef<number[]>([]);
  const gen =
    GENERATIONS_CATALOG.find((g) => g.pokedexVariantKey === run.pokedexVariant) ?? GENERATIONS_CATALOG[0];
  const biome = getMapBiome(run.stage, run.victoryLapCount ?? 0);
  const format = (run as RunState & { battleFormat?: string }).battleFormat === 'DOUBLES' ? '双打' : '单打';

  const cards = [
    {
      key: 'gen',
      icon: <Compass className="h-5 w-5" />,
      label: '世代与生态',
      value: gen.nameZh,
      detail: gen.regionZh && !gen.nameZh.includes(gen.regionZh.replace(/地区$/, ''))
        ? `${gen.regionZh} · 首段${biome.labelZh}`
        : `首段${biome.labelZh}`,
      accent: gen.accentHex,
      avatar: gen.representativeSprite,
    },
    {
      key: 'rival',
      icon: <Skull className="h-5 w-5" />,
      label: '本局宿敌',
      value: run.evilTeamNameZh ?? '行踪不明',
      detail: run.evilTeamNameZh ? '路线含据点' : '',
      accent: '#e11d48',
      avatar: undefined,
    },
    {
      key: 'rules',
      icon: <Scroll className="h-5 w-5" />,
      label: '本局规则',
      value: `${DIFFICULTY_ZH[run.difficulty] ?? run.difficulty} · ${format}${run.patchMode ? ' · 补丁' : ''}`,
      detail: cardNameZh ? `角色卡 · ${cardNameZh}` : '标准规则',
      accent: '#f59e0b',
      avatar: run.trainerSprite,
    },
  ];

  useEffect(() => {
    for (let i = 0; i < cards.length; i++) {
      timers.current.push(window.setTimeout(() => setShown((s) => Math.max(s, i + 1)), 150 + i * 350));
    }
    return () => {
      for (const t of timers.current) window.clearTimeout(t);
      timers.current = [];
    };
  }, []);

  const handleTap = () => {
    if (shown < cards.length) {
      for (const t of timers.current) window.clearTimeout(t);
      timers.current = [];
      setShown(cards.length);
      return;
    }
    onDone();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (shown < cards.length) {
          for (const t of timers.current) window.clearTimeout(t);
          timers.current = [];
          setShown(cards.length);
        } else {
          onDone();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shown, cards.length, onDone]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="启程签"
      onClick={handleTap}
      className="absolute inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-slate-950/72 px-5 backdrop-blur-[2px]"
    >
      <div className="wf-keep-white text-sm font-black tracking-[0.2em] text-white/90">启程签</div>
      <div className="flex w-full max-w-[340px] flex-col gap-2.5">
        {cards.map((c, i) =>
          i < shown ? (
            <div
              key={c.key}
              className="anim-omen-flip wf-panel flex items-center gap-3 overflow-hidden !rounded-2xl px-3.5 py-3"
              style={{ borderLeft: `4px solid ${c.accent}` }}
            >
              {c.avatar ? (
                <TrainerAvatar sprite={c.avatar} alt={c.value} className="h-10 w-10 shrink-0" />
              ) : (
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${c.accent}22`, color: c.accent }}
                >
                  {c.icon}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-black text-[var(--wf-ink-muted)]">{c.label}</div>
                <div className="truncate text-[15px] font-black text-[var(--wf-ink)]">{c.value}</div>
                {c.detail && (
                  <div className="truncate text-[11px] font-bold text-[var(--wf-ink-muted)]">{c.detail}</div>
                )}
              </div>
            </div>
          ) : (
            <div
              key={c.key}
              aria-hidden="true"
              className="flex h-[74px] items-center justify-center rounded-2xl border-2 border-dashed border-white/25 bg-white/5"
            >
              <span className="text-lg font-black text-white/40">?</span>
            </div>
          )
        )}
      </div>
      <div className="wf-keep-white text-[11px] font-bold text-white/70">
        {shown < cards.length ? '轻触翻开全部' : '轻触进入地图'}
      </div>
    </div>
  );
}
