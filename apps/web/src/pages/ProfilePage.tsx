import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getSpeciesLineageIds } from '@rogue/battle-adapter/dex';
import {
  ACHIEVEMENTS_CATALOG,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  HONOR_BADGES_CATALOG,
  RARITY_STYLE_MAP,
  TITLES_CATALOG,
  UI_THEMES_CATALOG,
  calculateTrainerRank,
  canUnlockCardByAchievement,
  countClearedOrthodoxGenerations,
  getCardFrameById,
  getCharacterCardById,
  getTitleById,
  getTrainerLookById,
  isThemeUnlocked,
  resolveEquippedTrainerSprite,
} from '@rogue/core';
import { getSpeciesZh } from '@rogue/assets/client';
import type {
  PlayerProfile,
  SafariMonRecord,
  TownStyleId,
  UiThemeId,
} from '@rogue/shared';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Coins,
  Download,
  Heart,
  History,
  KeyRound,
  Lock,
  Palette,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import { FramedTrainerAvatar } from '../components/FramedTrainerAvatar';
import { ProfileCopyButton, ProfileCopyNote, useProfileCopy } from '../components/ProfileCopy';
import { ThemeSwatchGrid } from '../components/ThemeSwatchGrid';
import { TrainerAvatar } from '../components/TrainerAvatar';
import { TrainerLookWardrobe } from '../components/TrainerLookWardrobe';
import { TrainerProfileCard } from '../components/TrainerProfileCard';
import { NoticeBar, WfModal, WfSegment } from '../components/WfUi';
import { APP_RELEASE_VERSION, type SettingsPageTab } from '../data/releaseMeta';
import { copyUi, profileIssues, profileUi } from '../data/uiStrings';
import { apiFetch } from '../utils/basePath';
import { remainingSeconds } from '../utils/profileCopy';
import { SessionError, type RestoreAction } from '../utils/profileSession';

interface ProfilePageProps {
  profile: PlayerProfile | null;
  initialSection?: 'wardrobe' | 'backup';
  onProfileUpdated: (profile: PlayerProfile) => void;
  onRestore: (action: RestoreAction, signal: AbortSignal) => Promise<void>;
  onOpenSettings?: (tab: SettingsPageTab) => void;
  onOpenLeaderboard?: () => void;
  onSelectTheme?: (themeId: UiThemeId) => Promise<string | null>;
  onGoTownStyle?: (styleId: TownStyleId) => void;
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

type WardrobeTab = 'CARDS' | 'LOOKS' | 'FRAMES' | 'TITLES' | 'BADGES' | 'THEME';
type FrameFilter = 'ALL' | 'UNLOCKED' | 'gold' | 'achievement';

const FRAME_FILTERS: Array<{ id: FrameFilter; label: string }> = [
  { id: 'ALL', label: '全部' },
  { id: 'UNLOCKED', label: '已解锁' },
  { id: 'gold', label: '金币' },
  { id: 'achievement', label: '成就' },
];

export function ProfilePage({
  profile,
  initialSection,
  onProfileUpdated,
  onRestore,
  onOpenSettings,
  onOpenLeaderboard,
  onSelectTheme,
  onGoTownStyle,
  hasUnreadChangelog = false,
}: ProfilePageProps) {
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [busyCosmeticId, setBusyCosmeticId] = useState<string | null>(null);
  const [busyPartner, setBusyPartner] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const copy = useProfileCopy();
  const [editingName, setEditingName] = useState(false);
  const [nicknameInput, setNicknameInput] = useState(profile?.nickname ?? '');
  const [profileSection, setProfileSection] = useState<'wardrobe' | 'backup'>(
    initialSection ?? (profile ? 'wardrobe' : 'backup')
  );
  const [wardrobeTab, setWardrobeTab] = useState<WardrobeTab>('CARDS');
  const [frameFilter, setFrameFilter] = useState<FrameFilter>('ALL');
  const [frameHint, setFrameHint] = useState<string | null>(null);

  useEffect(() => {
    if (!initialSection) return;
    setProfileSection(initialSection);
    if (initialSection === 'wardrobe') setWardrobeTab('CARDS');
  }, [initialSection]);

  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<{ text: string; tone: 'mint' | 'rose' } | null>(null);
  const [exportingSave, setExportingSave] = useState(false);
  const [pendingJsonImport, setPendingJsonImport] = useState<PendingJsonImport | null>(null);
  const [jsonImporting, setJsonImporting] = useState(false);

  // Cloud One-Time Transfer Code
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
  const wardrobeRef = useRef<HTMLElement | null>(null);
  const [codeIssue, setCodeIssue] = useState<string | null>(null);

  const showSaveFeedback = useCallback((text: string, tone: 'mint' | 'rose' = 'mint', ms = 3600) => {
    setImportMsg({ text, tone });
    window.setTimeout(() => {
      setImportMsg((cur) => (cur?.text === text ? null : cur));
    }, ms);
  }, []);

  useLayoutEffect(() => {
    copy.clear();
  }, [copy.clear, profile, profileSection, wardrobeTab, transferModalOpen, pendingJsonImport]);

  useEffect(() => {
    if (!transferCodeData) return;
    const updateRemain = () => {
      const rem = remainingSeconds(transferCodeData.expiresAtMs, Date.now());
      setTransferRemainSec(rem);
      if (!rem) {
        setTransferCodeData(null);
        setImportMsg((message) => (message?.text === copyUi.generated ? null : message));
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
    window.setTimeout(() => setActionNotice((cur) => (cur === msg ? null : cur)), 2600);
  };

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
      const safeNick =
        (profile.nickname || 'trainer')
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
        kind: 'file',
        payload: pendingJsonImport.rawPayload,
        sourceId: pendingJsonImport.profileId,
      });
    } catch (error) {
      setPendingJsonImport(null);
      showSaveFeedback(restoreMessage(error), 'rose', 4500);
    } finally {
      setJsonImporting(false);
    }
  };

