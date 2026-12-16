import { useEffect, useRef, useState } from 'react';
import { CAMPAIGNS_CATALOG, CHARACTER_CARDS, getCampaignById, getCharacterCardById } from '@rogue/core';
import { getSpeciesZh } from '@rogue/assets';
import type { ApiHealthResponse, CampaignId, LeaderboardEntry, PlayerProfile } from '@rogue/shared';
import { Check, Copy, Crown, Download, Lock, Medal, Sparkles, Trophy, Upload } from 'lucide-react';
import { PokemonSprite } from '../components/PokemonSprite';
import { TrainerAvatar } from '../components/TrainerAvatar';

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
        const data = (await res.json()) as { profile: PlayerProfile; authToken?: string };
        localStorage.setItem('rogue_profile_id', data.profile.id);
        if (data.authToken) {
          localStorage.setItem('rogue_profile_token', data.authToken);
        }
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
      {/* Trainer Character Card (bright tactile .wf-panel, zero nested boxes) */}
      <section className="wf-panel relative overflow-hidden p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="wf-keep-white inline-flex items-center gap-1 rounded-full bg-[#1fc3b3] px-2.5 py-0.5 text-[11px] font-black text-white">
            <Sparkles className="h-3 w-3" />
            {equippedCard.regionZh} · {equippedCard.nameZh}
          </span>
          {profile && (
            <button
              type="button"
              onClick={handleShareCard}
              className="wf-btn wf-btn-slate h-7 gap-1 !rounded-full px-2.5 text-[10.5px]"
            >
              {copied ? <Check className="h-3 w-3 text-[#14998c]" /> : <Copy className="h-3 w-3" />}
              {copied ? '已复制' : '分享战绩'}
            </button>
          )}
        </div>

        <div className="mt-3.5 flex items-center gap-3.5">
          <TrainerAvatar
            sprite={equippedCard.trainerSprite}
            alt={equippedCard.nameZh}
            variant="boss"
            className="h-20 w-20"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black text-[#e0760c]">
              {profile?.customTitle || equippedCard.titleZh}
            </div>
            <h2 className="truncate text-lg font-black text-[var(--wf-ink)]">
              {profile ? profile.nickname : '游客训练家'}
            </h2>
            <p className="mt-1 text-[11px] font-bold text-[#14998c]">
              {equippedCard.passiveDescZh}
            </p>
          </div>
        </div>

        {/* Profile Stats & Showcase Party (flattened with hairline dividers, zero nested boxes) */}
        {profile && (
          <>
            <dl className="mt-3.5 grid grid-cols-3 divide-x divide-[var(--wf-border-card)] border-t border-[var(--wf-border-card)] pt-3 text-center">
              <div className="px-1">
                <dt className="flex items-center justify-center gap-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  <Crown className="h-3 w-3 text-[#e0760c]" />
                  名人堂
                </dt>
                <dd className="font-pixel-num mt-0.5 text-sm font-black text-[#e0760c]">{profile.hallOfFameCount}</dd>
              </div>
              <div className="px-1">
                <dt className="flex items-center justify-center gap-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  <Trophy className="h-3 w-3 text-[#14998c]" />
                  成就
                </dt>
                <dd className="font-pixel-num mt-0.5 text-sm font-black text-[#14998c]">{profile.completedQuests.length}</dd>
              </div>
              <div className="px-1">
                <dt className="text-[10px] font-bold text-[var(--wf-ink-muted)]">收录</dt>
                <dd className="font-pixel-num mt-0.5 text-sm font-black text-[#0284c7]">{profile.safariSpeciesIds.length}</dd>
              </div>
            </dl>

            {/* Showcase 6-slot Team */}
            <div className="mt-3 border-t border-[var(--wf-border-card)] pt-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                <span>代表阵容</span>
                <button
                  type="button"
                  onClick={() => {
                    setNicknameInput(profile.nickname);
                    setTitleInput(profile.customTitle);
                    setEditingName((v) => !v);
                  }}
                  className="font-black text-[#14998c] underline"
                >
                  {editingName ? '取消' : '编辑资料'}
                </button>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {Array.from({ length: 6 }, (_, idx) => {
                  const sp = (profile.bestPartySpeciesIds ?? []).filter(Boolean)[idx];
                  if (!sp) {
                    return (
                      <div
                        key={idx}
                        className="flex h-11 items-center justify-center text-[11px] font-bold text-[var(--wf-ink-muted)] opacity-50"
                      >
                        ·
                      </div>
                    );
                  }
                  return (
                    <div key={sp + idx} className="flex h-11 items-center justify-center">
                      <PokemonSprite speciesId={sp} variant="sky-gen9" className="h-10 w-10 object-contain" />
                    </div>
                  );
                })}
              </div>
            </div>

            {editingName && (
              <div className="mt-3 flex flex-col gap-2 border-t border-[var(--wf-border-card)] pt-3">
                <input
                  type="text"
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder="训练家昵称"
                  className="h-9 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)]"
                />
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="自定义称号"
                  className="h-9 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)]"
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
            角色卡 ({unlockedSet.size}/{CHARACTER_CARDS.length})
          </h3>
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
                  <TrainerAvatar
                    sprite={card.trainerSprite}
                    alt={card.nameZh}
                    variant="trainer"
                    className={`h-13 w-13 ${isUnlocked ? '' : 'opacity-50 grayscale'}`}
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
                    <div className="py-1.5 text-center text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      需登录
                    </div>
                  ) : isEquipped ? (
                    <div className="rounded-lg bg-[#1fc3b3]/15 py-1.5 text-center text-[11px] font-black text-[var(--wf-mint-dark)]">
                      ✓ 已装备
                    </div>
                  ) : isUnlocked ? (
                    <button
                      type="button"
                      disabled={busyCardId === card.id}
                      onClick={() => handleEquipCard(card.id)}
                      className="wf-btn wf-btn-cyan h-8 w-full !rounded-lg text-[11px]"
                    >
                      装备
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
            暂无上榜记录
          </p>
        ) : (
          <div className="mt-2 divide-y divide-[var(--wf-border-card)]">
            {leaderboard.slice(0, 10).map((entry, idx) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 py-2 first:pt-1 last:pb-0 text-xs"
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
          云存档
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
