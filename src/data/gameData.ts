export type TowerType = 'hamster' | 'penguin' | 'redpanda' | 'rabbit';
export type EnemyType = 'basic' | 'fast' | 'heavy' | 'tall' | 'boss';

export interface Vec2 {
  x: number; // Normalized 0..1 relative to 1280x720 map canvas
  y: number;
}

export interface TowerLevelStats {
  level: 1 | 2 | 3;
  stageLabel: string;
  cost: number; // Build cost for Lv1, upgrade cost for Lv2/Lv3
  damage: number;
  range: number; // In 1280x720 logical px
  fireRate: number; // Shots per second
  splashRadius: number;
  slowPercent: number; // 0..0.6
  slowDuration: number; // Seconds
  armorBonus: number; // Extra dmg multiplier vs heavy/boss (e.g. 0.2 = +20%)
  critChance: number;
  chargeTime: number; // Pre-fire charge animation (Rabbit)
  skillSummary: string;
}

export interface TowerConfig {
  id: TowerType;
  name: string;
  pilotName: string;
  role: string;
  accentColor: string;
  badgePath: string;
  pilotPath: string;
  spritePaths: [string, string, string];
  levels: [TowerLevelStats, TowerLevelStats, TowerLevelStats];
}

export const TOWERS: Record<TowerType, TowerConfig> = {
  hamster: {
    id: 'hamster',
    name: '倉鼠連射炮',
    pilotName: '倉鼠機師',
    role: '高速單體連射',
    accentColor: '#F2BB79',
    badgePath: './assets/ui/badge-hamster.png',
    pilotPath: './assets/towers/hamster-pilot.png',
    spritePaths: [
      './assets/towers/hamster-lv1.png',
      './assets/towers/hamster-lv2.png',
      './assets/towers/hamster-lv3.png',
    ],
    levels: [
      {
        level: 1,
        stageLabel: '初階',
        cost: 70,
        damage: 16,
        range: 170,
        fireRate: 2.2,
        splashRadius: 0,
        slowPercent: 0,
        slowDuration: 0,
        armorBonus: 0,
        critChance: 0,
        chargeTime: 0,
        skillSummary: '高速連射炮彈，穩定壓制前排小兵',
      },
      {
        level: 2,
        stageLabel: '進階',
        cost: 85,
        damage: 27,
        range: 194,
        fireRate: 2.75,
        splashRadius: 0,
        slowPercent: 0,
        slowDuration: 0,
        armorBonus: 0,
        critChance: 0.12,
        chargeTime: 0,
        skillSummary: '火花連射：12% 暴擊（1.6倍傷）＋攻速大增',
      },
      {
        level: 3,
        stageLabel: '究極',
        cost: 145,
        damage: 45,
        range: 222,
        fireRate: 3.35,
        splashRadius: 0,
        slowPercent: 0,
        slowDuration: 0,
        armorBonus: 0,
        critChance: 0.25,
        chargeTime: 0,
        skillSummary: '重裝極速炮：25% 暴擊（1.6倍傷）＋超高射速',
      },
    ],
  },
  penguin: {
    id: 'penguin',
    name: '企鵝冰晶炮',
    pilotName: '企鵝機師',
    role: '冰凍減速控場',
    accentColor: '#8CCEEA',
    badgePath: './assets/ui/badge-penguin.png',
    pilotPath: './assets/towers/penguin-pilot.png',
    spritePaths: [
      './assets/towers/penguin-lv1.png',
      './assets/towers/penguin-lv2.png',
      './assets/towers/penguin-lv3.png',
    ],
    levels: [
      {
        level: 1,
        stageLabel: '初階',
        cost: 95,
        damage: 18,
        range: 180,
        fireRate: 1.05,
        splashRadius: 42,
        slowPercent: 0.35,
        slowDuration: 2.2,
        armorBonus: 0,
        critChance: 0,
        chargeTime: 0,
        skillSummary: '冰晶結凍：減速 35%（持續 2.2 秒）',
      },
      {
        level: 2,
        stageLabel: '進階',
        cost: 110,
        damage: 30,
        range: 205,
        fireRate: 1.25,
        splashRadius: 62,
        slowPercent: 0.45,
        slowDuration: 2.8,
        armorBonus: 0,
        critChance: 0,
        chargeTime: 0,
        skillSummary: '寒霜爆裂：減速 45%（2.8 秒）＋小範圍霜濺',
      },
      {
        level: 3,
        stageLabel: '究極',
        cost: 175,
        damage: 50,
        range: 234,
        fireRate: 1.45,
        splashRadius: 84,
        slowPercent: 0.55,
        slowDuration: 3.4,
        armorBonus: 0,
        critChance: 0,
        chargeTime: 0,
        skillSummary: '雙晶極寒：範圍減速 55%（3.4 秒）＋碎冰傷害',
      },
    ],
  },
  redpanda: {
    id: 'redpanda',
    name: '小熊貓葉刃機',
    pilotName: '小熊貓機師',
    role: '旋轉葉刃範圍傷',
    accentColor: '#E8AC6A',
    badgePath: './assets/ui/badge-redpanda.png',
    pilotPath: './assets/towers/redpanda-pilot.png',
    spritePaths: [
      './assets/towers/redpanda-lv1.png',
      './assets/towers/redpanda-lv2.png',
      './assets/towers/redpanda-lv3.png',
    ],
    levels: [
      {
        level: 1,
        stageLabel: '初階',
        cost: 115,
        damage: 28,
        range: 165,
        fireRate: 0.95,
        splashRadius: 76,
        slowPercent: 0,
        slowDuration: 0,
        armorBonus: 0,
        critChance: 0,
        chargeTime: 0,
        skillSummary: '旋轉葉刃：半徑 76 範圍群體傷害',
      },
      {
        level: 2,
        stageLabel: '進階',
        cost: 130,
        damage: 46,
        range: 190,
        fireRate: 1.15,
        splashRadius: 94,
        slowPercent: 0,
        slowDuration: 0,
        armorBonus: 0.1,
        critChance: 0,
        chargeTime: 0,
        skillSummary: '三重葉刃：半徑 94 範圍傷＋破甲 +10%',
      },
      {
        level: 3,
        stageLabel: '究極',
        cost: 195,
        damage: 76,
        range: 218,
        fireRate: 1.35,
        splashRadius: 116,
        slowPercent: 0,
        slowDuration: 0,
        armorBonus: 0.2,
        critChance: 0,
        chargeTime: 0,
        skillSummary: '森林旋風葉刃：半徑 116 範圍爆散＋破甲 +20%',
      },
    ],
  },
  rabbit: {
    id: 'rabbit',
    name: '白兔花炮機',
    pilotName: '白兔機師',
    role: '遠程蓄力重炮',
    accentColor: '#C2AD7B',
    badgePath: './assets/ui/badge-rabbit.png',
    pilotPath: './assets/towers/rabbit-pilot.png',
    spritePaths: [
      './assets/towers/rabbit-lv1.png',
      './assets/towers/rabbit-lv2.png',
      './assets/towers/rabbit-lv3.png',
    ],
    levels: [
      {
        level: 1,
        stageLabel: '初階',
        cost: 135,
        damage: 66,
        range: 262,
        fireRate: 0.5,
        splashRadius: 64,
        slowPercent: 0,
        slowDuration: 0,
        armorBonus: 0.15,
        critChance: 0,
        chargeTime: 0.45,
        skillSummary: '充能花炮：蓄力開花爆炸（範圍 64）＋破甲 15%',
      },
      {
        level: 2,
        stageLabel: '進階',
        cost: 150,
        damage: 115,
        range: 298,
        fireRate: 0.58,
        splashRadius: 82,
        slowPercent: 0,
        slowDuration: 0,
        armorBonus: 0.25,
        critChance: 0,
        chargeTime: 0.42,
        skillSummary: '盛放花炮：蓄力大範圍 82 爆炸＋對厚甲/Boss +25%',
      },
      {
        level: 3,
        stageLabel: '究極',
        cost: 230,
        damage: 192,
        range: 342,
        fireRate: 0.68,
        splashRadius: 104,
        slowPercent: 0,
        slowDuration: 0,
        armorBonus: 0.4,
        critChance: 0,
        chargeTime: 0.38,
        skillSummary: '滿開櫻花超能炮：範圍 104 震撼爆破＋對厚甲/Boss +40%',
      },
    ],
  },
};

