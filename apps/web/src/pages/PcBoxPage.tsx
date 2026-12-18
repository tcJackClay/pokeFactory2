import { useMemo, useState } from 'react';
import { getDexSpeciesById } from '@rogue/battle-adapter/dex';
import { getNatureZh, getSpeciesZh, getTypeZh } from '@rogue/assets/client';
import { hasHubUpgrade } from '@rogue/core';
import type { PlayerProfile, SafariMonRecord } from '@rogue/shared';
import { ItemSprite } from '../components/ItemSprite';
import { PartnerCultivationSheet } from '../components/PartnerCultivationSheet';
import { PokemonSprite } from '../components/PokemonSprite';
import { ShinyIcon } from '../components/ShinyIcon';
import { UniqueBadge } from '../components/UniqueBadge';
import { WfBanner, WfSearchInput, WfSegment } from '../components/WfUi';
import { battleAudio } from '../utils/battleAudio';
import { getIvTotal } from '../utils/pokemonStats';

type BoxTab = 'regular' | 'legends';
type SortMode = 'recent' | 'iv' | 'shiny';

interface PcBoxPageProps {
  profile: PlayerProfile | null;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onGoAdventure: () => void;
  onGoTown?: () => void;
}

/**
 * PC Storage Box (电脑): Manages the player's actually owned individual Pokémon
 * (stored pokéball, nature, ability, 6x 0-31 IVs, set default starter / daycare partner, release).
 * Distinct from Pokédex (图鉴), which is the read-only species encyclopedia & collection tracker.
 */
