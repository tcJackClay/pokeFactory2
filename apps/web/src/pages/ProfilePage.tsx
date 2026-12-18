import { useCallback, useEffect, useRef, useState } from 'react';
import { getDexSpeciesById } from '@rogue/battle-adapter';
import {
  ACHIEVEMENTS_CATALOG,
  CAMPAIGNS_CATALOG,
  canUnlockCardByAchievement,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  getCampaignById,
  getCardFrameById,
  getCharacterCardById,
  getHonorBadgeById,
  getTitleById,
  HONOR_BADGES_CATALOG,
  RARITY_STYLE_MAP,
  TITLES_CATALOG,
  TOWN_STYLES_CATALOG,
} from '@rogue/core';
import { getSpeciesZh } from '@rogue/assets';
import type {
  ApiHealthResponse,
  CampaignId,
  HallOfFameChampionSummary,
  LeaderboardEntry,
  PlayerProfile,
  TownStyleId,
  VictoryLapDifficulty,
  VictoryLapRankEntry,
} from '@rogue/shared';
import {
  Check,
  Copy,
  Crown,
  Download,
  Flame,
  Lock,
  Medal,
  Palette,
  Pencil,
  RefreshCw,
  Sparkles,
  Trophy,
  Upload,
} from 'lucide-react';
import { PokemonSprite } from '../components/PokemonSprite';
import { TrainerAvatar } from '../components/TrainerAvatar';
import { apiFetch } from '../utils/basePath';