export const TOWER_ORDER: TowerType[] = ['hamster', 'penguin', 'redpanda', 'rabbit'];

export interface EnemyConfig {
  id: EnemyType;
  name: string;
  desc: string;
  hp: number;
  speed: number; // Logical px/sec on 1280x720
  reward: number;
  coreDamage: number;
  isArmored: boolean;
  isBoss: boolean;
  scaleHeight: number; // Logical sprite height in px (aligned with Style Guide B silhouettes)
  spritePath: string;
}

export const ENEMIES: Record<EnemyType, EnemyConfig> = {
  basic: {
    id: 'basic',
    name: '發條圓蛋兵',
    desc: '基本型上鏈機械人，速度與血量均衡',
    hp: 62,
    speed: 60,
    reward: 12,
    coreDamage: 1,
    isArmored: false,
    isBoss: false,
    scaleHeight: 48,
    spritePath: './assets/enemies/basic.png',
  },
  fast: {
    id: 'fast',
    name: '單輪疾走機',
    desc: '單輪高速衝鋒，適合以企鵝冰晶減速攔截',
    hp: 46,
    speed: 104,
    reward: 14,
    coreDamage: 1,
    isArmored: false,
    isBoss: false,
    scaleHeight: 42,
    spritePath: './assets/enemies/fast.png',
  },
  heavy: {
    id: 'heavy',
    name: '厚甲鐵拳機',
    desc: '銅十字重甲高血量，白兔蓄力花炮可破甲重創',
    hp: 215,
    speed: 38,
    reward: 24,
    coreDamage: 2,
    isArmored: true,
    isBoss: false,
    scaleHeight: 64,
    spritePath: './assets/enemies/heavy.png',
  },
  tall: {
    id: 'tall',
    name: '高腳長腿兵',
    desc: '長腿大步跨越木橋，中高血量兼快步推進',
    hp: 138,
    speed: 74,
    reward: 20,
    coreDamage: 1,
    isArmored: false,
    isBoss: false,
    scaleHeight: 72,
    spritePath: './assets/enemies/tall.png',
  },
  boss: {
    id: 'boss',
    name: '巨型四腳機械王',
    desc: '第十波終極 Boss！胸口發光紅核、四足重壓樹屋',
    hp: 2450,
    speed: 30,
    reward: 200,
    coreDamage: 8,
    isArmored: true,
    isBoss: true,
    scaleHeight: 112,
    spritePath: './assets/enemies/boss.png',
  },
};

