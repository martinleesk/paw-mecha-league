import {
  TOWERS,
  TOWER_ORDER,
  type TowerLevelStats,
  type TowerType,
} from '../data/gameData';
import {
  CRAFT_PART_COST,
  EVOLUTION_STAGES,
  MAX_PILOT_LEVEL,
  PART_TEMPLATES,
  PART_TEMPLATE_LIST,
  TRAIN_PILOT_COST,
  TREEHOUSE_TIERS,
  expNeededForLevel,
  type OwnedPart,
  type PartBonus,
  type TreehouseTier,
} from '../data/nurtureData';

export interface PilotProgress {
  level: number; // 1..10
  exp: number;
  evolutionStage: 1 | 2 | 3; // Permanent unlocked evolution tier
}

export interface SaveProfile {
  version: number;
  gems: number; // 橡果寶石
  gears: number; // 機械齒輪
  treehouseLevel: 1 | 2 | 3;
  pilots: Record<TowerType, PilotProgress>;
  parts: OwnedPart[];
  battlesWon: number;
  bestStarsCh1: number;
  nextPartSeq: number;
  playerName?: string;
  gachaPityCount?: number;
  ownedCards?: string[];
  equippedSkins?: Partial<Record<TowerType, string>>;
  activeLobbyPilot?: TowerType;
  unlockedStageCh1?: number; // 1..10
  stageStarsCh1?: Record<number, number>; // stage num -> stars 1..3
  lastCheckinDate?: string;
  lastGearExchangeDate?: string;
  dailyGearExchangeCount?: number;
  updatedAt?: number;
}

export interface PilotSkinDef {
  id: string;
  name: string;
  pilotType: TowerType;
  tier: 'epic' | 'rare' | 'default';
  avatar: string;
}

export const PILOT_SKINS: Record<string, PilotSkinDef> = {
  skin_hamster_golden: { id: 'skin_hamster_golden', name: '金秋倉鼠（史詩）', pilotType: 'hamster', tier: 'epic', avatar: './assets/ui/badge-hamster.png' },
  skin_hamster_haste: { id: 'skin_hamster_haste', name: '疾速齒輪倉鼠（稀有）', pilotType: 'hamster', tier: 'rare', avatar: './assets/ui/badge-hamster.png' },
  skin_penguin_aurora: { id: 'skin_penguin_aurora', name: '極光企鵝（史詩）', pilotType: 'penguin', tier: 'epic', avatar: './assets/ui/badge-penguin.png' },
  skin_penguin_frost: { id: 'skin_penguin_frost', name: '極寒冰晶企鵝（稀有）', pilotType: 'penguin', tier: 'rare', avatar: './assets/ui/badge-penguin.png' },
  skin_redpanda_sakura: { id: 'skin_redpanda_sakura', name: '夜櫻小熊貓（史詩）', pilotType: 'redpanda', tier: 'epic', avatar: './assets/ui/badge-redpanda.png' },
  skin_redpanda_blade: { id: 'skin_redpanda_blade', name: '旋刃小熊貓（稀有）', pilotType: 'redpanda', tier: 'rare', avatar: './assets/ui/badge-redpanda.png' },
  skin_rabbit_moon: { id: 'skin_rabbit_moon', name: '月宮白兔（史詩）', pilotType: 'rabbit', tier: 'epic', avatar: './assets/ui/badge-rabbit.png' },
  skin_rabbit_cannon: { id: 'skin_rabbit_cannon', name: '破甲重炮白兔（稀有）', pilotType: 'rabbit', tier: 'rare', avatar: './assets/ui/badge-rabbit.png' },
};

export interface EffectiveTowerStats extends TowerLevelStats {
  baseDamage: number;
  baseRange: number;
  baseFireRate: number;
  hasNurtureBoost: boolean;
  equippedPartNames: string[];
}

export interface BattleRewardSummary {
  gems: number;
  gears: number;
  pilotExp: number;
  droppedPartName: string | null;
}

const DEVICE_ID_KEY = 'paw_mecha_device_id_v2';

export function getOrCreateDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? 'dev_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'dev_ephemeral_client';
  }
}

export function getDeviceStorageKey(): string {
  const devId = getOrCreateDeviceId();
  return `paw-mecha-profile_${devId}`;
}

export const LEGACY_STORAGE_KEYS = [
  'paw-mecha-league-profile-v2',
  'animal-mecha-td-profile-v2',
] as const;

