import type { TowerType } from './gameData';

export type PartRarity = 'common' | 'rare' | 'epic';
export type PartCategory = 'speed' | 'frost' | 'crit' | 'power' | 'range' | 'armor' | 'splash';

export interface PartBonus {
  damagePct?: number; // e.g. 0.15 = +15%
  fireRatePct?: number;
  rangePct?: number;
  critChanceAdd?: number;
  slowPercentAdd?: number; // Adds slow even to non-Penguin towers (capped at 0.65)
  slowDurationAdd?: number;
  armorBonusAdd?: number;
  splashRadiusPct?: number;
}

export interface PartDefinition {
  templateId: string;
  name: string;
  category: PartCategory;
  rarity: PartRarity;
  rarityLabel: string;
  accentColor: string;
  summary: string;
  bonus: PartBonus;
}

export interface OwnedPart {
  uid: string;
  templateId: string;
  equippedTo: TowerType | null;
  slotIndex: 0 | 1 | null;
}

export const PART_TEMPLATES: Record<string, PartDefinition> = {
  gear_haste_1: {
    templateId: 'gear_haste_1',
    name: '黃銅加速發條',
    category: 'speed',
    rarity: 'common',
    rarityLabel: '精良',
    accentColor: '#FA9E32',
    summary: '射速 +15%',
    bonus: { fireRatePct: 0.15 },
  },
  gear_haste_2: {
    templateId: 'gear_haste_2',
    name: '雙軸疾風齒輪',
    category: 'speed',
    rarity: 'rare',
    rarityLabel: '稀有',
    accentColor: '#FA9E32',
    summary: '射速 +24%、攻擊力 +6%',
    bonus: { fireRatePct: 0.24, damagePct: 0.06 },
  },
  frost_core_1: {
    templateId: 'frost_core_1',
    name: '寒霜水晶核心',
    category: 'frost',
    rarity: 'common',
    rarityLabel: '精良',
    accentColor: '#8CCEEA',
    summary: '冰凍減速 +12%、持續 +0.8秒（非冰塔亦附加微冰凍）',
    bonus: { slowPercentAdd: 0.12, slowDurationAdd: 0.8 },
  },
  frost_core_2: {
    templateId: 'frost_core_2',
    name: '極地永凍結晶',
    category: 'frost',
    rarity: 'epic',
    rarityLabel: '史詩',
    accentColor: '#5DBEE8',
    summary: '冰凍減速 +18%、持續 +1.2秒、射程 +8%',
    bonus: { slowPercentAdd: 0.18, slowDurationAdd: 1.2, rangePct: 0.08 },
  },
  crit_lens_1: {
    templateId: 'crit_lens_1',
    name: '赤銅暴擊鏡片',
    category: 'crit',
    rarity: 'common',
    rarityLabel: '精良',
    accentColor: '#F24A2C',
    summary: '暴擊率 +15%（暴擊 1.6 倍傷）',
    bonus: { critChanceAdd: 0.15 },
  },
  crit_lens_2: {
    templateId: 'crit_lens_2',
    name: '琥珀鷹眼稜鏡',
    category: 'crit',
    rarity: 'epic',
    rarityLabel: '史詩',
    accentColor: '#F24A2C',
    summary: '暴擊率 +24%、射程 +12%',
    bonus: { critChanceAdd: 0.24, rangePct: 0.12 },
  },
  acorn_barrel_1: {
    templateId: 'acorn_barrel_1',
    name: '橡果增幅砲管',
    category: 'power',
    rarity: 'rare',
    rarityLabel: '稀有',
    accentColor: '#B96423',
    summary: '攻擊力 +18%',
    bonus: { damagePct: 0.18 },
  },
  forest_scope_1: {
    templateId: 'forest_scope_1',
    name: '森林長距瞄準鏡',
    category: 'range',
    rarity: 'common',
    rarityLabel: '精良',
    accentColor: '#8AAB37',
    summary: '射程 +16%',
    bonus: { rangePct: 0.16 },
  },
  breaker_spring_1: {
    templateId: 'breaker_spring_1',
    name: '破甲重錘發條',
    category: 'armor',
    rarity: 'rare',
    rarityLabel: '稀有',
    accentColor: '#C8713A',
    summary: '對厚甲與 Boss 傷害 +25%、攻擊力 +8%',
    bonus: { armorBonusAdd: 0.25, damagePct: 0.08 },
  },
  whirl_leaf_1: {
    templateId: 'whirl_leaf_1',
    name: '旋風擴散葉片',
    category: 'splash',
    rarity: 'rare',
    rarityLabel: '稀有',
    accentColor: '#91D22F',
    summary: '範圍傷害半徑 +22%、攻擊力 +8%',
    bonus: { splashRadiusPct: 0.22, damagePct: 0.08 },
  },
};

