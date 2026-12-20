import type { ReactNode } from 'react';
import { Zap } from 'lucide-react';
import { SkyCategoryBadge, TypeBadge } from './TypeBadge';

interface MoveOptionRowProps {
  nameZh: string;
  badge?: ReactNode;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power?: number;
  pp?: number;
  level?: number;
  desc?: string;
  action: ReactNode;
}

/**
 * Unified 2-column move learn/tutor row shared across Town Dojo, Cultivation, Party Prep, and Reststop Tutor.
 */
export function MoveOptionRow({
  nameZh,
  badge,
  type,
  category,
  power = 0,
  pp,
  level,
  desc,
  action,
}: MoveOptionRowProps) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5">
      <div className="min-w-0">
        <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
          <span className="truncate">{nameZh}</span>
          {badge}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
          <TypeBadge type={type} size="xs" iconOnly />
          <SkyCategoryBadge category={category} size="xs" />
          {power > 0 && (
            <span className="font-pixel-num inline-flex items-center gap-0.5 text-[var(--wf-ink)]" title={`威力 ${power}`}>
              <Zap className="h-2.5 w-2.5 text-[#f59e0b]" aria-label="威力" />
              {power}
            </span>
          )}
          {pp !== undefined && <span className="font-pixel-num">PP {pp}</span>}
          {level !== undefined && <span className="font-pixel-num">Lv.{level}</span>}
        </div>
        {desc && <div className="truncate text-[10px] text-[var(--wf-ink-muted)]">{desc}</div>}
      </div>
      {action}
    </div>
  );
}