export interface WaveGroup {
  type: EnemyType;
  count: number;
  interval: number; // Seconds between spawns
  delay: number; // Initial delay from wave start
  pathIndex: 0 | 1; // 0 = Main S-bridge from left pad, 1 = Lower-right flank bridge
  hpScale?: number;
  speedScale?: number;
}

export interface WaveDef {
  wave: number;
  title: string;
  bonusGold: number;
  hasFlank: boolean;
  isBossWave?: boolean;
  groups: WaveGroup[];
}

// Fixed escalating 10-wave difficulty curve (NO difficulty selector per Lee rule #2)
export const CHAPTER_1_WAVES: WaveDef[] = [
  {
    wave: 1,
    title: '第 1 波：發條先遣隊',
    bonusGold: 30,
    hasFlank: false,
    groups: [{ type: 'basic', count: 7, interval: 1.35, delay: 0.3, pathIndex: 0, hpScale: 1.0 }],
  },
  {
    wave: 2,
    title: '第 2 波：單輪快車出擊',
    bonusGold: 35,
    hasFlank: false,
    groups: [
      { type: 'basic', count: 6, interval: 1.15, delay: 0.2, pathIndex: 0, hpScale: 1.1 },
      { type: 'fast', count: 5, interval: 0.95, delay: 4.5, pathIndex: 0, hpScale: 1.05 },
    ],
  },
  {
    wave: 3,
    title: '第 3 波：木橋連環衝鋒',
    bonusGold: 40,
    hasFlank: false,
    groups: [
      { type: 'fast', count: 6, interval: 0.85, delay: 0.3, pathIndex: 0, hpScale: 1.15 },
      { type: 'basic', count: 10, interval: 0.9, delay: 3.0, pathIndex: 0, hpScale: 1.2 },
    ],
  },
  {
    wave: 4,
    title: '第 4 波：厚甲鐵拳壓境',
    bonusGold: 48,
    hasFlank: false,
    groups: [
      { type: 'heavy', count: 3, interval: 2.6, delay: 0.4, pathIndex: 0, hpScale: 1.05 },
      { type: 'basic', count: 10, interval: 0.85, delay: 1.8, pathIndex: 0, hpScale: 1.25 },
      { type: 'fast', count: 5, interval: 0.8, delay: 7.5, pathIndex: 0, hpScale: 1.15 },
    ],
  },
  {
    wave: 5,
    title: '第 5 波：重裝疾走混編',
    bonusGold: 55,
    hasFlank: false,
    groups: [
      { type: 'heavy', count: 4, interval: 2.3, delay: 0.3, pathIndex: 0, hpScale: 1.2 },
      { type: 'fast', count: 10, interval: 0.65, delay: 2.5, pathIndex: 0, hpScale: 1.25 },
      { type: 'basic', count: 8, interval: 0.75, delay: 7.0, pathIndex: 0, hpScale: 1.35 },
    ],
  },
  {
    wave: 6,
    title: '第 6 波：高腳斥候登場',
    bonusGold: 62,
    hasFlank: false,
    groups: [
      { type: 'tall', count: 6, interval: 1.25, delay: 0.4, pathIndex: 0, hpScale: 1.1 },
      { type: 'heavy', count: 4, interval: 2.4, delay: 2.2, pathIndex: 0, hpScale: 1.3 },
      { type: 'fast', count: 8, interval: 0.65, delay: 6.8, pathIndex: 0, hpScale: 1.3 },
    ],
  },
  {
    wave: 7,
    title: '第 7 波：雙橋夾擊！右路奇襲',
    bonusGold: 72,
    hasFlank: true,
    groups: [
      { type: 'heavy', count: 4, interval: 2.2, delay: 0.4, pathIndex: 0, hpScale: 1.35 },
      { type: 'basic', count: 10, interval: 0.75, delay: 1.5, pathIndex: 0, hpScale: 1.45 },
      { type: 'fast', count: 8, interval: 0.75, delay: 3.0, pathIndex: 1, hpScale: 1.3 },
      { type: 'tall', count: 5, interval: 1.2, delay: 6.5, pathIndex: 1, hpScale: 1.2 },
    ],
  },
  {
    wave: 8,
    title: '第 8 波：鐵甲風暴雙線壓進',
    bonusGold: 82,
    hasFlank: true,
    groups: [
      { type: 'heavy', count: 5, interval: 2.0, delay: 0.3, pathIndex: 0, hpScale: 1.5 },
      { type: 'tall', count: 7, interval: 1.0, delay: 1.8, pathIndex: 0, hpScale: 1.35 },
      { type: 'heavy', count: 3, interval: 2.4, delay: 2.0, pathIndex: 1, hpScale: 1.45 },
      { type: 'fast', count: 12, interval: 0.55, delay: 6.5, pathIndex: 1, hpScale: 1.4 },
    ],
  },
  {
    wave: 9,
    title: '第 9 波：機械軍團總攻前哨',
    bonusGold: 95,
    hasFlank: true,
    groups: [
      { type: 'heavy', count: 6, interval: 1.85, delay: 0.3, pathIndex: 0, hpScale: 1.65 },
      { type: 'tall', count: 8, interval: 0.9, delay: 1.5, pathIndex: 0, hpScale: 1.5 },
      { type: 'tall', count: 6, interval: 1.0, delay: 2.5, pathIndex: 1, hpScale: 1.5 },
      { type: 'fast', count: 12, interval: 0.52, delay: 7.0, pathIndex: 0, hpScale: 1.5 },
      { type: 'heavy', count: 4, interval: 2.1, delay: 6.0, pathIndex: 1, hpScale: 1.6 },
    ],
  },
  {
    wave: 10,
    title: '第 10 波 BOSS：巨型四腳機械王降臨！',
    bonusGold: 150,
    hasFlank: true,
    isBossWave: true,
    groups: [
      { type: 'boss', count: 1, interval: 1.0, delay: 1.2, pathIndex: 0, hpScale: 1.0 },
      { type: 'heavy', count: 4, interval: 2.4, delay: 0.3, pathIndex: 0, hpScale: 1.65 },
      { type: 'tall', count: 6, interval: 1.15, delay: 3.5, pathIndex: 1, hpScale: 1.55 },
      { type: 'fast', count: 10, interval: 0.65, delay: 8.0, pathIndex: 1, hpScale: 1.5 },
      { type: 'heavy', count: 3, interval: 2.4, delay: 12.0, pathIndex: 0, hpScale: 1.7 },
    ],
  },
];