export function getTodayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createInitialProfile(): SaveProfile {
  return {
    version: 2,
    // Generous starter workshop materials so players can test training, evolution, parts & treehouse right away
    gems: 165,
    gears: 150,
    treehouseLevel: 1,
    pilots: {
      hamster: { level: 2, exp: 35, evolutionStage: 1 },
      penguin: { level: 1, exp: 20, evolutionStage: 1 },
      redpanda: { level: 1, exp: 20, evolutionStage: 1 },
      rabbit: { level: 1, exp: 20, evolutionStage: 1 },
    },
    parts: [
      { uid: 'part-1', templateId: 'gear_haste_1', equippedTo: null, slotIndex: null },
      { uid: 'part-2', templateId: 'frost_core_1', equippedTo: null, slotIndex: null },
      { uid: 'part-3', templateId: 'crit_lens_1', equippedTo: null, slotIndex: null },
      { uid: 'part-4', templateId: 'acorn_barrel_1', equippedTo: null, slotIndex: null },
    ],
    battlesWon: 0,
    bestStarsCh1: 0,
    nextPartSeq: 5,
    playerName: '聯盟守衛長',
    gachaPityCount: 0,
    ownedCards: ['pilot_hamster_base', 'pilot_penguin_base'],
    equippedSkins: {},
    activeLobbyPilot: 'hamster',
    unlockedStageCh1: 1,
    stageStarsCh1: {},
    lastCheckinDate: '',
    updatedAt: Date.now(),
  };
}

class ProgressionStore {
  private profile: SaveProfile;
  private listeners = new Set<() => void>();
  private localMutationListeners = new Set<(profile: SaveProfile) => void>();

  constructor() {
    this.profile = this.load();
    this.setupMultiTabSync();
  }

  private setupMultiTabSync(): void {
    if (typeof window === 'undefined') return;
    try {
      window.addEventListener('storage', (e: StorageEvent) => {
        if (e.key === getDeviceStorageKey() && e.newValue) {
          try {
            const parsed = JSON.parse(e.newValue) as SaveProfile;
            if (parsed && parsed.version === 2 && parsed.pilots) {
              this.profile = parsed;
              this.listeners.forEach((fn) => fn());
            }
          } catch {
            // Ignore parse errors from concurrent tab writes
          }
        }
      });
    } catch {
      // Ignore in environments without window.addEventListener
    }
  }

  private load(): SaveProfile {
    try {
      const key = getDeviceStorageKey();
      let raw = localStorage.getItem(key);
      let needsMigration = false;

      // 1. If device-specific save exists, verify if it's an unplayed starter
      // while an older legacy key contains actual earned player progress.
      if (raw) {
        try {
          const current = JSON.parse(raw) as SaveProfile;
          const isUntouchedStarter =
            current &&
            current.battlesWon === 0 &&
            current.treehouseLevel === 1 &&
            current.bestStarsCh1 === 0 &&
            (!current.stageStarsCh1 || Object.keys(current.stageStarsCh1).length === 0);

          if (isUntouchedStarter) {
            for (const legKey of LEGACY_STORAGE_KEYS) {
              const legRaw = localStorage.getItem(legKey);
              if (legRaw) {
                try {
                  const legacy = JSON.parse(legRaw) as SaveProfile;
                  if (
                    legacy &&
                    legacy.version === 2 &&
                    (legacy.battlesWon > 0 ||
                      legacy.treehouseLevel > 1 ||
                      legacy.bestStarsCh1 > 0 ||
                      (legacy.stageStarsCh1 && Object.keys(legacy.stageStarsCh1).length > 0) ||
                      legacy.gems > 165 ||
                      legacy.gears > 150)
                  ) {
                    raw = legRaw;
                    needsMigration = true;
                    break;
                  }
                } catch {
                  // ignore parse error
                }
              }
            }
          }
        } catch {
          raw = null;
        }
      }

      // 2. Dual-read fallback: If no device key exists at all, read from legacy keys
      if (!raw) {
        for (const legKey of LEGACY_STORAGE_KEYS) {
          const legRaw = localStorage.getItem(legKey);
          if (legRaw) {
            raw = legRaw;
            needsMigration = true;
            break;
          }
        }
      }

      if (!raw) return createInitialProfile();
      const parsed = JSON.parse(raw) as SaveProfile;
      if (!parsed || parsed.version !== 2 || !parsed.pilots) {
        return createInitialProfile();
      }
      if (!parsed.updatedAt) parsed.updatedAt = Date.now();
      if (!parsed.activeLobbyPilot) parsed.activeLobbyPilot = 'hamster';
      if (!parsed.stageStarsCh1) parsed.stageStarsCh1 = {};
      if (typeof parsed.unlockedStageCh1 !== 'number') {
        parsed.unlockedStageCh1 = parsed.battlesWon > 0 ? Math.min(10, parsed.battlesWon + 1) : 1;
      }
      if (parsed.bestStarsCh1 > 0 && !parsed.stageStarsCh1[1]) {
        parsed.stageStarsCh1[1] = parsed.bestStarsCh1;
      }

      // Auto-migrate to current device storage key
      if (needsMigration) {
        try {
          localStorage.setItem(key, JSON.stringify(parsed));
          console.info(`[Progression] Dual-read fallback: automatically migrated legacy progress to ${key}`);
        } catch {
          // ignore storage error
        }
      }

      return parsed;
    } catch {
      return createInitialProfile();
    }
  }