interface ProfilePageProps {
  health: ApiHealthResponse | null;
  profile: PlayerProfile | null;
  onGuestLogin: () => Promise<void>;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

const DIFFICULTY_TABS: Array<{ id: VictoryLapDifficulty; label: string }> = [
  { id: 'EASY', label: '轻松' },
  { id: 'AVERAGE', label: '标准' },
  { id: 'HARD', label: '困难' },
  { id: 'BRUTAL', label: '残酷' },
];

type BoardViewTab = 'VICTORY_LAP' | 'HALL_OF_FAME' | 'ADVENTURE';
type WardrobeTab = 'TITLES' | 'FRAMES' | 'BADGES' | 'TOWN';

export function ProfilePage({ health, profile, onGuestLogin, onProfileUpdated }: ProfilePageProps) {
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [busyCosmeticId, setBusyCosmeticId] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [copied, setCopied] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nicknameInput, setNicknameInput] = useState(profile?.nickname ?? '');
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [wardrobeTab, setWardrobeTab] = useState<WardrobeTab>('TITLES');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [boardDiff, setBoardDiff] = useState<VictoryLapDifficulty>('AVERAGE');
  const [boardTab, setBoardTab] = useState<BoardViewTab>('VICTORY_LAP');
  const [lbCampaign, setLbCampaign] = useState<'ALL' | CampaignId>('ALL');
  const [vlRanks, setVlRanks] = useState<VictoryLapRankEntry[]>([]);
  const [hofChampions, setHofChampions] = useState<HallOfFameChampionSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [refreshingBoards, setRefreshingBoards] = useState(false);

  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 3000);
  };

  const fetchBoards = useCallback(async () => {
    setRefreshingBoards(true);
    try {
      const qsAdv =
        lbCampaign === 'ALL'
          ? `?difficulty=${boardDiff}`
          : `?difficulty=${boardDiff}&campaignId=${lbCampaign}`;
      const [vlRes, hofRes, advRes] = await Promise.all([
        apiFetch(`/api/victory-lap/leaderboard?difficulty=${boardDiff}`),
        apiFetch(`/api/hall-of-fame?difficulty=${boardDiff}`),
        apiFetch(`/api/leaderboard${qsAdv}`),
      ]);
      if (vlRes.ok) {
        const d = (await vlRes.json()) as { items?: VictoryLapRankEntry[] };
        setVlRanks(d.items ?? []);
      }
      if (hofRes.ok) {
        const d = (await hofRes.json()) as { items?: HallOfFameChampionSummary[] };
        setHofChampions(d.items ?? []);
      }
      if (advRes.ok) {
        const d = (await advRes.json()) as { items?: LeaderboardEntry[] };
        setLeaderboard(d.items ?? []);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setRefreshingBoards(false);
    }
  }, [boardDiff, lbCampaign]);

  useEffect(() => {
    void fetchBoards();
  }, [fetchBoards, profile?.hallOfFameCount, profile?.updatedAt]);

  const handleExportSave = async () => {
    if (!profile) return;
    const res = await apiFetch(`/api/profile/${profile.id}/export`);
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
      const res = await apiFetch('/api/profile/import', {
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
  const equippedTitle = getTitleById(profile?.equippedTitleId);
  const equippedFrame = getCardFrameById(profile?.equippedFrameId);
  const equippedBadges = (profile?.equippedBadgeIds ?? [])
    .map((id) => getHonorBadgeById(id))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const unlockedCardSet = new Set(profile?.unlockedCardIds ?? ['brendan', 'may']);
  const unlockedTitleSet = new Set(profile?.unlockedTitleIds ?? []);
  const unlockedFrameSet = new Set(profile?.unlockedFrameIds ?? ['classic_mint']);
  const unlockedBadgeSet = new Set(profile?.unlockedBadgeIds ?? []);
  const equippedBadgeSet = new Set(profile?.equippedBadgeIds ?? []);
  const unlockedTownStyles = new Set<TownStyleId>(profile?.unlockedTownStyles ?? ['wooden']);

  const validAchIds = new Set(ACHIEVEMENTS_CATALOG.map((q) => q.id));
  const validCompletedCount = (profile?.completedQuests ?? []).filter((id) => validAchIds.has(id)).length;

  const handleSaveNickname = async () => {
    if (!profile) return;
    const cleaned = nicknameInput.trim().slice(0, 16);
    if (!cleaned) return;
    setSavingName(true);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/nickname`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: cleaned }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile: PlayerProfile };
        onProfileUpdated(data.profile);
        setEditingName(false);
        void fetchBoards();
      }
    } finally {
      setSavingName(false);
    }
  };

  const handleUnlockCard = async (cardId: string) => {
    if (!profile) return;
    setBusyCardId(cardId);
    try {
      const res = await apiFetch('/api/cards/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, cardId }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        onProfileUpdated(data.profile);
        showNotice(`已解锁角色卡「${getCharacterCardById(cardId).nameZh}」！`);
      } else if (data.error) {
        showNotice(data.error);
      }
    } finally {
      setBusyCardId(null);
    }
  };

  const handleEquipCard = async (cardId: string) => {
    if (!profile) return;
    setBusyCardId(cardId);
    try {
      const res = await apiFetch('/api/cards/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, cardId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile: PlayerProfile };
        onProfileUpdated(data.profile);
        void fetchBoards();
      }
    } finally {
      setBusyCardId(null);
    }
  };

  const handleEquipCosmetic = async (payload: {
    titleId?: string | null;
    frameId?: string;
    badgeIds?: string[];
  }, key: string) => {
    if (!profile) return;
    setBusyCosmeticId(key);
    try {
      const res = await apiFetch('/api/cosmetics/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, ...payload }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        onProfileUpdated(data.profile);
        void fetchBoards();
      } else if (data.error) {
        showNotice(data.error);
      }
    } finally {
      setBusyCosmeticId(null);
    }
  };

  const handleBuyFrame = async (frameId: string) => {
    if (!profile) return;
    setBusyCosmeticId(frameId);
    try {
      const res = await apiFetch('/api/cosmetics/buy-frame', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, frameId }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        onProfileUpdated(data.profile);
        void fetchBoards();
        showNotice(`已解锁并装备卡框「${getCardFrameById(frameId).nameZh}」！`);
      } else if (data.error) {
        showNotice(data.error);
      }
    } finally {
      setBusyCosmeticId(null);
    }
  };

  const handleToggleBadge = (badgeId: string) => {
    const current = [...(profile?.equippedBadgeIds ?? [])];
    if (current.includes(badgeId)) {
      void handleEquipCosmetic({ badgeIds: current.filter((b) => b !== badgeId) }, badgeId);
    } else if (current.length < 3) {
      void handleEquipCosmetic({ badgeIds: [...current, badgeId] }, badgeId);
    } else {
      showNotice('最多同时佩戴 3 枚荣耀挂件，请先取消 1 枚。');
    }
  };

  const handleTownStyle = async (styleId: TownStyleId, alreadyOwned: boolean) => {
    if (!profile) return;
    setBusyCosmeticId(styleId);
    try {
      const endpoint = alreadyOwned
        ? `/api/profile/${profile.id}/town-style`
        : `/api/profile/${profile.id}/town/unlock-style`;
      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ styleId }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        onProfileUpdated(data.profile);
        showNotice(alreadyOwned ? '已切换城镇风貌！' : '已解锁并切换城镇风貌！');
      } else if (data.error) {
        showNotice(data.error);
      }
    } finally {
      setBusyCosmeticId(null);
    }
  };

  const handleShareCard = () => {
    if (!profile) return;
    const teamText = (profile.bestPartySpeciesIds ?? [])
      .map((s) => getSpeciesZh(s, s))
      .join(' / ');
    const titleStr = equippedTitle ? `【${equippedTitle.nameZh}】` : '';
    const shareText = `【绿宝石肉鸽 · 训练家名片】\n训练家：${titleStr}${profile.nickname}\n角色卡：${equippedCard.nameZh} · ${equippedCard.passiveTagZh}\n名人堂通关：${profile.hallOfFameCount} 次 | 成就：${validCompletedCount}/${ACHIEVEMENTS_CATALOG.length} | 收录：${profile.safariSpeciesIds.length} 种\n代表阵容：${teamText || '冒险准备中'}`;
    navigator.clipboard?.writeText(shareText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const bestStreaks = profile?.victoryLapBestStreakByDifficulty ?? {};

  return (
    <div className="flex flex-col gap-3 px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {actionNotice && (
        <div className="wf-panel !border-[#1fc3b3] bg-[#ecfdf5] px-3 py-2 text-center text-xs font-black text-[#0f766e]">
          {actionNotice}
        </div>
      )}

      {/* Trainer Character Card (Live 4-Slot Cosmetics Preview!) */}
      <section
        className={`wf-panel relative overflow-hidden p-4 ${equippedFrame.borderClass} ${equippedFrame.surfaceTintClass}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="wf-keep-white inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black text-white"
            style={{ backgroundColor: equippedFrame.accentHex }}
          >
            <Sparkles className="h-3 w-3" />
            {equippedCard.regionZh} · {equippedCard.nameZh}
          </span>
          <div className="flex items-center gap-1.5">
            {profile && (
              <button
                type="button"
                onClick={() => setWardrobeOpen((v) => !v)}
                className={`wf-btn h-7 gap-1 !rounded-full px-2.5 text-[10.5px] ${
                  wardrobeOpen ? 'wf-btn-gold' : 'wf-btn-cyan'
                }`}
              >
                <Palette className="h-3 w-3" />
                {wardrobeOpen ? '收起装扮' : '外观装扮'}
              </button>
            )}
            {profile && (
              <button
                type="button"
                onClick={handleShareCard}
                className="wf-btn wf-btn-slate h-7 gap-1 !rounded-full px-2.5 text-[10.5px]"
              >
                {copied ? <Check className="h-3 w-3 text-[#14998c]" /> : <Copy className="h-3 w-3" />}
                {copied ? '已复制' : '分享'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-3.5 flex items-center gap-3.5">
          <TrainerAvatar
            sprite={equippedCard.trainerSprite}
            alt={equippedCard.nameZh}
            variant="boss"
            className="h-20 w-20"
          />
          <div className="min-w-0 flex-1">
            {equippedTitle && (
              <div
                className={`mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                  RARITY_STYLE_MAP[equippedTitle.rarity].pillClass
                }`}
              >
                <Crown className="h-2.5 w-2.5" />
                {equippedTitle.nameZh}
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-lg font-black text-[var(--wf-ink)]">
                {profile ? profile.nickname : '游客训练家'}
              </h2>
              {equippedBadges.length > 0 && (
                <span
                  className="inline-flex shrink-0 items-center gap-0.5 text-sm"
                  title={equippedBadges.map((b) => b.nameZh).join(' · ')}
                >
                  {equippedBadges.map((b) => (
                    <span key={b.id}>{b.icon}</span>
                  ))}
                </span>
              )}
              {profile && (
                <button
                  type="button"
                  onClick={() => {
                    setNicknameInput(profile.nickname);
                    setEditingName((v) => !v);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1fc3b3]/15 px-2 py-0.5 text-[10.5px] font-black text-[#0f766e] transition active:scale-95"
                >
                  <Pencil className="h-3 w-3" />
                  {editingName ? '取消' : '改名'}
                </button>
              )}
            </div>
            <p className="mt-1 text-[11px] font-bold text-[#14998c]">
              【{equippedCard.passiveTagZh}】{equippedCard.passiveDescZh}
            </p>
          </div>
        </div>

        {/* Inline Nickname Editor */}
        {profile && editingName && (
          <div className="mt-3 flex items-center gap-2 border-t border-[var(--wf-border-card)] pt-3">
            <input
              type="text"
              maxLength={16}
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSaveNickname();
              }}
              placeholder="输入训练家昵称（最多16字）"
              className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)]"
            />
            <button
              type="button"
              disabled={savingName || !nicknameInput.trim()}
              onClick={() => void handleSaveNickname()}
              className="wf-btn wf-btn-emerald h-9 shrink-0 px-3.5 text-xs disabled:opacity-50"
            >
              {savingName ? '保存中…' : '保存昵称'}
            </button>
          </div>
        )}

        {/* Profile Stats & Showcase Party */}
        {profile && (
          <>
            <dl className="mt-3.5 grid grid-cols-3 divide-x divide-[var(--wf-border-card)] border-t border-[var(--wf-border-card)] pt-3 text-center">
              <div className="px-1">
                <dt className="flex items-center justify-center gap-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  <Crown className="h-3 w-3 text-[#e0760c]" />
                  名人堂
                </dt>
                <dd className="font-pixel-num mt-0.5 text-sm font-black text-[#e0760c]">
                  {profile.hallOfFameCount}
                </dd>
              </div>
              <div className="px-1">
                <dt className="flex items-center justify-center gap-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  <Trophy className="h-3 w-3 text-[#14998c]" />
                  成就
                </dt>
                <dd className="font-pixel-num mt-0.5 text-sm font-black text-[#14998c]">
                  {validCompletedCount}/{ACHIEVEMENTS_CATALOG.length}
                </dd>
              </div>
              <div className="px-1">
                <dt className="text-[10px] font-bold text-[var(--wf-ink-muted)]">收录</dt>
                <dd className="font-pixel-num mt-0.5 text-sm font-black text-[#0284c7]">
                  {profile.safariSpeciesIds.length}
                </dd>
              </div>
            </dl>

            {/* Personal Victory Lap Best Streaks per Difficulty */}
            {Object.values(bestStreaks).some((v) => (v ?? 0) > 0) && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 border-t border-[var(--wf-border-card)] pt-2 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                <span className="inline-flex items-center gap-1 font-black text-[#d97706]">
                  <Flame className="h-3 w-3" />
                  胜利圈最高连胜
                </span>
                <div className="font-pixel-num flex flex-wrap gap-1.5">
                  {DIFFICULTY_TABS.map((d) => {
                    const streak = bestStreaks[d.id] ?? 0;
                    if (streak <= 0) return null;
                    return (
                      <span
                        key={d.id}
                        className="rounded-full bg-[#fff7ed] px-2 py-0.5 text-[10px] font-black text-[#c2410c]"
                      >
                        {d.label} {streak}胜
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Showcase 6-slot Team */}
            <div className="mt-3 border-t border-[var(--wf-border-card)] pt-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                <span>代表阵容</span>
                <span className="text-[10px] font-bold opacity-75">称号·卡框·挂件全服榜单同步展示</span>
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
                      <PokemonSprite
                        speciesId={sp}
                        dexNum={getDexSpeciesById(sp)?.num || undefined}
                        variant="sky-gen9"
                        className="h-10 w-10 object-contain"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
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

      {/* Unified 4-Slot Player Cosmetics Wardrobe (Zero Stat Inflation) */}
      {profile && wardrobeOpen && (
        <section className="wf-panel p-3.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-black text-[#0f766e]">
              <Palette className="h-4 w-4" />
              外观装扮衣橱（纯荣誉外观 · 零战力膨胀）
            </h3>
            <span className="font-pixel-num text-[10.5px] font-black text-[#e0760c]">
              ₽{profile.money.toLocaleString()}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-4 gap-1 rounded-xl bg-[var(--wf-seg-bg)] p-1">
            {(
              [
                { id: 'TITLES', label: `称号(${unlockedTitleSet.size})` },
                { id: 'FRAMES', label: `卡框(${unlockedFrameSet.size})` },
                { id: 'BADGES', label: `挂件(${equippedBadgeSet.size}/3)` },
                { id: 'TOWN', label: `城镇(${unlockedTownStyles.size})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setWardrobeTab(tab.id)}
                className={`rounded-lg py-1.5 text-[10.5px] font-black transition ${
                  wardrobeTab === tab.id
                    ? 'bg-[var(--wf-bg-panel)] text-[#0f766e] shadow-xs'
                    : 'text-[var(--wf-ink-muted)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Slot 1: Achievement Titles */}
          {wardrobeTab === 'TITLES' && (
            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold text-[var(--wf-ink-muted)]">
                <span>纯成就解锁 · 领取成就后自动收录</span>
                {profile.equippedTitleId && (
                  <button
                    type="button"
                    disabled={busyCosmeticId === 'clear_title'}
                    onClick={() => void handleEquipCosmetic({ titleId: null }, 'clear_title')}
                    className="text-[#e11d48] underline"
                  >
                    卸下称号
                  </button>
                )}
              </div>
              <div className="max-h-60 divide-y divide-[var(--wf-border-card)] overflow-y-auto pr-0.5">
                {TITLES_CATALOG.map((t) => {
                  const unlocked = unlockedTitleSet.has(t.id);
                  const equipped = profile.equippedTitleId === t.id;
                  return (
                    <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-black ${
                              RARITY_STYLE_MAP[t.rarity].pillClass
                            } ${unlocked ? '' : 'opacity-55'}`}
                          >
                            {t.nameZh}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] font-medium text-[var(--wf-ink-muted)]">
                          {t.descZh}
                        </p>
                      </div>
                      {equipped ? (
                        <span className="shrink-0 text-[10.5px] font-black text-[#14998c]">✓ 已佩戴</span>
                      ) : unlocked ? (
                        <button
                          type="button"
                          disabled={busyCosmeticId === t.id}
                          onClick={() => void handleEquipCosmetic({ titleId: t.id }, t.id)}
                          className="wf-btn wf-btn-cyan h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                        >
                          佩戴
                        </button>
                      ) : (
                        <span className="shrink-0 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          <Lock className="inline h-3 w-3" /> 成就解锁
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Slot 2: Card Frames */}
          {wardrobeTab === 'FRAMES' && (
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {CARD_FRAMES_CATALOG.map((f) => {
                const unlocked = f.unlockType === 'free' || unlockedFrameSet.has(f.id);
                const equipped = (profile.equippedFrameId ?? 'classic_mint') === f.id;
                const canAfford = f.unlockType === 'gold' && profile.money >= (f.priceMoney ?? 0);
                return (
                  <div
                    key={f.id}
                    className={`flex flex-col justify-between rounded-xl border border-[var(--wf-border-card)] p-2.5 ${f.borderClass} ${f.surfaceTintClass}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-[var(--wf-ink)]">{f.nameZh}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-black ${
                            RARITY_STYLE_MAP[f.rarity].pillClass
                          }`}
                        >
                          {RARITY_STYLE_MAP[f.rarity].labelZh}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] leading-snug text-[var(--wf-ink-muted)]">{f.descZh}</p>
                    </div>
                    <div className="mt-2">
                      {equipped ? (
                        <div className="rounded-lg bg-[#1fc3b3]/15 py-1 text-center text-[10.5px] font-black text-[#0f766e]">
                          ✓ 使用中
                        </div>
                      ) : unlocked ? (
                        <button
                          type="button"
                          disabled={busyCosmeticId === f.id}
                          onClick={() => void handleEquipCosmetic({ frameId: f.id }, f.id)}
                          className="wf-btn wf-btn-cyan h-7 w-full !rounded-lg text-[10.5px]"
                        >
                          装备
                        </button>
                      ) : f.unlockType === 'gold' ? (
                        <button
                          type="button"
                          disabled={!canAfford || busyCosmeticId === f.id}
                          onClick={() => void handleBuyFrame(f.id)}
                          className={`wf-btn h-7 w-full !rounded-lg text-[10.5px] ${
                            canAfford ? 'wf-btn-gold' : 'wf-btn-slate'
                          }`}
                        >
                          ₽{(f.priceMoney ?? 0).toLocaleString()} 解锁
                        </button>
                      ) : (
                        <div className="rounded-lg bg-[var(--wf-seg-bg)] py-1 text-center text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          <Lock className="mr-0.5 inline h-2.5 w-2.5" />
                          成就专属
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Slot 3: Honor Badges (Max 3 Equipped) */}
          {wardrobeTab === 'BADGES' && (
            <div className="mt-2.5 space-y-2">
              <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                可自由勾选最多 3 枚已解锁成就挂件展示在名片与全服榜单（已选 {equippedBadgeSet.size}/3）
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {HONOR_BADGES_CATALOG.map((b) => {
                  const unlocked = unlockedBadgeSet.has(b.id);
                  const equipped = equippedBadgeSet.has(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={!unlocked || busyCosmeticId === b.id}
                      onClick={() => handleToggleBadge(b.id)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                        equipped
                          ? 'border-[#1fc3b3] bg-[#1fc3b3]/10'
                          : unlocked
                            ? 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
                            : 'border-[var(--wf-border-card)] bg-[var(--wf-seg-bg)] opacity-55'
                      }`}
                    >
                      <span className="text-lg leading-none">{b.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-black text-[var(--wf-ink)]">
                          {b.nameZh} {equipped ? '✓' : ''}
                        </div>
                        <div className="truncate text-[9.5px] font-medium text-[var(--wf-ink-muted)]">
                          {b.descZh}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Slot 4: Town Styles (Consolidated from TownPage) */}
          {wardrobeTab === 'TOWN' && (
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {TOWN_STYLES_CATALOG.map((st) => {
                const owned = st.price === 0 || unlockedTownStyles.has(st.id);
                const active = (profile.townStyle ?? 'wooden') === st.id;
                const canAfford = profile.money >= st.price;
                return (
                  <div
                    key={st.id}
                    className={`flex flex-col justify-between rounded-xl border p-2.5 ${
                      active ? 'border-[#1fc3b3] bg-[#1fc3b3]/10' : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black text-[var(--wf-ink)]">{st.nameZh}</div>
                      <p className="mt-0.5 text-[10px] text-[var(--wf-ink-muted)]">
                        {st.price === 0 ? '默认城镇外观风貌' : `收藏外观 · ₽${st.price.toLocaleString()}`}
                      </p>
                    </div>
                    <div className="mt-2">
                      {active ? (
                        <div className="rounded-lg bg-[#1fc3b3]/15 py-1 text-center text-[10.5px] font-black text-[#0f766e]">
                          ✓ 当前风貌
                        </div>
                      ) : owned ? (
                        <button
                          type="button"
                          disabled={busyCosmeticId === st.id}
                          onClick={() => void handleTownStyle(st.id, true)}
                          className="wf-btn wf-btn-cyan h-7 w-full !rounded-lg text-[10.5px]"
                        >
                          切换
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford || busyCosmeticId === st.id}
                          onClick={() => void handleTownStyle(st.id, false)}
                          className={`wf-btn h-7 w-full !rounded-lg text-[10.5px] ${
                            canAfford ? 'wf-btn-gold' : 'wf-btn-slate'
                          }`}
                        >
                          ₽{st.price.toLocaleString()} 解锁
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Per-Difficulty Hall of Fame & Victory Lap Leaderboards (With Server-Wide Cosmetics!) */}
      <section className="wf-panel p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-black text-[#e0760c]">
            <Medal className="h-4 w-4" />
            全服名人堂与分难度榜
          </h3>
          <button
            type="button"
            disabled={refreshingBoards}
            onClick={() => void fetchBoards()}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--wf-seg-bg)] px-2 py-1 text-[10.5px] font-black text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-ink)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${refreshingBoards ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>

        {/* 4 Difficulty Tabs */}
        <div className="mt-2.5 grid grid-cols-4 gap-1 rounded-xl bg-[var(--wf-seg-bg)] p-1">
          {DIFFICULTY_TABS.map((tab) => {
            const active = boardDiff === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBoardDiff(tab.id)}
                className={`rounded-lg py-1.5 text-[11px] font-black transition ${
                  active
                    ? 'bg-[var(--wf-bg-panel)] text-[#0f766e] shadow-xs'
                    : 'text-[var(--wf-ink-muted)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Sub-view Switch */}
        <div className="mt-2 grid grid-cols-3 gap-1 border-b border-[var(--wf-border-card)] pb-2">
          <button
            type="button"
            onClick={() => setBoardTab('VICTORY_LAP')}
            className={`rounded-lg py-1 text-[11px] font-black transition ${
              boardTab === 'VICTORY_LAP'
                ? 'bg-[#ff9421]/15 text-[#d97706]'
                : 'text-[var(--wf-ink-muted)]'
            }`}
          >
            胜利圈连胜榜
          </button>
          <button
            type="button"
            onClick={() => setBoardTab('HALL_OF_FAME')}
            className={`rounded-lg py-1 text-[11px] font-black transition ${
              boardTab === 'HALL_OF_FAME'
                ? 'bg-[#1fc3b3]/15 text-[#0f766e]'
                : 'text-[var(--wf-ink-muted)]'
            }`}
          >
            殿堂名人录 ({hofChampions.length})
          </button>
          <button
            type="button"
            onClick={() => setBoardTab('ADVENTURE')}
            className={`rounded-lg py-1 text-[11px] font-black transition ${
              boardTab === 'ADVENTURE'
                ? 'bg-[#0284c7]/15 text-[#0284c7]'
                : 'text-[var(--wf-ink-muted)]'
            }`}
          >
            冒险总分榜
          </button>
        </div>

        {/* Sub-view 1: Victory Lap Streak Leaderboard */}
        {boardTab === 'VICTORY_LAP' && (
          <div className="mt-2">
            {vlRanks.length === 0 ? (
              <p className="py-4 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                该难度暂无胜利圈连胜记录，通关第12关后即可挑战冲榜！
              </p>
            ) : (
              <div className="divide-y divide-[var(--wf-border-card)]">
                {vlRanks.slice(0, 20).map((entry, idx) => {
                  const card = getCharacterCardById(entry.equippedCardId);
                  const titleDef = getTitleById(entry.equippedTitleId);
                  const badges = (entry.equippedBadgeIds ?? [])
                    .map((id) => getHonorBadgeById(id))
                    .filter((b): b is NonNullable<typeof b> => Boolean(b));
                  return (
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
                        <TrainerAvatar
                          sprite={card.trainerSprite}
                          alt={entry.nickname}
                          variant="trainer"
                          className="h-8 w-8 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="truncate font-black text-[var(--wf-ink)]">
                              {entry.nickname}
                            </span>
                            {titleDef && (
                              <span
                                className={`rounded-full px-1.5 py-0.2 text-[8.5px] font-black ${
                                  RARITY_STYLE_MAP[titleDef.rarity].pillClass
                                }`}
                              >
                                {titleDef.nameZh}
                              </span>
                            )}
                            {badges.map((b) => (
                              <span key={b.id} className="text-[11px]" title={b.nameZh}>
                                {b.icon}
                              </span>
                            ))}
                          </div>
                          <div className="mt-0.5 flex items-center gap-0.5">
                            {entry.partySpeciesIds.slice(0, 6).map((sp, sIdx) => (
                              <PokemonSprite
                                key={`${entry.id}-${sp}-${sIdx}`}
                                speciesId={sp}
                                dexNum={getDexSpeciesById(sp)?.num || undefined}
                                variant="gen5"
                                className="h-5 w-5 object-contain"
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-pixel-num text-sm font-black text-[#d97706]">
                          {entry.bestStreak} 连胜
                        </div>
                        <div className="font-pixel-num text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                          {entry.score.toLocaleString()} 分
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Sub-view 2: Hall of Fame Champions Pool */}
        {boardTab === 'HALL_OF_FAME' && (
          <div className="mt-2">
            {hofChampions.length === 0 ? (
              <p className="py-4 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                该难度暂无现役名人堂冠军，成为首位通关录入者吧！
              </p>
            ) : (
              <div className="divide-y divide-[var(--wf-border-card)]">
                {hofChampions.slice(0, 30).map((champ) => {
                  const card = getCharacterCardById(champ.equippedCardId);
                  const titleDef = getTitleById(champ.equippedTitleId);
                  const badges = (champ.equippedBadgeIds ?? [])
                    .map((id) => getHonorBadgeById(id))
                    .filter((b): b is NonNullable<typeof b> => Boolean(b));
                  return (
                    <div
                      key={champ.id}
                      className="flex flex-col gap-1.5 py-2.5 first:pt-1 last:pb-0 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <TrainerAvatar
                            sprite={card.trainerSprite}
                            alt={champ.nickname}
                            variant="trainer"
                            className="h-8 w-8 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="truncate font-black text-[var(--wf-ink)]">
                                {champ.nickname}
                              </span>
                              {titleDef && (
                                <span
                                  className={`rounded-full px-1.5 py-0.2 text-[8.5px] font-black ${
                                    RARITY_STYLE_MAP[titleDef.rarity].pillClass
                                  }`}
                                >
                                  {titleDef.nameZh}
                                </span>
                              )}
                              {badges.map((b) => (
                                <span key={b.id} className="text-[11px]" title={b.nameZh}>
                                  {b.icon}
                                </span>
                              ))}
                              {champ.profileId === profile?.id && (
                                <span className="rounded bg-[#1fc3b3]/15 px-1 py-0.5 text-[9px] font-black text-[#0f766e]">
                                  我
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              {getCampaignById(champ.campaignId).nameZh} ·{' '}
                              {champ.battleFormat === 'DOUBLES' ? '双打' : '单打'} · 评分{' '}
                              {champ.score.toLocaleString()}
                            </div>
                          </div>
                        </div>
                        {champ.bestStreak > 0 && (
                          <span className="font-pixel-num shrink-0 rounded-full bg-[#fff7ed] px-2 py-0.5 text-[10.5px] font-black text-[#c2410c]">
                            最高 {champ.bestStreak} 胜
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {champ.partySpeciesIds.slice(0, 6).map((sp, sIdx) => (
                          <div
                            key={`${champ.id}-${sp}-${sIdx}`}
                            className="flex h-9 items-center justify-center rounded-lg bg-[var(--wf-bg-card)]"
                          >
                            <PokemonSprite
                              speciesId={sp}
                              dexNum={getDexSpeciesById(sp)?.num || undefined}
                              shiny={Boolean(champ.partyShinyFlags?.[sIdx])}
                              variant="sky-gen9"
                              className="h-8 w-8 object-contain"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Sub-view 3: Adventure Score Leaderboard */}
        {boardTab === 'ADVENTURE' && (
          <div className="mt-2">
            <div className="mb-2 flex justify-end">
              <select
                value={lbCampaign}
                onChange={(e) => setLbCampaign(e.target.value as 'ALL' | CampaignId)}
                className="rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2 py-1 text-[11px] font-bold text-[var(--wf-ink)]"
              >
                <option value="ALL">全部模式</option>
                {CAMPAIGNS_CATALOG.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameZh}
                  </option>
                ))}
              </select>
            </div>
            {leaderboard.length === 0 ? (
              <p className="py-3 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                暂无上榜记录
              </p>
            ) : (
              <div className="divide-y divide-[var(--wf-border-card)]">
                {leaderboard.slice(0, 10).map((entry, idx) => {
                  const titleDef = getTitleById(entry.equippedTitleId);
                  return (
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
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="truncate font-black text-[var(--wf-ink)]">
                              {entry.nickname} {entry.victory ? '👑' : ''}
                            </span>
                            {titleDef && (
                              <span
                                className={`rounded-full px-1.5 py-0.2 text-[8.5px] font-black ${
                                  RARITY_STYLE_MAP[titleDef.rarity].pillClass
                                }`}
                              >
                                {titleDef.nameZh}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            {getCampaignById(entry.campaignId).nameZh} · {entry.badges} 徽章 ·{' '}
                            {entry.battlesWon} 胜
                          </div>
                        </div>
                      </div>
                      <span className="font-pixel-num shrink-0 text-sm font-black text-[#14998c]">
                        {entry.score}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Character Card Collection Gallery (Option A: Equal Horizontal Light Playstyles, ZERO Supplies Cost!) */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black tracking-wide text-[var(--wf-ink)]">
            角色卡流派 ({unlockedCardSet.size}/{CHARACTER_CARDS.length})
          </h3>
          <span className="text-[10px] font-bold text-[#14998c]">不耗建材 · 成就/金币解锁</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {CHARACTER_CARDS.map((card) => {
            const isUnlocked = unlockedCardSet.has(card.id);
            const isEquipped = profile?.equippedCardId === card.id;
            const readyByAch = profile ? canUnlockCardByAchievement(card, profile) : false;
            const canBuyGold =
              profile &&
              card.unlockType === 'milestone_or_gold' &&
              (profile.money ?? 0) >= (card.unlockCostMoney ?? 0);

            return (
              <div
                key={card.id}
                className={`wf-panel flex flex-col justify-between p-2.5 ${
                  isEquipped
                    ? '!border-[#1fc3b3] ring-1 ring-[#1fc3b3]/35'
                    : isUnlocked
                      ? ''
                      : 'opacity-90'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <TrainerAvatar
                      sprite={card.trainerSprite}
                      alt={card.nameZh}
                      variant="trainer"
                      className={`h-13 w-13 ${isUnlocked ? '' : 'opacity-55 grayscale'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-black text-[var(--wf-ink)]">
                        {card.nameZh}
                      </div>
                      <div className="mt-0.5 inline-block rounded bg-[#1fc3b3]/15 px-1.5 py-0.2 text-[9px] font-black text-[#0f766e]">
                        {card.passiveTagZh}
                      </div>
                    </div>
                  </div>

                  <p className="mt-2 text-[10px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                    {card.passiveDescZh}
                  </p>
                  {!isUnlocked && (
                    <p className="mt-1 text-[9.5px] font-bold text-[#d97706]">
                      {card.unlockConditionZh}
                    </p>
                  )}
                </div>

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
                  ) : readyByAch ? (
                    <button
                      type="button"
                      disabled={busyCardId === card.id}
                      onClick={() => handleUnlockCard(card.id)}
                      className="wf-btn wf-btn-gold h-8 w-full gap-1 !rounded-lg text-[11px]"
                    >
                      <Sparkles className="h-3 w-3" />
                      成就免费解锁
                    </button>
                  ) : card.unlockType === 'milestone_or_gold' ? (
                    <button
                      type="button"
                      disabled={!canBuyGold || busyCardId === card.id}
                      onClick={() => handleUnlockCard(card.id)}
                      className={`wf-btn h-8 w-full gap-1 !rounded-lg text-[11px] ${
                        canBuyGold ? 'wf-btn-gold' : 'wf-btn-slate'
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      ₽{(card.unlockCostMoney ?? 0).toLocaleString()} 解锁
                    </button>
                  ) : (
                    <div className="rounded-lg bg-[var(--wf-seg-bg)] py-1.5 text-center text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      <Lock className="mr-0.5 inline h-3 w-3" />
                      成就专属
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Cloud Save Export / Import */}
      <section className="wf-panel p-3.5">
        <h3 className="text-xs font-black text-[var(--wf-ink-muted)]">云存档</h3>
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
              if (f) void handleImportFile(f);
              e.target.value = '';
            }}
          />
        </div>
        {importMsg && (
          <p className="mt-2 text-center text-xs font-black text-[#14998c]">{importMsg}</p>
        )}
      </section>
    </div>
  );
}
