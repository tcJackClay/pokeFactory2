/**
 * Strict pure flat-vector SVGs for all 18 Honor Badges (`HONOR_BADGES_CATALOG`).
 * Replaces native system Emojis (including broken tofu `🪞` on Windows/Chromium)
 * with crisp, zero-gradient, zero-outline geometric emblems legible from 12px to 28px.
 */
export function HonorBadgeIcon({
  badgeId,
  className = 'h-4 w-4',
}: {
  badgeId: string;
  className?: string;
}) {
  switch (badgeId) {
    // 徽章先锋 · 4 枚道馆徽章 (Ribbon Medal)
    case 'badge_gyms':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path d="M6.2 2.4H10.4L12.4 9.2H8.4L6.2 2.4Z" fill="#e11d48" />
          <path d="M17.8 2.4H13.6L11.6 9.2H15.6L17.8 2.4Z" fill="#f43f5e" />
          <circle cx="12" cy="14.6" r="7.2" fill="#f59e0b" />
          <path
            d="M12 10.2L13.3 13.1L16.4 13.4L14 15.4L14.7 18.4L12 16.8L9.3 18.4L10 15.4L7.6 13.4L10.7 13.1L12 10.2Z"
            fill="#fffbeb"
          />
        </svg>
      );

    // 初登殿堂 · 首次通关进入名人堂 (Champion Crown)
    case 'badge_champ':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path d="M2.6 17.6L4.6 6.8L9.2 11.4L12 4.6L14.8 11.4L19.4 6.8L21.4 17.6H2.6Z" fill="#f59e0b" />
          <rect x="3.2" y="19.2" width="17.6" height="2.6" rx="1.3" fill="#d97706" />
          <path d="M12 11.2L13.7 13.6L12 16L10.3 13.6L12 11.2Z" fill="#fffbeb" />
        </svg>
      );

    // 十冠王 · 累计 10 次名人堂 (Grand Trophy Cup)
    case 'badge_ten_crowns':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          {/* Handles */}
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M3 5.2H7V11.6C4.4 11.4 3 9.7 3 7.4V5.2ZM5 7.2V7.6C5 8.6 5.5 9.4 6.4 9.6V7.2H5Z"
            fill="#d97706"
          />
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M21 5.2H17V11.6C19.6 11.4 21 9.7 21 7.4V5.2ZM19 7.2V7.6C19 8.6 18.5 9.4 17.6 9.6V7.2H19Z"
            fill="#d97706"
          />
          {/* Chalice */}
          <path d="M6.4 3.4H17.6V10.6C17.6 13.7 15.1 16 12 16C8.9 16 6.4 13.7 6.4 10.6V3.4Z" fill="#f59e0b" />
          {/* Stem & Pedestal */}
          <rect x="10.4" y="15.4" width="3.2" height="3.8" fill="#d97706" />
          <rect x="6.4" y="18.8" width="11.2" height="2.8" rx="1.2" fill="#b45309" />
          {/* Star Accent */}
          <path d="M12 6.4L13.1 8.8L15.6 9.1L13.7 10.8L14.2 13.2L12 12L9.8 13.2L10.3 10.8L8.4 9.1L10.9 8.8L12 6.4Z" fill="#fffbeb" />
        </svg>
      );

    // 正义制裁 · 击败反派首领 (Justice Bolt)
    case 'badge_justice':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path d="M14.2 2L5 13.2H11.2L9.6 22L19 10.6H12.8L14.2 2Z" fill="#f59e0b" />
          <path d="M14.2 2L12.8 10.6H19L9.6 22L11.2 13.2H9.2L14.2 2Z" fill="#fbbf24" />
        </svg>
      );

    // 百战之魂 · 累计赢得 200 场对战 (Crossed Swords)
    case 'badge_veteran':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          {/* Back Steel Blade */}
          <path d="M19.8 3.2L20.8 7.2L10.2 17.8L6.2 13.8L16.8 3.2H19.8Z" fill="#64748b" />
          <path d="M4.6 12.6L11.4 19.4L9.8 21L3 14.2L4.6 12.6Z" fill="#d97706" />
          <path d="M3.2 20.8L6.8 17.2L8.4 18.8L4.8 22.4L3.2 20.8Z" fill="#92400e" />
          {/* Front Crimson Blade */}
          <path d="M4.2 3.2L3.2 7.2L13.8 17.8L17.8 13.8L7.2 3.2H4.2Z" fill="#ef4444" />
          <path d="M19.4 12.6L12.6 19.4L14.2 21L21 14.2L19.4 12.6Z" fill="#f59e0b" />
          <path d="M20.8 20.8L17.2 17.2L15.6 18.8L19.2 22.4L20.8 20.8Z" fill="#b45309" />
        </svg>
      );

    // 残酷征服 · 残酷难度通关 (Horned Conqueror Skull)
    case 'badge_brutal':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          {/* Sharp Twin Horns */}
          <path d="M5.4 8.2C3.1 6.5 2.4 4.1 3.6 2.2C5.2 3.4 6.6 4.4 8.6 5.2L5.4 8.2Z" fill="#9f1239" />
          <path d="M18.6 8.2C20.9 6.5 21.6 4.1 20.4 2.2C18.8 3.4 17.4 4.4 15.4 5.2L18.6 8.2Z" fill="#9f1239" />
          {/* Solid Skull with Eye & Jaw Cutouts */}
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 4.2C7.4 4.2 4 7.5 4 11.9C4 14.5 5.3 16.7 7.4 18V20.6C7.4 21.3 8 21.8 8.7 21.8H15.3C16 21.8 16.6 21.3 16.6 20.6V18C18.7 16.7 20 14.5 20 11.9C20 7.5 16.6 4.2 12 4.2ZM8.8 10.6C9.9 10.6 10.8 11.5 10.8 12.6C10.8 13.7 9.9 14.6 8.8 14.6C7.7 14.6 6.8 13.7 6.8 12.6C6.8 11.5 7.7 10.6 8.8 10.6ZM15.2 10.6C16.3 10.6 17.2 11.5 17.2 12.6C17.2 13.7 16.3 14.6 15.2 14.6C14.1 14.6 13.2 13.7 13.2 12.6C13.2 11.5 14.1 10.6 15.2 10.6ZM10.9 18.2H13.1V20.3H10.9V18.2Z"
            fill="#e11d48"
          />
        </svg>
      );

    // 一命铁人 · 一命铁人模式通关 (Iron Heraldic Shield)
    case 'badge_ironman':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path d="M12 2.2L4 5.4V11.8C4 16.8 7.4 20.5 12 22.2C16.6 20.5 20 16.8 20 11.8V5.4L12 2.2Z" fill="#0284c7" />
          <path d="M12 2.2V22.2C16.6 20.5 20 16.8 20 11.8V5.4L12 2.2Z" fill="#0369a1" />
          <path d="M12 6.8L15.4 11.4L12 16.2L8.6 11.4L12 6.8Z" fill="#e0f2fe" />
        </svg>
      );

    // 零伤完美 · 全程零阵亡通关 (Flawless Diamond)
    case 'badge_deathless':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path d="M6.2 3.8H17.8L21.6 9.4L12 21.2L2.4 9.4L6.2 3.8Z" fill="#06b6d4" />
          <path d="M6.2 3.8H12L8.8 9.4H2.4L6.2 3.8Z" fill="#67e8f9" />
          <path d="M12 3.8H17.8L21.6 9.4H15.2L12 3.8Z" fill="#22d3ee" />
          <path d="M15.2 9.4H21.6L12 21.2L15.2 9.4Z" fill="#0284c7" />
          <path d="M8.8 9.4H15.2L12 21.2L8.8 9.4Z" fill="#0891b2" />
        </svg>
      );

    // 五连王者 · 冠军连战 5 连胜 (Blazing Streak Flame)
    case 'badge_vl5':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path
            d="M13 2.2C13.7 6.2 10.6 8.4 10.6 10.9C10.6 12.5 11.7 13.6 13.1 13.6C14.5 13.6 15.4 12.1 15.8 10.3C18.5 12.3 19.9 14.8 19.9 17.4C19.9 21.4 16.5 22.4 12 22.4C7.5 22.4 4.1 20.6 4.1 16.3C4.1 12.2 7 8.7 9.6 5.8C10.8 4.4 12 3.3 13 2.2Z"
            fill="#f97316"
          />
          <path
            d="M12.2 13.4C13.6 14.9 15.2 16.5 15.2 18.4C15.2 20.3 13.8 21.4 12 21.4C10.2 21.4 8.8 20.3 8.8 18.4C8.8 16.7 10.3 15 12.2 13.4Z"
            fill="#fde047"
          />
        </svg>
      );

    // 不败神话 · 冠军连战 15 连胜 (Radiant Mythic Star)
    case 'badge_vl15':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path
            d="M12 2L14.9 8.1L21.6 9L16.7 13.6L18 20.2L12 17L6 20.2L7.3 13.6L2.4 9L9.1 8.1L12 2Z"
            fill="#f59e0b"
          />
          <path
            d="M12 6.8L13.6 10.2L17.3 10.7L14.6 13.3L15.3 16.9L12 15.1L8.7 16.9L9.4 13.3L6.7 10.7L10.4 10.2L12 6.8Z"
            fill="#fef08a"
          />
        </svg>
      );

    // 时空破镜 · 击败曾经的自己 (Shattered Dimensional Mirror — replaces broken tofu `🪞`)
    case 'badge_mirror':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          {/* Left Sky-Cyan Mirror Half */}
          <path d="M11.6 2.2L4.2 8.2L5.6 18.2L10.4 21.8L11.2 14.2L8.8 11.4L11.6 2.2Z" fill="#38bdf8" />
          {/* Right Indigo-Violet Mirror Half (offset across rift) */}
          <path d="M14.2 2.4L11.4 11.2L13.8 14L13 21.8L18.6 18.2L19.8 8.2L14.2 2.4Z" fill="#8b5cf6" />
          {/* Detached Crystal Shards */}
          <path d="M3 5.2L5.2 3.2L4.8 6L3 5.2Z" fill="#7dd3fc" />
          <path d="M21 15.8L18.8 17.6L19.4 14.8L21 15.8Z" fill="#c4b5fd" />
        </svg>
      );

    // 博物学者 · 电脑收录满 50 种宝可梦 (Open Pokédex / Tome)
    case 'badge_dex':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          {/* Left Open Page */}
          <path d="M2.6 5.4C5.4 4.6 8.8 5 11.2 6.6V19.6C8.8 18.2 5.4 17.8 2.6 18.6V5.4Z" fill="#14b8a6" />
          {/* Right Open Page */}
          <path d="M21.4 5.4C18.6 4.6 15.2 5 12.8 6.6V19.6C15.2 18.2 18.6 17.8 21.4 18.6V5.4Z" fill="#0d9488" />
          {/* Crisp Page Lines */}
          <rect x="4.6" y="8.8" width="4.6" height="1.6" rx="0.8" fill="#ccfbf1" />
          <rect x="4.6" y="12.2" width="4.6" height="1.6" rx="0.8" fill="#ccfbf1" />
          <rect x="14.8" y="8.8" width="4.6" height="1.6" rx="0.8" fill="#99f6e4" />
          <rect x="14.8" y="12.2" width="4.6" height="1.6" rx="0.8" fill="#99f6e4" />
        </svg>
      );

    // 传说羁绊 · 捕获传说/幻之宝可梦 (Fierce Geometric Dragon Head Crest)
    case 'badge_legend':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          {/* Swept-back upper & lower dragon horns */}
          <path d="M12.2 6.8L4.2 3.2L8.4 9.2L12.2 6.8Z" fill="#a5b4fc" />
          <path d="M9.4 10.6L3 8.8L7.6 13.6L9.4 10.6Z" fill="#818cf8" />
          {/* Fierce forward dragon head, snout, open jaw & neck with sharp eye cutout */}
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M8 7.8L13.2 5.4L18.4 7.6L21.4 11L17.2 12.6L14.2 12L17.8 14.8L15.6 16.8L11.6 15.2L12.8 20.6H6.2L7.4 14.4L5.6 12.2L8 7.8ZM13.4 8.6L16.2 9.4L13.8 10.6L13.4 8.6Z"
            fill="#6366f1"
          />
        </svg>
      );

    // 闪光猎手 · 捕获过闪光宝可梦 (Flat Shiny Sparkle Cluster)
    case 'badge_shiny':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path d="M10.2 3.2L12.2 9.2L18.2 11.2L12.2 13.2L10.2 19.2L8.2 13.2L2.2 11.2L8.2 9.2L10.2 3.2Z" fill="#f59e0b" />
          <path d="M18.4 2.8L19.4 5.6L22.2 6.6L19.4 7.6L18.4 10.4L17.4 7.6L14.6 6.6L17.4 5.6L18.4 2.8Z" fill="#fbbf24" />
          <path d="M17.8 15.2L18.6 17.4L20.8 18.2L18.6 19L17.8 21.2L17 19L14.8 18.2L17 17.4L17.8 15.2Z" fill="#f59e0b" />
        </svg>
      );

    // 纯色大师 · 完成任意纯属性通关 (Bullseye Target & Dart)
    case 'badge_monotype':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M11 3.4C6.2 3.4 2.4 7.2 2.4 12C2.4 16.8 6.2 20.6 11 20.6C15.8 20.6 19.6 16.8 19.6 12C19.6 7.2 15.8 3.4 11 3.4ZM11 6.4C14.1 6.4 16.6 8.9 16.6 12C16.6 15.1 14.1 17.6 11 17.6C7.9 17.6 5.4 15.1 5.4 12C5.4 8.9 7.9 6.4 11 6.4Z"
            fill="#ef4444"
          />
          <circle cx="11" cy="12" r="3.1" fill="#ef4444" />
          {/* Precision Dart */}
          <path d="M18.4 3.2L19.2 5.4L21.4 6.2L18.2 9.4L16 8.6L15.2 6.4L18.4 3.2Z" fill="#0ea5e9" />
          <path d="M10.4 11.4L16.4 5.4L18.2 7.2L12.2 13.2L10.4 11.4Z" fill="#0284c7" />
        </svg>
      );

    // 繁荣镇长 · 建成城镇全部 8 个区域 (Prosperous Twin-Roof Town)
    case 'badge_town':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          {/* Back Hall Building */}
          <path d="M10.4 7.6L15.8 3.4L21.2 7.6H10.4Z" fill="#0284c7" />
          <rect x="11.8" y="8.4" width="8.2" height="12.2" rx="1" fill="#38bdf8" />
          {/* Front Cozy House */}
          <path d="M2.2 12.2L8.6 7.2L15 12.2H2.2Z" fill="#f97316" />
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M3.8 13H13.4V20.6H3.8V13ZM7.2 16H10V20.6H7.2V16Z"
            fill="#14b8a6"
          />
        </svg>
      );

    // 时空旅人 · 累计制霸任意 3 个不同正统世代 (Explorer Compass)
    case 'badge_gen_explorer':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2.4C6.7 2.4 2.4 6.7 2.4 12C2.4 17.3 6.7 21.6 12 21.6C17.3 21.6 21.6 17.3 21.6 12C21.6 6.7 17.3 2.4 12 2.4ZM12 5.4C15.6 5.4 18.6 8.4 18.6 12C18.6 15.6 15.6 18.6 12 18.6C8.4 18.6 5.4 15.6 5.4 12C5.4 8.4 8.4 5.4 12 5.4Z"
            fill="#0284c7"
          />
          {/* North-East Crimson Needle */}
          <path d="M16.6 7.4L13.4 13.4L10.6 10.6L16.6 7.4Z" fill="#ef4444" />
          {/* South-West Slate Needle */}
          <path d="M7.4 16.6L10.6 10.6L13.4 13.4L7.4 16.6Z" fill="#64748b" />
          <circle cx="12" cy="12" r="1.4" fill="#ffffff" />
        </svg>
      );

    // 九世霸主 · 制霸全部 9 个正统世代 (Flat 3-Band Prism Rainbow)
    case 'badge_gen_master':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path d="M2.6 17.8A9.4 9.4 0 0 1 21.4 17.8H18.4A6.4 6.4 0 0 0 5.6 17.8H2.6Z" fill="#ef4444" />
          <path d="M5.6 17.8A6.4 6.4 0 0 1 18.4 17.8H15.6A3.6 3.6 0 0 0 8.4 17.8H5.6Z" fill="#f59e0b" />
          <path d="M8.4 17.8A3.6 3.6 0 0 1 15.6 17.8H13A1 1 0 0 0 11 17.8H8.4Z" fill="#0ea5e9" />
          {/* Crisp Base Horizon Bar */}
          <rect x="2.6" y="18.6" width="18.8" height="2" rx="1" fill="#10b981" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
          <path
            d="M12 2.4L14.7 8.4L21.2 9.2L16.4 13.6L17.7 20L12 16.8L6.3 20L7.6 13.6L2.8 9.2L9.3 8.4L12 2.4Z"
            fill="#f59e0b"
          />
        </svg>
      );
  }
}
