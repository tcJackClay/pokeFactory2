import { useEffect, useRef, useState } from 'react';
import { CAMPAIGNS_CATALOG, CHARACTER_CARDS, getCampaignById, getCharacterCardById } from '@rogue/core';
import { getSpeciesZh, getTrainerSpriteUrl } from '@rogue/assets';
import type { ApiHealthResponse, CampaignId, LeaderboardEntry, PlayerProfile } from '@rogue/shared';
import { Check, Copy, Crown, Download, Lock, Medal, Sparkles, Trophy, Upload } from 'lucide-react';
import { PokemonSprite } from '../components/PokemonSprite';

interface ProfilePageProps {
  health: ApiHealthResponse | null;
  profile: PlayerProfile | null;
  onGuestLogin: () => Promise<void>;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

export function ProfilePage({ health, profile, onGuestLogin, onProfileUpdated }: ProfilePageProps) {
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nicknameInput, setNicknameInput] = useState(profile?.nickname ?? '');
  const [titleInput, setTitleInput] = useState(profile?.customTitle ?? '');
  const [lbCampaign, setLbCampaign] = useState<'ALL' | CampaignId>('ALL');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const qs = lbCampaign === 'ALL' ? '' : `?campaignId=${lbCampaign}`;
    fetch(`/api/leaderboard${qs}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.items) setLeaderboard(data.items as LeaderboardEntry[]);
      })
      .catch(() => {});
  }, [lbCampaign, profile?.hallOfFameCount, profile?.updatedAt]);

  const handleExportSave = async () => {
    if (!profile) return;
    const res = await fetch(`/api/profile/${profile.id}/export`);
    if (!res.ok) return;
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `emerald-rogue-save-${profile.nickname}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/profile/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile: PlayerProfile };
        localStorage.setItem('rogue_profile_id', data.profile.id);
        onProfileUpdated(data.profile);
        setImportMsg('存档导入成功！');
      } else {
        setImportMsg('存档格式无效');
      }
    } catch {
      setImportMsg('读取存档文件失败');
    }
    setTimeout(() => setImportMsg(null), 3000);
  };

  const equippedCard = getCharacterCardById(profile?.equippedCardId ?? 'brendan');
  const unlockedSet = new Set(profile?.unlockedCardIds ?? ['brendan', 'may']);

  const handleUnlockCard = async (cardId: string) => {
    if (!profile) return;
    setBusyCardId(cardId);
    try {
      const res = await fetch('/api/cards/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, cardId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile: PlayerProfile };
        onProfileUpdated(data.profile);
      }
    } finally {
      setBusyCardId(null);
    }
  };

  const handleEquipCard = async (cardId: string, opts?: { nickname?: string; customTitle?: string }) => {
    if (!profile) return;
    setBusyCardId(cardId);
    try {
      const res = await fetch('/api/cards/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: profile.id,
          cardId,
          nickname: opts?.nickname,
          customTitle: opts?.customTitle,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile: PlayerProfile };
        onProfileUpdated(data.profile);
        setEditingName(false);
      }
    } finally {
      setBusyCardId(null);
    }
  };

  const handleShareCard = () => {
    if (!profile) return;
    const teamText = (profile.bestPartySpeciesIds ?? [])
      .map((s) => getSpeciesZh(s, s))
      .join(' / ');
    const shareText = `【绿宝石肉鸽 · 训练家名片】\n训练家：${profile.nickname}（${profile.customTitle}）\n角色卡：${equippedCard.nameZh} · ${equippedCard.regionZh}\n名人堂通关：${profile.hallOfFameCount} 次 | 成就：${profile.completedQuests.length} 项 | 原野区收录：${profile.safariSpeciesIds.length} 种\n代表阵容：${teamText || '冒险准备中'}`;
    navigator.clipboard?.writeText(shareText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col gap-3 px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {/* Trainer Character Card (wf-banner hero style) */}
      <section
        className={`theme-keep-dark relative overflow-hidden rounded-2xl border-2 border-white bg-gradient-to-br ${equippedCard.accentGradient} p-4 shadow-md`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/60 px-2.5 py-0.5 text-[11px] font-black text-white backdrop-blur">
            <Sparkles className="h-3 w-3 text-amber-300" />
            人物角色卡 · {equippedCard.regionZh}
          </span>
          {profile && (
            <button
              type="button"
              onClick={handleShareCard}
              className="flex items-center gap-1 rounded-full bg-slate-950/60 px-2.5 py-1 text-[10px] font-semibold text-slate-200 active:bg-slate-800"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? '已复制名片' : '复制战绩'}
            </button>
          )}
        </div>

        <div className="mt-4 flex items-center gap-3.5">
          <img
            src={getTrainerSpriteUrl(equippedCard.trainerSprite)}
            alt={equippedCard.nameZh}
            className="pixelated h-22 w-22 shrink-0 rounded-2xl border border-white/15 bg-slate-950/70 object-contain p-1 shadow-inner"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-amber-300">
              {profile?.customTitle || equippedCard.titleZh}
            </div>
            <h2 className="truncate text-lg font-extrabold text-white">
              {profile ? profile.nickname : '未登录训练家'}
            </h2>
            <p className="mt-1 text-[11px] text-emerald-200/90">
              开局被动：{equippedCard.passiveDescZh}
            </p>
            {profile && (
              <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                <span className="rounded-lg bg-slate-950/60 px-2 py-0.5 font-mono text-amber-300">
                  ₽{profile.money}
                </span>
                <span className="rounded-lg bg-slate-950/60 px-2 py-0.5 font-mono text-sky-300">
                  建材 {profile.buildingSupplies}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Profile Stats & Showcase Party */}
        {profile && (
          <>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-950/55 p-2">
                <dt className="flex items-center justify-center gap-1 text-[10px] text-slate-400">
                  <Crown className="h-3 w-3 text-amber-300" />
                  名人堂
                </dt>
                <dd className="mt-0.5 text-sm font-extrabold text-amber-300">{profile.hallOfFameCount}</dd>
              </div>
              <div className="rounded-xl bg-slate-950/55 p-2">
                <dt className="flex items-center justify-center gap-1 text-[10px] text-slate-400">
                  <Trophy className="h-3 w-3 text-emerald-300" />
                  成就解锁
                </dt>
                <dd className="mt-0.5 text-sm font-extrabold text-emerald-300">{profile.completedQuests.length}</dd>
              </div>
              <div className="rounded-xl bg-slate-950/55 p-2">
                <dt className="text-[10px] text-slate-400">原野区收录</dt>
                <dd className="mt-0.5 text-sm font-extrabold text-sky-300">{profile.safariSpeciesIds.length}</dd>
              </div>
            </dl>

            {/* Showcase 6-slot Team */}
            <div className="mt-3 rounded-2xl bg-slate-950/55 p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>代表阵容展示</span>
                <button
                  type="button"
                  onClick={() => {
                    setNicknameInput(profile.nickname);
                    setTitleInput(profile.customTitle);
                    setEditingName((v) => !v);
                  }}
                  className="text-emerald-300 underline"
                >
                  {editingName ? '取消编辑' : '自定义昵称/称号'}
                </button>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {Array.from({ length: 6 }, (_, idx) => {
                  const sp = profile.bestPartySpeciesIds[idx];
                  if (!sp) {
                    return (
                      <div
                        key={idx}
                        className="flex h-11 items-center justify-center rounded-lg border border-dashed border-white/10 text-[9px] text-slate-600"
                      >
                        —
                      </div>
                    );
                  }
                  return (
                    <div
                      key={sp + idx}
                      className="flex h-11 items-center justify-center rounded-lg bg-slate-900/80"
                    >
                      <PokemonSprite speciesId={sp} variant="gen5" className="h-10 w-10 object-contain" />
                    </div>
                  );
                })}
              </div>
            </div>

            {editingName && (
              <div className="mt-3 flex flex-col gap-2 rounded-2xl bg-slate-950/80 p-3">
                <input
                  type="text"
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder="训练家昵称"
                  className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="自定义称号"
                  className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleEquipCard(equippedCard.id, {
                      nickname: nicknameInput,
                      customTitle: titleInput,
                    })
                  }
                  className="h-9 rounded-lg bg-emerald-500 text-xs font-bold text-slate-950"
                >
                  保存名片设置
                </button>
              </div>
            )}
          </>
        )}

        {!profile && (
          <button
            type="button"
            onClick={onGuestLogin}
            disabled={!health}
            className="wf-btn wf-btn-gold mt-4 h-11 w-full text-sm"
          >
            {health ? '创建云端训练家档案' : '后端未连接'}
          </button>
        )}
      </section>

      {/* Character Card Collection Gallery */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black tracking-wide text-[var(--wf-ink)]">
            角色卡收藏柜 ({unlockedSet.size}/{CHARACTER_CARDS.length})
          </h3>
          <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">完成成就获取建材解锁</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {CHARACTER_CARDS.map((card) => {
            const isUnlocked = unlockedSet.has(card.id);
            const isEquipped = profile?.equippedCardId === card.id;
            const canAfford = (profile?.buildingSupplies ?? 0) >= card.unlockCostSupplies;

            return (
              <div
                key={card.id}
                className={`wf-panel flex flex-col justify-between p-2.5 ${
                  isEquipped
                    ? '!border-[#1fc3b3] ring-1 ring-[#1fc3b3]/35'
                    : isUnlocked
                      ? ''
                      : 'opacity-85'
                }`}
              >
                <div className="flex items-center gap-2">
                  <img
                    src={getTrainerSpriteUrl(card.trainerSprite)}
                    alt={card.nameZh}
                    className={`pixelated h-13 w-13 shrink-0 rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] p-1 object-contain ${
                      isUnlocked ? '' : 'opacity-50 grayscale'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-black text-[var(--wf-ink)]">{card.nameZh}</div>
                    <div className="truncate text-[10px] font-bold text-[#e0760c]">{card.titleZh}</div>
                    <div className="mt-0.5 text-[9px] font-bold text-[var(--wf-ink-muted)]">{card.regionZh}地区</div>
                  </div>
                </div>

                <p className="mt-2 line-clamp-2 text-[10px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                  {card.passiveDescZh}
                </p>

                <div className="mt-2.5">
                  {!profile ? (
                    <div className="wf-card py-1.5 text-center text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      请先创建档案
                    </div>
                  ) : isEquipped ? (
                    <div className="rounded-lg bg-[#e6faf7] py-1.5 text-center text-[11px] font-black text-[#128a7e]">
                      ✓ 已装备
                    </div>
                  ) : isUnlocked ? (
                    <button
                      type="button"
                      disabled={busyCardId === card.id}
                      onClick={() => handleEquipCard(card.id)}
                      className="wf-btn wf-btn-cyan h-8 w-full !rounded-lg text-[11px]"
                    >
                      装备此卡
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford || busyCardId === card.id}
                      onClick={() => handleUnlockCard(card.id)}
                      className={`wf-btn h-8 w-full gap-1 !rounded-lg text-[11px] ${
                        canAfford ? 'wf-btn-gold' : 'wf-btn-slate'
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      ◈{card.unlockCostSupplies} 解锁
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Global Campaign Leaderboard */}
      <section className="wf-panel p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-black text-[#e0760c]">
            <Medal className="h-4 w-4" />
            全服战役排行榜
          </h3>
          <select
            value={lbCampaign}
            onChange={(e) => setLbCampaign(e.target.value as 'ALL' | CampaignId)}
            className="rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2 py-1 text-[11px] font-bold text-[var(--wf-ink)]"
          >
            <option value="ALL">全部战役</option>
            {CAMPAIGNS_CATALOG.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameZh}
              </option>
            ))}
          </select>
        </div>

        {leaderboard.length === 0 ? (
          <p className="mt-3 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
            暂无上榜记录，完成一局冒险即可自动登榜！
          </p>
        ) : (
          <div className="mt-2.5 flex flex-col gap-1.5">
            {leaderboard.slice(0, 10).map((entry, idx) => (
              <div
                key={entry.id}
                className="wf-card flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`wf-keep-white flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                      idx === 0
                        ? 'bg-[#ff9421] text-white'
                        : idx === 1
                          ? 'bg-[#94a3b8] text-white'
                          : idx === 2
                            ? 'bg-[#b45309] text-white'
                            : 'bg-[var(--wf-seg-bg)] !text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-black text-[var(--wf-ink)]">
                      {entry.nickname} {entry.victory ? '👑' : ''}
                    </div>
                    <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      {getCampaignById(entry.campaignId).nameZh} · {entry.badges} 徽章 · {entry.battlesWon} 胜
                    </div>
                  </div>
                </div>
                <span className="font-pixel-num shrink-0 text-sm font-black text-[#14998c]">
                  {entry.score}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cloud Save Export / Import */}
      <section className="wf-panel p-3.5">
        <h3 className="text-xs font-black text-[var(--wf-ink-muted)]">
          云存档备份与迁移
        </h3>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!profile}
            onClick={handleExportSave}
            className="wf-btn wf-btn-slate h-10 gap-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            导出存档
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="wf-btn wf-btn-cyan h-10 gap-1.5 text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            导入恢复
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = '';
            }}
          />
        </div>
        {importMsg && <p className="mt-2 text-center text-xs font-black text-[#14998c]">{importMsg}</p>}
      </section>
    </div>
  );
}