export function PcBoxPage({ profile, onProfileUpdated, onGoAdventure, onGoTown }: PcBoxPageProps) {
  const [boxTab, setBoxTab] = useState<BoxTab>('regular');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [query, setQuery] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const hasLegendsCave = hasHubUpgrade(profile?.hubUpgrades, 'hub_safari_legends');

  const storedMons = useMemo<SafariMonRecord[]>(() => {
    const raw = profile?.safariMons ?? [];
    if (raw.length > 0) return raw;
    // Fallback for legacy saves that only stored safariSpeciesIds
    const shinySet = new Set(profile?.shinySafariSpeciesIds ?? []);
    return (profile?.safariSpeciesIds ?? []).map((spId) => {
      const dex = getDexSpeciesById(spId);
      return {
        uid: `legacy-${spId}`,
        speciesId: spId,
        dexNum: dex?.num ?? 0,
        name: dex?.name ?? spId,
        nature: 'Hardy',
        ability: dex?.abilities?.['0'] ?? '',
        ivs: { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
        shiny: shinySet.has(spId),
        pokeball: 'poke-ball',
        isLegendary: false,
        caughtAt: '',
      };
    });
  }, [profile?.safariMons, profile?.safariSpeciesIds, profile?.shinySafariSpeciesIds]);

  const regularMons = useMemo(() => storedMons.filter((m) => !m.isLegendary), [storedMons]);
  const legendMons = useMemo(() => storedMons.filter((m) => m.isLegendary), [storedMons]);
  const preferredStarter = profile?.preferredStarterSpeciesId ?? storedMons[0]?.speciesId;
  const preferredStarterUid = profile?.preferredStarterUid;
  const preferredPartner = profile?.preferredDaycarePartnerId;
  const preferredPartnerUid = profile?.preferredDaycarePartnerUid;

  const filteredMons = useMemo(() => {
    const base = boxTab === 'legends' ? legendMons : regularMons;
    const kw = query.trim().toLowerCase();
    const list = base.filter((m) => {
      if (!kw) return true;
      const zh = getSpeciesZh(m.speciesId, m.name).toLowerCase();
      const dex = getDexSpeciesById(m.speciesId);
      return (
        zh.includes(kw) ||
        m.speciesId.includes(kw) ||
        getNatureZh(m.nature).includes(kw) ||
        (dex?.types ?? []).some((t) => getTypeZh(t).includes(kw) || t.toLowerCase().includes(kw))
      );
    });
    const sorted = [...list];
    if (sortMode === 'iv') {
      sorted.sort((a, b) => getIvTotal(b.ivs) - getIvTotal(a.ivs));
    } else if (sortMode === 'shiny') {
      sorted.sort((a, b) => Number(b.shiny) - Number(a.shiny) || getIvTotal(b.ivs) - getIvTotal(a.ivs));
    } else {
      sorted.reverse();
    }
    return sorted;
  }, [boxTab, legendMons, regularMons, query, sortMode]);

  const starterRecord =
    (preferredStarterUid && storedMons.find((m) => m.uid === preferredStarterUid)) ||
    storedMons.find((m) => m.speciesId === preferredStarter);
  const partnerRecord =
    (preferredPartnerUid && storedMons.find((m) => m.uid === preferredPartnerUid)) ||
    (preferredPartner
      ? storedMons.find((m) => m.speciesId === preferredPartner && m.uid !== starterRecord?.uid)
      : undefined);

  return (
    <div className="relative flex flex-col gap-2.5 px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {/* Mint-Teal Active Departure Ribbon (Zero redundant eyebrow, zero nested white box) */}
      <WfBanner
        title={
          starterRecord ? (
            <span className="inline-flex items-center gap-1">
              {starterRecord.shiny && <ShinyIcon className="h-4 w-4" pulse />}
              <span>
                {starterRecord.uniqueMeta?.titleZh || getSpeciesZh(starterRecord.speciesId, starterRecord.name)}
              </span>
            </span>
          ) : (
            '宝可梦电脑'
          )
        }
        subtitle={
          starterRecord
            ? `搭档 · ${getNatureZh(starterRecord.nature)} · IV ${getIvTotal(starterRecord.ivs)} · 库存 ${storedMons.length}`
            : `库存 ${storedMons.length} 只`
        }
        rightSlot={
          <button
            type="button"
            onClick={onGoAdventure}
            className="wf-btn wf-btn-gold px-3 py-1.5 text-xs"
          >
            出发 →
          </button>
        }
      />

      {/* Box Selector & Filter Panel */}
      <div className="wf-panel space-y-2 p-2.5">
        <WfSegment
          size="sm"
          value={boxTab}
          onChange={setBoxTab}
          options={[
            { id: 'regular', label: '常规盒子', badge: regularMons.length, activeTone: 'cyan' },
            { id: 'legends', label: '👑 传说盒子', badge: legendMons.length, activeTone: 'gold' },
          ]}
        />

        <div className="flex items-center gap-2">
          <WfSearchInput
            value={query}
            onChange={setQuery}
            placeholder="搜索名称 / 性格 / 属性"
            className="flex-1"
          />
          <button
            type="button"
            onClick={() =>
              setSortMode((m) => (m === 'recent' ? 'iv' : m === 'iv' ? 'shiny' : 'recent'))
            }
            className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
          >
            {sortMode === 'recent' ? '最新' : sortMode === 'iv' ? '高个体' : '闪光'}
          </button>
        </div>
      </div>

      {/* Box Grid */}
      {filteredMons.length === 0 ? (
        <div className="wf-panel flex flex-col items-center gap-3 border-dashed px-4 py-8 text-center">
          <p className="text-xs font-bold text-[var(--wf-ink-muted)]">
            {boxTab === 'legends'
              ? hasLegendsCave
                ? '暂无传说宝可梦'
                : '升级传说洞窟或捕获传说后解锁'
              : '电脑盒子为空，去冒险领养初始搭档吧'}
          </p>
          {boxTab === 'regular' && storedMons.length === 0 && (
            <button
              type="button"
              onClick={onGoAdventure}
              className="wf-btn wf-btn-gold h-9 px-4 text-xs"
            >
              前往冒险领养搭档 →
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {filteredMons.map((mon) => {
            const ivTotal = getIvTotal(mon.ivs);
            const isStarter = starterRecord ? starterRecord.uid === mon.uid : preferredStarter === mon.speciesId;
            const isPartner = partnerRecord ? partnerRecord.uid === mon.uid : preferredPartner === mon.speciesId;
            const isLegacyCard = mon.uid.startsWith('legacy-');
            return (
              <button
                key={mon.uid}
                type="button"
                onClick={() => {
                  battleAudio.playCry(mon.speciesId);
                  if (!isLegacyCard) setSelectedUid(mon.uid);
                }}
                className={`wf-card wf-card-interactive relative flex flex-col items-center p-2 pt-3 text-center active:scale-[0.98] ${
                  isStarter
                    ? '!border-[#1fc3b3] ring-1 ring-[#1fc3b3]/35'
                    : isPartner
                      ? '!border-[#ff9421] ring-1 ring-[#ff9421]/35'
                      : ''
                }`}
              >
                <div className="absolute left-1.5 top-1.5 flex items-center gap-0.5">
                  <ItemSprite itemKey={mon.pokeball || 'poke-ball'} className="h-3.5 w-3.5" />
                  {mon.item && <ItemSprite itemKey={mon.item} className="h-3.5 w-3.5" />}
                </div>
                <div className="absolute right-1.5 top-1.5 flex items-center gap-0.5">
                  {mon.shiny && <ShinyIcon className="h-3.5 w-3.5" pulse />}
                  {(mon.uniqueMeta || mon.isUniqueVariant) && (
                    <UniqueBadge rarity={mon.uniqueMeta?.rarity ?? 'EXOTIC'} compact />
                  )}
                </div>

                <PokemonSprite
                  speciesId={mon.speciesId}
                  dexNum={mon.dexNum || undefined}
                  shiny={mon.shiny}
                  variant="sky-gen9"
                  className="mt-2 h-14 w-14 object-contain"
                />
                <span className="mt-0.5 max-w-full truncate text-[11px] font-black text-[var(--wf-ink)]">
                  {mon.uniqueMeta?.titleZh || getSpeciesZh(mon.speciesId, mon.name)}
                </span>
                <div className="mt-0.5 flex max-w-full items-center justify-center gap-1 whitespace-nowrap text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                  {isStarter && (
                    <span className="wf-keep-white rounded bg-[#1fc3b3] px-1 text-[8px] font-black text-white">
                      搭档
                    </span>
                  )}
                  {!isStarter && isPartner && (
                    <span className="wf-keep-white rounded bg-[#ff9421] px-1 text-[8px] font-black text-white">
                      双打
                    </span>
                  )}
                  <span className="truncate">
                    {getNatureZh(mon.nature)}·
                    <strong className="font-pixel-num text-[#e0760c]">{ivTotal}</strong>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Unified Partner Cultivation & PC Management Sheet */}
      {selectedUid && profile && (
        <PartnerCultivationSheet
          profile={profile}
          monUid={selectedUid}
          showPcActions
          onProfileUpdated={onProfileUpdated}
          onClose={() => setSelectedUid(null)}
          onGoTown={onGoTown}
        />
      )}
    </div>
  );
}
