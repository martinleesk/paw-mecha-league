import type { EnemyType, TowerType } from '../data/gameData';

export interface TowerEntity {
  id: number;
  stumpId: number;
  type: TowerType;
  level: 1 | 2 | 3;
  x: number;
  y: number;
  totalSpent: number;
  cooldown: number;
  facingLeft: boolean;
  recoil: number; // 0..1 visual kickback
  muzzleFlash: number; // 0..1 flash timer
  chargeTimer: number; // Rabbit pre-fire charge progress
  chargeTargetId: number | null;
  bobPhase: number;
  kills: number;
  totalDamage: number;
  shotCount: number;
}

export interface EnemyEntity {
  id: number;
  type: EnemyType;
  pathIndex: 0 | 1;
  waypointIndex: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  baseSpeed: number;
  reward: number;
  coreDamage: number;
  isArmored: boolean;
  isBoss: boolean;
  scaleHeight: number;
  facingLeft: boolean;
  walkPhase: number;
  slowTimer: number;
  slowFactor: number; // 0..0.55
  hitFlash: number; // seconds remaining (0.08s)
  knockbackX: number;
  knockbackY: number;
  progress: number; // Distance walked (for "first" targeting)
  dead: boolean;
  reachedGoal: boolean;
}

export interface ProjectileEntity {
  id: number;
  towerType: TowerType;
  level: 1 | 2 | 3;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetId: number;
  speed: number;
  progress: number;
  duration: number;
  damage: number;
  splashRadius: number;
  slowPercent: number;
  slowDuration: number;
  armorBonus: number;
  isCrit: boolean;
  angle: number;
  spin: number;
  trail: { x: number; y: number }[];
}

export type ParticleKind =
  | 'spark'
  | 'iceShard'
  | 'leaf'
  | 'petal'
  | 'gear'
  | 'windupKey'
  | 'shockwave'
  | 'muzzleStar'
  | 'mote';

export interface ParticleEntity {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  life: number;
  maxLife: number;
  color: string;
  accent?: string;
  gravity?: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface GameSnapshot {
  screen: 'title' | 'playing';
  gold: number;
  lives: number;
  maxLives: number;
  wave: number;
  totalWaves: number;
  waveActive: boolean;
  waveTitle: string;
  speed: 1 | 2;
  paused: boolean;
  outcome: 'none' | 'victory' | 'defeat';
  selectedStumpId: number | null;
  selectedTower: TowerEntity | null;
  bossHp: number;
  bossMaxHp: number;
  bossActive: boolean;
  enemiesDefeated: number;
  totalDamageDealt: number;
  nextWaveHasFlank: boolean;
  treehouseLevel: 1 | 2 | 3;
  sellRefundRate: number;
  wavesCleared: number;
  towersCount: number;
}
