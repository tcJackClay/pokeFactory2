import type { ReactNode } from 'react';
import type { BattleTimedEffect } from '@rogue/shared';
import { BattleStageEffects } from './BattleStageEffects';
import type { BattleBiomeTheme } from './battleStageThemes';

/**
 * Responsive height for the scrollable body inside TacticalInfoCard:
 * stays compact on short mobile browser viewports (~660px) so 4 moves stay above the fold.
 */
export const TACTICAL_INFO_BODY_CLASS = 'h-[clamp(40px,7dvh,58px)] overflow-y-auto bg-[var(--wf-bg-panel)]';

interface TacticalSceneShellProps {
  stage: ReactNode;
  infoPanel: ReactNode;
  console: ReactNode;
  overlay?: ReactNode;
}

/**
 * Unified 3-zone fixed-height mobile tactical layout shell shared by
 * BattleArena and RouteExploreView (and future tactical encounter views):
 *   1. Top Stage Canvas (`clamp(174px, 27dvh, 214px)`, shrink-0)
 *   2. Middle Info / Log Card (`clamp(40px, 7dvh, 58px)` scrollable body, shrink-0)
 *   3. Lower Action Console (`flex-1 min-h-0` fixed remaining height, inline tabs)
 */
export function TacticalSceneShell({ stage, infoPanel, console: consoleNode, overlay }: TacticalSceneShellProps) {
  return (
    <div className="skin-neutral relative flex h-full flex-col pt-1.5 text-[var(--wf-ink)]">
      {stage}
      {infoPanel}
      {consoleNode}
      {overlay}
    </div>
  );
}

interface TacticalStageFrameProps {
  bgImage: string;
  bgAlt: string;
  biomeId: BattleBiomeTheme['id'];
  bgFilter?: string;
  atmosphereGradient?: string;
  horizonGlow?: string;
  weather?: string;
  terrain?: string;
  pseudoWeathers?: BattleTimedEffect[];
  stageClassName?: string;
  children: ReactNode;
}

export function TacticalStageFrame({
  bgImage,
  bgAlt,
  biomeId,
  bgFilter,
  atmosphereGradient,
  horizonGlow,
  weather,
  terrain,
  pseudoWeathers,
  stageClassName = '',
  children,
}: TacticalStageFrameProps) {
  return (
    <section
      className={`theme-keep-dark relative mx-2.5 flex h-[clamp(174px,27dvh,214px)] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border-2 border-white bg-[#101824] shadow-md dark:border-white/15 ${stageClassName}`}
    >
      <img
        src={bgImage}
        alt={bgAlt}
        style={bgFilter ? { filter: bgFilter } : undefined}
        className="pixelated pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
      />
      {atmosphereGradient && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: atmosphereGradient }}
        />
      )}
      {horizonGlow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: horizonGlow }}
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/20" />
      <BattleStageEffects biomeId={biomeId} weather={weather} terrain={terrain} pseudoWeathers={pseudoWeathers} />
      {children}
    </section>
  );
}

interface TacticalInfoCardProps {
  header: ReactNode;
  children: ReactNode;
}

export function TacticalInfoCard({ header, children }: TacticalInfoCardProps) {
  return (
    <div className="wf-panel mx-2.5 mt-1 shrink-0 overflow-hidden !rounded-xl">
      {header}
      {children}
    </div>
  );
}

interface TacticalActionConsoleProps {
  tabBar?: ReactNode;
  children: ReactNode;
}

export function TacticalActionConsole({ tabBar, children }: TacticalActionConsoleProps) {
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden px-2.5 pb-1 pt-1">
      {tabBar}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
    </section>
  );
}

interface TacticalTabBarProps {
  children: ReactNode;
}

export function TacticalTabBar({ children }: TacticalTabBarProps) {
  return (
    <div className="wf-segment mb-1 grid shrink-0 grid-cols-4 gap-1">
      {children}
    </div>
  );
}