  private persistLocal(): void {
    try {
      const key = getDeviceStorageKey();
      // Grok 審計建議落地：儲存前將原始舊存檔另存一份不被覆寫之備份，雙重防禦舊進度遺失
      if (!localStorage.getItem('paw-mecha-league-profile-legacy-backup')) {
        const existingLegacy =
          localStorage.getItem('paw-mecha-league-profile-v2') ||
          localStorage.getItem('animal-mecha-td-profile-v2');
        if (existingLegacy) {
          localStorage.setItem('paw-mecha-league-profile-legacy-backup', existingLegacy);
        }
      }
      localStorage.setItem(key, JSON.stringify(this.profile));
      // Dual-write fallback: also preserve updated profile into primary legacy key
      localStorage.setItem('paw-mecha-league-profile-v2', JSON.stringify(this.profile));
    } catch {
      // Ignore storage quota / private mode errors gracefully
    }
    this.listeners.forEach((fn) => fn());
  }

  public save(): void {
    this.profile.updatedAt = Date.now();
    this.persistLocal();
    this.localMutationListeners.forEach((fn) => fn(this.profile));
  }

  public getDeviceId(): string {
    return getOrCreateDeviceId();
  }

  public replaceProfileFromCloud(next: SaveProfile): void {
    this.profile = { ...next, updatedAt: next.updatedAt ?? Date.now() };
    this.persistLocal();
  }

  public resetAllProgress(): void {
    this.profile = createInitialProfile();
    try {
      localStorage.removeItem(getDeviceStorageKey());
      for (const k of LEGACY_STORAGE_KEYS) {
        localStorage.removeItem(k);
      }
    } catch {
      // ignore in test / private env
    }
    this.save();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public subscribeLocalMutations(listener: (profile: SaveProfile) => void): () => void {
    this.localMutationListeners.add(listener);
    return () => this.localMutationListeners.delete(listener);
  }

  public getProfile(): SaveProfile {
    return this.profile;
  }

  public getPlayerName(): string {
    return this.profile.playerName || '聯盟守衛長';
  }

  public setPlayerName(name: string): boolean {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 8) {
      return false;
    }
    this.profile.playerName = trimmed;
    this.save();
    return true;
  }

  public getGachaPityCount(): number {
    return this.profile.gachaPityCount || 0;
  }

