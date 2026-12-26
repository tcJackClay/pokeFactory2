import { getAbilityZh, getNatureZh, getSpeciesZh } from '@rogue/assets/client';
import {
  getExoticTraitLabel,
  getHeldItemZh,
  type PcBoxBucket,
  type PcCleanupReason,
  type PcMemberReview,
} from '@rogue/core';
import type { RogueMonInstance, SafariMonRecord } from '@rogue/shared';
import { getIvTotal } from '../utils/pokemonStats';

const names: Record<PcBoxBucket, string> = {
  regular: '常规仓', legend: '传说仓', unique: '独特仓', exotic: '异域仓',
};
const reasons: Record<PcCleanupReason, string> = {
  starter: '搭档', partner: '双打副手', daycare: '培育寄放', shiny: '闪光', unique: '独特', exotic: '异域',
  item: '携带道具', moves: '已配招', pp: '提升过 PP', best: '同种最高', only: '无同组重复', last: '最后一只',
};

export function pcPosition(row: PcMemberReview) {
  return names[row.bucket] + ' 第 ' + row.position + ' 位';
}

export function ReleaseMember({ mon, place }: { mon: SafariMonRecord | RogueMonInstance; place: string }) {
  const iv = mon.ivs;
  const name = getSpeciesZh(mon.speciesId, mon.name);
  const traitZh = getExoticTraitLabel(mon.uniqueMeta);
  return (
    <div className="space-y-1 break-words leading-relaxed">
      <p className="font-black">
        <span className="mr-2">{place}</span>
        {name}{mon.shiny && ' · 闪光'}{traitZh && ' · ' + traitZh}
      </p>
      <p className="text-xs font-bold">
        {'level' in mon && '等级 ' + mon.level + ' · '}
        {getNatureZh(mon.nature)} · {getAbilityZh(mon.ability, mon.ability)}
        {mon.item && ' · 携带' + getHeldItemZh(mon.item)}
      </p>
      <p className="text-xs font-bold tabular-nums">
        个体值 {getIvTotal(iv)}　HP {iv.hp}　攻击 {iv.atk}　防御 {iv.def}　特攻 {iv.spa}　特防 {iv.spd}　速度 {iv.spe}
      </p>
    </div>
  );
}

function MemberList({ rows, remove }: { rows: PcMemberReview[]; remove: boolean }) {
  return (
    <ul className="divide-y divide-[var(--wf-border-card)]" aria-label={remove ? '将放生' : '将保留'}>
      {rows.map(row => (
        <li key={row.mon.uid} className="space-y-1 py-2">
          <ReleaseMember mon={row.mon} place={pcPosition(row)} />
          <p className="text-xs font-black">
            {remove
              ? '放生 · ' + (row.tiedBest ? '并列最高，排序在后' : '同种有更高个体值') + ' · +₽' + row.refund
              : '保留 · ' + row.reasons.map(reason =>
                  reason === 'best' && row.tiedBest ? '并列最高，排序最先' : reasons[reason]
                ).join('、')}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function PcCleanupList({ rows }: { rows: PcMemberReview[] }) {
  const removed = rows.filter(r => r.refund > 0);
  const kept = rows.filter(r => !r.refund);
  return (
    <>
      <p className="text-xs font-bold leading-relaxed">
        仓位按清理前的原顺序编号。常规和传说仓内，同种非闪光个体按六项个体值总和排序。保留最高的一只，并列时留原顺序最先的一只。
      </p>
      <p className="text-xs font-bold leading-relaxed">
        另保留搭档、双打副手、培育寄放、闪光、独特、异域，以及携带道具、已配招或有 PP 提升记录的个体。仅提升个体值、更改性格或特性不会自动保留。
      </p>
      <section>
        <h3 className="font-black">将放生 {removed.length} 只</h3>
        <MemberList rows={removed} remove />
      </section>
      <details>
        <summary className="cursor-pointer py-3 font-black">保留 {kept.length} 只 · 查看保护原因</summary>
        <MemberList rows={kept} remove={false} />
      </details>
    </>
  );
}
