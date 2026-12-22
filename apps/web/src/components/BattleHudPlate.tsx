import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { BOOST_STAT_ZH, getBattleSpeciesZh, getTypeZh } from '@rogue/assets/client';
import type { BattleActiveMonView } from '@rogue/shared';
import type { BattleSpeedMode } from '../utils/battleAudio';
import { GimmickIcon, WeatherStatusIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { ShinyIcon } from './ShinyIcon';
import { TypeBadge } from './TypeBadge';
import { UniqueBadge } from './UniqueBadge';

const STATUS_ZH: Record<string, { label: string; cls: string }> = {
  brn: { label: '灼伤', cls: 'bg-orange-500/90 text-white' },
  par: { label: '麻痹', cls: 'bg-amber-400 text-slate-950' },
  psn: { label: '中毒', cls: 'bg-purple-500/90 text-white' },
  tox: { label: '剧毒', cls: 'bg-fuchsia-600/90 text-white' },
  slp: { label: '睡眠', cls: 'bg-slate-500/90 text-white' },
  frz: { label: '冰冻', cls: 'bg-sky-500/90 text-white' },
  fb: { label: '冻伤', cls: 'bg-cyan-500/90 text-white' },
};

function hpFillClass(hp: number, maxHp: number): string {
  const ratio = maxHp > 0 ? hp / maxHp : 0;
  if (ratio > 0.5) return 'bg-emerald-400';
  if (ratio > 0.2) return 'bg-amber-400';
  return 'bg-rose-500';
}

interface BattleHudPlateProps {
  mon: BattleActiveMonView;
  side: 'enemy' | 'player';
  compact?: boolean;
  doublesSlim?: boolean;
  isTarget?: boolean;
  isControlling?: boolean;
  isReady?: boolean;
  remainingText?: string;
  speedMode?: BattleSpeedMode;
  onClick?: () => void;
}

/**
 * Lightweight Floating Dark Battle HUD Bar (inspired by Pokémon Showdown's unobtrusive statbar).
 * - Both sides: Name + Types + Level on top row; HP bar below; abnormal status / held item / boosts in bottom info area.
 * - Enemy side shows HP% only; Player side adds exact HP numbers and slim EXP bar.
 */
export function BattleHudPlate({
  mon,
  side,
  compact = false,
  doublesSlim = false,
  isTarget = false,
  isControlling = false,
  isReady = false,
  remainingText,
  speedMode = 1,
  onClick,
}: BattleHudPlateProps) {
  const pct = Math.max(0, Math.min(100, (mon.hp / Math.max(1, mon.maxHp)) * 100));
  const [trailPct, setTrailPct] = useState(pct);
  const prevUidRef = useRef(mon.uid);

  useEffect(() => {
    if (prevUidRef.current !== mon.uid) {
      prevUidRef.current = mon.uid;
      setTrailPct(pct);
      return;
    }
    if (pct >= trailPct || speedMode === 'skip') {
      setTrailPct(pct);
      return;
    }
    const timer = window.setTimeout(() => setTrailPct(pct), speedMode === 2 ? 110 : 220);
    return () => window.clearTimeout(timer);
  }, [mon.uid, pct, trailPct, speedMode]);

  const statusMeta = mon.status ? STATUS_ZH[mon.status.toLowerCase()] : undefined;
  const isFrostbitten = Boolean(mon.volatiles?.some((v) => v.id === 'frostbite'));
  const monTypes = (mon.types ?? []).slice(0, 2);
  const boosts = Object.entries(mon.boosts)
    .filter(([, val]) => typeof val === 'number' && val !== 0)
    .map(([stat, val]) => ({
      key: stat,
      label: `${BOOST_STAT_ZH[stat] ?? stat}${val > 0 ? `+${val}` : val}`,
      positive: val > 0,
    }));

  const span = Math.max(1, mon.nextLevelExp - mon.prevLevelExp);
  const expPct = Math.max(0, Math.min(100, ((mon.exp - mon.prevLevelExp) / span) * 100));

  const borderCls = isTarget
    ? 'border-amber-400 ring-1 ring-amber-400/70'
    : isControlling
      ? 'border-[color:var(--skin-accent)] ring-1 ring-[color:var(--skin-accent)]/60'
      : isReady
        ? 'border-emerald-400/55'
        : 'border-white/12';

  const visibleBoostLimit = doublesSlim ? 2 : 3;

  return (
    <div
      onClick={onClick}
      className={`relative select-none overflow-hidden rounded-lg border bg-[#0d121d]/88 shadow-sm transition ${
        doublesSlim ? 'px-1.5 py-[3px]' : 'px-2 py-1'
      } ${borderCls} ${
        side === 'enemy' ? (doublesSlim ? 'pl-2' : 'pl-2.5') : doublesSlim ? 'pr-2' : 'pr-2.5'
      } ${mon.fainted ? 'opacity-50' : ''} ${onClick ? 'cursor-pointer' : ''}`}
    >
      {/* Slim 2px Side Accent Bar */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 w-[2px] ${
          side === 'enemy' ? 'left-0 bg-rose-400/85' : 'right-0 bg-emerald-400/85'
        }`}
      />

      {/* Top Row: Pure Symbol Badges + Full Species Name + Level (zero text pills crowding the name!) */}
      <div className="flex items-center justify-between gap-1 leading-none">
        <div className="flex min-w-0 items-center gap-0.5">
          {mon.isMega && (
            <span
              className="inline-flex shrink-0 items-center justify-center"
              title="超级进化"
              aria-label="超级进化"
            >
              <GimmickIcon kind="mega" className="h-3.5 w-3.5" />
            </span>
          )}
          {mon.isPrimal && (
            <span
              className="inline-flex shrink-0 items-center justify-center"
              title="原始回归"
              aria-label="原始回归"
            >
              <GimmickIcon kind="mega" className="h-3.5 w-3.5" />
            </span>
          )}
          {mon.isUltraBurst && (
            <span
              className="inline-flex shrink-0 items-center justify-center"
              title="究极爆发"
              aria-label="究极爆发"
            >
              <GimmickIcon kind="zmove" className="h-3.5 w-3.5" />
            </span>
          )}
          {mon.isDynamaxed && (
            <span
              className="inline-flex shrink-0 items-center justify-center"
              title="极巨化"
              aria-label="极巨化"
            >
              <GimmickIcon kind="dynamax" className="h-3.5 w-3.5" />
            </span>
          )}
          {mon.terastallizedType && (
            <span
              className="inline-flex shrink-0 items-center justify-center"
              title={`太晶·${getTypeZh(mon.terastallizedType)}`}
              aria-label={`太晶·${getTypeZh(mon.terastallizedType)}`}
            >
              <GimmickIcon
                kind="tera"
                teraType={mon.terastallizedType}
                className="h-3.5 w-3.5"
              />
            </span>
          )}
          {mon.shiny && <ShinyIcon className="h-3 w-3 shrink-0" />}
          {mon.uniqueRarity && <UniqueBadge rarity={mon.uniqueRarity} iconOnly compact />}
          <span
            className={`truncate font-bold tracking-tight text-slate-50 ${
              doublesSlim ? 'text-[10px]' : compact ? 'text-[10.5px]' : 'text-[11px]'
            }`}
          >
            {getBattleSpeciesZh(mon.speciesId, mon.name, {
              hideMegaPrefix: mon.isMega,
              hideGmaxPrefix: mon.isDynamaxed,
            })}
          </span>
          {monTypes.length > 0 && (
            <span className="ml-0.5 inline-flex shrink-0 items-center gap-0.5">
              {monTypes.map((t) => (
                <TypeBadge
                  key={t}
                  type={t}
                  size="2xs"
                  iconOnly
                  className={doublesSlim ? 'h-3 w-3' : 'h-3.5 w-3.5'}
                />
              ))}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {mon.isRevised && (
            <span
              className={`rounded bg-violet-500/25 font-black leading-none text-violet-200 ${
                doublesSlim ? 'px-0.5 py-[1px] text-[7px]' : 'px-1 py-[1px] text-[7.5px]'
              }`}
              title="补丁模式改版物种"
            >
              {doublesSlim ? '补' : '补丁'}
            </span>
          )}
          <span className="font-pixel-num shrink-0 text-[9.5px] font-bold text-slate-300">
            Lv.{mon.level}
          </span>
        </div>
      </div>

      {/* Slim HP Bar (in doublesSlim Enemy HUD, Target badge lives inline here to keep height flat & unobstructed) */}
      <div className={`${doublesSlim ? 'mt-0.5' : 'mt-1'} flex items-center gap-1`}>
        <span className="font-pixel-num shrink-0 text-[7px] font-black leading-none text-amber-300/90">
          HP
        </span>
        <div className="relative h-[5px] flex-1 overflow-hidden rounded-full bg-slate-900/90 ring-1 ring-white/10">
          <div
            className={`absolute inset-y-0 left-0 rounded-full bg-amber-200/75 ${
              speedMode === 'skip'
                ? 'transition-none'
                : speedMode === 2
                  ? 'transition-[width] duration-300 ease-out'
                  : 'transition-[width] duration-700 ease-out'
            }`}
            style={{ width: `${trailPct}%` }}
          />
          <div
            className={`relative h-full rounded-full ${
              speedMode === 'skip'
                ? 'transition-[width] duration-75'
                : speedMode === 2
                  ? 'transition-[width] duration-100'
                  : 'transition-[width] duration-200'
            } ${hpFillClass(mon.hp, mon.maxHp)}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        {side === 'enemy' && doublesSlim && isTarget && (
          <span className="shrink-0 rounded bg-amber-400 px-1 py-[1px] text-[7px] font-black leading-none text-slate-950">
            目标
          </span>
        )}
        {side === 'enemy' && (
          <span className="font-pixel-num shrink-0 text-[8.5px] font-black leading-none text-slate-200">
            {mon.hp <= 0 ? '0%' : `${Math.max(1, Math.min(100, Math.round(pct)))}%`}
          </span>
        )}
      </div>

      {/* Player Only: Compact HP Numbers + Status + Held Item + EXP Track */}
      {side === 'player' && !doublesSlim && (
        <>
          <div className="mt-0.5 flex items-center justify-between gap-1 text-[8.5px] font-semibold leading-none text-slate-300">
            <div className="flex shrink-0 items-center gap-1">
              <span className="font-pixel-num">
                {mon.hp}/{mon.maxHp}
              </span>
              {statusMeta && (
                <span className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-[1px] text-[7.5px] font-bold ${statusMeta.cls}`}>
                  <WeatherStatusIcon kind={mon.status!} className="h-2.5 w-2.5" />
                  {statusMeta.label}
                </span>
              )}
              {isFrostbitten && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-cyan-500/90 px-1 py-[1px] text-[7.5px] font-bold text-white">
                  <WeatherStatusIcon kind="frz" className="h-2.5 w-2.5" />
                  冻伤
                </span>
              )}
            </div>
            <div className="flex min-w-0 items-center gap-1">
              {mon.item && !(mon.isMega && (mon.item.includes('进化石') || /ite[xyz]?$/i.test(mon.itemId || ''))) && (
                <span
                  className="flex min-w-0 items-center gap-0.5 truncate rounded bg-white/10 px-1 py-[1px] text-[7.5px] font-semibold text-slate-200"
                  title={mon.item}
                >
                  <ItemSprite itemKey={mon.itemId || mon.item} className="h-3 w-3 shrink-0" />
                  <span className="max-w-[74px] truncate">{mon.item}</span>
                </span>
              )}
              {remainingText && <span className="shrink-0 text-slate-400">{remainingText}</span>}
            </div>
          </div>
          <div className="mt-0.5 h-[2.5px] w-full overflow-hidden rounded-full bg-slate-900/90">
            <div
              className="h-full rounded-full bg-sky-400 transition-[width] duration-300"
              style={{ width: `${expPct}%` }}
            />
          </div>
        </>
      )}
      {side === 'player' && doublesSlim && (
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[8px] font-semibold leading-none text-slate-300">
          <span className="font-pixel-num">
            {mon.hp}/{mon.maxHp}
          </span>
          <div className="flex flex-wrap items-center justify-end gap-0.5">
            {statusMeta && (
              <span className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-[1px] text-[7px] font-bold ${statusMeta.cls}`}>
                <WeatherStatusIcon kind={mon.status!} className="h-2.5 w-2.5" />
                {statusMeta.label}
              </span>
            )}
            {isFrostbitten && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-cyan-500/90 px-1 py-[1px] text-[7px] font-bold text-white">
                <WeatherStatusIcon kind="frz" className="h-2.5 w-2.5" />
                冻伤
              </span>
            )}
            {isControlling && (
              <span className="rounded bg-[color:var(--skin-accent)] px-1 py-[1px] text-[7px] font-black text-slate-950">
                操作
              </span>
            )}
            {!isControlling && isReady && (
              <span
                aria-label="已选指令"
                className="inline-flex items-center justify-center rounded bg-emerald-500/85 px-1 py-[1px] text-slate-950"
              >
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
            )}
            {isTarget && (
              <span className="rounded bg-amber-400 px-1 py-[1px] text-[7px] font-black text-slate-950">
                目标
              </span>
            )}
            {remainingText && <span className="shrink-0 text-slate-400">{remainingText}</span>}
          </div>
        </div>
      )}

      {/* Enemy Only: Secondary Badges (status / non-doubles target / non-redundant held item; types live beside name) */}
      {side === 'enemy' && (() => {
        const showEnemyItem = Boolean(
          !doublesSlim &&
            mon.item &&
            !(mon.isMega && (mon.item.includes('进化石') || /ite[xyz]?$/i.test(mon.itemId || '')))
        );
        const showSubTarget = Boolean(isTarget && !doublesSlim);
        const hasSubRow = Boolean(statusMeta || isFrostbitten || showSubTarget || showEnemyItem || (!doublesSlim && remainingText));
        if (!hasSubRow) return null;
        return (
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-0.5 text-[8px] font-semibold leading-none text-slate-300">
            <div className="flex items-center gap-0.5">
              {statusMeta && (
                <span className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-[1px] text-[7.5px] font-bold ${statusMeta.cls}`}>
                  <WeatherStatusIcon kind={mon.status!} className="h-2.5 w-2.5" />
                  {statusMeta.label}
                </span>
              )}
              {isFrostbitten && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-cyan-500/90 px-1 py-[1px] text-[7.5px] font-bold text-white">
                  <WeatherStatusIcon kind="frz" className="h-2.5 w-2.5" />
                  冻伤
                </span>
              )}
              {showSubTarget && (
                <span className="rounded bg-amber-400 px-1 py-[1px] text-[7.5px] font-black text-slate-950">目标</span>
              )}
            </div>
            <div className="flex min-w-0 items-center justify-end gap-0.5">
              {showEnemyItem && mon.item && (
                <span
                  className="flex min-w-0 items-center gap-0.5 truncate rounded bg-white/10 px-1 py-[1px] text-slate-200"
                  title={mon.item}
                >
                  <ItemSprite itemKey={mon.itemId || mon.item} className="h-3 w-3 shrink-0" />
                  <span className="max-w-[74px] truncate">{mon.item}</span>
                </span>
              )}
              {!doublesSlim && remainingText && <span className="shrink-0 text-slate-400">{remainingText}</span>}
            </div>
          </div>
        );
      })()}

      {/* Compact Stat Boost Pills (capped at 2 in doublesSlim / 3 in singles + overflow badge) */}
      {boosts.length > 0 && (
        <div className="mt-0.5 flex flex-wrap gap-0.5">
          {boosts.slice(0, visibleBoostLimit).map((b) => (
            <span
              key={b.key}
              className={`font-pixel-num rounded px-1 py-[1px] text-[7.5px] font-bold leading-none ${
                b.positive ? 'bg-emerald-500/25 text-emerald-200' : 'bg-rose-500/25 text-rose-200'
              }`}
            >
              {b.label}
            </span>
          ))}
          {boosts.length > visibleBoostLimit && (
            <span className="font-pixel-num rounded bg-white/15 px-1 py-[1px] text-[7.5px] font-bold leading-none text-slate-200">
              +{boosts.length - visibleBoostLimit}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