  public performGachaDraw(count: 1 | 10): {
    success: boolean;
    reason?: string;
    cards: Array<{
      id: string;
      name: string;
      tier: 'epic' | 'rare' | 'common';
      isNew: boolean;
      refundGems: number;
      pilotType: TowerType;
      avatar: string;
    }>;
    gemsRemaining: number;
    pityCount: number;
  } {
    const cost = count === 1 ? 30 : 270;
    if (this.profile.gems < cost) {
      return {
        success: false,
        reason: `寶石不足！需要 ${cost} 寶石，目前擁有 ${this.profile.gems} 寶石`,
        cards: [],
        gemsRemaining: this.profile.gems,
        pityCount: this.getGachaPityCount(),
      };
    }

    this.profile.gems -= cost;
    if (!this.profile.ownedCards) {
      this.profile.ownedCards = ['pilot_hamster_base', 'pilot_penguin_base'];
    }

    const epicPool = [
      { id: 'skin_penguin_aurora', name: '極光企鵝（史詩）', pilotType: 'penguin' as TowerType, avatar: './assets/ui/badge-penguin.png' },
      { id: 'skin_hamster_golden', name: '金秋倉鼠（史詩）', pilotType: 'hamster' as TowerType, avatar: './assets/ui/badge-hamster.png' },
      { id: 'skin_redpanda_sakura', name: '夜櫻小熊貓（史詩）', pilotType: 'redpanda' as TowerType, avatar: './assets/ui/badge-redpanda.png' },
      { id: 'skin_rabbit_moon', name: '月宮白兔（史詩）', pilotType: 'rabbit' as TowerType, avatar: './assets/ui/badge-rabbit.png' },
    ];

    const rarePool = [
      { id: 'skin_hamster_haste', name: '疾速齒輪倉鼠（稀有）', pilotType: 'hamster' as TowerType, avatar: './assets/ui/badge-hamster.png' },
      { id: 'skin_penguin_frost', name: '極寒冰晶企鵝（稀有）', pilotType: 'penguin' as TowerType, avatar: './assets/ui/badge-penguin.png' },
      { id: 'skin_redpanda_blade', name: '旋刃小熊貓（稀有）', pilotType: 'redpanda' as TowerType, avatar: './assets/ui/badge-redpanda.png' },
      { id: 'skin_rabbit_cannon', name: '破甲重炮白兔（稀有）', pilotType: 'rabbit' as TowerType, avatar: './assets/ui/badge-rabbit.png' },
    ];

    const commonPool = [
      { id: 'item_acorn_box', name: '橡果物資箱（普通）', pilotType: 'hamster' as TowerType, avatar: './assets/ui/icon-coin.png' },
      { id: 'item_gear_core', name: '黃銅齒輪盒（普通）', pilotType: 'penguin' as TowerType, avatar: './assets/enemies/key.png' },
      { id: 'item_spring_pack', name: '發條能量包（普通）', pilotType: 'redpanda' as TowerType, avatar: './assets/ui/icon-gem.png' },
      { id: 'item_tree_scrap', name: '樹屋合金板（普通）', pilotType: 'rabbit' as TowerType, avatar: './assets/ui/star-filled.png' },
    ];

    let pity = this.getGachaPityCount();
    const drawnCards = [];

    for (let i = 0; i < count; i++) {
      pity += 1;
      const roll = Math.random();
      let tier: 'epic' | 'rare' | 'common' = 'common';
      let selectedItem;

      // 30 抽保底出史詩，或 3% 幾率出史詩
      if (pity >= 30 || roll < 0.03) {
        tier = 'epic';
        pity = 0; // 重置保底
        selectedItem = epicPool[Math.floor(Math.random() * epicPool.length)];
      } else if (roll < 0.20) {
        tier = 'rare'; // 17% 稀有
        selectedItem = rarePool[Math.floor(Math.random() * rarePool.length)];
      } else {
        tier = 'common'; // 80% 普通
        selectedItem = commonPool[Math.floor(Math.random() * commonPool.length)];
      }

      const isAlreadyOwned = this.profile.ownedCards.includes(selectedItem.id);
      let refund = 0;
      if (isAlreadyOwned) {
        refund = 15; // 重複自動兌換 15 寶石
        this.profile.gems += 15;
      } else {
        this.profile.ownedCards.push(selectedItem.id);
      }

      drawnCards.push({
        id: selectedItem.id,
        name: selectedItem.name,
        tier,
        isNew: !isAlreadyOwned,
        refundGems: refund,
        pilotType: selectedItem.pilotType,
        avatar: selectedItem.avatar,
      });
    }

    this.profile.gachaPityCount = pity;
    this.save();

    return {
      success: true,
      cards: drawnCards,
      gemsRemaining: this.profile.gems,
      pityCount: pity,
    };
  }

  public setActiveLobbyPilot(pilot: TowerType): void {
    this.profile.activeLobbyPilot = pilot;
    this.save();
  }

  public getActiveLobbyPilot(): TowerType {
    return this.profile.activeLobbyPilot || 'hamster';
  }

  public getEquippedSkin(pilotType: TowerType): string | null {
    if (!this.profile.equippedSkins) return null;
    return this.profile.equippedSkins[pilotType] || null;
  }

  public getEquippedSkinDef(pilotType: TowerType): PilotSkinDef | null {
    const skinId = this.getEquippedSkin(pilotType);
    return skinId && PILOT_SKINS[skinId] ? PILOT_SKINS[skinId] : null;
  }

