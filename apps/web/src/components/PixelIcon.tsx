export type PixelIconName =
  | 'gem'
  | 'compass'
  | 'town'
  | 'swords'
  | 'pokedex'
  | 'pc'
  | 'trophy'
  | 'user'
  | 'backpack'
  | 'swap'
  | 'run'
  | 'heart'
  | 'reset'
  | 'sound-on'
  | 'sound-off'
  | 'chevron-down'
  | 'settings'
  | 'cat-physical'
  | 'cat-special'
  | 'cat-status';

interface PixelSpriteDef {
  palette: Record<string, string>;
  grid: string[]; // 16 rows x 16 cols
}

const K = '#0b0e17'; // Universal 16-bit dark pixel outline

const SPRITES: Record<PixelIconName, PixelSpriteDef> = {
  // 16-bit Pixel RPG Town / Village House (城镇)
  town: {
    palette: {
      K,
      R: '#ef4444', // roof red bright
      D: '#b91c1c', // roof red shadow
      W: '#f8fafc', // plaster wall bright
      S: '#cbd5e1', // wall shadow
      B: '#92400e', // timber door
      Y: '#fde047', // warm window glow
      G: '#22c55e', // lawn base
    },
    grid: [
      '.......KK.......',
      '......KRRK......',
      '.....KRRRRK.....',
      '....KRRRRDDK....',
      '...KRRRRRRDDK...',
      '..KRRRRRRRRDDK..',
      '.KRRRRRRRRRRDDK.',
      'KKKKKKKKKKKKKKKK',
      '.KWWWWWWWWWWSSK.',
      '.KWKKKWWWWKKKSK.',
      '.KWKYKWWWWKYKSK.',
      '.KWKKKWWWWKKKSK.',
      '.KWWWWKBBKWWSSK.',
      '.KWWWWKBBKWWSSK.',
      'KGGKKKKKKKKKKGGK',
      'KKKKKKKKKKKKKKKK',
    ],
  },

  // 16-bit Pokémon Storage PC Monitor (电脑)
  pc: {
    palette: {
      K,
      L: '#e2e8f0', // light casing
      M: '#94a3b8', // mid casing
      D: '#475569', // dark shadow
      C: '#38bdf8', // cyan screen bright
      B: '#0284c7', // blue screen mid
      G: '#34d399', // power LED
    },
    grid: [
      '..KKKKKKKKKKKK..',
      '.KLLLLLLLLLLLLK.',
      '.KLKKKKKKKKKKLK.',
      '.KLKCCCCCCCCKLK.',
      '.KLKCCBBBBCCKLK.',
      '.KLKCBBBBBBCKLK.',
      '.KLKCCBBBBCCKLK.',
      '.KLKKKKKKKKKKLK.',
      '.KMMMMMMMMGGMMK.',
      '..KKKKKKKKKKKK..',
      '.....KMMMMK.....',
      '....KDDDDDDK....',
      '..KKKKKKKKKKKK..',
      '.KLLLLLLLLLLLLK.',
      '..KKKKKKKKKKKK..',
      '................',
    ],
  },

  // 16-bit Steel & Gold RPG Sword (招式)
  swords: {
    palette: {
      K,
      W: '#f8fafc', // blade highlight
      S: '#cbd5e1', // blade mid
      D: '#64748b', // blade shadow
      G: '#facc15', // gold guard bright
      O: '#ca8a04', // gold guard shadow
      B: '#92400e', // leather hilt
      R: '#ef4444', // ruby pommel
    },
    grid: [
      '...........KKKK.',
      '..........KWWWK.',
      '.........KWWSSK.',
      '........KWWSSDK.',
      '.......KWWSSDK..',
      '......KWWSSDK...',
      '..KK.KWWSSDK....',
      '.KGGKWWSSDK.....',
      '..KGOGSSDK......',
      '...KOGGGK.......',
      '..KBBKOGK.......',
      '.KBBK..KK.......',
      'KRRK............',
      'KRRK............',
      '.KK.............',
      '................',
    ],
  },

  // 16-bit Adventurer Poké-Backpack (背包)
  backpack: {
    palette: {
      K,
      H: '#f59e0b', // light tan highlight
      M: '#d97706', // leather mid
      S: '#92400e', // leather shadow
      R: '#dc2626', // red flap accent
      G: '#fde047', // gold buckle
      W: '#fef9c3', // buckle glint
    },
    grid: [
      '.....KKKKKK.....',
      '....KMMMMMMK....',
      '...KMK....KMK...',
      '..KKKKKKKKKKKK..',
      '.KHHHHHHHHHHHHK.',
      '.KRRRRRRRRRRRRK.',
      '.KRMMMMMMMMMMRK.',
      '.KRMKKKKKKKKMRK.',
      '.KRMKHHHHHHKMRK.',
      '.KRMKHGGGGHKMRK.',
      '.KSMKHGWGGHKMSK.',
      '.KSMKHGGGGHKMSK.',
      '.KSSKKKKKKKKSSK.',
      '.KSSSSSSSSSSSSK.',
      '..KKKKKKKKKKKK..',
      '................',
    ],
  },

  // 16-bit Classic Pokéball (换人 / 队伍)
  swap: {
    palette: {
      K,
      R: '#ef4444', // red top
      D: '#b91c1c', // red shadow
      P: '#fca5a5', // red glint
      W: '#f8fafc', // white bottom
      G: '#cbd5e1', // white shadow
      C: '#e2e8f0', // center button
    },
    grid: [
      '.....KKKKKK.....',
      '...KKRRRRRRKK...',
      '..KRPPPRRRRRDK..',
      '.KRPPRRRRRRRDDK.',
      '.KRRRRRRRRRRDDK.',
      '.KRRRRKKKKRRDDK.',
      '.KKKKKKKKKKKKKK.',
      '.KKKKKWWWWKKKKK.',
      '.KWWWWKCCKWWGGK.',
      '.KWWWWKKKKWWGGK.',
      '.KWWWWWWWWWWGGK.',
      '.KWWWWWWWWGGGGK.',
      '..KWWWWWWGGGGK..',
      '...KKGGGGGGKK...',
      '.....KKKKKK.....',
      '................',
    ],
  },

  // 16-bit Winged Running Boot (逃跑)
  run: {
    palette: {
      K,
      W: '#f8fafc', // wing / sole highlight
      C: '#bae6fd', // wing shadow
      R: '#ef4444', // boot red
      D: '#991b1b', // boot shadow
      Y: '#facc15', // lace / trim
      G: '#cbd5e1', // sole
    },
    grid: [
      '................',
      '..KKKK...KKKK...',
      '.KWWWWK.KRRRRK..',
      '.KWWCCKKKRRDDK..',
      '..KWWCCKRRRDDK..',
      '...KKKKRRYRDDK..',
      '......KRRYRDDK..',
      '.....KRRRRRRDK..',
      '....KRRRRRRRRKK.',
      '...KRRRRRRRRRRRK',
      '...KRRRRRRRRDDDK',
      '...KWWWWWWWWGGGK',
      '...KKKKKKKKKKKKK',
      '................',
      '.KKK..KK........',
      '................',
    ],
  },

  // 16-bit Multi-Facet Emerald Gem (顶栏绿宝石)
  gem: {
    palette: {
      K,
      W: '#ecfdf5', // white glint
      L: '#6ee7b7', // bright mint
      M: '#10b981', // emerald mid
      D: '#047857', // emerald shadow
    },
    grid: [
      '....KKKKKKKK....',
      '...KLLMMMMDDK...',
      '..KLWWLLMMMDDK..',
      '.KLWWLLLMMMMDDK.',
      '.KLLLLLMMMMMDDK.',
      '.KLLLMMMMMMMDDK.',
      '.KLLMMMMMMMMDDK.',
      '..KLMMMMMMMDDK..',
      '...KLMMMMMDDK...',
      '....KLMMMDDK....',
      '.....KLMDK......',
      '......KDK.......',
      '.......K........',
      '................',
      '................',
      '................',
    ],
  },

  // 16-bit Gold Compass (冒险)
  compass: {
    palette: {
      K,
      G: '#facc15', // gold rim
      O: '#b45309', // gold shadow
      C: '#1e293b', // dark dial
      R: '#ef4444', // north needle
      W: '#f8fafc', // south needle
    },
    grid: [
      '.....KKKKKK.....',
      '...KKGGGGGGKK...',
      '..KGGKKKKKKGGK..',
      '.KGGKCCCCCCKOGK.',
      '.KGKCCCCCRRCKOK.',
      '.KGKCCCCRRCCKOK.',
      '.KGKCCCRRCCCKOK.',
      '.KGKCCCRWCCCKOK.',
      '.KGKCCCWWCCCKOK.',
      '.KGKCCWWCCCCKOK.',
      '.KGKCCWCCCCCKOK.',
      '.KOGKCCCCCCKOOK.',
      '..KOOKKKKKKOOK..',
      '...KKOOOOOOKK...',
      '.....KKKKKK.....',
      '................',
    ],
  },

  // 16-bit Classic Handheld Pokédex (图鉴)
  pokedex: {
    palette: {
      K,
      R: '#ef4444', // red casing
      D: '#991b1b', // red shadow
      C: '#38bdf8', // cyan lens
      W: '#f0f9ff', // lens glint
      Y: '#facc15', // yellow LED
      G: '#4ade80', // green LED
      S: '#1e293b', // screen
      T: '#94a3b8', // screen text
    },
    grid: [
      '..KKKKKKKKKKKK..',
      '.KRRRRRRRRRRRRK.',
      '.KRKKKRKGYKRRDK.',
      '.KRKWCKKKKKRRDK.',
      '.KRKCCKRRRRRRDK.',
      '.KRKKKRRRRRRRDK.',
      '.KRKKKKKKKKKRDK.',
      '.KRKSSSSSSSKRDK.',
      '.KRKSTTTSSSKRDK.',
      '.KRKSTSSSSSKRDK.',
      '.KRKSSSSSSSKRDK.',
      '.KRKKKKKKKKKRDK.',
      '.KRRRRRRRRRRRDK.',
      '.KDDDDDDDDDDDDK.',
      '..KKKKKKKKKKKK..',
      '................',
    ],
  },

  // 16-bit Golden Trophy (成就)
  trophy: {
    palette: {
      K,
      W: '#fef9c3', // bright glint
      Y: '#facc15', // gold mid
      O: '#ca8a04', // gold shadow
      B: '#78350f', // pedestal
    },
    grid: [
      '...KKKKKKKKKK...',
      '..KWWYYYYYYOOK..',
      'KKKWYYYYYYYYOKKK',
      'KYKWYYYYYYYYOKOK',
      'KYKWYYYYYYYYOKOK',
      'KKKYYYYYYYYOOKKK',
      '..KKYYYYYYOOKK..',
      '....KKYYOOKK....',
      '.....KYYOK......',
      '.....KYYOK......',
      '....KYYYYOK.....',
      '...KKKKKKKKK....',
      '..KBBBBBBBBBK...',
      '..KBBBBBBBBBK...',
      '..KKKKKKKKKKK...',
      '................',
    ],
  },

  // 16-bit Trainer Red Cap (我的)
  user: {
    palette: {
      K,
      R: '#ef4444', // cap red
      D: '#b91c1c', // cap shadow
      W: '#f8fafc', // white front panel
      G: '#cbd5e1', // white shadow
      V: '#334155', // visor
    },
    grid: [
      '................',
      '....KKKKKKKK....',
      '...KRRRRRRRRK...',
      '..KRRWWWWWRRDK..',
      '.KRRWWWRWWWRDDK.',
      '.KRRWWRRRWWRDDK.',
      '.KRRWWGGGWWDDDK.',
      '.KRRRRRRRRDDDDK.',
      '.KKKKKKKKKKKKKK.',
      'KVVVVVVVVVVVVKK.',
      'KVVVVVVVVVVKK...',
      '.KKKKKKKKKK.....',
      '................',
      '................',
      '................',
      '................',
    ],
  },

  // 16-bit Glossy Pixel Heart (治疗)
  heart: {
    palette: {
      K,
      W: '#ffe4e6', // specular
      L: '#fb7185', // light pink-red
      R: '#ef4444', // ruby mid
      D: '#be123c', // deep shadow
    },
    grid: [
      '................',
      '..KKKK....KKKK..',
      '.KLLLLK..KRRRRK.',
      'KLWWLLRKRRRRRRDK',
      'KLWLLRRRRRRRRRDK',
      'KLLRRRRRRRRRRDDK',
      'KLRRRRRRRRRRRDDK',
      '.KRRRRRRRRRRDDK.',
      '..KRRRRRRRRDDK..',
      '...KRRRRRRDDK...',
      '....KRRRRDDK....',
      '.....KRRDDK.....',
      '......KDDK......',
      '.......KK.......',
      '................',
      '................',
    ],
  },

  // 16-bit Cyan Reset Arrow (重置)
  reset: {
    palette: {
      K,
      L: '#7dd3fc',
      C: '#38bdf8',
      D: '#0284c7',
    },
    grid: [
      '................',
      '.....KKKKKK.....',
      '...KKLLLLLLKK...',
      '..KLLCCCCCCDDK..',
      '.KLLK......KDDK.',
      'KKLLKK......KDK.',
      'KLLLLK......KDK.',
      '.KLLK.......KDK.',
      '..KK........KDK.',
      '...........KDDK.',
      '..KK......KDDK..',
      '..KCK....KDDK...',
      '...KKCCDDDDK....',
      '.....KKKKKK.....',
      '................',
      '................',
    ],
  },

  // 16-bit Pixel Speaker ON (音效开)
  'sound-on': {
    palette: {
      K,
      W: '#f8fafc',
      S: '#94a3b8',
      C: '#38bdf8',
    },
    grid: [
      '................',
      '......KK........',
      '.....KWWK...KK..',
      '....KWWWK..KCK..',
      '..KKWWWWK...KCK.',
      '.KSSWWWWK.KK.KCK',
      '.KSSWWWWK.KCKKCK',
      '.KSSWWWWK..KCKCK',
      '.KSSWWWWK.KCKKCK',
      '.KSSWWWWK.KK.KCK',
      '..KKSSSSK...KCK.',
      '....KSSSK..KCK..',
      '.....KSSK...KK..',
      '......KK........',
      '................',
      '................',
    ],
  },

  // 16-bit Pixel Speaker OFF (静音)
  'sound-off': {
    palette: {
      K,
      W: '#e2e8f0',
      S: '#64748b',
      R: '#ef4444',
    },
    grid: [
      '................',
      '......KK........',
      '.....KWWK.......',
      '....KWWWK.......',
      '..KKWWWWK.KK..KK',
      '.KSSWWWWK.KRKKRK',
      '.KSSWWWWK..KRRK.',
      '.KSSWWWWK..KRRK.',
      '.KSSWWWWK.KRKKRK',
      '.KSSWWWWK.KK..KK',
      '..KKSSSSK.......',
      '....KSSSK.......',
      '.....KSSK.......',
      '......KK........',
      '................',
      '................',
    ],
  },

  // 16-bit Gold Chevron Down (收起战报)
  'chevron-down': {
    palette: {
      K,
      Y: '#facc15',
      O: '#ca8a04',
    },
    grid: [
      '................',
      '................',
      '................',
      '..KKK......KKK..',
      '.KYYYK....KYYYK.',
      '..KYYYK..KYYOK..',
      '...KYYYK.KYOK...',
      '....KYYYYYOK....',
      '.....KYYYOK.....',
      '......KYOK......',
      '.......KK.......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },

  // 16-bit Pixel Gear (设置)
  settings: {
    palette: {
      K,
      W: '#f1f5f9',
      S: '#94a3b8',
      D: '#475569',
    },
    grid: [
      '......KKKK......',
      '.....KWWWWK.....',
      '..KK.KWWSSK.KK..',
      '.KWWKKWWSSKKWWK.',
      '.KWWSWWWWWWSSWK.',
      '..KWWWWKKWWWWK..',
      'KKWWWKDDDDKWWKK.',
      'KWWWWKDDDDKSSSK.',
      'KWWSSKDDDDKSSSK.',
      'KKSSSKDDDDKSSKK.',
      '..KSSSSKKSSSSK..',
      '.KSSSDDDDDDSSSK.',
      '.KDDKKSDDDKKDDK.',
      '..KK.KDDDDK.KK..',
      '.....KDDDDK.....',
      '......KKKK......',
    ],
  },

  // Iconic Pokémon Physical Move Category Burst (物理)
  'cat-physical': {
    palette: {
      K,
      R: '#ef4444',
      O: '#f97316',
      Y: '#fde047',
      W: '#fef9c3',
    },
    grid: [
      '.......KK.......',
      '..KK..KRRK..KK..',
      '.KRRK.KORK.KRRK.',
      '..KORKKORKKORK..',
      '...KORRYYRROK...',
      '.KKKORYWWYROKKK.',
      'KRRROYYWWYYORRRK',
      '.KKKORYWWYROKKK.',
      '...KORRYYRROK...',
      '..KORKKORKKORK..',
      '.KRRK.KORK.KRRK.',
      '..KK..KRRK..KK..',
      '.......KK.......',
      '................',
      '................',
      '................',
    ],
  },

  // Iconic Pokémon Special Move Category Rings (特殊)
  'cat-special': {
    palette: {
      K,
      D: '#3730a3',
      B: '#6366f1',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
    grid: [
      '................',
      '....KKKKKKKK....',
      '..KKBBBBBBBBKK..',
      '.KBBKKKKKKKKBBK.',
      '.KBKCCCCCCCCKBK.',
      'KBDKCWWWWWWCKDBK',
      'KBDKCWKKKKWCKDBK',
      'KBDKCWKKKKWCKDBK',
      'KBDKCWWWWWWCKDBK',
      '.KBKCCCCCCCCKBK.',
      '.KDDKKKKKKKKDDK.',
      '..KKDDDDDDDDKK..',
      '....KKKKKKKK....',
      '................',
      '................',
      '................',
    ],
  },

  // Iconic Pokémon Status Move Category Orb (变化)
  'cat-status': {
    palette: {
      K,
      W: '#f8fafc',
      L: '#cbd5e1',
      G: '#64748b',
      D: '#334155',
    },
    grid: [
      '................',
      '....KKKKKKKK....',
      '..KKWWWWWWWWKK..',
      '.KWWWWWWLLLLLLK.',
      '.KWWWWWLLLLGGGK.',
      'KWWWWWLLLLGGGGDK',
      'KWWWWLLLLGGGGDDK',
      'KWWWLLLLGGGGDDDK',
      'KWWLLLLGGGGDDDDK',
      '.KLLLLGGGGDDDDK.',
      '.KLLLGGGGDDDDDK.',
      '..KKDDDDDDDDKK..',
      '....KKKKKKKK....',
      '................',
      '................',
      '................',
    ],
  },
};

interface PixelIconProps {
  name: PixelIconName;
  className?: string;
}

export function PixelIcon({ name, className = 'h-4 w-4' }: PixelIconProps) {
  const sprite = SPRITES[name];
  const rects: Array<{ x: number; y: number; fill: string }> = [];

  for (let y = 0; y < sprite.grid.length; y++) {
    const row = sprite.grid[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      const fill = sprite.palette[ch];
      if (fill) {
        rects.push({ x, y, fill });
      }
    }
  }

  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`pixelated shrink-0 ${className}`}
      aria-hidden="true"
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width="1" height="1" fill={r.fill} />
      ))}
    </svg>
  );
}