export const PART_TEMPLATE_LIST = Object.values(PART_TEMPLATES);

export interface TreehouseTier {
  level: 1 | 2 | 3;
  name: string;
  subtitle: string;
  imagePath: string;
  maxLives: number;
  startGold: number;
  waveBonusPct: number; // Extra % wave clear gold
  sellRefundRate: number;
  upgradeGems: number;
  upgradeGears: number;
  visualHighlights: string[];
}

export const TREEHOUSE_TIERS: [TreehouseTier, TreehouseTier, TreehouseTier] = [
  {
    level: 1,
    name: '初代森林樹屋',
    subtitle: '黃昏橡樹據點・經典發光橡果核心',
    imagePath: './assets/treehouse/treehouse-lv1.webp',
    maxLives: 20,
    startGold: 220,
    waveBonusPct: 0,
    sellRefundRate: 0.7,
    upgradeGems: 0,
    upgradeGears: 0,
    visualHighlights: ['經典單層木平台', '發光橡果核心（20 血量）', '開局軍費 220 金'],
  },
  {
    level: 2,
    name: '強化木堡樹屋',
    subtitle: '加建雙層守望塔、吊運木機與戰旗燈籠',
    imagePath: './assets/treehouse/treehouse-lv2.webp',
    maxLives: 25,
    startGold: 260,
    waveBonusPct: 0.12,
    sellRefundRate: 0.75,
    upgradeGems: 90,
    upgradeGears: 80,
    visualHighlights: ['加建守望木樓與木堡城垛', '戰場樹屋亮起強化暖金吊燈與旗幟', '核心血量 +5（25）、開局 +40 金、波次獎金 +12%'],
  },
  {
    level: 3,
    name: '黃金聖樹要塞',
    subtitle: '三層雕花木堡、雙色魔導水晶燈塔與聖光橡果',
    imagePath: './assets/treehouse/treehouse-lv3.webp',
    maxLives: 30,
    startGold: 310,
    waveBonusPct: 0.25,
    sellRefundRate: 0.8,
    upgradeGems: 180,
    upgradeGears: 160,
    visualHighlights: ['三層雕花木堡＋雙色水晶魔導燈塔', '戰場樹屋綻放黃金聖光粒子與水晶結界', '核心血量 30、開局 310 金、波次獎金 +25%、賣塔退 80%'],
  },
];

export interface EvolutionStageInfo {
  stage: 1 | 2 | 3;
  label: string;
  reqPilotLevel: number;
  gemsCost: number;
  gearsCost: number;
  damageBonusPct: number;
  rateBonusPct: number;
  rangeBonusPct: number;
  perkDesc: string;
}

export const EVOLUTION_STAGES: [EvolutionStageInfo, EvolutionStageInfo, EvolutionStageInfo] = [
  {
    stage: 1,
    label: '初階機甲',
    reqPilotLevel: 1,
    gemsCost: 0,
    gearsCost: 0,
    damageBonusPct: 0,
    rateBonusPct: 0,
    rangeBonusPct: 0,
    perkDesc: '基礎手繪圓艙機甲形態',
  },
  {
    stage: 2,
    label: '進階進化',
    reqPilotLevel: 3,
    gemsCost: 70,
    gearsCost: 60,
    damageBonusPct: 0.14,
    rateBonusPct: 0.06,
    rangeBonusPct: 0.05,
    perkDesc: '永久全場加成：攻擊力 +14%、射速 +6%、射程 +5%',
  },
  {
    stage: 3,
    label: '究極進化',
    reqPilotLevel: 6,
    gemsCost: 150,
    gearsCost: 130,
    damageBonusPct: 0.3,
    rateBonusPct: 0.12,
    rangeBonusPct: 0.1,
    perkDesc: '永久全場加成：攻擊力 +30%、射速 +12%、射程 +10%',
  },
];

export const CRAFT_PART_COST = { gems: 35, gears: 55 };
export const TRAIN_PILOT_COST = { gems: 15, gears: 25, expGain: 60 };
export const MAX_PILOT_LEVEL = 10;

export function expNeededForLevel(level: number): number {
  return 80 + (level - 1) * 45;
}