  public equipSkin(pilotType: TowerType, skinId: string | null): boolean {
    if (!this.profile.equippedSkins) {
      this.profile.equippedSkins = {};
    }
    if (skinId === null) {
      delete this.profile.equippedSkins[pilotType];
      this.save();
      return true;
    }
    const def = PILOT_SKINS[skinId];
    if (!def || def.pilotType !== pilotType) {
      return false;
    }
    const owned = this.profile.ownedCards || [];
    if (!owned.includes(skinId)) {
      return false;
    }
    this.profile.equippedSkins[pilotType] = skinId;
    this.save();
    return true;
  }

  public getOwnedSkinsForPilot(pilotType: TowerType): PilotSkinDef[] {
    const owned = this.profile.ownedCards || [];
    return Object.values(PILOT_SKINS).filter(
      (s) => s.pilotType === pilotType && owned.includes(s.id)
    );
  }

  public getAllOwnedSkins(): PilotSkinDef[] {
    const owned = this.profile.ownedCards || [];
    return Object.values(PILOT_SKINS).filter((s) => owned.includes(s.id));
  }

  public getUnlockedStageCh1(): number {
    return Math.max(1, Math.min(10, this.profile.unlockedStageCh1 || 1));
  }

  public getStageStars(stage: number): number {
    return (this.profile.stageStarsCh1 && this.profile.stageStarsCh1[stage]) || 0;
  }

  public getTotalStarsCh1(): number {
    if (!this.profile.stageStarsCh1) return this.profile.bestStarsCh1 || 0;
    return Object.values(this.profile.stageStarsCh1).reduce((sum, s) => sum + s, 0);
  }

  public recordStageClear(stage: number, stars: number): void {
    if (!this.profile.stageStarsCh1) this.profile.stageStarsCh1 = {};
    const cur = this.profile.stageStarsCh1[stage] || 0;
    if (stars > cur) {
      this.profile.stageStarsCh1[stage] = stars;
    }
    const curUnlocked = this.getUnlockedStageCh1();
    if (stage >= curUnlocked && stage < 10) {
      this.profile.unlockedStageCh1 = stage + 1;
    }
    this.profile.bestStarsCh1 = Math.max(this.profile.bestStarsCh1, stars);
    this.profile.battlesWon += 1;
    this.save();
  }

  public claimCheckinReward(): { success: boolean; gems: number; gears: number } {
    const today = getTodayDateString();
    if (this.profile.lastCheckinDate === today) {
      return { success: false, gems: 0, gears: 0 };
    }
    this.profile.lastCheckinDate = today;
    const gemsAward = 30;
    const gearsAward = 25;
    this.profile.gems += gemsAward;
    this.profile.gears += gearsAward;
    this.save();
    return { success: true, gems: gemsAward, gears: gearsAward };
  }

  public exchangeGearsForGems(): { ok: boolean; reason?: string; gemsAward?: number; remaining?: number } {
    const today = getTodayDateString();
    if (this.profile.lastGearExchangeDate !== today) {
      this.profile.lastGearExchangeDate = today;
      this.profile.dailyGearExchangeCount = 0;
    }
    const curCount = this.profile.dailyGearExchangeCount || 0;
    if (curCount >= 3) {
      return { ok: false, reason: 'limit_reached', remaining: 0 };
    }
    if (this.profile.gears < 50) {
      return { ok: false, reason: 'insufficient_gears', remaining: 3 - curCount };
    }
    this.profile.gears -= 50;
    this.profile.gems += 10;
    this.profile.dailyGearExchangeCount = curCount + 1;
    this.save();
    return { ok: true, gemsAward: 10, remaining: 3 - (curCount + 1) };
  }

  public getDailyGearExchangeRemaining(): number {
    const today = getTodayDateString();
    if (this.profile.lastGearExchangeDate !== today) {
      return 3;
    }
    return Math.max(0, 3 - (this.profile.dailyGearExchangeCount || 0));
  }

  public getTreehouseTier(): TreehouseTier {
    return TREEHOUSE_TIERS[this.profile.treehouseLevel - 1];
  }

  public getEquippedParts(towerType: TowerType): [OwnedPart | null, OwnedPart | null] {
    const s0 = this.profile.parts.find((p) => p.equippedTo === towerType && p.slotIndex === 0) ?? null;
    const s1 = this.profile.parts.find((p) => p.equippedTo === towerType && p.slotIndex === 1) ?? null;
    return [s0, s1];
  }

