import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getDexSpeciesById } from '@rogue/battle-adapter/dex';
import {
  ACHIEVEMENTS_CATALOG,
  CAMPAIGNS_CATALOG,
  calculateTrainerRank,
  canUnlockCardByAchievement,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  countClearedOrthodoxGenerations,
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
import { getSpeciesZh } from '@rogue/assets/client';
import type {
  BattleFormat,
  CampaignId,
  HallOfFameChampionSummary,
  LeaderboardEntry,
  PlayerProfile,
  TownStyleId,
  VictoryLapDifficulty,
  VictoryLapRankEntry,
} from '@rogue/shared';
import {
  AlertTriangle,
  BookOpen,
  Crown,
  Download,
  Flame,
  Hash,
  Heart,
  History,
  KeyRound,
  Lock,
  Medal,
  Palette,
  Pencil,
  Smartphone,
  Sparkles,
  Trophy,
  Upload,
} from 'lucide-react';
import { SelfPlayerIcon } from '../components/BattleIcons';
import { PokemonSprite } from '../components/PokemonSprite';
import { TrainerAvatar } from '../components/TrainerAvatar';
import { NoticeBar, WfEmptyState, WfModal, WfSegment } from '../components/WfUi';
import { APP_RELEASE_VERSION, type SettingsPageTab } from '../data/releaseMeta';
import { apiFetch } from '../utils/basePath';
import { SessionError, type RestoreAction } from '../utils/profileSession';
import { copyUi, profileIssues, profileUi } from '../data/uiStrings';
import { ProfileCopyButton, ProfileCopyNote, useProfileCopy } from '../components/ProfileCopy';
import { remainingSeconds } from '../utils/profileCopy';

interface ProfilePageProps {
  profile: PlayerProfile | null;
  initialSection?: 'boards' | 'wardrobe' | 'backup';
  onProfileUpdated: (profile: PlayerProfile) => void;
  onRestore: (action: RestoreAction, signal: AbortSignal) => Promise<void>;
  onOpenSettings?: (tab: SettingsPageTab) => void;
  hasUnreadChangelog?: boolean;
}

interface TransferPreviewSummary {
  profileId: string;
  nickname: string;
  hallOfFameCount: number;
  money: number;
  buildingSupplies: number;
  speciesCount: number;
  hasActiveRun: boolean;
  activeRunStage: number | null;
  expiresAt: string;
}

interface PendingJsonImport {
  rawPayload: Record<string, unknown>;
  fileName: string;
  nickname: string;
  profileId: string;
  hallOfFameCount: number;
  money: number;
  buildingSupplies: number;
  speciesCount: number;
  hasActiveRun: boolean;
  hasSignature: boolean;
  exportedAt?: string;
}

const DIFFICULTY_TABS: Array<{ id: VictoryLapDifficulty; label: string }> = [
  { id: 'AVERAGE', label: '普通' },
  { id: 'BRUTAL', label: '残酷' },
];

const DIFF_LABEL_ZH: Record<VictoryLapDifficulty, string> = {
  EASY: '简单',
  AVERAGE: '普通',
  BRUTAL: '残酷',
};

type BoardViewTab = 'MINE' | 'VICTORY_LAP' | 'HALL_OF_FAME' | 'ADVENTURE';
type WardrobeTab = 'CARDS' | 'TITLES' | 'FRAMES' | 'BADGES' | 'TOWN';

function formatShortDate(iso?: string): string {
  if (!iso || iso.length < 10) return '';
  return iso.slice(5, 10);
}

function buildRunShareText(opts: {
  difficulty?: VictoryLapDifficulty;
  battleFormat?: BattleFormat;
  campaignId: CampaignId;
  victory?: boolean;
  score: number;
  streak?: number;
  partySpeciesIds: string[];
  seed?: string;
}): string {
  const diffLabel = DIFF_LABEL_ZH[opts.difficulty ?? 'AVERAGE'] ?? '普通';
  const formatLabel = opts.battleFormat === 'DOUBLES' ? '双打' : '单打';
  const campLabel = opts.campaignId !== 'standard' ? `·${getCampaignById(opts.campaignId).nameZh}` : '';
  const resultTag = opts.streak && opts.streak > 0
    ? `冠军连战${opts.streak}胜`
    : opts.victory
      ? '通关'
      : '挑战';
  const teamNames = opts.partySpeciesIds
    .slice(0, 6)
    .map((sp) => getSpeciesZh(sp, sp))
    .join(' / ');
  const lines = [
    `【绿宝石肉鸽】${diffLabel}·${formatLabel}${campLabel} ${resultTag} ${opts.score.toLocaleString()}分`,
    `阵容：${teamNames || '未知'}`,
  ];
  if (opts.seed) lines.push(`地图种子：${opts.seed}`);
  return lines.join('\n');
}

function RankBadge({ rank }: { rank: number }) {
  const cls =
    rank === 1
      ? 'bg-[#ff9421] text-white'
      : rank === 2
        ? 'bg-[#94a3b8] text-white'
        : rank === 3
          ? 'bg-[#b45309] text-white'
          : 'bg-[var(--wf-seg-bg)] !text-[var(--wf-ink-muted)]';
  return (
    <span
      className={`wf-keep-white font-pixel-num flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${cls}`}
    >
      {rank}
    </span>
  );
}

export function ProfilePage({
  profile,
  initialSection,
  onProfileUpdated,
  onRestore,
  onOpenSettings,
  hasUnreadChangelog = false,
}: ProfilePageProps) {
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [busyCosmeticId, setBusyCosmeticId] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const copy = useProfileCopy();
  const [editingName, setEditingName] = useState(false);
  const [nicknameInput, setNicknameInput] = useState(profile?.nickname ?? '');
  const [profileSection, setProfileSection] = useState<'boards' | 'wardrobe' | 'backup'>(
    initialSection ?? (profile ? 'boards' : 'backup')
  );
  const [wardrobeTab, setWardrobeTab] = useState<WardrobeTab>('CARDS');

  useEffect(() => {
    if (!initialSection) return;
    setProfileSection(initialSection);
    if (initialSection === 'wardrobe') setWardrobeTab('CARDS');
  }, [initialSection]);
  const [showCardDetail, setShowCardDetail] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);

  const [boardDiff, setBoardDiff] = useState<VictoryLapDifficulty>('AVERAGE');
  const [boardTab, setBoardTab] = useState<BoardViewTab>(() => (profile ? 'MINE' : 'VICTORY_LAP'));
  const didInitProfileTabRef = useRef(Boolean(profile));

  useEffect(() => {
    if (!didInitProfileTabRef.current && profile) {
      didInitProfileTabRef.current = true;
      setBoardTab('MINE');
    }
  }, [profile]);
  const [lbCampaign, setLbCampaign] = useState<'ALL' | CampaignId>('ALL');
  const [myRecords, setMyRecords] = useState<LeaderboardEntry[]>([]);
  const [vlRanks, setVlRanks] = useState<VictoryLapRankEntry[]>([]);
  const [hofChampions, setHofChampions] = useState<HallOfFameChampionSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [refreshingBoards, setRefreshingBoards] = useState(false);
  const [loadedBoardKey, setLoadedBoardKey] = useState('');
  const activeBoardKey = `${boardTab}:${boardDiff}:${lbCampaign}:${profile?.id ?? ''}`;

  const [importMsg, setImportMsg] = useState<{ text: string; tone: 'mint' | 'rose' } | null>(null);
  const [exportingSave, setExportingSave] = useState(false);
  const [pendingJsonImport, setPendingJsonImport] = useState<PendingJsonImport | null>(null);
  const [jsonImporting, setJsonImporting] = useState(false);

  // Cloud One-Time Transfer Code (Plan B)
  const [transferCodeData, setTransferCodeData] = useState<{ code: string; expiresAtMs: number } | null>(null);
  const [transferRemainSec, setTransferRemainSec] = useState(0);
  const [transferGenerating, setTransferGenerating] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferInput, setTransferInput] = useState('');
  const [transferPreview, setTransferPreview] = useState<TransferPreviewSummary | null>(null);
  const [transferLookupBusy, setTransferLookupBusy] = useState(false);
  const [transferRedeeming, setTransferRedeeming] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [codeIssue, setCodeIssue] = useState<string | null>(null);
  const boardReqSeqRef = useRef(0);
  const boardAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => boardAbortRef.current?.abort(), []);

  const showSaveFeedback = useCallback((text: string, tone: 'mint' | 'rose' = 'mint', ms = 3600) => {
    setImportMsg({ text, tone });
    window.setTimeout(() => {
      setImportMsg((cur) => (cur?.text === text ? null : cur));
    }, ms);
  }, []);

  useLayoutEffect(() => {
    copy.clear();
  }, [copy.clear, profile, profileSection, boardDiff, boardTab, lbCampaign, wardrobeTab,
    transferModalOpen, pendingJsonImport]);

  useEffect(() => {
    if (!transferCodeData) return;
    const updateRemain = () => {
      const rem = remainingSeconds(transferCodeData.expiresAtMs, Date.now());
      setTransferRemainSec(rem);
      if (!rem) {
        setTransferCodeData(null);
        setImportMsg(message => message?.text === copyUi.generated ? null : message);
        setCodeIssue(copyUi.expired);
      }
    };
    updateRemain();
    const tid = window.setInterval(updateRemain, 1000);
    const end = window.setTimeout(updateRemain, Math.max(0, transferCodeData.expiresAtMs - Date.now()));
    window.addEventListener('pageshow', updateRemain);
    document.addEventListener('visibilitychange', updateRemain);
    return () => {
      window.clearInterval(tid);
      window.clearTimeout(end);
      window.removeEventListener('pageshow', updateRemain);
      document.removeEventListener('visibilitychange', updateRemain);
    };
  }, [transferCodeData]);

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 2600);
  };

  const fetchBoards = useCallback(async () => {
    const seq = ++boardReqSeqRef.current;
    boardAbortRef.current?.abort();
    const controller = new AbortController();
    boardAbortRef.current = controller;
    const reqKey = activeBoardKey;
    setRefreshingBoards(true);
    setBoardError(null);
    const clearActiveBoard = () => {
      if (boardTab === 'VICTORY_LAP') setVlRanks([]);
      else if (boardTab === 'HALL_OF_FAME') setHofChampions([]);
      else if (boardTab === 'ADVENTURE') setLeaderboard([]);
      else if (boardTab === 'MINE') setMyRecords([]);
      setLoadedBoardKey('');
    };
    try {
      const qsAdv =
        lbCampaign === 'ALL'
          ? `?difficulty=${boardDiff}`
          : `?difficulty=${boardDiff}&campaignId=${lbCampaign}`;

      if (boardTab === 'VICTORY_LAP') {
        const res = await apiFetch(`/api/victory-lap/leaderboard?difficulty=${boardDiff}`, {
          signal: controller.signal,
        });
        if (seq !== boardReqSeqRef.current) return;
        if (res.ok) {
          const d = (await res.json()) as { items?: VictoryLapRankEntry[] };
          if (seq !== boardReqSeqRef.current) return;
          setVlRanks(d.items ?? []);
          setLoadedBoardKey(reqKey);
        } else {
          clearActiveBoard();
          setBoardError('连战榜加载失败，请稍后重试');
        }
      } else if (boardTab === 'HALL_OF_FAME') {
        const res = await apiFetch(`/api/hall-of-fame?difficulty=${boardDiff}`, {
          signal: controller.signal,
        });
        if (seq !== boardReqSeqRef.current) return;
        if (res.ok) {
          const d = (await res.json()) as { items?: HallOfFameChampionSummary[] };
          if (seq !== boardReqSeqRef.current) return;
          setHofChampions(d.items ?? []);
          setLoadedBoardKey(reqKey);
        } else {
          clearActiveBoard();
          setBoardError('殿堂墙加载失败，请稍后重试');
        }
      } else if (boardTab === 'ADVENTURE') {
        const res = await apiFetch(`/api/leaderboard${qsAdv}`, {
          signal: controller.signal,
        });
        if (seq !== boardReqSeqRef.current) return;
        if (res.ok) {
          const d = (await res.json()) as { items?: LeaderboardEntry[] };
          if (seq !== boardReqSeqRef.current) return;
          setLeaderboard(d.items ?? []);
          setLoadedBoardKey(reqKey);
        } else {
          clearActiveBoard();
          setBoardError('总分榜加载失败，请稍后重试');
        }
      } else if (boardTab === 'MINE') {
        if (!profile?.id) {
          setMyRecords([]);
          setLoadedBoardKey(reqKey);
        } else {
          const res = await apiFetch(`/api/profile/${profile.id}/leaderboard${qsAdv}`, {
            signal: controller.signal,
          });
          if (seq !== boardReqSeqRef.current) return;
          if (res.ok) {
            const d = (await res.json()) as { items?: LeaderboardEntry[] };
            if (seq !== boardReqSeqRef.current) return;
            setMyRecords(d.items ?? []);
            setLoadedBoardKey(reqKey);
          } else {
            clearActiveBoard();
            setBoardError('个人战绩加载失败，请稍后重试');
          }
        }
      }
    } catch {
      if (seq === boardReqSeqRef.current && !controller.signal.aborted) {
        clearActiveBoard();
        setBoardError('网络异常，榜单加载失败');
      }
    } finally {
      if (seq === boardReqSeqRef.current) {
        setRefreshingBoards(false);
      }
    }
  }, [activeBoardKey, boardDiff, boardTab, lbCampaign, profile?.id]);

  useEffect(() => {
    if (profileSection !== 'boards') return;
    void fetchBoards();
  }, [fetchBoards, profileSection, profile?.hallOfFameCount, profile?.updatedAt]);

  const restoreOwner = useRef<AbortController | null>(null);
  const [retryWrite, setRetryWrite] = useState(false);
  useEffect(() => () => restoreOwner.current?.abort(), []);

  function discardRestore() {
    restoreOwner.current?.abort();
    restoreOwner.current = null;
    setRetryWrite(false);
  }

  async function confirmRestore(action: RestoreAction) {
    const owner = restoreOwner.current ?? new AbortController();
    restoreOwner.current = owner;
    try {
      await onRestore(action, owner.signal);
    } catch (error) {
      if (error instanceof SessionError && error.retryWrite) {
        setRetryWrite(true);
        return;
      }
      discardRestore();
      throw error;
    }
  }

  function restoreMessage(error: unknown) {
    if (!(error instanceof SessionError)) return profileUi.restoreError;
    return error.detail || profileIssues[error.issue][0];
  }

  const handleGenerateTransferCode = async () => {
    if (!profile || transferGenerating) return;
    // The server retires the previous code on issue, even if the response is lost.
    setTransferGenerating(true);
    setTransferCodeData(null);
    setCodeIssue(null);
    setImportMsg(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/transfer-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => null)) as {
        code?: string;
        expiresAt?: string;
        error?: string;
      } | null;
      const expiresAtMs = typeof data?.expiresAt === 'string' ? Date.parse(data.expiresAt) : NaN;
      const remaining = remainingSeconds(expiresAtMs, Date.now());
      if (!res.ok || typeof data?.code !== 'string' || !data.code.trim() || !remaining) {
        setCodeIssue(copyUi.unavailable);
        return;
      }
      setTransferRemainSec(remaining);
      setTransferCodeData({ code: data.code, expiresAtMs });
      showSaveFeedback(copyUi.generated, 'mint');
    } catch {
      setCodeIssue(copyUi.unavailable);
    } finally {
      setTransferGenerating(false);
    }
  };

  const handleLookupTransferCode = async () => {
    const cleaned = transferInput.trim();
    if (!cleaned || transferLookupBusy || transferRedeeming || retryWrite) return;
    const lookup = new AbortController();
    const timer = window.setTimeout(() => lookup.abort(), 12_000);
    setTransferLookupBusy(true);
    setTransferError(null);
    setTransferPreview(null);
    try {
      const res = await apiFetch('/api/profile/transfer-preview', {
        signal: lookup.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = (await res.json().catch(() => null)) as {
        preview?: TransferPreviewSummary;
        error?: string;
      } | null;
      if (!res.ok || !data?.preview?.profileId || !Number.isFinite(data.preview.money)) {
        setTransferError(data?.error || (res.status === 429 ? '尝试过于频繁，请稍后再试' : '引继码无效或已过期'));
        return;
      }
      setTransferPreview(data.preview);
    } catch {
      setTransferError('网络连接失败，请稍后重试');
    } finally {
      window.clearTimeout(timer);
      setTransferLookupBusy(false);
    }
  };

  const handleConfirmTransferRedeem = async () => {
    const code = transferInput.trim();
    if (!code || !transferPreview || transferRedeeming || (restoreOwner.current && !retryWrite)) return;
    setTransferRedeeming(true);
    setTransferError(null);
    try {
      await confirmRestore({ kind: 'transfer', code, sourceId: transferPreview.profileId });
    } catch (error) {
      setTransferError(restoreMessage(error));
    } finally {
      setTransferRedeeming(false);
    }
  };

  const handleExportSave = async () => {
    if (!profile || exportingSave) return;
    setExportingSave(true);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/export`);
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        showSaveFeedback(err?.error || `导出失败（HTTP ${res.status}）`, 'rose');
        return;
      }
      const data = await res.json();
      const safeNick = (profile.nickname || 'trainer')
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
        .trim()
        .slice(0, 20) || 'trainer';
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `emerald-rogue-save-${safeNick}-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Delay revoke so iOS Safari / mobile browsers finish initiating the download stream
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showSaveFeedback('已触发 JSON 备份下载（手机端换机推荐直接用引继码）', 'mint', 4200);
    } catch {
      showSaveFeedback('导出失败，请检查网络连接', 'rose');
    } finally {
      setExportingSave(false);
    }
  };

  const handleSelectImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const inc = parsed?.profile as Partial<PlayerProfile> | undefined;
      if (!inc || typeof inc !== 'object' || typeof inc.id !== 'string' || typeof inc.nickname !== 'string') {
        showSaveFeedback('文件内容不是有效的绿宝石肉鸽存档', 'rose');
        return;
      }
      setPendingJsonImport({
        rawPayload: parsed,
        fileName: file.name,
        nickname: inc.nickname,
        profileId: inc.id,
        hallOfFameCount: typeof inc.hallOfFameCount === 'number' ? inc.hallOfFameCount : 0,
        money: typeof inc.money === 'number' ? inc.money : 0,
        buildingSupplies: typeof inc.buildingSupplies === 'number' ? inc.buildingSupplies : 0,
        speciesCount: Array.isArray(inc.safariSpeciesIds) ? inc.safariSpeciesIds.length : 0,
        hasActiveRun: Boolean(parsed.activeRun && typeof parsed.activeRun === 'object'),
        hasSignature: typeof parsed.signature === 'string' && parsed.signature.length === 64,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
      });
    } catch {
      showSaveFeedback('文件读取失败，请确认选择了正确的 .json 存档', 'rose');
    }
  };

  const handleConfirmJsonImport = async () => {
    if (!pendingJsonImport || jsonImporting || (restoreOwner.current && !retryWrite)) return;
    setJsonImporting(true);
    try {
      await confirmRestore({
        kind: 'file', payload: pendingJsonImport.rawPayload, sourceId: pendingJsonImport.profileId,
      });
    } catch (error) {
      setPendingJsonImport(null);
      showSaveFeedback(restoreMessage(error), 'rose', 4500);
    } finally {
      setJsonImporting(false);
    }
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
        showNotice(`已解锁「${getCharacterCardById(cardId).nameZh}」`);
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

  const handleEquipCosmetic = async (
    payload: { titleId?: string | null; frameId?: string; badgeIds?: string[] },
    key: string
  ) => {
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
        showNotice(`已装备「${getCardFrameById(frameId).nameZh}」`);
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
      showNotice('最多佩戴 3 枚挂件');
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
        showNotice(alreadyOwned ? '已切换风貌' : '已解锁风貌');
      } else if (data.error) {
        showNotice(data.error);
      }
    } finally {
      setBusyCosmeticId(null);
    }
  };

  const rankInfo = calculateTrainerRank(profile);

  const cardText = (() => {
    if (!profile) return '';
    const teamText = (Array.isArray(profile.bestPartySpeciesIds) ? profile.bestPartySpeciesIds : [])
      .map((s) => getSpeciesZh(s, s))
      .join(' / ');
    const titleStr = equippedTitle ? `【${equippedTitle.nameZh}】` : '';
    const shareText = `【绿宝石肉鸽】${titleStr}${profile.nickname} · RANK ${rankInfo.rank}（${rankInfo.tier.nameZh}） · ${equippedCard.nameZh}\n殿堂 ${profile.hallOfFameCount}次 | 成就 ${validCompletedCount}/${ACHIEVEMENTS_CATALOG.length} | 收录 ${profile.safariSpeciesIds.length}种\n阵容：${teamText || '冒险中'}`;
    return shareText;
  })();

  const renderSeedBar = (rowId: string, seed: string, shareText: string) => {
    const seedKey = 'seed-' + rowId;
    const reportKey = 'report-' + rowId;
    return (
      <div className="mt-1.5 rounded-lg bg-[var(--wf-bg-card)] px-2 py-1 ring-1 ring-[var(--wf-border-card)]">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-1 basis-16 items-center gap-1 text-[11px]">
            <Hash className="h-3 w-3 shrink-0 text-[color:var(--skin-accent-strong)]" />
            <code className="font-pixel-num select-all truncate font-bold text-[var(--wf-ink)]">{seed}</code>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <ProfileCopyButton copy={copy} target={seedKey} text={seed} label={copyUi.seed} short
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded bg-[color:var(--skin-accent)]/15 px-2 text-[11px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]" />
            <ProfileCopyButton copy={copy} target={reportKey} text={shareText} label={copyUi.report}
              className="inline-flex min-h-11 items-center gap-1 rounded bg-[#f59e0b]/15 px-2 text-[11px] font-black text-[#b45309] dark:text-[#fbbf24]" />
          </div>
        </div>
        <ProfileCopyNote copy={copy} target={seedKey} text={seed} />
        <ProfileCopyNote copy={copy} target={reportKey} text={shareText} />
      </div>
    );
  };

  const renderSpriteStrip = (speciesIds: string[], keyPrefix: string, shinyFlags?: boolean[]) => (
    <div className="flex items-center gap-0.5">
      {speciesIds.slice(0, 6).map((sp, sIdx) => (
        <PokemonSprite
          key={`${keyPrefix}-${sp}-${sIdx}`}
          speciesId={sp}
          dexNum={getDexSpeciesById(sp)?.num || undefined}
          shiny={Boolean(shinyFlags?.[sIdx])}
          variant="gen5"
          className="h-5 w-5 object-contain"
        />
      ))}
    </div>
  );

  const bestStreaks = profile?.victoryLapBestStreakByDifficulty ?? {};

  // Compute personal anchor banner only when current difficulty/filter data is freshly loaded
  const boardReady = loadedBoardKey === activeBoardKey;
  const myRankBanner = (() => {
    if (!profile || boardTab === 'MINE' || !boardReady) return null;
    if (boardTab === 'VICTORY_LAP') {
      const idx = vlRanks.findIndex((r) => r.profileId === profile.id);
      if (idx < 0) return null;
      const e = vlRanks[idx];
      return {
        key: `vl-top-${e.id}`,
        rank: idx + 1,
        metric: `${e.bestStreak}连胜 · ${Number(e.score ?? 0).toLocaleString()}分`,
        seed: e.seed,
      };
    }
    if (boardTab === 'HALL_OF_FAME') {
      const idx = hofChampions.findIndex((c) => c.profileId === profile.id);
      if (idx < 0) return null;
      const c = hofChampions[idx];
      const dateStr = formatShortDate(c.clearedAt);
      return {
        key: `hof-top-${c.id}`,
        prefix: '★ 已入选近期殿堂',
        rank: idx + 1,
        metric: `${dateStr ? `${dateStr}通关 · ` : ''}${Number(c.score ?? 0).toLocaleString()}分`,
        seed: c.seed,
      };
    }
    const idx = leaderboard.findIndex((e) => e.profileId === profile.id);
    if (idx < 0) return null;
    const e = leaderboard[idx];
    return {
      key: `adv-top-${e.id}`,
      rank: idx + 1,
      metric: `${Number(e.score ?? 0).toLocaleString()}分`,
      seed: e.seed,
    };
  })();

  return (
    <div className="px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {actionNotice && (
        <div className="pointer-events-none sticky top-2 z-30 h-0 overflow-visible">
          <NoticeBar tone="success" variant="floating" onDismiss={() => setActionNotice(null)}>
            {actionNotice}
          </NoticeBar>
        </div>
      )}

      <div className="flex flex-col gap-3">
      {profile && <>
        {/* Slim Trainer Card */}
      <section
        className={`wf-panel relative overflow-hidden p-3.5 ${equippedFrame.borderClass} ${equippedFrame.surfaceTintClass}`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowCardDetail((v) => !v)}
            className="wf-keep-white inline-flex min-w-0 items-center gap-1 truncate rounded-full px-2.5 py-0.5 text-[10.5px] font-black text-white transition active:scale-95"
            style={{ backgroundColor: equippedFrame.accentHex }}
            title="点击查看角色被动"
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {equippedCard.nameZh} · {equippedCard.passiveTagZh}
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-1.5">
            {profile && (
              <button
                type="button"
                onClick={() => setProfileSection((s) => (s === 'wardrobe' ? 'boards' : 'wardrobe'))}
                className={`wf-btn min-h-11 shrink-0 gap-1 !rounded-full px-3 text-[11px] ${
                  profileSection === 'wardrobe' ? 'wf-btn-gold' : 'wf-btn-cyan'
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                {profileSection === 'wardrobe' ? '看榜单' : '装扮'}
              </button>
            )}
            {profile && (
              <ProfileCopyButton copy={copy} target="card" text={cardText} label={copyUi.card}
                className="wf-btn wf-btn-slate min-h-11 shrink-0 gap-1 !rounded-full px-2.5 text-[11px]" />
            )}
          </div>
        </div>
        <ProfileCopyNote copy={copy} target="card" text={cardText} />

        {showCardDetail && (
          <div className="mt-2 rounded-lg bg-[var(--wf-bg-card)] px-2.5 py-1.5 text-[10.5px] font-bold text-[color:var(--skin-accent-ink)]">
            {equippedCard.passiveDescZh}
          </div>
        )}

        <div className="mt-3 flex items-center gap-3">
          <TrainerAvatar
            sprite={equippedCard.trainerSprite}
            alt={equippedCard.nameZh}
            variant="boss"
            className="h-16 w-16 shrink-0"
          />
          <div className="min-w-0 flex-1">
            {equippedTitle && (
              <div
                className={`mb-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-black ${
                  RARITY_STYLE_MAP[equippedTitle.rarity].pillClass
                }`}
              >
                <Crown className="h-2.5 w-2.5" />
                {equippedTitle.nameZh}
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-base font-black text-[var(--wf-ink)]">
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
                  aria-label="修改昵称"
                  onClick={() => {
                    setNicknameInput(profile.nickname);
                    setEditingName((v) => !v);
                  }}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)] transition active:scale-95"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="mt-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
              {equippedCard.regionZh} · 角色卡 {unlockedCardSet.size}/{CHARACTER_CARDS.length}
            </div>
          </div>
        </div>

        {/* Inline Nickname Editor */}
        {profile && editingName && (
          <div className="mt-2.5 flex items-center gap-2 border-t border-[var(--wf-border-card)] pt-2.5">
            <input
              type="text"
              maxLength={16}
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSaveNickname();
              }}
              placeholder="输入昵称（≤16字）"
              className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)]"
            />
            <button
              type="button"
              disabled={savingName || !nicknameInput.trim()}
              onClick={() => void handleSaveNickname()}
              className="wf-btn wf-btn-emerald h-8 shrink-0 px-3 text-xs disabled:opacity-50"
            >
              {savingName ? '保存…' : '保存'}
            </button>
          </div>
        )}

        {/* Account Comprehensive Mastery RANK Progress & 5-Pillar EXP Breakdown */}
        {profile && (
          <div className="mt-3 rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]/75 px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span
                  className="wf-keep-white font-pixel-num inline-flex items-center rounded-md border border-[color:var(--skin-btn-edge)] bg-[linear-gradient(180deg,var(--skin-btn-from)_0%,var(--skin-btn-to)_100%)] px-1.5 py-0.5 text-[10px] font-black leading-none text-white shadow-xs"
                >
                  RANK {rankInfo.rank}
                </span>
                <span className="text-[11px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                  {rankInfo.tier.nameZh}训练家
                </span>
              </div>
              <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                {rankInfo.isMaxRank
                  ? `已满级 · 累计 ${rankInfo.totalExp.toLocaleString()} EXP`
                  : `${rankInfo.currentLevelExp.toLocaleString()} / ${rankInfo.nextLevelExp.toLocaleString()} EXP`}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-border-card)]">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,var(--skin-btn-from)_0%,var(--skin-btn-to)_100%)] transition-all"
                style={{ width: `${Math.max(rankInfo.progressPct, rankInfo.totalExp > 0 ? 3 : 0)}%` }}
              />
            </div>
            <details className="group mt-1.5">
              <summary className="flex cursor-pointer list-none items-center justify-between text-[10px] font-bold text-[var(--wf-ink-muted)] select-none">
                <span>综合练度构成（累计 {rankInfo.totalExp.toLocaleString()} EXP）</span>
                <span className="text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)] group-open:hidden">展开明细 ▾</span>
                <span className="hidden text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)] group-open:inline">收起明细 ▴</span>
              </summary>
              <ul className="mt-1.5 space-y-1 border-t border-[var(--wf-border-card)] pt-1.5 text-[10.5px]">
                {rankInfo.pillars.map((pillar) => (
                  <li key={pillar.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-bold text-[var(--wf-ink)]">
                      {pillar.labelZh}
                      <span className="ml-1.5 font-normal text-[var(--wf-ink-muted)]">
                        {pillar.summaryZh}
                      </span>
                    </span>
                    <span className="font-pixel-num shrink-0 font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                      +{pillar.exp.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}

        {/* Stats + Streaks + Representative 6-Slot Team */}
        {profile && (
          <>
            <dl className="mt-3 grid grid-cols-3 divide-x divide-[var(--wf-border-card)] border-t border-[var(--wf-border-card)] pt-2.5 text-center">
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
                  <Trophy className="h-3 w-3 text-[color:var(--skin-accent-strong)]" />
                  成就
                </dt>
                <dd className="font-pixel-num mt-0.5 text-sm font-black text-[color:var(--skin-accent-strong)]">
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

            {Object.values(bestStreaks).some((v) => (v ?? 0) > 0) && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-[var(--wf-border-card)] pt-2 text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 font-black text-[#d97706]">
                  <Flame className="h-3 w-3" />
                  冠军连战
                </span>
                <div className="font-pixel-num flex flex-wrap gap-1">
                  {DIFFICULTY_TABS.map((d) => {
                    const streak = bestStreaks[d.id] ?? 0;
                    if (streak <= 0) return null;
                    return (
                      <span
                        key={d.id}
                        className="rounded-full bg-[#f59e0b]/15 px-2 py-0.5 text-[10px] font-black text-[#d97706]"
                      >
                        {d.label} {streak}胜
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-2 border-t border-[var(--wf-border-card)] pt-2">
              <div className="mb-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">代表阵容</div>
              <div className="grid grid-cols-6 gap-1">
                {Array.from({ length: 6 }, (_, idx) => {
                  const sp = (profile.bestPartySpeciesIds ?? []).filter(Boolean)[idx];
                  if (!sp) {
                    return (
                      <div
                        key={idx}
                        className="flex h-10 items-center justify-center text-[11px] font-bold text-[var(--wf-ink-muted)] opacity-45"
                      >
                        ·
                      </div>
                    );
                  }
                  return (
                    <div key={sp + idx} className="flex h-10 items-center justify-center">
                      <PokemonSprite
                        speciesId={sp}
                        dexNum={getDexSpeciesById(sp)?.num || undefined}
                        variant="sky-gen9"
                        className="h-9 w-9 object-contain"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

      </section>

      {/* Top-Level 3-Tab Profile IA: Boards / Wardrobe / Backup & Help */}
      <WfSegment
        value={profileSection}
        onChange={setProfileSection}
        options={[
          { id: 'boards', label: '排行榜' },
          { id: 'wardrobe', label: '装扮与角色' },
          { id: 'backup', label: '引继与备份', badge: hasUnreadChangelog ? 1 : undefined },
        ]}
      />

      </>}

      {/* Consolidated 5-Tab Wardrobe (Single-Layer Scroll) */}
      {profile && profileSection === 'wardrobe' && (
        <section className="wf-panel p-3.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-black text-[color:var(--skin-accent-ink)]">
              <Palette className="h-4 w-4" />
              装扮
            </h3>
            <span className="font-pixel-num text-[10.5px] font-black text-[#e0760c]">
              ₽{profile.money.toLocaleString()}
            </span>
          </div>

          <WfSegment
            size="sm"
            value={wardrobeTab}
            onChange={setWardrobeTab}
            className="mt-2.5"
            options={[
              { id: 'CARDS', label: '角色卡' },
              { id: 'TITLES', label: '称号' },
              { id: 'FRAMES', label: '卡框' },
              { id: 'BADGES', label: '挂件' },
              { id: 'TOWN', label: '城镇' },
            ]}
          />

          {/* Slot 0: Character Cards */}
          {wardrobeTab === 'CARDS' && (
            <div className="mt-2.5 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-bold text-[var(--wf-ink-muted)]">
                <span>
                  已解锁 {unlockedCardSet.size}/{CHARACTER_CARDS.length}
                </span>
                <span className="text-[color:var(--skin-accent-strong)]">
                  世代 {countClearedOrthodoxGenerations(profile.clearedGenerations)}/9
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CHARACTER_CARDS.map((card) => {
                  const isUnlocked = unlockedCardSet.has(card.id);
                  const isEquipped = profile.equippedCardId === card.id;
                  const readyByAch = canUnlockCardByAchievement(card, profile);
                  const canBuyGold =
                    card.unlockType === 'milestone_or_gold' &&
                    (profile.money ?? 0) >= (card.unlockCostMoney ?? 0);

                  return (
                    <div
                      key={card.id}
                      className={`flex flex-col justify-between rounded-xl border p-2 ${
                        isEquipped
                          ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/10'
                          : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <TrainerAvatar
                            sprite={card.trainerSprite}
                            alt={card.nameZh}
                            variant="trainer"
                            className={`h-10 w-10 shrink-0 ${isUnlocked ? '' : 'opacity-55 grayscale'}`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-[11px] font-black text-[var(--wf-ink)]">
                                {card.nameZh}
                              </span>
                              <span className="shrink-0 rounded bg-[var(--wf-seg-bg)] px-1 text-[8px] font-bold text-[var(--wf-ink-muted)]">
                                {card.regionZh}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1">
                              <span className="inline-block rounded bg-[color:var(--skin-accent)]/15 px-1 text-[8.5px] font-black text-[color:var(--skin-accent-ink)]">
                                {card.passiveTagZh}
                              </span>
                              {card.leaderboardContract && (
                                <span className="inline-block rounded bg-[#f59e0b]/15 px-1 text-[8.5px] font-black text-[#b45309] dark:text-[#fbbf24]">
                                  冲榜试炼
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <p className="mt-1.5 text-[9.5px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                          {card.passiveDescZh}
                        </p>
                        {!isUnlocked && (
                          <p className="mt-1 text-[9px] font-bold text-[#d97706]">
                            {card.unlockConditionZh}
                          </p>
                        )}
                      </div>

                      <div className="mt-2">
                        {isEquipped ? (
                          <div className="rounded-lg bg-[color:var(--skin-accent)]/15 py-1 text-center text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                            ✓ 使用中
                          </div>
                        ) : isUnlocked ? (
                          <button
                            type="button"
                            disabled={busyCardId === card.id}
                            onClick={() => handleEquipCard(card.id)}
                            className="wf-btn wf-btn-cyan h-7 w-full !rounded-lg text-[10.5px]"
                          >
                            装备
                          </button>
                        ) : readyByAch ? (
                          <button
                            type="button"
                            disabled={busyCardId === card.id}
                            onClick={() => handleUnlockCard(card.id)}
                            className="wf-btn wf-btn-gold h-7 w-full gap-1 !rounded-lg text-[10px]"
                          >
                            <Sparkles className="h-3 w-3" />
                            免费解锁
                          </button>
                        ) : card.unlockType === 'milestone_or_gold' ? (
                          <button
                            type="button"
                            disabled={!canBuyGold || busyCardId === card.id}
                            onClick={() => handleUnlockCard(card.id)}
                            className={`wf-btn h-7 w-full gap-1 !rounded-lg text-[10px] ${
                              canBuyGold ? 'wf-btn-gold' : 'wf-btn-slate'
                            }`}
                          >
                            <Lock className="h-2.5 w-2.5" />
                            ₽{(card.unlockCostMoney ?? 0).toLocaleString()}
                          </button>
                        ) : (
                          <div className="rounded-lg bg-[var(--wf-seg-bg)] py-1 text-center text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                            <Lock className="mr-0.5 inline h-2.5 w-2.5" />
                            成就解锁
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Slot 1: Achievement Titles */}
          {wardrobeTab === 'TITLES' && (
            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold text-[var(--wf-ink-muted)]">
                <span>
                  已解锁 {unlockedTitleSet.size}/{TITLES_CATALOG.length}
                </span>
                {profile.equippedTitleId && (
                  <button
                    type="button"
                    disabled={busyCosmeticId === 'clear_title'}
                    onClick={() => void handleEquipCosmetic({ titleId: null }, 'clear_title')}
                    className="text-[#e11d48] underline"
                  >
                    卸下
                  </button>
                )}
              </div>
              <div className="divide-y divide-[var(--wf-border-card)]">
                {TITLES_CATALOG.map((t) => {
                  const unlocked = unlockedTitleSet.has(t.id);
                  const equipped = profile.equippedTitleId === t.id;
                  return (
                    <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-black ${
                            RARITY_STYLE_MAP[t.rarity].pillClass
                          } ${unlocked ? '' : 'opacity-55'}`}
                        >
                          {t.nameZh}
                        </span>
                        <p className="mt-0.5 truncate text-[10px] font-medium text-[var(--wf-ink-muted)]">
                          {t.descZh}
                        </p>
                      </div>
                      {equipped ? (
                        <span className="shrink-0 text-[10.5px] font-black text-[color:var(--skin-accent-strong)]">✓ 已佩戴</span>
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
                          <Lock className="inline h-3 w-3" /> 成就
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
                        <div className="rounded-lg bg-[color:var(--skin-accent)]/15 py-1 text-center text-[10.5px] font-black text-[color:var(--skin-accent-ink)]">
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
                          ₽{(f.priceMoney ?? 0).toLocaleString()}
                        </button>
                      ) : (
                        <div className="rounded-lg bg-[var(--wf-seg-bg)] py-1 text-center text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          <Lock className="mr-0.5 inline h-2.5 w-2.5" />
                          成就解锁
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Slot 3: Honor Badges */}
          {wardrobeTab === 'BADGES' && (
            <div className="mt-2.5 space-y-2">
              <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                已佩戴 {equippedBadgeSet.size}/3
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
                          ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/10'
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

          {/* Slot 4: Town Styles */}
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
                      active ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/10' : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black text-[var(--wf-ink)]">{st.nameZh}</div>
                      <p className="mt-0.5 text-[10px] text-[var(--wf-ink-muted)]">
                        {st.price === 0 ? '默认风貌' : `₽${st.price.toLocaleString()}`}
                      </p>
                    </div>
                    <div className="mt-2">
                      {active ? (
                        <div className="rounded-lg bg-[color:var(--skin-accent)]/15 py-1 text-center text-[10.5px] font-black text-[color:var(--skin-accent-ink)]">
                          ✓ 使用中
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
                          ₽{st.price.toLocaleString()}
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

      {/* Overhauled Leaderboards Section */}
      {profileSection === 'boards' && (
      <section className="wf-panel p-3.5">
        <h3 className="flex items-center gap-1.5 text-xs font-black text-[#e0760c]">
          <Medal className="h-4 w-4" />
          排行榜
        </h3>

        {/* Primary Board Switch: Mine / Champion Streak / Hall of Fame / Score */}
        <WfSegment
          size="sm"
          value={boardTab}
          onChange={setBoardTab}
          className="mt-2.5"
          options={[
            { id: 'MINE', label: '我的' },
            { id: 'VICTORY_LAP', label: '冠军连战' },
            { id: 'HALL_OF_FAME', label: '殿堂墙' },
            { id: 'ADVENTURE', label: '总分' },
          ]}
        />

        {/* Tier-2 Subordinate Filter Strip: Compact Difficulty Pills + Inline Campaign Selector */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2 py-1.5">
          <div className="flex items-center gap-1" role="tablist" aria-label="榜单难度筛选">
            {DIFFICULTY_TABS.map((t) => {
              const active = boardDiff === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setBoardDiff(t.id)}
                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-black transition ${
                    active
                      ? 'bg-[var(--wf-bg-panel)] text-[color:var(--skin-accent-ink)] ring-1 ring-[color:var(--skin-accent)]/50 shadow-2xs'
                      : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          {(boardTab === 'ADVENTURE' || boardTab === 'MINE') && (
            <select
              aria-label="筛选模式"
              value={lbCampaign}
              onChange={(e) => setLbCampaign(e.target.value as 'ALL' | CampaignId)}
              className="rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--wf-ink)]"
            >
              <option value="ALL">全部模式</option>
              {CAMPAIGNS_CATALOG.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameZh}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Sticky My Best Anchor when viewing Server-Wide Tabs */}
        {myRankBanner && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[color:var(--skin-accent)]/45 bg-[color:var(--skin-accent)]/10 px-2.5 py-1.5 text-[10.5px]">
            <span className="font-black text-[color:var(--skin-accent-ink)]">
              {myRankBanner.prefix ?? `★ 我的最佳 #${myRankBanner.rank}`} · {myRankBanner.metric}
            </span>
            {myRankBanner.seed && (
              <ProfileCopyButton copy={copy} target={myRankBanner.key} text={myRankBanner.seed} label={copyUi.seed}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded bg-[var(--wf-bg-panel)] px-2 text-[11px] font-black text-[color:var(--skin-accent-ink)] shadow-xs dark:text-[color:var(--skin-accent-light)]" />
            )}
          </div>
        )}
        {myRankBanner?.seed && (
          <ProfileCopyNote copy={copy} target={myRankBanner.key} text={myRankBanner.seed} />
        )}

        {boardError && (
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <NoticeBar tone="error" onDismiss={() => setBoardError(null)}>
                {boardError}
              </NoticeBar>
            </div>
            <button
              type="button"
              onClick={() => void fetchBoards()}
              className="wf-btn wf-btn-slate h-9 shrink-0 !rounded-lg px-3 text-xs"
            >
              重试
            </button>
          </div>
        )}

        <div className={`mt-2.5 transition-opacity ${refreshingBoards ? 'opacity-55' : 'opacity-100'}`}>
        {!boardReady ? (
          refreshingBoards ? (
            <WfEmptyState size="sm">读取榜单中…</WfEmptyState>
          ) : null
        ) : (
        <>
        {/* Tab 1: MINE (Personal History + Map Seed + Copy / Share) */}
        {boardTab === 'MINE' && (
          <div>
            {!profile ? (
              <WfEmptyState>登录后查看个人榜单</WfEmptyState>
            ) : myRecords.length === 0 ? (
              <WfEmptyState>暂无个人记录</WfEmptyState>
            ) : (
              <div className="space-y-2">
                {myRecords.slice(0, 20).map((entry, idx) => {
                  const camp = getCampaignById(entry.campaignId);
                  const dateTag = formatShortDate(entry.finishedAt);
                  const shareText = buildRunShareText({
                    difficulty: entry.difficulty ?? boardDiff,
                    battleFormat: entry.battleFormat,
                    campaignId: entry.campaignId,
                    victory: entry.victory,
                    score: entry.score,
                    partySpeciesIds: entry.partySpeciesIds,
                    seed: entry.seed,
                  });
                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <RankBadge rank={idx + 1} />
                          <div className="flex min-w-0 flex-wrap items-center gap-1">
                            <span className="rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9.5px] font-black text-[var(--wf-ink)]">
                              {entry.battleFormat === 'DOUBLES' ? '双打' : '单打'}
                            </span>
                            {entry.campaignId !== 'standard' && (
                              <span className="rounded bg-[#0284c7]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#0284c7]">
                                {camp.nameZh}
                              </span>
                            )}
                            {entry.victory && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[#f59e0b]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#d97706]">
                                <Crown className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span>通关</span>
                              </span>
                            )}
                            <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              {entry.badges}徽章 · {entry.battlesWon}胜
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-pixel-num text-sm font-black text-[color:var(--skin-accent-strong)]">
                            {Number(entry.score ?? 0).toLocaleString()}
                          </div>
                          {dateTag && (
                            <div className="font-pixel-num text-[9px] font-bold text-[var(--wf-ink-muted)]">
                              {dateTag}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        {renderSpriteStrip(entry.partySpeciesIds, `mine-${entry.id}`, entry.partyShinyFlags)}
                      </div>
                      {entry.seed && renderSeedBar(`mine-${entry.id}`, entry.seed, shareText)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: VICTORY_LAP (冠军连战榜) */}
        {boardTab === 'VICTORY_LAP' && (
          <div>
            {vlRanks.length === 0 ? (
              <WfEmptyState>暂无连战记录</WfEmptyState>
            ) : (
              <div className="space-y-2">
                {vlRanks.slice(0, 20).map((entry, idx) => {
                  const isSelf = Boolean(profile?.id && entry.profileId === profile.id);
                  const card = getCharacterCardById(entry.equippedCardId);
                  const titleDef = getTitleById(entry.equippedTitleId);
                  const badges = (entry.equippedBadgeIds ?? [])
                    .map((id) => getHonorBadgeById(id))
                    .filter((b): b is NonNullable<typeof b> => Boolean(b));
                  const shareText = buildRunShareText({
                    difficulty: entry.difficulty,
                    battleFormat: entry.battleFormat,
                    campaignId: entry.campaignId,
                    score: entry.score,
                    streak: entry.bestStreak,
                    partySpeciesIds: entry.partySpeciesIds,
                    seed: entry.seed,
                  });
                  return (
                    <div
                      key={entry.id}
                      className={`rounded-xl border p-2 text-xs ${
                        isSelf
                          ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/5'
                          : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <RankBadge rank={idx + 1} />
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
                                  className={`rounded-full px-1.5 text-[8.5px] font-black ${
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
                              {isSelf && (
                                <span
                                  title="本人"
                                  aria-label="本人"
                                  className="wf-keep-white inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[color:var(--skin-accent)] text-white"
                                >
                                  <SelfPlayerIcon className="h-2.5 w-2.5" />
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5">
                              {renderSpriteStrip(entry.partySpeciesIds, `vl-${entry.id}`, entry.partyShinyFlags)}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-pixel-num text-sm font-black text-[#d97706]">
                            {entry.bestStreak}连胜
                          </div>
                          <div className="font-pixel-num text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                            {Number(entry.score ?? 0).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      {isSelf && entry.seed && renderSeedBar(`vl-${entry.id}`, entry.seed, shareText)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: HALL_OF_FAME (近期殿堂墙) */}
        {boardTab === 'HALL_OF_FAME' && (
          <div>
            {hofChampions.length === 0 ? (
              <WfEmptyState>暂无近期通关殿堂记录</WfEmptyState>
            ) : (
              <div className="space-y-2">
                {hofChampions.slice(0, 30).map((champ) => {
                  const isSelf = Boolean(profile?.id && champ.profileId === profile.id);
                  const card = getCharacterCardById(champ.equippedCardId);
                  const titleDef = getTitleById(champ.equippedTitleId);
                  const dateTag = formatShortDate(champ.clearedAt);
                  const badges = (champ.equippedBadgeIds ?? [])
                    .map((id) => getHonorBadgeById(id))
                    .filter((b): b is NonNullable<typeof b> => Boolean(b));
                  const shareText = buildRunShareText({
                    difficulty: champ.difficulty,
                    battleFormat: champ.battleFormat,
                    campaignId: champ.campaignId,
                    victory: true,
                    score: champ.score,
                    streak: champ.bestStreak,
                    partySpeciesIds: champ.partySpeciesIds,
                    seed: champ.seed,
                  });
                  return (
                    <div
                      key={champ.id}
                      className={`rounded-xl border p-2 text-xs ${
                        isSelf
                          ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/5'
                          : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)]'
                      }`}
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
                                  className={`rounded-full px-1.5 text-[8.5px] font-black ${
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
                              {isSelf && (
                                <span
                                  title="本人"
                                  aria-label="本人"
                                  className="wf-keep-white inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[color:var(--skin-accent)] text-white"
                                >
                                  <SelfPlayerIcon className="h-2.5 w-2.5" />
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              {champ.battleFormat === 'DOUBLES' ? '双打' : '单打'}
                              {champ.campaignId !== 'standard'
                                ? ` · ${getCampaignById(champ.campaignId).nameZh}`
                                : ''}
                              {` · ${Number(champ.score ?? 0).toLocaleString()}分`}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                          {dateTag && (
                            <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              {dateTag} 通关
                            </span>
                          )}
                          {champ.bestStreak > 0 && (
                            <span className="font-pixel-num rounded-full bg-[#f59e0b]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#d97706]">
                              {champ.bestStreak}连胜
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-1.5 grid grid-cols-6 gap-1">
                        {champ.partySpeciesIds.slice(0, 6).map((sp, sIdx) => (
                          <div
                            key={`${champ.id}-${sp}-${sIdx}`}
                            className="flex h-8 items-center justify-center"
                          >
                            <PokemonSprite
                              speciesId={sp}
                              dexNum={getDexSpeciesById(sp)?.num || undefined}
                              shiny={Boolean(champ.partyShinyFlags?.[sIdx])}
                              variant="sky-gen9"
                              className="h-7 w-7 object-contain"
                            />
                          </div>
                        ))}
                      </div>
                      {isSelf && champ.seed && renderSeedBar(`hof-${champ.id}`, champ.seed, shareText)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: ADVENTURE (总分榜) */}
        {boardTab === 'ADVENTURE' && (
          <div>
            {leaderboard.length === 0 ? (
              <WfEmptyState>暂无总分记录</WfEmptyState>
            ) : (
              <div className="space-y-2">
                {leaderboard.slice(0, 20).map((entry, idx) => {
                  const isSelf = Boolean(profile?.id && entry.profileId === profile.id);
                  const card = getCharacterCardById(entry.equippedCardId);
                  const titleDef = getTitleById(entry.equippedTitleId);
                  const shareText = buildRunShareText({
                    difficulty: entry.difficulty ?? boardDiff,
                    battleFormat: entry.battleFormat,
                    campaignId: entry.campaignId,
                    victory: entry.victory,
                    score: entry.score,
                    partySpeciesIds: entry.partySpeciesIds,
                    seed: entry.seed,
                  });
                  return (
                    <div
                      key={entry.id}
                      className={`rounded-xl border p-2 text-xs ${
                        isSelf
                          ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/5'
                          : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <RankBadge rank={idx + 1} />
                          <TrainerAvatar
                            sprite={card.trainerSprite}
                            alt={entry.nickname}
                            variant="trainer"
                            className="h-7 w-7 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="inline-flex min-w-0 items-center gap-1 font-black text-[var(--wf-ink)]">
                                <span className="truncate">{entry.nickname}</span>
                                {entry.victory && (
                                  <Crown className="h-3 w-3 shrink-0 text-[#f59e0b]" aria-label="通关" />
                                )}
                              </span>
                              {titleDef && (
                                <span
                                  className={`rounded-full px-1.5 text-[8.5px] font-black ${
                                    RARITY_STYLE_MAP[titleDef.rarity].pillClass
                                  }`}
                                >
                                  {titleDef.nameZh}
                                </span>
                              )}
                              {isSelf && (
                                <span
                                  title="本人"
                                  aria-label="本人"
                                  className="wf-keep-white inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[color:var(--skin-accent)] text-white"
                                >
                                  <SelfPlayerIcon className="h-2.5 w-2.5" />
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              {renderSpriteStrip(entry.partySpeciesIds, `adv-${entry.id}`, entry.partyShinyFlags)}
                              <span className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                                {entry.badges}徽章·{entry.battlesWon}胜
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="font-pixel-num shrink-0 text-sm font-black text-[color:var(--skin-accent-strong)]">
                          {Number(entry.score ?? 0).toLocaleString()}
                        </span>
                      </div>
                      {isSelf && entry.seed && renderSeedBar(`adv-${entry.id}`, entry.seed, shareText)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        </>
        )}
        </div>
      </section>
      )}

      {/* Cloud Transfer Code (Plan B) & Offline JSON Backup Bar */}
      {profileSection === 'backup' && (
      <>
      <section className="wf-panel space-y-2.5 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
            <Smartphone className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)]" />
            <span>跨设备云端引继</span>
          </div>
          <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
            换机继承原 ID、榜单与局内进度
          </span>
        </div>

        <div className={profile ? "grid grid-cols-2 gap-2" : "grid"}>
          {profile && <button
            type="button"
            disabled={transferGenerating}
            onClick={() => void handleGenerateTransferCode()}
            className="wf-btn wf-btn-gold h-11 gap-1.5 text-xs"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {transferGenerating ? '生成中…' : transferCodeData ? '换新引继码' : '生成引继码'}
          </button>}
          <button
            type="button"
            onClick={() => {
              setTransferError(null);
              setTransferPreview(null);
              setTransferModalOpen(true);
            }}
            className="wf-btn wf-btn-cyan h-11 gap-1.5 text-xs"
          >
            <Smartphone className="h-3.5 w-3.5" />
            输入引继码
          </button>
        </div>

        {codeIssue && <p role="alert" className="text-sm font-bold text-[var(--wf-ink)]">{codeIssue}</p>}
        {/* Active Generated Transfer Code Strip */}
        {transferCodeData && transferRemainSec > 0 && (
          <div className="rounded-xl border border-[#f59e0b]/45 bg-[#f59e0b]/10 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#b45309] dark:text-[#fbbf24]">
                  一次性引继码 · 剩余{' '}
                  <span className="font-pixel-num">
                    {Math.floor(transferRemainSec / 60)}:
                    {String(transferRemainSec % 60).padStart(2, '0')}
                  </span>
                </div>
                <div className="font-pixel-num mt-0.5 select-all break-all text-lg font-black tracking-widest text-[var(--wf-ink)]"
                  tabIndex={0} onFocus={event => {
                    const range = document.createRange();
                    range.selectNodeContents(event.currentTarget);
                    const selection = window.getSelection();
                    selection?.removeAllRanges();
                    selection?.addRange(range);
                  }}>
                  {transferCodeData.code}
                </div>
              </div>
              <ProfileCopyButton copy={copy} target="transfer" text={transferCodeData.code}
                label={copyUi.transfer} short expiresAt={transferCodeData.expiresAtMs}
                className="wf-btn wf-btn-gold min-h-11 shrink-0 gap-1 px-3 text-xs" />
            </div>
            <ProfileCopyNote copy={copy} target="transfer" />
            <p className="mt-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
              在新设备「档案 → 引继与备份 → 输入引继码」填入即可继承。单次使用或 10 分钟后自动失效。
            </p>
          </div>
        )}

        {/* Secondary Compact Offline JSON Backup Row */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2">
          <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">本地离线备份</span>
          <div className="flex items-center gap-1.5">
            {profile && <button
              type="button"
              disabled={exportingSave}
              onClick={() => void handleExportSave()}
              className="wf-btn wf-btn-slate h-11 gap-1 !rounded-lg px-2.5 text-xs"
            >
              <Download className="h-3 w-3" />
              {exportingSave ? '导出中…' : '导出 .json'}
            </button>}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="wf-btn wf-btn-slate h-11 gap-1 !rounded-lg px-2.5 text-xs"
            >
              <Upload className="h-3 w-3" />
              文件恢复
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleSelectImportFile(f);
              e.target.value = '';
            }}
          />
        </div>

        {importMsg && (
          <p
            className={`text-center text-[11px] font-black ${
              importMsg.tone === 'rose' ? 'text-[#e11d48]' : 'text-[color:var(--skin-accent-strong)]'
            }`}
          >
            {importMsg.text}
          </p>
        )}
      </section>

      {onOpenSettings && (
        <section className="wf-panel space-y-2.5 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-[var(--wf-ink)]">帮助与关于</span>
            <span className="font-pixel-num rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
              {APP_RELEASE_VERSION}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onOpenSettings('guide')}
              className="wf-btn wf-btn-slate h-8 gap-1 !rounded-lg text-[10.5px]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)]" />
              <span>玩法说明</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSettings('changelog')}
              className="wf-btn wf-btn-slate relative h-8 gap-1 !rounded-lg text-[10.5px]"
            >
              <History className="h-3.5 w-3.5 text-[#0284c7]" />
              <span>更新日志</span>
              {hasUnreadChangelog && (
                <span className="h-2 w-2 rounded-full bg-[#f43f5e]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onOpenSettings('about')}
              className="wf-btn wf-btn-slate h-8 gap-1 !rounded-lg text-[10.5px]"
            >
              <Heart className="h-3.5 w-3.5 text-[#f43f5e]" />
              <span>致谢声明</span>
            </button>
          </div>
        </section>
      )}
      </>
      )}

      {/* Modal 1: Redeem Cloud Transfer Code */}
      {transferModalOpen && (
        <WfModal
          variant="dialog"
          title={
            <>
              <KeyRound className="h-4 w-4 text-[color:var(--skin-accent-strong)]" />
              <span>输入云端引继码</span>
            </>
          }
          subtitle="输入旧设备生成的 8 位引继码，无损继承完整账号"
          onClose={() => {
            if (transferRedeeming) return;
            discardRestore();
            setTransferModalOpen(false);
          }}
          closeDisabled={transferRedeeming}
        >
          <div className="space-y-3">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={transferInput}
                disabled={transferLookupBusy || transferRedeeming || retryWrite}
                onChange={(e) => {
                  setTransferInput(e.target.value.toUpperCase());
                  setTransferPreview(null);
                  setTransferError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && transferInput.trim()) {
                    void handleLookupTransferCode();
                  }
                }}
                placeholder="例如 ER-8K4P-9M2X"
                maxLength={16}
                autoFocus
                className="font-pixel-num h-9 min-w-0 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-sm font-black tracking-wider text-[var(--wf-ink)] uppercase placeholder:font-sans placeholder:text-xs placeholder:tracking-normal placeholder:text-[var(--wf-ink-muted)] focus:border-[color:var(--skin-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]/40"
              />
              <button
                type="button"
                disabled={!transferInput.trim() || transferLookupBusy || transferRedeeming || retryWrite}
                onClick={() => void handleLookupTransferCode()}
                className="wf-btn wf-btn-cyan h-9 shrink-0 px-3 text-xs"
              >
                {transferLookupBusy ? '核验中…' : '核验'}
              </button>
            </div>

            {retryWrite && <p role="alert" className="text-sm font-bold text-[var(--wf-ink)]">{profileUi.storageRetry}</p>}
            {transferError && (
              <div className="flex items-start gap-1.5 rounded-lg border border-[#e11d48]/35 bg-[#e11d48]/10 px-2.5 py-2 text-[11px] font-bold text-[#e11d48]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{transferError}</span>
              </div>
            )}

            {transferPreview && (
              <div className="space-y-2.5 rounded-xl border border-[color:var(--skin-accent)]/50 bg-[color:var(--skin-accent)]/8 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[var(--wf-ink)]">
                    {transferPreview.nickname}
                  </span>
                  <span className="font-pixel-num rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {transferPreview.profileId}
                  </span>
                </div>
                <div className="font-pixel-num grid grid-cols-2 gap-1.5 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                  <span>殿堂通关：{transferPreview.hallOfFameCount} 次</span>
                  <span>图鉴收录：{transferPreview.speciesCount} 只</span>
                  <span>金币：₽ {transferPreview.money.toLocaleString()}</span>
                  <span>建材：◈ {transferPreview.buildingSupplies}</span>
                </div>
                {transferPreview.hasActiveRun && (
                  <div className="rounded-lg bg-[#f59e0b]/15 px-2 py-1 text-[10.5px] font-black text-[#b45309] dark:text-[#fbbf24]">
                    包含进行中冒险（第 {transferPreview.activeRunStage} 关），继承后将直接续战
                  </div>
                )}
                <p className="text-[10.5px] font-bold leading-relaxed text-[var(--wf-ink-muted)]">
                  确认后本设备将切换至该云端存档（与旧设备共享同一账号 ID，完整保留个人榜单与名人堂）。
                </p>
                <button
                  type="button"
                  disabled={transferRedeeming}
                  onClick={() => void handleConfirmTransferRedeem()}
                  className="wf-btn wf-btn-gold h-9 w-full text-xs"
                >
                  {transferRedeeming ? '正在继承存档…' : retryWrite ? profileUi.retryWrite : `确认继承「${transferPreview.nickname}」`}
                </button>
              </div>
            )}
          </div>
        </WfModal>
      )}

      {/* Modal 2: Confirm Local JSON File Import */}
      {pendingJsonImport && (
        <WfModal
          variant="dialog"
          title={
            <>
              <Upload className="h-4 w-4 text-[color:var(--skin-accent-strong)]" />
              <span>确认恢复本地存档</span>
            </>
          }
          subtitle={pendingJsonImport.fileName}
          onClose={() => {
            if (jsonImporting) return;
            discardRestore();
            setPendingJsonImport(null);
          }}
          closeDisabled={jsonImporting}
        >
          <div className="space-y-3">
            <div className="space-y-2 rounded-xl border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[var(--wf-ink)]">
                  {pendingJsonImport.nickname}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-black ${
                    pendingJsonImport.hasSignature
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {pendingJsonImport.hasSignature ? '官方签名存档' : '旧版无签名存档'}
                </span>
              </div>
              <div className="font-pixel-num grid grid-cols-2 gap-1.5 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                <span>殿堂通关：{pendingJsonImport.hallOfFameCount} 次</span>
                <span>图鉴收录：{pendingJsonImport.speciesCount} 只</span>
                <span>金币：₽ {pendingJsonImport.money.toLocaleString()}</span>
                <span>建材：◈ {pendingJsonImport.buildingSupplies}</span>
              </div>
              {pendingJsonImport.exportedAt && (
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  备份时间：{new Date(pendingJsonImport.exportedAt).toLocaleString()}
                </div>
              )}
              {pendingJsonImport.hasActiveRun && (
                <div className="text-[10.5px] font-bold text-[color:var(--skin-accent-strong)]">
                  {pendingJsonImport.hasSignature
                    ? '包含局内冒险进度，恢复后将立即同步'
                    : '旧版无签名存档仅恢复城镇与盒子，不恢复局内进度'}
                </div>
              )}
            </div>

            <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[10.5px] font-bold text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                恢复后本设备当前显示的存档将被替换。如仅需换机保留同一账号与榜单，建议优先使用「生成引继码」。
              </span>
            </div>

            {retryWrite && <p role="alert" className="text-sm font-bold text-[var(--wf-ink)]">{profileUi.storageRetry}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={jsonImporting}
                onClick={() => { discardRestore(); setPendingJsonImport(null); }}
                className="wf-btn wf-btn-slate h-9 text-xs"
              >
                取消
              </button>
              <button
                type="button"
                disabled={jsonImporting}
                onClick={() => void handleConfirmJsonImport()}
                className="wf-btn wf-btn-gold h-9 text-xs"
              >
                {jsonImporting ? '正在恢复…' : retryWrite ? profileUi.retryWrite : '确认恢复'}
              </button>
            </div>
          </div>
        </WfModal>
      )}
      </div>
    </div>
  );
}