  const equippedCard = getCharacterCardById(profile?.equippedCardId ?? 'brendan');
  const equippedLook = getTrainerLookById(profile?.equippedLookId);
  const equippedTitle = getTitleById(profile?.equippedTitleId);
  const activeSprite = profile
    ? resolveEquippedTrainerSprite(profile, equippedCard.id, getSpeciesLineageIds)
    : equippedCard.trainerSprite;

  const unlockedCardSet = new Set(profile?.unlockedCardIds ?? ['brendan', 'may']);
  const unlockedTitleSet = new Set(profile?.unlockedTitleIds ?? []);
  const unlockedFrameSet = new Set([
    'classic_mint',
    'pokeball_ring',
    ...(profile?.unlockedFrameIds ?? []),
  ]);
  const unlockedBadgeSet = new Set(profile?.unlockedBadgeIds ?? []);
  const equippedBadgeSet = new Set(profile?.equippedBadgeIds ?? []);

  const validAchIds = new Set(ACHIEVEMENTS_CATALOG.map((q) => q.id));
  const validCompletedCount = (profile?.completedQuests ?? []).filter((id) => validAchIds.has(id)).length;
  const unlockedThemeCount = useMemo(
    () => (profile ? UI_THEMES_CATALOG.filter((t) => isThemeUnlocked(profile, t.id)).length : 1),
    [profile]
  );

  const filteredFrames = useMemo(() => {
    return CARD_FRAMES_CATALOG.filter((f) => {
      const unlocked = f.unlockType === 'free' || unlockedFrameSet.has(f.id);
      if (frameFilter === 'ALL') return true;
      if (frameFilter === 'UNLOCKED') return unlocked;
      return f.unlockType === frameFilter;
    });
  }, [frameFilter, profile?.unlockedFrameIds]);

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
        const card = getCharacterCardById(cardId);
        showNotice(
          data.profile.equippedLookId
            ? `能力已切至「${card.nameZh}」（形象保持独立）`
            : `已装备「${card.nameZh}」`
        );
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
        if (payload.frameId) {
          showNotice(`已佩戴「${getCardFrameById(payload.frameId).nameZh}」`);
        }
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
        showNotice(`已解锁并佩戴「${getCardFrameById(frameId).nameZh}」`);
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