  public getAggregatedPartBonus(towerType: TowerType): PartBonus {
    const acc: PartBonus = {
      damagePct: 0,
      fireRatePct: 0,
      rangePct: 0,
      critChanceAdd: 0,
      slowPercentAdd: 0,
      slowDurationAdd: 0,
      armorBonusAdd: 0,
      splashRadiusPct: 0,
    };
    const equipped = this.profile.parts.filter((p) => p.equippedTo === towerType);
    for (const part of equipped) {
      const def = PART_TEMPLATES[part.templateId];
      if (!def) continue;
      acc.damagePct = (acc.damagePct ?? 0) + (def.bonus.damagePct ?? 0);
      acc.fireRatePct = (acc.fireRatePct ?? 0) + (def.bonus.fireRatePct ?? 0);
      acc.rangePct = (acc.rangePct ?? 0) + (def.bonus.rangePct ?? 0);
      acc.critChanceAdd = (acc.critChanceAdd ?? 0) + (def.bonus.critChanceAdd ?? 0);
      acc.slowPercentAdd = (acc.slowPercentAdd ?? 0) + (def.bonus.slowPercentAdd ?? 0);
      acc.slowDurationAdd = (acc.slowDurationAdd ?? 0) + (def.bonus.slowDurationAdd ?? 0);
      acc.armorBonusAdd = (acc.armorBonusAdd ?? 0) + (def.bonus.armorBonusAdd ?? 0);
      acc.splashRadiusPct = (acc.splashRadiusPct ?? 0) + (def.bonus.splashRadiusPct ?? 0);
    }
    return acc;
  }

  public getEffectiveTowerStats(towerType: TowerType, battleLevel: 1 | 2 | 3): EffectiveTowerStats {
    const base = TOWERS[towerType].levels[battleLevel - 1];
    const pilot = this.profile.pilots[towerType];
    const evo = EVOLUTION_STAGES[pilot.evolutionStage - 1];
    const partBonus = this.getAggregatedPartBonus(towerType);

    // Pilot level bonus: +5% dmg and +2% fire rate per level above 1
    const lvDmgPct = (pilot.level - 1) * 0.05;
    const lvRatePct = (pilot.level - 1) * 0.02;

    const totalDmgMult = 1 + lvDmgPct + evo.damageBonusPct + (partBonus.damagePct ?? 0);
    const totalRateMult = 1 + lvRatePct + evo.rateBonusPct + (partBonus.fireRatePct ?? 0);
    const totalRangeMult = 1 + evo.rangeBonusPct + (partBonus.rangePct ?? 0);

    const damage = Math.round(base.damage * totalDmgMult);
    const fireRate = Number((base.fireRate * totalRateMult).toFixed(2));
    const range = Math.round(base.range * totalRangeMult);
    const critChance = Math.min(0.75, base.critChance + (partBonus.critChanceAdd ?? 0));
    const armorBonus = Number((base.armorBonus + (partBonus.armorBonusAdd ?? 0)).toFixed(2));

    let slowPercent = base.slowPercent;
    let slowDuration = base.slowDuration;
    if ((partBonus.slowPercentAdd ?? 0) > 0) {
      slowPercent = Math.min(0.65, base.slowPercent + (partBonus.slowPercentAdd ?? 0));
      slowDuration = Number((Math.max(1.2, base.slowDuration) + (partBonus.slowDurationAdd ?? 0)).toFixed(1));
    }

    const splashRadius =
      base.splashRadius > 0
        ? Math.round(base.splashRadius * (1 + (partBonus.splashRadiusPct ?? 0)))
        : 0;

    const equippedPartNames = this.profile.parts
      .filter((p) => p.equippedTo === towerType)
      .map((p) => PART_TEMPLATES[p.templateId]?.name)
      .filter((n): n is string => Boolean(n));

    const hasNurtureBoost =
      pilot.level > 1 || pilot.evolutionStage > 1 || equippedPartNames.length > 0;

    return {
      ...base,
      damage,
      range,
      fireRate,
      splashRadius,
      slowPercent,
      slowDuration,
      armorBonus,
      critChance,
      baseDamage: base.damage,
      baseRange: base.range,
      baseFireRate: base.fireRate,
      hasNurtureBoost,
      equippedPartNames,
    };
  }

  public trainPilot(towerType: TowerType): { ok: boolean; leveledUp: boolean } {
    const pilot = this.profile.pilots[towerType];
    if (pilot.level >= MAX_PILOT_LEVEL) return { ok: false, leveledUp: false };
    if (this.profile.gems < TRAIN_PILOT_COST.gems || this.profile.gears < TRAIN_PILOT_COST.gears) {
      return { ok: false, leveledUp: false };
    }

    this.profile.gems -= TRAIN_PILOT_COST.gems;
    this.profile.gears -= TRAIN_PILOT_COST.gears;
    const leveledUp = this.grantPilotExpInternal(towerType, TRAIN_PILOT_COST.expGain);
    this.save();
    return { ok: true, leveledUp };
  }

