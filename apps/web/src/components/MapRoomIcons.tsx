import { getTypeZh } from '@rogue/assets/client';
import type { AdventureNode } from '@rogue/shared';
import { withBase } from '../utils/basePath';

interface MapRoomIconProps {
  node: Pick<AdventureNode, 'roomType' | 'routeTypeHint' | 'subType'>;
  evilTeamId?: string;
  className?: string;
}

/**
 * Unified Pokémon HOME / GO flat-vector disc icon set (solid vibrant circle + crisp white Pokémon motif).
 * Matches the exact visual grammar of `/type-icons/*.svg` so routes and special rooms look 100% cohesive.
 */
export function MapRoomIcon({ node, evilTeamId, className = 'h-8 w-8' }: MapRoomIconProps) {
  if (node.roomType === 'ROUTE' && node.routeTypeHint) {
    const slug = node.routeTypeHint.toLowerCase();
    return (
      <img
        src={withBase(`/type-icons/${slug}.svg`)}
        alt={getTypeZh(node.routeTypeHint)}
        draggable={false}
        className={`${className} pointer-events-none select-none object-contain drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.18)]`}
        loading="lazy"
      />
    );
  }

  const svgCls = `${className} pointer-events-none select-none drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.18)]`;

  switch (node.roomType) {
    case 'BOSS':
      // Iconic Pokémon Gym Building: pitched gable roof with Pokéball crest + pillared arena façade + arched doorway + stepped podium
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#d97706" />
          {/* Grand pitched Gym roof */}
          <path d="M10 29L32 13L54 29H10Z" fill="#ffffff" />
          {/* Pokéball crest embedded in roof pediment */}
          <circle cx="32" cy="23.2" r="4.2" fill="#d97706" />
          <rect x="27.4" y="22.4" width="9.2" height="1.6" fill="#ffffff" />
          <circle cx="32" cy="23.2" r="1.5" fill="#ffffff" />
          {/* Symmetrical Gym façade walls & pillars */}
          <rect x="15" y="31" width="34" height="15.5" rx="1" fill="#ffffff" />
          {/* Central arched arena entrance */}
          <path d="M27.5 46.5V38.5A4.5 4.5 0 0 1 36.5 38.5V46.5Z" fill="#d97706" />
          {/* Left & right tall colonnade cutouts */}
          <rect x="19" y="34" width="4.5" height="9.5" rx="1.2" fill="#d97706" />
          <rect x="40.5" y="34" width="4.5" height="9.5" rx="1.2" fill="#d97706" />
          {/* Stepped entrance podium */}
          <rect x="11.5" y="48" width="41" height="4.2" rx="2" fill="#ffffff" />
        </svg>
      );

    case 'PASS':
      // Warm stone disc + dual stepping footprints
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#78716c" />
          <ellipse cx="23.5" cy="23.5" rx="6.2" ry="9.5" transform="rotate(-14 23.5 23.5)" fill="#ffffff" />
          <circle cx="25.5" cy="36.5" r="4" fill="#ffffff" />
          <ellipse cx="40.5" cy="34.5" rx="6.2" ry="9.5" transform="rotate(14 40.5 34.5)" fill="#ffffff" />
          <circle cx="38.5" cy="47.5" r="4" fill="#ffffff" />
        </svg>
      );

    case 'RESTSTOP': {
      if (node.subType === 'FULL') {
        // Deluxe PokéCenter: vibrant red disc + Pokéball ring with medical cross & star
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#ef4444" />
            <circle cx="32" cy="34" r="17" fill="none" stroke="#ffffff" strokeWidth="4.2" />
            <path d="M29 24.5H35V31H41.5V37H35V43.5H29V37H22.5V31H29Z" fill="#ffffff" />
            <path d="M48 11L49.8 15.2L54.2 15.6L50.8 18.5L51.9 22.8L48 20.4L44.1 22.8L45.2 18.5L41.8 15.6L46.2 15.2Z" fill="#fde047" />
          </svg>
        );
      }
      if (node.subType === 'DAYCARE') {
        // Daycare + Nurse: rose disc + Pokémon Egg with medical cross cutout
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#f43f5e" />
            <path
              d="M32 13C22.5 13 16.5 25.5 16.5 36.5C16.5 45.8 23.3 51.5 32 51.5C40.7 51.5 47.5 45.8 47.5 36.5C47.5 25.5 41.5 13 32 13Z"
              fill="#ffffff"
            />
            <path d="M29.2 27H34.8V32.2H40V37.8H34.8V43H29.2V37.8H24V32.2H29.2Z" fill="#f43f5e" />
          </svg>
        );
      }
      if (node.subType === 'BATTLE') {
        // Training House (训练屋): indigo disc + crossed training swords (distinct from amber MINIBOSS blades)
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#6366f1" />
            <path d="M17 17L25.5 19L45 38.5L39.8 43.7L20.3 24.2Z" fill="#ffffff" />
            <path d="M47 17L38.5 19L19 38.5L24.2 43.7L43.7 24.2Z" fill="#e0e7ff" />
            <path d="M17 47L23.5 40.5M47 47L40.5 40.5" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M18 36L26 44M46 36L38 44" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" />
          </svg>
        );
      }
      // SHOP (PokéMart): sky blue disc + shopping bag with Pokéball mark
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#0284c7" />
          <path
            d="M23.5 24V20C23.5 15.4 27.3 12 32 12C36.7 12 40.5 15.4 40.5 20V24"
            fill="none"
            stroke="#ffffff"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path d="M16 24H48L45.8 48.2C45.6 50.1 44 51.5 42.1 51.5H21.9C20 51.5 18.4 50.1 18.2 48.2Z" fill="#ffffff" />
          <circle cx="32" cy="37.5" r="7.2" fill="#0284c7" />
          <rect x="24" y="36.2" width="16" height="2.6" fill="#ffffff" />
          <circle cx="32" cy="37.5" r="2.6" fill="#ffffff" />
        </svg>
      );
    }

    case 'LEGENDARY':
      // Royal purple disc + iconic Master Ball silhouette (side bumps + 'M' + belt + center button)
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#7c3aed" />
          {/* Top dome with classic Master Ball twin side pads */}
          <path d="M13 30A19 19 0 0 1 51 30H39.5A7.5 7.5 0 0 0 24.5 30Z" fill="#ffffff" />
          {/* Bottom dome */}
          <path d="M51 34A19 19 0 0 1 13 34H24.5A7.5 7.5 0 0 0 39.5 34Z" fill="#ffffff" />
          {/* Center button */}
          <circle cx="32" cy="32" r="4.8" fill="#ffffff" />
          {/* Master Ball 'M' cutout & twin pink pads */}
          <ellipse cx="20.5" cy="21" rx="4.2" ry="2.8" transform="rotate(-32 20.5 21)" fill="#f472b6" />
          <ellipse cx="43.5" cy="21" rx="4.2" ry="2.8" transform="rotate(32 43.5 21)" fill="#f472b6" />
          <path
            d="M27.2 24.5V17.5L32 22.2L36.8 17.5V24.5"
            fill="none"
            stroke="#7c3aed"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'WILD_DEN':
      // Teal disc + bold flat-white Wild Beast Paw Print (instant clarity at small sizes)
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#0d9488" />
          {/* 4 toes */}
          <ellipse cx="18.5" cy="27.5" rx="4.4" ry="6.2" transform="rotate(-22 18.5 27.5)" fill="#ffffff" />
          <ellipse cx="27.2" cy="20.2" rx="4.6" ry="6.6" transform="rotate(-8 27.2 20.2)" fill="#ffffff" />
          <ellipse cx="36.8" cy="20.2" rx="4.6" ry="6.6" transform="rotate(8 36.8 20.2)" fill="#ffffff" />
          <ellipse cx="45.5" cy="27.5" rx="4.4" ry="6.2" transform="rotate(22 45.5 27.5)" fill="#ffffff" />
          {/* Main paw pad */}
          <path
            d="M32 30.5C25.2 30.5 19.8 36.8 19.8 42.6C19.8 47.4 23.8 49.8 28 48.8C30.4 48.2 33.6 48.2 36 48.8C40.2 49.8 44.2 47.4 44.2 42.6C44.2 36.8 38.8 30.5 32 30.5Z"
            fill="#ffffff"
          />
        </svg>
      );

    case 'HONEY_TREE':
      // Golden amber disc + Pokémon Honey Tree (hex honeycomb + dripping honey drop)
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#d97706" />
          {/* Three-cell honeycomb crown */}
          <polygon points="32,12 39,16 39,24 32,28 25,24 25,16" fill="#ffffff" />
          <polygon points="21,21 28,25 28,33 21,37 14,33 14,25" fill="#ffffff" opacity="0.92" />
          <polygon points="43,21 50,25 50,33 43,37 36,33 36,25" fill="#ffffff" opacity="0.92" />
          {/* Rich honey droplet */}
          <path
            d="M32 33C32 33 40.5 42.2 40.5 47C40.5 51.7 36.7 55 32 55C27.3 55 23.5 51.7 23.5 47C23.5 42.2 32 33 32 33Z"
            fill="#fef08a"
          />
        </svg>
      );

    case 'GAMESHOW':
      // Magenta-violet disc + iconic Pokémon Unown '?' flat white silhouette!
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#c026d3" />
          {/* Unown '?' hook stem */}
          <path
            d="M23.5 22.5C23.5 16.5 27.6 13 33 13C38.6 13 42.5 16.6 42.5 21.8C42.5 26 40 28.4 35.8 30.2C33.1 31.4 32 32.8 32 36"
            fill="none"
            stroke="#ffffff"
            strokeWidth="5.4"
            strokeLinecap="round"
          />
          {/* Unown eye body */}
          <circle cx="32" cy="43.5" r="8.8" fill="#ffffff" />
          <circle cx="32" cy="43.5" r="4.6" fill="#c026d3" />
          <circle cx="32" cy="43.5" r="2.1" fill="#ffffff" />
        </svg>
      );

    case 'DARK_DEAL':
      // Deep violet disc + Ghost/Dark Demon Mask (Gengar-style horned mischief eyes & grin)
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#6d28d9" />
          {/* Horned shadowy head */}
          <path
            d="M15 15L25.5 22.5C29.6 21 34.4 21 38.5 22.5L49 15L47 30.5C49 34 49 39 46.5 43C43 48.2 37.8 50.5 32 50.5C26.2 50.5 21 48.2 17.5 43C15 39 15 34 17 30.5Z"
            fill="#ffffff"
          />
          {/* Menacing slanted eyes */}
          <path d="M20.5 30.5L29.5 34.5L22.5 37Z" fill="#6d28d9" />
          <path d="M43.5 30.5L34.5 34.5L41.5 37Z" fill="#6d28d9" />
          {/* Mischievous curved grin */}
          <path d="M22.5 41.5Q32 46.8 41.5 41.5Q32 43.2 22.5 41.5Z" fill="#6d28d9" />
        </svg>
      );

    case 'SHRINE':
      // Cyan disc + Ancient Shrine Torii Gate & Sacred Flame
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#0891b2" />
          <path d="M11 19.5C20 22.5 44 22.5 53 19.5L51 14C42 16.5 22 16.5 13 14Z" fill="#ffffff" />
          <rect x="14" y="25.5" width="36" height="4.2" rx="2" fill="#ffffff" />
          <rect x="18" y="21" width="5.2" height="29" rx="2" fill="#ffffff" />
          <rect x="40.8" y="21" width="5.2" height="29" rx="2" fill="#ffffff" />
          <path d="M32 32.5C32 32.5 38.5 38.8 38.5 43.8C38.5 47.4 35.6 50.2 32 50.2C28.4 50.2 25.5 47.4 25.5 43.8C25.5 38.8 32 32.5 32 32.5Z" fill="#fde047" />
        </svg>
      );

    case 'TEAM_HIDEOUT': {
      // Official Pokémon villain team emblems rendered in our unified flat-vector disc language
      const key = (evilTeamId ?? '').toLowerCase();
      if (key.includes('rocket')) {
        // Team Rocket: Iconic bold crimson R
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#dc2626" />
            <path
              d="M19 50V14H36C43.2 14 47.6 18.2 47.6 24.8C47.6 29.8 44.7 33.4 39.8 34.8L48.6 50H39L31.4 36H27.8V50ZM27.8 29.2H34.8C38.1 29.2 39.9 27.5 39.9 24.8C39.9 22.1 38.1 20.6 34.8 20.6H27.8Z"
              fill="#ffffff"
            />
          </svg>
        );
      }
      if (key.includes('magma')) {
        // Team Magma (ORAS): Iconic 3-peak volcanic M crown with bottom circular crater arch cutout
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#b91c1c" />
            <path
              d="M10.5 48.5L22.5 14L29 27L32 20.5L35 27L41.5 14L53.5 48.5H39.8A11.2 11.2 0 1 0 24.2 48.5Z"
              fill="#ffffff"
            />
            {/* Inner volcanic fissure accents */}
            <path
              d="M21 34L27.5 36.5M43 34L36.5 36.5"
              stroke="#b91c1c"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        );
      }
      if (key.includes('aqua')) {
        // Team Aqua (ORAS): Iconic pirate crossbone-footed A with top fin & oval center hole
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#0284c7" />
            <path
              d="M32 10.5C34.2 10.5 36.4 16.5 37.8 20.4C45.4 22 49.8 27.6 48.6 34.4C47.8 38.6 45.2 41 43 42.3L45.4 44.5C47.4 44.1 49.8 45.2 50.4 47.5C51 49.8 49.4 52.1 46.8 52.2C45.3 52.3 44.1 51.7 43.2 51C42.6 52.8 40.7 54 38.4 53.6C35.9 53.2 34.5 50.7 35.3 48.3L36.8 44.5C35.3 44.9 33.7 45.1 32 45.1C30.3 45.1 28.7 44.9 27.2 44.5L28.7 48.3C29.5 50.7 28.1 53.2 25.6 53.6C23.3 54 21.4 52.8 20.8 51C19.9 51.7 18.7 52.3 17.2 52.2C14.6 52.1 13 49.8 13.6 47.5C14.2 45.2 16.6 44.1 18.6 44.5L21 42.3C18.8 41 16.2 38.6 15.4 34.4C14.2 27.6 18.6 22 26.2 20.4C27.6 16.5 29.8 10.5 32 10.5Z"
              fill="#ffffff"
            />
            <ellipse cx="32" cy="31.5" rx="7.2" ry="4.8" fill="#0284c7" />
          </svg>
        );
      }
      if (key.includes('galactic')) {
        // Team Galactic: Iconic slanted geometric lightning-notched G
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#334155" />
            <path
              d="M20 12.5H37.5C45.5 12.5 49.5 18.5 48 28.8L47.5 31.5H34.5L36.5 22.8C36.8 21.3 35.9 20.5 34.5 20.5C32.7 20.5 31.2 22.8 29.8 27.5L28.2 32.8H46.8L44.2 40.5C42.6 45.2 40 48.2 37 50L42 54.5H31.5L28.5 51.8C20.5 51.8 15.5 46.8 16.5 37.8C17.4 30 21.4 22.5 25.5 18.5L18.5 13.5Z"
              fill="#fde047"
            />
            <path
              d="M27.2 33.8L31.4 40.2L27.8 46.5C25.4 45.5 24.4 42.6 25.2 38.2Z"
              fill="#334155"
            />
          </svg>
        );
      }
      if (key.includes('neoplasma')) {
        // Team Neo Plasma: Dark heraldic shield with electric cyan P × Z crest
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#1e293b" />
            <path
              d="M17 15H47V32C47 42.5 39.8 49 32 52.5C24.2 49 17 42.5 17 32Z"
              fill="#0f172a"
              stroke="#ffffff"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path
              d="M21.5 25H42.5L24 41.5H42.5"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M29.5 47.5V19H35.5C40 19 42.8 21.8 42.8 25.8C42.8 29.8 40 32.5 35.5 32.5H29.5"
              fill="none"
              stroke="#ffffff"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      }
      if (key.includes('plasma')) {
        // Team Plasma: Half-white / half-dark knight shield with iconic blue-white P × Z emblem
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#1e3a8a" />
            <path d="M17 15H32V52.5C24.2 49 17 42.5 17 32Z" fill="#ffffff" />
            <path d="M32 15H47V32C47 42.5 39.8 49 32 52.5Z" fill="#334155" />
            <path
              d="M21 25.5H43L23.5 41.5H42.5"
              fill="none"
              stroke="#0ea5e9"
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M29.5 48V18.5H35.5C40.2 18.5 43 21.4 43 25.5C43 29.6 40.2 32.5 35.5 32.5H29.5"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      }
      if (key.includes('flare')) {
        // Team Flare: Unmistakable bold flaming letter F (sweeping flame top bar + sharp middle tongue + pointed tail)
        return (
          <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#ea580c" />
            <path
              d="M27.5 53.5L21.5 37.5C18.2 29 19.6 18.8 26.8 14.2C32.4 10.6 40.2 12.4 45.2 15.8C48.2 17.8 50.6 16.4 52.8 13C52.6 21.8 47.4 26.8 39.2 26.2L30.8 25.6L32.4 31.8L44.2 31.2C42.2 37.4 37.8 39.8 32.8 39.8L30.6 39.8L31.4 45.5Z"
              fill="#ffffff"
            />
          </svg>
        );
      }
      // Default Evil Team Skull crest
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#e11d48" />
          <path
            d="M16 30C16 20.5 23 13.5 32 13.5C41 13.5 48 20.5 48 30C48 35.8 45.2 40 41.5 42.3V49H22.5V42.3C18.8 40 16 35.8 16 30Z"
            fill="#ffffff"
          />
          <circle cx="25.5" cy="30" r="4.6" fill="#e11d48" />
          <circle cx="38.5" cy="30" r="4.6" fill="#e11d48" />
          <path d="M27.5 49V43.5M32 49V43.5M36.5 49V43.5" stroke="#e11d48" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    }

    case 'LAB':
      // Indigo disc + pure 2-tone flat-white Lab Flask with clean cutout bubbles (strictly matching type SVG grammar)
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#4f46e5" />
          <path
            d="M23.5 13.5H40.5C41.8 13.5 42.8 14.5 42.8 15.8C42.8 17.1 41.8 18 40.5 18H37.8V26.2L48.4 43.8C50.2 46.8 48 50.8 44.4 50.8H19.6C16 50.8 13.8 46.8 15.6 43.8L26.2 26.2V18H23.5C22.2 18 21.2 17.1 21.2 15.8C21.2 14.5 22.2 13.5 23.5 13.5Z"
            fill="#ffffff"
          />
          {/* Clean indigo cutouts: upper empty neck + twin bubbles */}
          <path d="M29.4 19.5H34.6V27.2L39.6 35.5H24.4L29.4 27.2Z" fill="#4f46e5" />
          <circle cx="28" cy="43.2" r="2.7" fill="#4f46e5" />
          <circle cx="36.8" cy="41.4" r="2.1" fill="#4f46e5" />
        </svg>
      );

    case 'CATCHING_CONTEST':
      // Meadow lime disc + bold chunky Championship Trophy with clean star cutout (zero spindly clutter)
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#65a30d" />
          <path
            d="M17.5 15.5H46.5V27.5C46.5 35.8 40.4 41.5 32 41.5C23.6 41.5 17.5 35.8 17.5 27.5Z"
            fill="#ffffff"
          />
          <path d="M17.5 19.5H12.5C12.5 27.2 15.2 31.8 20.5 32.5" fill="none" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M46.5 19.5H51.5C51.5 27.2 48.8 31.8 43.5 32.5" fill="none" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" />
          <rect x="28.8" y="40" width="6.4" height="7.5" fill="#ffffff" />
          <rect x="21" y="46.5" width="22" height="5" rx="2.5" fill="#ffffff" />
          <path
            d="M32 20.5L34.3 25.2L39.5 25.9L35.7 29.5L36.6 34.6L32 32.1L27.4 34.6L28.3 29.5L24.5 25.9L29.7 25.2Z"
            fill="#65a30d"
          />
        </svg>
      );

    case 'SIGN':
      // Slate disc + Classic Pokémon Dual-Arrow Trail Signpost
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#475569" />
          <rect x="29.2" y="12" width="5.6" height="40" rx="2.4" fill="#ffffff" />
          <path d="M16 17H44L50 22.5L44 28H16Z" fill="#ffffff" />
          <path d="M48 32H20L14 37.5L20 43H48Z" fill="#e2e8f0" />
        </svg>
      );

    case 'BATTLE_SIM':
      // Orange disc + crisp bold Pokémon arena 'VS' emblem
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#ea580c" />
          {/* Bold italic 'V' */}
          <path d="M11.5 21H18.2L22.4 36.2L27.4 21H33.8L25.4 44H18.4Z" fill="#ffffff" />
          {/* Bold italic 'S' */}
          <path
            d="M49.5 26.8C48.8 24.4 46.8 23.6 44.3 23.6C42 23.6 40.5 24.5 40.5 25.9C40.5 27.4 42.1 28 45.2 28.8C50.4 30.1 53.5 32.1 53.5 36.8C53.5 41.8 49.4 44.6 43.3 44.6C37.5 44.6 33.7 42.2 32.8 37.6L38.8 36.5C39.5 38.8 41.2 39.8 43.7 39.8C46.2 39.8 47.6 38.9 47.6 37.3C47.6 35.7 46.2 35 42.7 34.1C37.6 32.8 34.7 30.8 34.7 26.4C34.7 21.8 38.7 19 44.5 19C49.6 19 53.2 21.2 54.4 25.5Z"
            fill="#ffffff"
          />
        </svg>
      );

    case 'MINIBOSS':
      // Deep amber disc + Blazing Crossed Rival Blades
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#b45309" />
          <path d="M16 16L25 18L46 39L40.5 44.5L19.5 23.5Z" fill="#ffffff" />
          <path d="M48 16L39 18L18 39L23.5 44.5L44.5 23.5Z" fill="#fde68a" />
          <path d="M16 48L23 41M48 48L41 41" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M17.5 36.5L26 45M46.5 36.5L38 45" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 64 64" className={svgCls} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#10b981" />
          <circle cx="32" cy="27" r="12" fill="#ffffff" />
          <rect x="28.5" y="38" width="7" height="12" rx="2" fill="#ffffff" />
        </svg>
      );
  }
}