// Calibrated directly onto C-map.webp (2048x1152 -> 16:9 normalized coords)
export const CHAPTER_1_PATHS: Vec2[][] = [
  // Path 0: Mechanical Landing Pad -> S-shaped wooden bridge -> Treehouse Door
  [
    { x: 0.095, y: 0.42 },
    { x: 0.155, y: 0.338 },
    { x: 0.225, y: 0.282 },
    { x: 0.312, y: 0.26 },
    { x: 0.39, y: 0.288 },
    { x: 0.418, y: 0.352 },
    { x: 0.376, y: 0.435 },
    { x: 0.36, y: 0.508 },
    { x: 0.39, y: 0.576 },
    { x: 0.468, y: 0.602 },
    { x: 0.556, y: 0.572 },
    { x: 0.625, y: 0.486 },
    { x: 0.652, y: 0.432 },
  ],
  // Path 1: Lower-right forest flank bridge joining into main bridge -> Treehouse Door
  [
    { x: 0.99, y: 0.602 },
    { x: 0.895, y: 0.585 },
    { x: 0.81, y: 0.618 },
    { x: 0.742, y: 0.685 },
    { x: 0.665, y: 0.748 },
    { x: 0.578, y: 0.758 },
    { x: 0.512, y: 0.706 },
    { x: 0.478, y: 0.648 },
    { x: 0.468, y: 0.602 },
    { x: 0.556, y: 0.572 },
    { x: 0.625, y: 0.486 },
    { x: 0.652, y: 0.432 },
  ],
];

// Exact 12 painted tree stumps on C-map.webp
export const CHAPTER_1_STUMPS: { id: number; x: number; y: number }[] = [
  { id: 1, x: 0.131, y: 0.305 },
  { id: 2, x: 0.212, y: 0.222 },
  { id: 3, x: 0.32, y: 0.198 },
  { id: 4, x: 0.346, y: 0.334 },
  { id: 5, x: 0.454, y: 0.27 },
  { id: 6, x: 0.558, y: 0.282 },
  { id: 7, x: 0.435, y: 0.502 },
  { id: 8, x: 0.578, y: 0.618 },
  { id: 9, x: 0.642, y: 0.672 },
  { id: 10, x: 0.77, y: 0.565 },
  { id: 11, x: 0.812, y: 0.715 },
  { id: 12, x: 0.892, y: 0.515 },
];

export const ACORN_CORE_POS: Vec2 = { x: 0.668, y: 0.312 };
export const INITIAL_GOLD = 220;
export const INITIAL_LIVES = 20;
export const SELL_REFUND_RATE = 0.7;
export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;