  private grantPilotExpInternal(towerType: TowerType, amount: number): boolean {
    const pilot = this.profile.pilots[towerType];
    if (pilot.level >= MAX_PILOT_LEVEL) return false;
    pilot.exp += amount;
    let leveledUp = false;
    while (pilot.level < MAX_PILOT_LEVEL) {
      const need = expNeededForLevel(pilot.level);
      if (pilot.exp >= need) {
        pilot.exp -= need;
        pilot.level += 1;
        leveledUp = true;
      } else {
        break;
      }
    }
    if (pilot.level >= MAX_PILOT_LEVEL) {
      pilot.exp = 0;
    }
    return leveledUp;
  }

  public evolvePilot(towerType: TowerType): boolean {
    const pilot = this.profile.pilots[towerType];
    if (pilot.evolutionStage >= 3) return false;
    const nextStage = EVOLUTION_STAGES[pilot.evolutionStage as 1 | 2];
    if (pilot.level < nextStage.reqPilotLevel) return false;
    if (this.profile.gems < nextStage.gemsCost || this.profile.gears < nextStage.gearsCost) {
      return false;
    }
    this.profile.gems -= nextStage.gemsCost;
    this.profile.gears -= nextStage.gearsCost;
    pilot.evolutionStage = nextStage.stage;
    this.save();
    return true;
  }

  public equipPart(partUid: string, towerType: TowerType, slotIndex: 0 | 1): boolean {
    const part = this.profile.parts.find((p) => p.uid === partUid);
    if (!part) return false;

    // Unequip whoever currently occupies this target slot
    for (const other of this.profile.parts) {
      if (other.equippedTo === towerType && other.slotIndex === slotIndex) {
        other.equippedTo = null;
        other.slotIndex = null;
      }
    }
    part.equippedTo = towerType;
    part.slotIndex = slotIndex;
    this.save();
    return true;
  }

  public unequipSlot(towerType: TowerType, slotIndex: 0 | 1): boolean {
    const existing = this.profile.parts.find(
      (p) => p.equippedTo === towerType && p.slotIndex === slotIndex,
    );
    if (!existing) return false;
    existing.equippedTo = null;
    existing.slotIndex = null;
    this.save();
    return true;
  }

  public craftPart(): OwnedPart | null {
    if (this.profile.gems < CRAFT_PART_COST.gems || this.profile.gears < CRAFT_PART_COST.gears) {
      return null;
    }
    this.profile.gems -= CRAFT_PART_COST.gems;
    this.profile.gears -= CRAFT_PART_COST.gears;

    // Weighted pool favoring rare/epic parts not yet owned
    const ownedTemplates = new Set(this.profile.parts.map((p) => p.templateId));
    const unowned = PART_TEMPLATE_LIST.filter((t) => !ownedTemplates.has(t.templateId));
    const pool = unowned.length > 0 ? unowned : PART_TEMPLATE_LIST;
    const picked = pool[Math.floor(Math.random() * pool.length)];

    const newPart: OwnedPart = {
      uid: `part-${this.profile.nextPartSeq++}`,
      templateId: picked.templateId,
      equippedTo: null,
      slotIndex: null,
    };
    this.profile.parts.push(newPart);
    this.save();
    return newPart;
  }

  public upgradeTreehouse(): boolean {
    if (this.profile.treehouseLevel >= 3) return false;
    const nextTier = TREEHOUSE_TIERS[this.profile.treehouseLevel as 1 | 2];
    if (this.profile.gems < nextTier.upgradeGems || this.profile.gears < nextTier.upgradeGears) {
      return false;
    }
    this.profile.gems -= nextTier.upgradeGems;
    this.profile.gears -= nextTier.upgradeGears;
    this.profile.treehouseLevel = nextTier.level;
    this.save();
    return true;
  }