  const handleEquipLook = async (lookId: string | null, action: 'equip' | 'buy' = 'equip') => {
    if (!profile) return;
    setBusyCosmeticId(lookId ?? 'look_reset');
    try {
      const res = await apiFetch('/api/cosmetics/look', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, lookId, action }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        onProfileUpdated(data.profile);
        if (lookId === null) {
          showNotice('形象已还原跟随能力卡');
        } else {
          const look = getTrainerLookById(lookId);
          showNotice(action === 'buy' ? `已解锁「${look?.nameZh ?? ''}」` : `形象已切至「${look?.nameZh ?? ''}」`);
        }
      } else if (data.error) {
        showNotice(data.error);
      }
    } finally {
      setBusyCosmeticId(null);
    }
  };

  const handlePickCardPartner = async (mon: SafariMonRecord | null) => {
    if (!profile) return;
    setBusyPartner(true);
    try {
      const res = await apiFetch('/api/cosmetics/card-partner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, monUid: mon ? mon.uid : null }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        onProfileUpdated(data.profile);
        showNotice(mon ? `名片搭档已设为「${getSpeciesZh(mon.speciesId, mon.speciesId)}」` : '名片搭档已跟随首发');
      } else if (data.error) {
        showNotice(data.error);
      }
    } finally {
      setBusyPartner(false);
    }
  };

  const handleSelectThemeInWardrobe = async (themeId: UiThemeId): Promise<string | null> => {
    if (onSelectTheme) {
      const err = await onSelectTheme(themeId);
      if (!err) showNotice('已切换主题皮肤');
      return err;
    }
    if (!profile) return '档案未就绪';
    const res = await apiFetch('/api/cosmetics/theme', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profileId: profile.id, themeId }),
    });
    const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
    if (res.ok && data.profile) {
      onProfileUpdated(data.profile);
      showNotice('已切换主题皮肤');
      return null;
    }
    return data.error || '切换主题皮肤失败';
  };

  const handleJumpWardrobe = (tab: 'CARDS' | 'LOOKS' | 'FRAMES') => {
    setProfileSection('wardrobe');
    setWardrobeTab(tab);
    window.requestAnimationFrame(() => {
      wardrobeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const rankInfo = calculateTrainerRank(profile);
  const cardText = (() => {
    if (!profile) return '';
    const teamText = (Array.isArray(profile.bestPartySpeciesIds) ? profile.bestPartySpeciesIds : [])
      .map((s) => getSpeciesZh(s, s))
      .join(' / ');
    const titleStr = equippedTitle ? `【${equippedTitle.nameZh}】` : '';
    return `【绿宝石肉鸽】${titleStr}${profile.nickname} · RANK ${rankInfo.rank}（${rankInfo.tier.nameZh}） · ${equippedCard.nameZh}\n殿堂 ${profile.hallOfFameCount}次 | 成就 ${validCompletedCount}/${ACHIEVEMENTS_CATALOG.length} | 收录 ${profile.safariSpeciesIds.length}种\n阵容：${teamText || '冒险中'}`;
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
        {profile && (
          <>
            {/* Double-Sided Flippable Trainer Card */}
            <TrainerProfileCard
              profile={profile}
              cardText={cardText}
              copy={copy}
              editingName={editingName}
              nicknameInput={nicknameInput}
              savingName={savingName}
              onToggleEditName={() => {
                setNicknameInput(profile.nickname);
                setEditingName((v) => !v);
              }}
              onNicknameChange={setNicknameInput}
              onSaveNickname={handleSaveNickname}
              onJumpWardrobe={handleJumpWardrobe}
              onResetLook={() => handleEquipLook(null, 'equip')}
              onPickCardPartner={handlePickCardPartner}
              onOpenLeaderboard={onOpenLeaderboard}
              busyPartner={busyPartner}
              busyLook={busyCosmeticId === 'look_reset'}
            />

            {/* Clean 2-Tab Profile IA: Wardrobe / Backup */}
            <WfSegment
              value={profileSection}
              onChange={setProfileSection}
              options={[
                { id: 'wardrobe', label: '装扮与角色' },
                { id: 'backup', label: '引继与备份', badge: hasUnreadChangelog ? 1 : undefined },
              ]}
            />
          </>
        )}

        {/* Consolidated 6-Tab Wardrobe */}
        {profile && profileSection === 'wardrobe' && (
          <section ref={wardrobeRef} className="wf-panel p-3.5">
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
              onChange={(next) => {
                setFrameHint(null);
                setWardrobeTab(next);
              }}
              className="mt-2.5"
              options={[
                { id: 'CARDS', label: '能力卡' },
                { id: 'LOOKS', label: '外观' },
                { id: 'FRAMES', label: '头像框' },
                { id: 'TITLES', label: '称号' },
                { id: 'BADGES', label: '挂件' },
                { id: 'THEME', label: '主题' },
              ]}
            />

            {/* Tab 1: Character Cards (Tactical Ability & Trial) */}
            {wardrobeTab === 'CARDS' && (
              <div className="mt-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  <span>
                    已解锁 {unlockedCardSet.size}/{CHARACTER_CARDS.length} · 世代{' '}
                    {countClearedOrthodoxGenerations(profile.clearedGenerations)}/9
                  </span>
                  {equippedLook && (
                    <button
                      type="button"
                      onClick={() => setWardrobeTab('LOOKS')}
                      className="shrink-0 rounded bg-[color:var(--skin-accent)]/12 px-1.5 py-0.5 text-[9.5px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]"
                    >
                      形象：{equippedLook.nameZh} ›
                    </button>
                  )}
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

            {/* Tab 2: Decoupled Trainer Looks */}
            {wardrobeTab === 'LOOKS' && (
              <TrainerLookWardrobe
                profile={profile}
                busyId={busyCosmeticId}
                onEquipLook={handleEquipLook}
              />
            )}

            {/* Tab 3: 24 Pixel/Geometric Avatar Frames (Live Portrait Preview) */}
            {wardrobeTab === 'FRAMES' && (
              <div className="mt-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {FRAME_FILTERS.map((flt) => {
                      const active = frameFilter === flt.id;
                      return (
                        <button
                          key={flt.id}
                          type="button"
                          onClick={() => {
                            setFrameHint(null);
                            setFrameFilter(flt.id);
                          }}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black transition ${
                            active
                              ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white shadow-2xs'
                              : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                          }`}
                        >
                          {flt.label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="font-pixel-num shrink-0 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {unlockedFrameSet.size}/{CARD_FRAMES_CATALOG.length}
                  </span>
                </div>

                {frameHint && (
                  <p
                    role="status"
                    className="rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--wf-ink)]"
                  >
                    {frameHint}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2">
                  {filteredFrames.map((f) => {
                    const unlocked = f.unlockType === 'free' || unlockedFrameSet.has(f.id);
                    const equipped = (profile.equippedFrameId ?? 'classic_mint') === f.id;
                    const canAfford = f.unlockType === 'gold' && profile.money >= (f.priceMoney ?? 0);

                    const onTapFrame = () => {
                      setFrameHint(null);
                      if (busyCosmeticId !== null) return;
                      if (equipped) return;
                      if (unlocked) {
                        void handleEquipCosmetic({ frameId: f.id }, f.id);
                        return;
                      }
                      if (f.unlockType === 'gold') {
                        if (canAfford) {
                          void handleBuyFrame(f.id);
                        } else {
                          setFrameHint(`${f.nameZh} · 需 ₽${(f.priceMoney ?? 0).toLocaleString()}`);
                        }
                        return;
                      }
                      setFrameHint(`${f.nameZh} · ${f.descZh}`);
                    };

                    return (
                      <button
                        key={f.id}
                        type="button"
                        disabled={busyCosmeticId !== null}
                        onClick={onTapFrame}
                        className={`relative flex flex-col items-center justify-between rounded-xl border p-2 text-center transition active:scale-[0.98] ${
                          equipped
                            ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/8 ring-1 ring-[color:var(--skin-accent)]/25'
                            : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
                        } ${unlocked || canAfford ? '' : 'opacity-70'}`}
                      >
                        {equipped && (
                          <span className="wf-keep-white absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[color:var(--skin-accent)] text-white">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                        {!unlocked && (
                          <span className="absolute right-1.5 top-1.5 text-[var(--wf-ink-muted)]/70">
                            {f.unlockType === 'gold' ? (
                              <Coins className="h-3 w-3" />
                            ) : (
                              <Lock className="h-3 w-3" />
                            )}
                          </span>
                        )}

                        <div className={`mt-1 ${unlocked ? '' : 'opacity-80'}`}>
                          <FramedTrainerAvatar
                            sprite={activeSprite}
                            alt={f.nameZh}
                            frameId={f.id}
                            size="md"
                          />
                        </div>

                        <div className="mt-1.5 w-full">
                          <div className="truncate text-[10.5px] font-black text-[var(--wf-ink)]">
                            {busyCosmeticId === f.id ? '处理中…' : f.nameZh}
                          </div>
                          {unlocked ? (
                            <div className="mt-0.5 text-[9px] font-semibold text-[var(--wf-ink-muted)]">
                              {equipped ? '使用中' : RARITY_STYLE_MAP[f.rarity].labelZh}
                            </div>
                          ) : f.unlockType === 'gold' ? (
                            <div
                              className={`font-pixel-num mt-1 rounded py-0.5 text-[9px] font-black ${
                                canAfford
                                  ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                              }`}
                            >
                              ₽{(f.priceMoney ?? 0).toLocaleString()}
                            </div>
                          ) : (
                            <div className="mt-0.5 truncate text-[9px] font-semibold text-[var(--wf-ink-muted)]">
                              {f.descZh}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tab 4: Achievement Titles */}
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
                          <span className="shrink-0 text-[10.5px] font-black text-[color:var(--skin-accent-strong)]">
                            ✓ 已佩戴
                          </span>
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

            {/* Tab 5: Honor Badges */}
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

            {/* Tab 6: Curated Complete Themes */}
            {wardrobeTab === 'THEME' && (
              <div className="mt-2.5 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  <span>已解锁 {unlockedThemeCount}/{UI_THEMES_CATALOG.length}</span>
                  <span>共 {UI_THEMES_CATALOG.length} 套</span>
                </div>
                <ThemeSwatchGrid
                  profile={profile}
                  isDark={typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'}
                  onSelectTheme={handleSelectThemeInWardrobe}
                  onGoTownStyle={onGoTownStyle}
                  columns={2}
                />
              </div>
            )}
          </section>
        )}

        {/* Cloud Transfer Code & Offline JSON Backup */}
        {profileSection === 'backup' && (
          <>
            <section className="wf-panel space-y-2.5 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
                  <Smartphone className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)]" />
                  <span>跨设备云端引继</span>
                </div>
              </div>

              <div className={profile ? 'grid grid-cols-2 gap-2' : 'grid'}>
                {profile && (
                  <button
                    type="button"
                    disabled={transferGenerating}
                    onClick={() => void handleGenerateTransferCode()}
                    className="wf-btn wf-btn-gold h-11 gap-1.5 text-xs"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {transferGenerating ? '生成中…' : transferCodeData ? '换新引继码' : '生成引继码'}
                  </button>
                )}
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

              {codeIssue && (
                <p role="alert" className="text-sm font-bold text-[var(--wf-ink)]">
                  {codeIssue}
                </p>
              )}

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
                      <div
                        className="font-pixel-num mt-0.5 select-all break-all text-lg font-black tracking-widest text-[var(--wf-ink)]"
                        tabIndex={0}
                        onFocus={(event) => {
                          const range = document.createRange();
                          range.selectNodeContents(event.currentTarget);
                          const selection = window.getSelection();
                          selection?.removeAllRanges();
                          selection?.addRange(range);
                        }}
                      >
                        {transferCodeData.code}
                      </div>
                    </div>
                    <ProfileCopyButton
                      copy={copy}
                      target="transfer"
                      text={transferCodeData.code}
                      label={copyUi.transfer}
                      short
                      expiresAt={transferCodeData.expiresAtMs}
                      className="wf-btn wf-btn-gold min-h-11 shrink-0 gap-1 px-3 text-xs"
                    />
                  </div>
                  <ProfileCopyNote copy={copy} target="transfer" />
                  <p className="mt-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    在新设备「档案 → 引继与备份 → 输入引继码」填入即可继承。单次使用或 10 分钟后自动失效。
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2">
                <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">本地离线备份</span>
                <div className="flex items-center gap-1.5">
                  {profile && (
                    <button
                      type="button"
                      disabled={exportingSave}
                      onClick={() => void handleExportSave()}
                      className="wf-btn wf-btn-slate h-11 gap-1 !rounded-lg px-2.5 text-xs"
                    >
                      <Download className="h-3 w-3" />
                      {exportingSave ? '导出中…' : '导出 .json'}
                    </button>
                  )}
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
                    {hasUnreadChangelog && <span className="h-2 w-2 rounded-full bg-[#f43f5e]" />}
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

              {retryWrite && (
                <p role="alert" className="text-sm font-bold text-[var(--wf-ink)]">
                  {profileUi.storageRetry}
                </p>
              )}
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
                    {transferRedeeming
                      ? '正在继承存档…'
                      : retryWrite
                        ? profileUi.retryWrite
                        : `确认继承「${transferPreview.nickname}」`}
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

              {retryWrite && (
                <p role="alert" className="text-sm font-bold text-[var(--wf-ink)]">
                  {profileUi.storageRetry}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={jsonImporting}
                  onClick={() => {
                    discardRestore();
                    setPendingJsonImport(null);
                  }}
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