  public awardBattleRewards(params: {
    won: boolean;
    wavesCleared: number;
    enemiesDefeated: number;
    stars: number;
    isBoss?: boolean;
  }): BattleRewardSummary {
    let baseGems = 0;
    let baseGears = 0;
    let pilotExp = 0;

    if (params.won) {
      // §14 經濟體系：普通關卡 1-1 至 1-9 出產齒輪與經驗，只有第 10 關首領戰 (Boss) 或每日/活動出產寶石
      baseGems = params.isBoss ? 50 + params.stars * 10 : 0;
      baseGears = 25 + Math.round(params.enemiesDefeated * 0.4);
      pilotExp = 90;
    } else {
      // 戰敗獎勵防刷機制（Pika 驗收跟進）：
      // 若 0 波且 0 擊殺（秒跪或未實質迎戰），全數歸零，杜絕零成本刷幣
      if (params.wavesCleared === 0 && params.enemiesDefeated === 0) {
        baseGems = 0;
        baseGears = 0;
        pilotExp = 0;
      } else {
        // 嚴格按波數進度與擊殺貢獻遞減折半發放，並設保護上限
        baseGems = 0;
        baseGears = Math.min(15, Math.round(params.wavesCleared * 2 + params.enemiesDefeated * 0.15));
        pilotExp = Math.min(30, Math.round(params.wavesCleared * 5 + params.enemiesDefeated * 0.3));
      }
    }

    this.profile.gems += baseGems;
    this.profile.gears += baseGears;
    if (pilotExp > 0) {
      for (const t of TOWER_ORDER) {
        this.grantPilotExpInternal(t, pilotExp);
      }
    }

    let droppedPartName: string | null = null;
    if (params.won) {
      this.profile.battlesWon += 1;
      this.profile.bestStarsCh1 = Math.max(this.profile.bestStarsCh1, params.stars);
      // Drop a bonus part on victory!
      const ownedSet = new Set(this.profile.parts.map((p) => p.templateId));
      const candidates = PART_TEMPLATE_LIST.filter((t) => !ownedSet.has(t.templateId));
      const chosen = (candidates.length > 0 ? candidates : PART_TEMPLATE_LIST)[
        Math.floor(Math.random() * (candidates.length > 0 ? candidates.length : PART_TEMPLATE_LIST.length))
      ];
      this.profile.parts.push({
        uid: `part-${this.profile.nextPartSeq++}`,
        templateId: chosen.templateId,
        equippedTo: null,
        slotIndex: null,
      });
      droppedPartName = chosen.name;
    }

    this.save();
    return {
      gems: baseGems,
      gears: baseGears,
      pilotExp,
      droppedPartName,
    };
  }

  /**
   * 存檔導出代碼（Capacitor App 轉移與網頁跨端遷移方案）
   * 將當前 profile 進行 URI 編碼後轉為 Base64 字串，前綴 PML1_
   */
  public exportSaveCode(): string {
    const jsonStr = JSON.stringify(this.profile);
    const encoded = typeof btoa !== 'undefined'
      ? btoa(encodeURIComponent(jsonStr))
      : Buffer.from(jsonStr).toString('base64');
    return `PML1_${encoded}`;
  }

  /**
   * 存檔導入代碼（含版本與 schema 驗證、自動建立覆蓋前備份）
   */
  public importSaveCode(code: string): { success: boolean; error?: string } {
    try {
      const trimmed = code.trim();
      if (!trimmed.startsWith('PML1_')) {
        return { success: false, error: '存檔代碼格式無效（需以 PML1_ 開頭）' };
      }
      const rawB64 = trimmed.slice(5);
      const jsonStr = typeof atob !== 'undefined'
        ? decodeURIComponent(atob(rawB64))
        : Buffer.from(rawB64, 'base64').toString('utf-8');
      const parsed = JSON.parse(jsonStr) as SaveProfile;
      if (!parsed || parsed.version !== 2 || typeof parsed.treehouseLevel !== 'number') {
        return { success: false, error: '存檔數據損毀或版本不相容' };
      }
      // 導入前先建立本機防覆蓋備份
      try {
        const curKey = getDeviceStorageKey();
        const curRaw = localStorage.getItem(curKey);
        if (curRaw) {
          localStorage.setItem('paw-mecha-league-profile-pre-import-backup', curRaw);
        }
      } catch {}
      this.profile = { ...parsed, updatedAt: Date.now() };
      this.persistLocal();
      this.listeners.forEach((fn) => fn());
      this.localMutationListeners.forEach((fn) => fn(this.profile));
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : '存檔代碼解析失敗' };
    }
  }

  /**
   * 讀取防覆蓋舊存檔備份
   */
  public getLegacyBackup(): SaveProfile | null {
    try {
      const raw = localStorage.getItem('paw-mecha-league-profile-legacy-backup');
      return raw ? (JSON.parse(raw) as SaveProfile) : null;
    } catch {
      return null;
    }
  }
}

export const progressionStore = new ProgressionStore();
