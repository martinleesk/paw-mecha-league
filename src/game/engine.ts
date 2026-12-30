import {
  ACORN_CORE_POS,
  CHAPTER_1_PATHS,
  CHAPTER_1_STUMPS,
  CHAPTER_1_WAVES,
  ENEMIES,
  INITIAL_GOLD,
  INITIAL_LIVES,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  TOWERS,
  type EnemyType,
  type TowerType,
  type Vec2,
} from '../data/gameData';
import type { GameAssets } from '../assets/assetLoader';
import { soundEngine } from '../audio/soundEngine';
import { progressionStore } from './progression';
import type {
  EnemyEntity,
  FloatingText,
  GameSnapshot,
  ParticleEntity,
  ProjectileEntity,
  TowerEntity,
} from './types';

interface PendingSpawn {
  time: number;
  type: EnemyType;
  pathIndex: 0 | 1;
  hpScale: number;
  speedScale: number;
}

interface ViewTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

const TOWER_SIZE_BY_LEVEL: Record<1 | 2 | 3, number> = {
  1: 72,
  2: 72,
  3: 72,
};

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private assets: GameAssets;
  private onSnapshot: (snap: GameSnapshot) => void;

  // Offscreen canvas for crisp silhouette hit-flash / frost tint
  private tintCanvas: HTMLCanvasElement;
  private tintCtx: CanvasRenderingContext2D;

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;

  private view: ViewTransform = { scale: 1, offsetX: 0, offsetY: 0, width: 1280, height: 720 };

  // Game state
  private screen: 'title' | 'playing' = 'title';
  private gold = INITIAL_GOLD;
  private lives = INITIAL_LIVES;
  private waveIndex = -1; // -1 before Wave 1 starts, 0..9 during/after waves
  private waveActive = false;
  private waveElapsed = 0;
  private pendingSpawns: PendingSpawn[] = [];
  private speed: 1 | 2 = 1;
  private paused = false;
  private outcome: 'none' | 'victory' | 'defeat' = 'none';

  private selectedStumpId: number | null = null;
  private hoveredStumpId: number | null = null;
  private previewUpgradeRange = false;

  private nextEntityId = 1;
  private towers: TowerEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private particles: ParticleEntity[] = [];
  private floatingTexts: FloatingText[] = [];
  private ambientMotes: ParticleEntity[] = [];

  private coreHitTimer = 0;
  private shakeTimer = 0;
  private waveBannerText = '';
  private waveBannerTimer = 0;
  private enemiesDefeated = 0;
  private totalDamageDealt = 0;
  private lastSnapshotEmit = 0;

  private pixelPaths: Vec2[][];
  private pixelStumps: { id: number; x: number; y: number }[];
  private acornPos: Vec2;

  constructor(
    canvas: HTMLCanvasElement,
    assets: GameAssets,
    onSnapshot: (snap: GameSnapshot) => void,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D context');
    this.ctx = ctx;
    this.assets = assets;
    this.onSnapshot = onSnapshot;

    this.tintCanvas = document.createElement('canvas');
    this.tintCanvas.width = 256;
    this.tintCanvas.height = 256;
    const tCtx = this.tintCanvas.getContext('2d');
    if (!tCtx) throw new Error('Could not initialize offscreen tint context');
    this.tintCtx = tCtx;

    this.pixelPaths = CHAPTER_1_PATHS.map((path) =>
      path.map((p) => ({ x: p.x * LOGICAL_WIDTH, y: p.y * LOGICAL_HEIGHT })),
    );
    this.pixelStumps = CHAPTER_1_STUMPS.map((s) => ({
      id: s.id,
      x: s.x * LOGICAL_WIDTH,
      y: s.y * LOGICAL_HEIGHT,
    }));
    this.acornPos = {
      x: ACORN_CORE_POS.x * LOGICAL_WIDTH,
      y: ACORN_CORE_POS.y * LOGICAL_HEIGHT,
    };

    this.initAmbientMotes();
    this.handleResize();
    this.bindPointerEvents();
  }

  private initAmbientMotes(): void {
    this.ambientMotes = [];
    // Soft warm dusk sunlight dust motes (pure soft light orbs, zero insects)
    for (let i = 0; i < 24; i++) {
      this.ambientMotes.push({
        kind: 'mote',
        x: Math.random() * LOGICAL_WIDTH,
        y: Math.random() * LOGICAL_HEIGHT,
        vx: -8 - Math.random() * 14,
        vy: -4 + Math.random() * 8,
        size: 2.2 + Math.random() * 3.4,
        rotation: Math.random() * Math.PI * 2,
        vRot: 0,
        life: Math.random() * 6,
        maxLife: 6,
        color: i % 2 === 0 ? '#FFE7A3' : '#FCA256',
      });
    }
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += rawDt;

      if (this.screen === 'playing' && !this.paused && this.outcome === 'none') {
        const simDt = rawDt * this.speed;
        this.update(simDt);
      } else {
        this.updateAmbient(rawDt);
      }

      this.render();

      if (now - this.lastSnapshotEmit > 120) {
        this.emitSnapshot();
        this.lastSnapshotEmit = now;
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public handleResize(): void {
    const parent = this.canvas.parentElement;
    const cssW = parent ? parent.clientWidth : window.innerWidth;
    const cssH = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.max(1, Math.floor(cssW * dpr));
    this.canvas.height = Math.max(1, Math.floor(cssH * dpr));
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;

    const isPortrait = cssH > cssW;
    if (isPortrait) {
      // §11 手機直屏大執（390×844 & 360×800 優先）：畫面上下分區＋戰鬥地圖直屏擴展
      const topReserved = 70; // Top HUD + Mission chapter banner
      const bottomReserved = 195; // Bottom Tactical Command Deck
      const availH = Math.max(240, cssH - topReserved - bottomReserved);
      // Scale map to comfortably fill width with ~10% edge breathing room, while fitting height
      const targetScaleW = cssW / 1120;
      const targetScaleH = availH / LOGICAL_HEIGHT;
      const scale = Math.min(targetScaleW, Math.max(cssW / LOGICAL_WIDTH, targetScaleH * 1.05));
      const targetCenterY = topReserved + availH * 0.5;

      this.view = {
        scale,
        offsetX: (cssW - LOGICAL_WIDTH * scale) * 0.5,
        offsetY: targetCenterY - (LOGICAL_HEIGHT * scale) * 0.5,
        width: cssW,
        height: cssH,
      };
    } else {
      // Landscape fit: fill viewport cleanly while guaranteeing all 12 stumps & bridges stay inside
      const scaleX = cssW / LOGICAL_WIDTH;
      const scaleY = cssH / LOGICAL_HEIGHT;
      const coverScale = Math.max(scaleX, scaleY);
      const containScale = Math.min(scaleX, scaleY);
      // Allow cover crop up to 11% margin (all stumps sit inside x:0.13..0.89, y:0.19..0.72)
      const maxSafeCover = containScale * 1.13;
      const scale = Math.min(coverScale, maxSafeCover);

      this.view = {
        scale,
        offsetX: (cssW - LOGICAL_WIDTH * scale) * 0.5,
        offsetY: (cssH - LOGICAL_HEIGHT * scale) * 0.5,
        width: cssW,
        height: cssH,
      };
    }
  }

  private screenToLogical(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.view.offsetX) / this.view.scale,
      y: (sy - this.view.offsetY) / this.view.scale,
    };
  }

  private findStumpAt(pt: Vec2): number | null {
    let bestId: number | null = null;
    let bestDist = 42;
    for (const s of this.pixelStumps) {
      const dx = pt.x - s.x;
      const dy = (pt.y - s.y) * 1.2;
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        bestId = s.id;
      }
    }
    return bestId;
  }

  private bindPointerEvents(): void {
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.screen !== 'playing') return;
      const pt = this.screenToLogical(e.clientX, e.clientY);
      const stumpId = this.findStumpAt(pt);
      this.hoveredStumpId = stumpId;
      this.canvas.style.cursor = stumpId !== null ? 'pointer' : 'default';
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'playing' || this.outcome !== 'none') return;
      soundEngine.unlock();
      const pt = this.screenToLogical(e.clientX, e.clientY);
      const stumpId = this.findStumpAt(pt);
      if (stumpId !== null) {
        this.selectedStumpId = this.selectedStumpId === stumpId ? null : stumpId;
        this.previewUpgradeRange = false;
        soundEngine.playWoodTap();
        this.emitSnapshot();
      } else if (this.selectedStumpId !== null) {
        this.selectedStumpId = null;
        this.previewUpgradeRange = false;
        this.emitSnapshot();
      }
    });
  }

  // Public actions called from UI
  public startChapter1(): void {
    soundEngine.unlock();
    soundEngine.playBgm('battle');
    this.screen = 'playing';
    this.resetLevel();
    this.emitSnapshot();
  }

  public exitToTitle(): void {
    soundEngine.playWoodTap();
    soundEngine.playBgm('title');
    this.screen = 'title';
    this.paused = false;
    this.selectedStumpId = null;
    this.emitSnapshot();
  }

  public resetLevel(): void {
    const tier = progressionStore.getTreehouseTier();
    this.gold = tier.startGold;
    this.lives = tier.maxLives;
    this.waveIndex = -1;
    this.waveActive = false;
    this.waveElapsed = 0;
    this.pendingSpawns = [];
    this.speed = 1;
    this.paused = false;
    this.outcome = 'none';
    this.selectedStumpId = null;
    this.previewUpgradeRange = false;
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.coreHitTimer = 0;
    this.shakeTimer = 0;
    this.enemiesDefeated = 0;
    this.totalDamageDealt = 0;
    this.waveBannerText = '第一章：黃昏森林 — 選擇樹樁起塔，準備迎戰！';
    this.waveBannerTimer = 3.2;
    this.emitSnapshot();
  }

  public startNextWave(): void {
    if (this.screen !== 'playing' || this.outcome !== 'none') return;
    if (this.waveActive) return;
    const nextIdx = this.waveIndex + 1;
    if (nextIdx >= CHAPTER_1_WAVES.length) return;

    soundEngine.unlock();
    soundEngine.playBuild();
    this.waveIndex = nextIdx;
    const waveDef = CHAPTER_1_WAVES[nextIdx];
    if (waveDef.isBossWave) {
      soundEngine.playBgm('boss');
    } else {
      soundEngine.playBgm('battle');
    }
    this.waveActive = true;
    this.waveElapsed = 0;
    this.pendingSpawns = [];

    for (const g of waveDef.groups) {
      for (let i = 0; i < g.count; i++) {
        this.pendingSpawns.push({
          time: g.delay + i * g.interval,
          type: g.type,
          pathIndex: g.pathIndex,
          hpScale: g.hpScale ?? 1,
          speedScale: g.speedScale ?? 1,
        });
      }
    }
    this.pendingSpawns.sort((a, b) => a.time - b.time);

    this.waveBannerText = waveDef.title;
    this.waveBannerTimer = waveDef.isBossWave ? 4.2 : 2.8;
    this.emitSnapshot();
  }

  public toggleSpeed(): void {
    soundEngine.playWoodTap();
    this.speed = this.speed === 1 ? 2 : 1;
    this.emitSnapshot();
  }

  public togglePause(forceState?: boolean): void {
    this.paused = forceState !== undefined ? forceState : !this.paused;
    this.emitSnapshot();
  }

  public setPreviewUpgradeRange(on: boolean): void {
    this.previewUpgradeRange = on;
  }

  public clearSelection(): void {
    this.selectedStumpId = null;
    this.previewUpgradeRange = false;
    this.emitSnapshot();
  }

  public selectStumpById(stumpId: number): void {
    this.selectedStumpId = stumpId;
    this.emitSnapshot();
  }

  public findFirstEmptyStumpId(): number | null {
    const occupied = new Set(this.towers.map((t) => t.stumpId));
    const s = this.pixelStumps.find((st) => !occupied.has(st.id));
    return s ? s.id : null;
  }

  public getStumpScreenPos(stumpId: number): Vec2 | null {
    const s = this.pixelStumps.find((st) => st.id === stumpId);
    if (!s) return null;
    return {
      x: this.view.offsetX + s.x * this.view.scale,
      y: this.view.offsetY + s.y * this.view.scale,
    };
  }

  public buildTower(type: TowerType): boolean {
    if (this.selectedStumpId === null) return false;
    if (this.towers.some((t) => t.stumpId === this.selectedStumpId)) return false;

    const cfg = TOWERS[type];
    const lv1 = cfg.levels[0];
    if (this.gold < lv1.cost) return false;

    const stump = this.pixelStumps.find((s) => s.id === this.selectedStumpId);
    if (!stump) return false;

    this.gold -= lv1.cost;
    const tower: TowerEntity = {
      id: this.nextEntityId++,
      stumpId: stump.id,
      type,
      level: 1,
      x: stump.x,
      y: stump.y,
      totalSpent: lv1.cost,
      cooldown: 0.15,
      facingLeft: stump.x > LOGICAL_WIDTH * 0.55,
      recoil: 0,
      muzzleFlash: 0,
      chargeTimer: 0,
      chargeTargetId: null,
      bobPhase: Math.random() * Math.PI * 2,
      kills: 0,
      totalDamage: 0,
      shotCount: 0,
    };
    this.towers.push(tower);
    soundEngine.playBuild();
    this.spawnBuildSparkles(stump.x, stump.y - 14, cfg.accentColor);
    this.floatingTexts.push({
      x: stump.x,
      y: stump.y - 44,
      vy: -32,
      text: `-${lv1.cost}金`,
      color: '#FFD046',
      life: 0.9,
      maxLife: 0.9,
      scale: 1,
    });
    this.selectedStumpId = null;
    this.emitSnapshot();
    return true;
  }

  public upgradeSelectedTower(): boolean {
    const tower = this.getSelectedTower();
    if (!tower || tower.level >= 3) return false;
    const nextLv = TOWERS[tower.type].levels[tower.level as 1 | 2];
    if (this.gold < nextLv.cost) return false;

    this.gold -= nextLv.cost;
    tower.level = (tower.level + 1) as 2 | 3;
    tower.totalSpent += nextLv.cost;
    this.previewUpgradeRange = false;
    soundEngine.playBuild();
    this.spawnBuildSparkles(tower.x, tower.y - 18, '#91D22F');
    this.floatingTexts.push({
      x: tower.x,
      y: tower.y - 52,
      vy: -36,
      text: `進化 Lv.${tower.level}！`,
      color: '#91D22F',
      life: 1.15,
      maxLife: 1.15,
      scale: 1.15,
    });
    this.emitSnapshot();
    return true;
  }

  public sellSelectedTower(): boolean {
    const tower = this.getSelectedTower();
    if (!tower) return false;
    const refundRate = progressionStore.getTreehouseTier().sellRefundRate;
    const refund = Math.round(tower.totalSpent * refundRate);
    this.gold += refund;
    this.towers = this.towers.filter((t) => t.id !== tower.id);
    this.selectedStumpId = null;
    this.previewUpgradeRange = false;
    soundEngine.playSell();
    this.spawnBuildSparkles(tower.x, tower.y - 12, '#FFD046');
    this.floatingTexts.push({
      x: tower.x,
      y: tower.y - 44,
      vy: -36,
      text: `+${refund}金`,
      color: '#FFD046',
      life: 1.0,
      maxLife: 1.0,
      scale: 1.1,
    });
    this.emitSnapshot();
    return true;
  }

  private getSelectedTower(): TowerEntity | null {
    if (this.selectedStumpId === null) return null;
    return this.towers.find((t) => t.stumpId === this.selectedStumpId) ?? null;
  }

  public getSnapshot(): GameSnapshot {
    const boss = this.enemies.find((e) => e.isBoss && !e.dead);
    const nextWave = CHAPTER_1_WAVES[this.waveIndex + 1];
    const tier = progressionStore.getTreehouseTier();
    const wavesCleared = this.waveActive ? Math.max(0, this.waveIndex) : Math.max(0, this.waveIndex + 1);
    return {
      screen: this.screen,
      gold: this.gold,
      lives: this.lives,
      maxLives: tier.maxLives,
      wave: Math.max(0, this.waveIndex + 1),
      totalWaves: CHAPTER_1_WAVES.length,
      waveActive: this.waveActive,
      waveTitle: this.waveIndex >= 0 ? CHAPTER_1_WAVES[this.waveIndex].title : '準備開戰',
      speed: this.speed,
      paused: this.paused,
      outcome: this.outcome,
      selectedStumpId: this.selectedStumpId,
      selectedTower: this.getSelectedTower(),
      bossHp: boss ? Math.max(0, Math.ceil(boss.hp)) : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      bossActive: Boolean(boss),
      enemiesDefeated: this.enemiesDefeated,
      totalDamageDealt: Math.round(this.totalDamageDealt),
      nextWaveHasFlank: Boolean(nextWave?.hasFlank),
      treehouseLevel: tier.level,
      sellRefundRate: tier.sellRefundRate,
      wavesCleared,
      towersCount: this.towers.length,
    };
  }

  private emitSnapshot(): void {
    this.onSnapshot(this.getSnapshot());
  }

  private updateAmbient(dt: number): void {
    for (const m of this.ambientMotes) {
      m.x += m.vx * dt;
      m.y += (m.vy + Math.sin(this.elapsed * 1.4 + m.rotation) * 6) * dt;
      m.life += dt;
      if (m.x < -20) m.x = LOGICAL_WIDTH + 20;
      if (m.y < -20) m.y = LOGICAL_HEIGHT + 20;
      if (m.y > LOGICAL_HEIGHT + 20) m.y = -20;
    }
  }

  private update(dt: number): void {
    this.updateAmbient(dt);

    if (this.coreHitTimer > 0) this.coreHitTimer = Math.max(0, this.coreHitTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.waveBannerTimer > 0) this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);

    // 1. Spawn enemies
    if (this.waveActive) {
      this.waveElapsed += dt;
      while (this.pendingSpawns.length > 0 && this.pendingSpawns[0].time <= this.waveElapsed) {
        const s = this.pendingSpawns.shift()!;
        this.spawnEnemy(s.type, s.pathIndex, s.hpScale, s.speedScale);
      }
    }

    // 2. Update enemies
    for (const enemy of this.enemies) {
      if (enemy.dead || enemy.reachedGoal) continue;
      if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      enemy.knockbackX *= Math.pow(0.001, dt);
      enemy.knockbackY *= Math.pow(0.001, dt);

      if (enemy.slowTimer > 0) {
        enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
        if (enemy.slowTimer <= 0) {
          enemy.slowFactor = 0;
          // Thaw shatter particles
          for (let i = 0; i < 4; i++) {
            const ang = Math.random() * Math.PI * 2;
            this.particles.push({
              kind: 'iceShard',
              x: enemy.x,
              y: enemy.y - enemy.scaleHeight * 0.4,
              vx: Math.cos(ang) * 45,
              vy: Math.sin(ang) * 45 - 15,
              size: 5,
              rotation: ang,
              vRot: 4,
              life: 0.32,
              maxLife: 0.32,
              color: '#8CCEEA',
              gravity: 90,
            });
          }
        }
      }

      const path = this.pixelPaths[enemy.pathIndex];
      const nextPt = path[enemy.waypointIndex + 1];
      if (!nextPt) {
        enemy.reachedGoal = true;
        this.onEnemyReachCore(enemy);
        continue;
      }

      const speed = enemy.baseSpeed * (1 - enemy.slowFactor);
      const dx = nextPt.x - enemy.x;
      const dy = nextPt.y - enemy.y;
      const dist = Math.hypot(dx, dy);
      const step = speed * dt;
      // Tie stride/wheel phase directly to actual distance moved (zero sliding, slows proportionally when frozen)
      const strideRate = enemy.type === 'fast' ? 0.16 : enemy.isBoss ? 0.095 : 0.13;
      enemy.walkPhase += step * strideRate;

      if (Math.abs(dx) > 1.5) {
        enemy.facingLeft = dx < 0;
      }

      if (step >= dist) {
        enemy.x = nextPt.x;
        enemy.y = nextPt.y;
        enemy.progress += dist;
        enemy.waypointIndex++;
        if (enemy.waypointIndex >= path.length - 1) {
          enemy.reachedGoal = true;
          this.onEnemyReachCore(enemy);
        }
      } else {
        enemy.x += (dx / dist) * step;
        enemy.y += (dy / dist) * step;
        enemy.progress += step;
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead && !e.reachedGoal);

    // 3. Update towers & firing / charging
    for (const tower of this.towers) {
      tower.bobPhase += dt * 3.0;
      if (tower.recoil > 0) tower.recoil = Math.max(0, tower.recoil - dt * 4.5);
      if (tower.muzzleFlash > 0) tower.muzzleFlash = Math.max(0, tower.muzzleFlash - dt * 7.5);
      if (tower.cooldown > 0) tower.cooldown = Math.max(0, tower.cooldown - dt);

      const stats = progressionStore.getEffectiveTowerStats(tower.type, tower.level);

      // Rabbit pre-fire charge state
      if (tower.type === 'rabbit' && tower.chargeTimer > 0) {
        tower.chargeTimer -= dt;
        const target = this.enemies.find((e) => e.id === tower.chargeTargetId && !e.dead) ?? this.findTarget(tower, stats.range);
        if (target) {
          tower.facingLeft = target.x < tower.x;
          tower.chargeTargetId = target.id;
          // Inward swirling blossom charge particles
          if (Math.random() < 0.45) {
            const ang = Math.random() * Math.PI * 2;
            const muzzle = this.getMuzzlePos(tower);
            this.particles.push({
              kind: 'petal',
              x: muzzle.x + Math.cos(ang) * 26,
              y: muzzle.y + Math.sin(ang) * 26,
              vx: -Math.cos(ang) * 62,
              vy: -Math.sin(ang) * 62,
              size: 5 + Math.random() * 3,
              rotation: ang,
              vRot: 6,
              life: 0.28,
              maxLife: 0.28,
              color: '#FFB7C5',
            });
          }
          if (tower.chargeTimer <= 0) {
            this.fireTower(tower, target);
            tower.chargeTargetId = null;
          }
        } else {
          tower.chargeTimer = 0;
          tower.chargeTargetId = null;
        }
        continue;
      }

      if (tower.cooldown <= 0) {
        const target = this.findTarget(tower, stats.range);
        if (target) {
          tower.facingLeft = target.x < tower.x;
          if (tower.type === 'rabbit' && stats.chargeTime > 0) {
            tower.chargeTimer = stats.chargeTime;
            tower.chargeTargetId = target.id;
          } else {
            this.fireTower(tower, target);
          }
        }
      }
    }

    // 4. Update projectiles
    for (const proj of this.projectiles) {
      const target = this.enemies.find((e) => e.id === proj.targetId && !e.dead);
      if (target) {
        proj.targetX = target.x;
        proj.targetY = target.y - target.scaleHeight * 0.42;
      }

      proj.progress += dt / proj.duration;
      proj.spin += dt * 16;

      const t = Math.min(1, proj.progress);
      // Curved arc for Red Panda leaf blade & Rabbit heavy blossom shell
      const arcHeight = proj.towerType === 'redpanda' ? 38 : proj.towerType === 'rabbit' ? 28 : 0;
      const nx = proj.startX + (proj.targetX - proj.startX) * t;
      const ny = proj.startY + (proj.targetY - proj.startY) * t - Math.sin(t * Math.PI) * arcHeight;
      proj.angle = Math.atan2(ny - proj.y, nx - proj.x);
      proj.x = nx;
      proj.y = ny;

      proj.trail.push({ x: proj.x, y: proj.y });
      if (proj.trail.length > 8) proj.trail.shift();

      if (proj.progress >= 1) {
        this.onProjectileImpact(proj);
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.progress < 1);

    // 5. Update particles
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.gravity) p.vy += p.gravity * dt;
      p.rotation += p.vRot * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    // 6. Update floating texts
    for (const ft of this.floatingTexts) {
      ft.y += ft.vy * dt;
      ft.life -= dt;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);

    // 7. Check wave completion / victory
    if (this.waveActive && this.pendingSpawns.length === 0 && this.enemies.length === 0) {
      this.waveActive = false;
      const waveDef = CHAPTER_1_WAVES[this.waveIndex];
      const tier = progressionStore.getTreehouseTier();
      const waveBonus = Math.round(waveDef.bonusGold * (1 + tier.waveBonusPct));
      this.gold += waveBonus;
      this.floatingTexts.push({
        x: this.acornPos.x,
        y: this.acornPos.y - 36,
        vy: -26,
        text: `波次守住！+${waveBonus}金`,
        color: '#FFD046',
        life: 1.6,
        maxLife: 1.6,
        scale: 1.25,
      });

      if (this.waveIndex >= CHAPTER_1_WAVES.length - 1 && this.lives > 0) {
        this.outcome = 'victory';
        this.selectedStumpId = null;
        soundEngine.playFanfare(true);
        soundEngine.playBgm('title');
      } else {
        soundEngine.playSell();
        const nextWave = CHAPTER_1_WAVES[this.waveIndex + 1];
        if (nextWave?.hasFlank && !waveDef.hasFlank) {
          this.waveBannerText = '⚠️ 警報：下一波機械人會由右路木橋夾擊！';
          this.waveBannerTimer = 3.8;
        }
      }
      this.emitSnapshot();
    }
  }

  private spawnEnemy(type: EnemyType, pathIndex: 0 | 1, hpScale: number, speedScale: number): void {
    const cfg = ENEMIES[type];
    const start = this.pixelPaths[pathIndex][0];
    const maxHp = Math.round(cfg.hp * hpScale);
    this.enemies.push({
      id: this.nextEntityId++,
      type,
      pathIndex,
      waypointIndex: 0,
      x: start.x,
      y: start.y,
      hp: maxHp,
      maxHp,
      baseSpeed: cfg.speed * speedScale,
      reward: cfg.reward,
      coreDamage: cfg.coreDamage,
      isArmored: cfg.isArmored,
      isBoss: cfg.isBoss,
      scaleHeight: cfg.scaleHeight,
      facingLeft: pathIndex === 1,
      walkPhase: Math.random() * Math.PI * 2,
      slowTimer: 0,
      slowFactor: 0,
      hitFlash: 0,
      knockbackX: 0,
      knockbackY: 0,
      progress: 0,
      dead: false,
      reachedGoal: false,
    });
  }

  private onEnemyReachCore(enemy: EnemyEntity): void {
    this.lives = Math.max(0, this.lives - enemy.coreDamage);
    this.coreHitTimer = 0.65;
    this.shakeTimer = 0.32;
    soundEngine.playCoreHit();

    this.floatingTexts.push({
      x: this.acornPos.x,
      y: this.acornPos.y - 20,
      vy: -38,
      text: `-${enemy.coreDamage} 橡果核心`,
      color: '#F24A2C',
      life: 1.3,
      maxLife: 1.3,
      scale: 1.2,
    });

    if (this.lives <= 0 && this.outcome === 'none') {
      this.outcome = 'defeat';
      this.selectedStumpId = null;
      soundEngine.playFanfare(false);
      soundEngine.playBgm('title');
    }
    this.emitSnapshot();
  }

  private findTarget(tower: TowerEntity, range: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    for (const e of this.enemies) {
      if (e.dead || e.reachedGoal) continue;
      const d = Math.hypot(e.x - tower.x, e.y - tower.y);
      if (d <= range) {
        // Prefer furthest along the path (classic TD "First" targeting)
        if (!best || e.progress > best.progress) {
          best = e;
        }
      }
    }
    return best;
  }

  private getMuzzlePos(tower: TowerEntity): Vec2 {
    const dir = tower.facingLeft ? -1 : 1;
    const size = TOWER_SIZE_BY_LEVEL[tower.level];
    return {
      x: tower.x + dir * (size * 0.34),
      y: tower.y - size * 0.42,
    };
  }

  private fireTower(tower: TowerEntity, target: EnemyEntity): void {
    const stats = progressionStore.getEffectiveTowerStats(tower.type, tower.level);
    tower.cooldown = 1 / stats.fireRate;
    tower.recoil = tower.type === 'rabbit' ? 1.0 : 0.72;
    tower.muzzleFlash = 1.0;
    tower.shotCount++;

    const muzzle = this.getMuzzlePos(tower);
    const tx = target.x;
    const ty = target.y - target.scaleHeight * 0.42;
    const dist = Math.max(24, Math.hypot(tx - muzzle.x, ty - muzzle.y));

    const speed =
      tower.type === 'hamster'
        ? 640
        : tower.type === 'penguin'
          ? 560
          : tower.type === 'redpanda'
            ? 430
            : 520;
    const isCrit = stats.critChance > 0 && Math.random() < stats.critChance;
    const damage = Math.round(stats.damage * (isCrit ? 1.6 : 1));

    this.projectiles.push({
      id: this.nextEntityId++,
      towerType: tower.type,
      level: tower.level,
      x: muzzle.x,
      y: muzzle.y,
      startX: muzzle.x,
      startY: muzzle.y,
      targetX: tx,
      targetY: ty,
      targetId: target.id,
      speed,
      progress: 0,
      duration: Math.max(0.12, dist / speed),
      damage,
      splashRadius: stats.splashRadius,
      slowPercent: stats.slowPercent,
      slowDuration: stats.slowDuration,
      armorBonus: stats.armorBonus,
      isCrit,
      angle: Math.atan2(ty - muzzle.y, tx - muzzle.x),
      spin: 0,
      trail: [{ x: muzzle.x, y: muzzle.y }],
    });

    soundEngine.playShoot(tower.type);

    // Muzzle VFX per tower
    if (tower.type === 'hamster') {
      this.particles.push({
        kind: 'muzzleStar',
        x: muzzle.x,
        y: muzzle.y,
        vx: 0,
        vy: 0,
        size: 16 + tower.level * 3,
        rotation: Math.random() * Math.PI,
        vRot: 0,
        life: 0.12,
        maxLife: 0.12,
        color: '#FFD046',
        accent: '#FA9E32',
      });
      for (let i = 0; i < 4; i++) {
        const spread = Math.atan2(ty - muzzle.y, tx - muzzle.x) + (Math.random() - 0.5) * 0.7;
        const spd = 70 + Math.random() * 80;
        this.particles.push({
          kind: 'spark',
          x: muzzle.x,
          y: muzzle.y,
          vx: Math.cos(spread) * spd,
          vy: Math.sin(spread) * spd,
          size: 3.5,
          rotation: spread,
          vRot: 0,
          life: 0.2,
          maxLife: 0.2,
          color: '#FFE599',
        });
      }
    } else if (tower.type === 'penguin') {
      for (let i = 0; i < 5; i++) {
        const ang = Math.random() * Math.PI * 2;
        this.particles.push({
          kind: 'iceShard',
          x: muzzle.x,
          y: muzzle.y,
          vx: Math.cos(ang) * 55,
          vy: Math.sin(ang) * 55,
          size: 5,
          rotation: ang,
          vRot: 5,
          life: 0.24,
          maxLife: 0.24,
          color: '#B8ECFF',
        });
      }
    } else if (tower.type === 'rabbit') {
      // Dramatic blossom muzzle ring
      this.particles.push({
        kind: 'shockwave',
        x: muzzle.x,
        y: muzzle.y,
        vx: 0,
        vy: 0,
        size: 26,
        rotation: 0,
        vRot: 0,
        life: 0.22,
        maxLife: 0.22,
        color: '#FFB7C5',
      });
    }
  }

  private onProjectileImpact(proj: ProjectileEntity): void {
    const ix = proj.targetX;
    const iy = proj.targetY;
    const hitDirX = Math.cos(proj.angle);
    const hitDirY = Math.sin(proj.angle);

    const applyToEnemy = (enemy: EnemyEntity, dmgMult: number) => {
      if (enemy.dead) return;
      let dmg = proj.damage * dmgMult;
      if (enemy.isArmored && proj.armorBonus > 0) {
        dmg *= 1 + proj.armorBonus;
      }
      const finalDmg = Math.max(1, Math.round(dmg));
      enemy.hp -= finalDmg;
      this.totalDamageDealt += finalDmg;
      enemy.hitFlash = 0.085;

      // Subtle physical knockback jolt (smaller on boss)
      const kb = enemy.isBoss ? 2.2 : 6.5;
      enemy.knockbackX = hitDirX * kb;
      enemy.knockbackY = hitDirY * kb;

      // Apply Penguin slow
      if (proj.slowPercent > 0) {
        enemy.slowFactor = Math.max(enemy.slowFactor, proj.slowPercent);
        enemy.slowTimer = Math.max(enemy.slowTimer, proj.slowDuration);
      }

      // Floating damage text for crits, heavy hits, or boss
      if (proj.isCrit || finalDmg >= 55 || enemy.isBoss) {
        this.floatingTexts.push({
          x: enemy.x + (Math.random() - 0.5) * 16,
          y: enemy.y - enemy.scaleHeight - 4,
          vy: -34,
          text: proj.isCrit ? `${finalDmg}!` : `${finalDmg}`,
          color: proj.isCrit ? '#FFD046' : proj.towerType === 'rabbit' ? '#FFE4EC' : '#FFF7E6',
          life: 0.65,
          maxLife: 0.65,
          scale: proj.isCrit ? 1.15 : 0.92,
        });
      }

      if (enemy.hp <= 0) {
        this.killEnemy(enemy);
      }
    };

    if (proj.splashRadius > 0) {
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - ix, e.y - e.scaleHeight * 0.42 - iy);
        if (d <= proj.splashRadius + (e.isBoss ? 24 : 10)) {
          const falloff = e.id === proj.targetId ? 1.0 : 0.85;
          applyToEnemy(e, falloff);
        }
      }
    } else {
      const target = this.enemies.find((e) => e.id === proj.targetId && !e.dead);
      if (target) applyToEnemy(target, 1.0);
    }

    // Impact VFX per tower
    if (proj.towerType === 'hamster') {
      for (let i = 0; i < (proj.isCrit ? 10 : 6); i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 50 + Math.random() * 90;
        this.particles.push({
          kind: 'spark',
          x: ix,
          y: iy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: proj.isCrit ? 5 : 3.5,
          rotation: ang,
          vRot: 0,
          life: 0.28,
          maxLife: 0.28,
          color: proj.isCrit ? '#FFD046' : '#FA9E32',
        });
      }
    } else if (proj.towerType === 'penguin') {
      this.particles.push({
        kind: 'shockwave',
        x: ix,
        y: iy,
        vx: 0,
        vy: 0,
        size: Math.max(38, proj.splashRadius),
        rotation: 0,
        vRot: 0,
        life: 0.28,
        maxLife: 0.28,
        color: '#8CCEEA',
      });
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 55 + Math.random() * 75;
        this.particles.push({
          kind: 'iceShard',
          x: ix,
          y: iy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          size: 6 + Math.random() * 4,
          rotation: ang,
          vRot: (Math.random() - 0.5) * 10,
          life: 0.42,
          maxLife: 0.42,
          color: i % 2 === 0 ? '#B8ECFF' : '#63B8E0',
          gravity: 120,
        });
      }
    } else if (proj.towerType === 'redpanda') {
      this.particles.push({
        kind: 'shockwave',
        x: ix,
        y: iy,
        vx: 0,
        vy: 0,
        size: proj.splashRadius,
        rotation: 0,
        vRot: 0,
        life: 0.32,
        maxLife: 0.32,
        color: '#91D22F',
      });
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 65 + Math.random() * 95;
        this.particles.push({
          kind: 'leaf',
          x: ix,
          y: iy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 25,
          size: 8 + Math.random() * 5,
          rotation: ang,
          vRot: (Math.random() - 0.5) * 12,
          life: 0.58,
          maxLife: 0.58,
          color: i % 3 === 0 ? '#E8AC6A' : '#8AAB37',
          gravity: 85,
        });
      }
    } else if (proj.towerType === 'rabbit') {
      // Blooming sakura blossom shockwave + petals!
      this.particles.push({
        kind: 'shockwave',
        x: ix,
        y: iy,
        vx: 0,
        vy: 0,
        size: proj.splashRadius * 1.05,
        rotation: 0,
        vRot: 0,
        life: 0.42,
        maxLife: 0.42,
        color: '#FFB7C5',
        accent: '#FFD046',
      });
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
        const spd = 75 + Math.random() * 110;
        this.particles.push({
          kind: 'petal',
          x: ix,
          y: iy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          size: 8 + Math.random() * 5,
          rotation: ang,
          vRot: (Math.random() - 0.5) * 10,
          life: 0.68,
          maxLife: 0.68,
          color: i % 3 === 0 ? '#FFF0F5' : '#FFA6BC',
          gravity: 75,
        });
      }
    }
  }

  private killEnemy(enemy: EnemyEntity): void {
    enemy.dead = true;
    this.gold += enemy.reward;
    this.enemiesDefeated++;
    soundEngine.playEnemyDeath(enemy.isBoss);

    const cx = enemy.x;
    const cy = enemy.y - enemy.scaleHeight * 0.45;

    // Popping brass wind-up key from Sheet B!
    const keyCount = enemy.isBoss ? 3 : 1;
    for (let k = 0; k < keyCount; k++) {
      this.particles.push({
        kind: 'windupKey',
        x: cx + (k - (keyCount - 1) * 0.5) * 18,
        y: cy - 8,
        vx: (Math.random() - 0.5) * 110,
        vy: -155 - Math.random() * 65,
        size: enemy.isBoss ? 34 : 22,
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() > 0.5 ? 1 : -1) * 11,
        life: 0.95,
        maxLife: 0.95,
        color: '#C8713A',
        gravity: 340,
      });
    }

    // Scattered brass & teal gear fragments
    const gearCount = enemy.isBoss ? 18 : 7;
    for (let i = 0; i < gearCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * (enemy.isBoss ? 160 : 95);
      this.particles.push({
        kind: 'gear',
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        size: 6 + Math.random() * (enemy.isBoss ? 7 : 4),
        rotation: ang,
        vRot: (Math.random() - 0.5) * 14,
        life: 0.65 + Math.random() * 0.25,
        maxLife: 0.9,
        color: i % 2 === 0 ? '#C8713A' : '#1D625D',
        gravity: 260,
      });
    }

    this.floatingTexts.push({
      x: cx,
      y: cy - 12,
      vy: -36,
      text: `+${enemy.reward}金`,
      color: '#FFD046',
      life: 0.95,
      maxLife: 0.95,
      scale: enemy.isBoss ? 1.45 : 1.0,
    });
  }

  private spawnBuildSparkles(x: number, y: number, color: string): void {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      this.particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(ang) * 75,
        vy: Math.sin(ang) * 55 - 30,
        size: 5,
        rotation: ang,
        vRot: 0,
        life: 0.45,
        maxLife: 0.45,
        color,
        gravity: 90,
      });
    }
  }

  private renderAtmosphericBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const isPortrait = h > w;
    // 1. Lush Dusk Forest Gradient (Warm twilight to deep earth)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#101C14');
    bgGrad.addColorStop(0.2, '#182C1E');
    bgGrad.addColorStop(0.5, '#223B2A');
    bgGrad.addColorStop(0.8, '#1A2E20');
    bgGrad.addColorStop(1, '#0F1A12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (isPortrait) {
      const mapTop = this.view.offsetY;
      const mapBottom = this.view.offsetY + LOGICAL_HEIGHT * this.view.scale;
      const mapLeft = this.view.offsetX;
      const mapW = LOGICAL_WIDTH * this.view.scale;

      // 2. Upper Canopy Atmosphere (Dusk sky, canopy silhouettes, hanging vines)
      if (mapTop > 0) {
        // Twilight sky gradient in canopy
        const skyGrad = ctx.createRadialGradient(w * 0.5, mapTop * 0.3, 10, w * 0.5, mapTop * 0.3, w * 0.7);
        skyGrad.addColorStop(0, 'rgba(245, 170, 75, 0.12)');
        skyGrad.addColorStop(0.6, 'rgba(70, 110, 80, 0.08)');
        skyGrad.addColorStop(1, 'rgba(16, 28, 20, 0)');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, w, mapTop);

        // Canopy leaf foliage silhouettes draping from top
        ctx.fillStyle = '#0C160F';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, mapTop * 0.45);
        ctx.bezierCurveTo(w * 0.85, mapTop * 0.75, w * 0.7, mapTop * 0.3, w * 0.5, mapTop * 0.55);
        ctx.bezierCurveTo(w * 0.3, mapTop * 0.8, w * 0.15, mapTop * 0.35, 0, mapTop * 0.5);
        ctx.closePath();
        ctx.fill();

        // Hanging vine threads with tiny leaves
        ctx.strokeStyle = 'rgba(40, 75, 50, 0.65)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(w * 0.2, 0);
        ctx.quadraticCurveTo(w * 0.22, mapTop * 0.5, w * 0.18, mapTop * 0.75);
        ctx.moveTo(w * 0.82, 0);
        ctx.quadraticCurveTo(w * 0.8, mapTop * 0.45, w * 0.84, mapTop * 0.7);
        ctx.stroke();
      }

      // 3. Lower Woodland Ground Atmosphere (Moss, grass clusters, glowing mushrooms)
      if (mapBottom < h) {
        const floorH = h - mapBottom;
        // Deep mossy gradient
        const floorGrad = ctx.createLinearGradient(0, mapBottom, 0, h);
        floorGrad.addColorStop(0, '#1A2E20');
        floorGrad.addColorStop(0.3, '#142419');
        floorGrad.addColorStop(1, '#0C150F');
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, mapBottom, w, floorH);

        // Decorative woodland moss mounds
        ctx.fillStyle = '#1B3523';
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, mapBottom + floorH * 0.35);
        ctx.quadraticCurveTo(w * 0.25, mapBottom + floorH * 0.15, w * 0.5, mapBottom + floorH * 0.3);
        ctx.quadraticCurveTo(w * 0.75, mapBottom + floorH * 0.45, w, mapBottom + floorH * 0.25);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        // Glowing mushrooms & crystal hints
        const drawMushroom = (mx: number, my: number, color: string, glow: string) => {
          const mGlow = ctx.createRadialGradient(mx, my, 2, mx, my, 14);
          mGlow.addColorStop(0, glow);
          mGlow.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = mGlow;
          ctx.beginPath();
          ctx.arc(mx, my, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#E8DEC4';
          ctx.fillRect(mx - 1.5, my, 3, 7);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.ellipse(mx, my, 6, 4, 0, Math.PI, 0);
          ctx.fill();
        };

        drawMushroom(w * 0.14, mapBottom + floorH * 0.38, '#F59E32', 'rgba(245, 158, 50, 0.35)');
        drawMushroom(w * 0.22, mapBottom + floorH * 0.45, '#38D9A9', 'rgba(56, 217, 169, 0.3)');
        drawMushroom(w * 0.85, mapBottom + floorH * 0.32, '#F59E32', 'rgba(245, 158, 50, 0.35)');
      }

      // 4. Tactical Map Frame Border (Style D Hand-carved Wood & Stitch boundary)
      ctx.save();
      ctx.strokeStyle = '#4A3018';
      ctx.lineWidth = 3;
      ctx.strokeRect(mapLeft - 1, mapTop - 1, mapW + 2, LOGICAL_HEIGHT * this.view.scale + 2);
      ctx.strokeStyle = '#D9A441';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(mapLeft + 1, mapTop + 1, mapW - 2, LOGICAL_HEIGHT * this.view.scale - 2);
      ctx.setLineDash([]);
      // Corner brass rivets
      ctx.fillStyle = '#F5C542';
      const corners = [
        { x: mapLeft + 4, y: mapTop + 4 },
        { x: mapLeft + mapW - 4, y: mapTop + 4 },
        { x: mapLeft + 4, y: mapBottom - 4 },
        { x: mapLeft + mapW - 4, y: mapBottom - 4 },
      ];
      for (const c of corners) {
        ctx.beginPath();
        ctx.arc(c.x, c.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ==================== RENDERING ====================
  private render(): void {
    const ctx = this.ctx;
    const dpr = this.canvas.width / Math.max(1, this.view.width);

    ctx.save();
    ctx.scale(dpr, dpr);
    this.renderAtmosphericBackground(ctx, this.view.width, this.view.height);

    // Subtle camera shake on core impact
    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      const mag = this.shakeTimer * 14;
      sx = (Math.random() - 0.5) * mag;
      sy = (Math.random() - 0.5) * mag;
    }

    ctx.translate(this.view.offsetX + sx, this.view.offsetY + sy);
    ctx.scale(this.view.scale, this.view.scale);

    // 1. Hand-painted Chapter 1 Dusk Forest map (Design Sheet C)
    ctx.drawImage(this.assets.mapForest, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // 2. Animated Acorn Core aura (pulses warmly, flashes red-orange on hit)
    this.renderAcornCoreGlow(ctx);

    // 3. Entrance chevrons before/between waves so player clearly reads attack routes
    if (!this.waveActive && this.screen === 'playing' && this.outcome === 'none') {
      this.renderEntranceHints(ctx);
    }

    // 4. Interactive tree stump highlights & selected tower range circle
    if (this.screen === 'playing') {
      this.renderStumpIndicators(ctx);
      this.renderSelectedRange(ctx);
    }

    // 5. Depth-sorted Towers + Enemies (Y-sorted so perspective feels naturally 2.5D!)
    type DrawItem = { y: number; draw: () => void };
    const drawList: DrawItem[] = [];

    for (const tower of this.towers) {
      drawList.push({ y: tower.y, draw: () => this.renderTower(ctx, tower) });
    }
    for (const enemy of this.enemies) {
      drawList.push({ y: enemy.y, draw: () => this.renderEnemy(ctx, enemy) });
    }
    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // 6. Projectiles
    for (const proj of this.projectiles) {
      this.renderProjectile(ctx, proj);
    }

    // 7. Particles (sparks, ice shards, leaves, sakura petals, brass gears, flying windup keys!)
    for (const p of this.particles) {
      this.renderParticle(ctx, p);
    }

    // 8. Ambient warm dusk sunlight motes
    this.renderAmbientMotes(ctx);

    // 9. Floating combat & gold text
    this.renderFloatingTexts(ctx);

    // 10. Center storybook wave notification banner (non-blocking)
    if (this.waveBannerTimer > 0 && this.screen === 'playing') {
      this.renderWaveBanner(ctx);
    }

    ctx.restore();
  }

  private renderAcornCoreGlow(ctx: CanvasRenderingContext2D): void {
    const tier = progressionStore.getTreehouseTier();
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 3.1);
    const isHit = this.coreHitTimer > 0;
    const baseRadius = tier.level === 3 ? 86 : tier.level === 2 ? 70 : 56;
    const radius = isHit ? 88 + pulse * 14 : baseRadius + pulse * 12;
    const grad = ctx.createRadialGradient(
      this.acornPos.x,
      this.acornPos.y,
      6,
      this.acornPos.x,
      this.acornPos.y,
      radius,
    );
    if (isHit) {
      grad.addColorStop(0, 'rgba(242, 74, 44, 0.75)');
      grad.addColorStop(0.5, 'rgba(255, 160, 50, 0.36)');
      grad.addColorStop(1, 'rgba(242, 74, 44, 0)');
    } else if (tier.level === 3) {
      grad.addColorStop(0, `rgba(255, 245, 168, ${0.65 + pulse * 0.2})`);
      grad.addColorStop(0.45, `rgba(255, 188, 56, ${0.34 + pulse * 0.14})`);
      grad.addColorStop(1, 'rgba(245, 145, 21, 0)');
    } else {
      grad.addColorStop(0, `rgba(255, 224, 110, ${0.44 + pulse * 0.18})`);
      grad.addColorStop(0.55, `rgba(245, 145, 21, ${0.18 + pulse * 0.1})`);
      grad.addColorStop(1, 'rgba(245, 145, 21, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(this.acornPos.x, this.acornPos.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Lv.2+ Reinforced Treehouse: extra warm watchtower lantern glows + fluttering storybook banners
    if (tier.level >= 2) {
      const lanterns = [
        { x: 0.61 * LOGICAL_WIDTH, y: 0.18 * LOGICAL_HEIGHT },
        { x: 0.735 * LOGICAL_WIDTH, y: 0.20 * LOGICAL_HEIGHT },
        { x: 0.605 * LOGICAL_WIDTH, y: 0.38 * LOGICAL_HEIGHT },
      ];
      for (let i = 0; i < lanterns.length; i++) {
        const l = lanterns[i];
        const lp = 0.6 + 0.4 * Math.sin(this.elapsed * 4 + i * 1.7);
        const lg = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, 24 + lp * 6);
        lg.addColorStop(0, `rgba(255, 232, 130, ${0.62 * lp})`);
        lg.addColorStop(1, 'rgba(255, 170, 45, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(l.x, l.y, 30, 0, Math.PI * 2);
        ctx.fill();
      }
      // Grounded wooden flagpoles bolted onto balcony railings (zero floating pennants)
      const sway = Math.sin(this.elapsed * 3.0) * 2.8;
      const drawMountedFlag = (poleX: number, baseY: number, col: string) => {
        const poleTop = baseY - 34;
        ctx.save();
        // Wooden flagpole shaft anchored to balcony post
        ctx.strokeStyle = '#3E3429';
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(poleX, baseY);
        ctx.lineTo(poleX, poleTop);
        ctx.stroke();

        ctx.strokeStyle = '#B96423';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(poleX, baseY);
        ctx.lineTo(poleX, poleTop);
        ctx.stroke();

        // Wooden finial knob at top of pole
        ctx.fillStyle = '#FFD046';
        ctx.strokeStyle = '#3E3429';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(poleX, poleTop - 2, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Flag cloth attached cleanly to right side of pole
        ctx.fillStyle = col;
        ctx.strokeStyle = '#3E3429';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(poleX + 1, poleTop + 2);
        ctx.lineTo(poleX + 20, poleTop + 5 + sway * 0.6);
        ctx.lineTo(poleX + 15, poleTop + 11 + sway * 0.5);
        ctx.lineTo(poleX + 20, poleTop + 17 + sway * 0.7);
        ctx.lineTo(poleX + 1, poleTop + 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };
      drawMountedFlag(0.625 * LOGICAL_WIDTH, 0.285 * LOGICAL_HEIGHT, '#FA9E32');
      drawMountedFlag(0.722 * LOGICAL_WIDTH, 0.29 * LOGICAL_HEIGHT, '#8AAB37');
    }

    // Lv.3 Grand Sanctuary Fortress: twin glowing mint & amethyst crystal beacons + orbiting golden light motes
    if (tier.level >= 3) {
      const beacons = [
        { x: 0.618 * LOGICAL_WIDTH, y: 0.422 * LOGICAL_HEIGHT, c1: 'rgba(11, 224, 132, 0.65)', c2: 'rgba(11, 224, 132, 0)' },
        { x: 0.706 * LOGICAL_WIDTH, y: 0.415 * LOGICAL_HEIGHT, c1: 'rgba(199, 125, 255, 0.65)', c2: 'rgba(199, 125, 255, 0)' },
      ];
      for (const b of beacons) {
        const bg = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, 34 + pulse * 8);
        bg.addColorStop(0, b.c1);
        bg.addColorStop(1, b.c2);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 42, 0, Math.PI * 2);
        ctx.fill();
      }
      // Orbiting golden sanctuary sparkles around acorn core
      for (let i = 0; i < 6; i++) {
        const ang = this.elapsed * 1.3 + (i * Math.PI * 2) / 6;
        const ox = this.acornPos.x + Math.cos(ang) * 34;
        const oy = this.acornPos.y + Math.sin(ang) * 20;
        ctx.save();
        ctx.fillStyle = '#FFF6B8';
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(this.elapsed * 5 + i);
        ctx.beginPath();
        ctx.arc(ox, oy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private renderEntranceHints(ctx: CanvasRenderingContext2D): void {
    const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 4.2);
    const drawMarker = (x: number, y: number, angle: number, color: string, label: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.globalAlpha = 0.65 + pulse * 0.35;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#3E3429';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, -11);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-10, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = '700 13px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#3E3429';
      ctx.fillStyle = '#FFF7E6';
      ctx.strokeText(label, x, y - 20);
      ctx.fillText(label, x, y - 20);
      ctx.restore();
    };

    const p0 = this.pixelPaths[0][0];
    const p1 = this.pixelPaths[0][1];
    drawMarker(p0.x + 12, p0.y - 6, Math.atan2(p1.y - p0.y, p1.x - p0.x), '#FFD046', '敵軍登陸口');

    const nextWave = CHAPTER_1_WAVES[this.waveIndex + 1];
    if (nextWave?.hasFlank) {
      const f0 = this.pixelPaths[1][0];
      const f1 = this.pixelPaths[1][1];
      drawMarker(f0.x - 42, f0.y - 8, Math.atan2(f1.y - f0.y, f1.x - f0.x), '#F24A2C', '右路奇襲！');
    }
  }

  private renderStumpIndicators(ctx: CanvasRenderingContext2D): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 3.8);
    for (const s of this.pixelStumps) {
      const occupied = this.towers.some((t) => t.stumpId === s.id);
      const isSelected = this.selectedStumpId === s.id;
      const isHovered = this.hoveredStumpId === s.id;

      if (!occupied) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, isSelected ? 34 : 29, isSelected ? 22 : 19, 0, 0, Math.PI * 2);
        if (isSelected) {
          ctx.fillStyle = 'rgba(255, 208, 70, 0.34)';
          ctx.fill();
          ctx.strokeStyle = '#FFD046';
          ctx.lineWidth = 3.2;
          ctx.stroke();
        } else if (isHovered) {
          ctx.fillStyle = 'rgba(252, 221, 170, 0.28)';
          ctx.fill();
          ctx.strokeStyle = '#FCE8C6';
          ctx.lineWidth = 2.4;
          ctx.stroke();
        } else {
          ctx.strokeStyle = `rgba(255, 232, 165, ${0.28 + pulse * 0.22})`;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 5]);
          ctx.stroke();
        }
        ctx.restore();
      } else if (isSelected || isHovered) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + 4, 34, 21, 0, 0, Math.PI * 2);
        ctx.strokeStyle = isSelected ? '#FFD046' : 'rgba(255, 236, 179, 0.75)';
        ctx.lineWidth = isSelected ? 3 : 2;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private renderSelectedRange(ctx: CanvasRenderingContext2D): void {
    const tower = this.getSelectedTower();
    if (!tower) return;
    const stats = progressionStore.getEffectiveTowerStats(tower.type, tower.level);

    ctx.save();
    // Current range
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, stats.range, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(252, 221, 170, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 208, 70, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([8, 6]);
    ctx.stroke();

    // Preview upgraded range if hovering upgrade button
    if (this.previewUpgradeRange && tower.level < 3) {
      const nextStats = progressionStore.getEffectiveTowerStats(
        tower.type,
        (tower.level + 1) as 2 | 3,
      );
      ctx.beginPath();
      ctx.arc(tower.x, tower.y, nextStats.range, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(145, 210, 47, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderTower(ctx: CanvasRenderingContext2D, tower: TowerEntity): void {
    const img = this.assets.towers[tower.type][tower.level - 1];
    const targetH = TOWER_SIZE_BY_LEVEL[tower.level];
    const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const drawW = targetH * aspect;
    const drawH = targetH;

    // Subtle idle breathing (grounded base, never floats off stump)
    const idleScaleY = 1 + Math.sin(tower.bobPhase) * 0.012;
    const recoilPush = tower.recoil * (tower.type === 'rabbit' ? 7 : 4.5);
    const dir = tower.facingLeft ? -1 : 1;
    const scaleX = 1 - tower.recoil * 0.06;
    const scaleY = idleScaleY + tower.recoil * 0.05;

    // Grounded wooden pad shadow seated directly onto tree stump surface
    ctx.save();
    const shadowGrad = ctx.createRadialGradient(
      tower.x,
      tower.y + 4,
      4,
      tower.x,
      tower.y + 4,
      drawW * 0.44,
    );
    shadowGrad.addColorStop(0, 'rgba(36, 24, 14, 0.52)');
    shadowGrad.addColorStop(0.7, 'rgba(36, 24, 14, 0.24)');
    shadowGrad.addColorStop(1, 'rgba(36, 24, 14, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(tower.x, tower.y + 4, drawW * 0.44, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Draw sprite anchored firmly onto the stump top (crop bottom 5% painted grass strip so wheels/treads sit flush)
    const srcCropH = img.naturalHeight * 0.94;
    ctx.save();
    ctx.translate(tower.x - dir * recoilPush, tower.y + 9);
    ctx.scale((tower.facingLeft ? -1 : 1) * scaleX, scaleY);
    ctx.drawImage(
      img,
      0,
      0,
      img.naturalWidth,
      srcCropH,
      -drawW * 0.5,
      -drawH,
      drawW,
      drawH,
    );
    ctx.restore();

    // Rabbit visible charging blossom orb at muzzle
    if (tower.type === 'rabbit' && tower.chargeTimer > 0) {
      const maxCharge = TOWERS.rabbit.levels[tower.level - 1].chargeTime;
      const p = 1 - tower.chargeTimer / Math.max(0.01, maxCharge);
      const muzzle = this.getMuzzlePos(tower);
      const r = 6 + p * 14;
      const g = ctx.createRadialGradient(muzzle.x, muzzle.y, 2, muzzle.x, muzzle.y, r * 1.5);
      g.addColorStop(0, 'rgba(255, 250, 252, 0.95)');
      g.addColorStop(0.5, 'rgba(255, 166, 188, 0.8)');
      g.addColorStop(1, 'rgba(255, 166, 188, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(muzzle.x, muzzle.y, r * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small wooden level pips beneath stump (1/2/3 stars)
    if (tower.level > 1) {
      const pipCount = tower.level;
      const startX = tower.x - ((pipCount - 1) * 11) * 0.5;
      for (let i = 0; i < pipCount; i++) {
        ctx.save();
        ctx.fillStyle = '#FEB72B';
        ctx.strokeStyle = '#3E3429';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(startX + i * 11, tower.y + 14, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private renderEnemy(ctx: CanvasRenderingContext2D, enemy: EnemyEntity): void {
    const img = this.assets.enemies[enemy.type];
    const targetH = enemy.scaleHeight;
    const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const drawW = targetH * aspect;
    const drawH = targetH;

    const ex = enemy.x + enemy.knockbackX;
    const ey = enemy.y + enemy.knockbackY;
    // Natural ground-synced locomotion: wheeled fast unit rolls smoothly with subtle suspension bounce;
    // legged clockwork robots step with crisp stride lift & gentle alternating sway
    const isWheeled = enemy.type === 'fast';
    const waddleBob = isWheeled
      ? Math.abs(Math.sin(enemy.walkPhase * 1.6)) * 1.2
      : Math.abs(Math.sin(enemy.walkPhase)) * (enemy.isBoss ? 2.4 : 3.2);
    const tilt = isWheeled
      ? (enemy.facingLeft ? -0.04 : 0.04)
      : Math.sin(enemy.walkPhase) * (enemy.isBoss ? 0.028 : 0.042);
    const stepSquash = isWheeled ? 1 : 1 - Math.abs(Math.sin(enemy.walkPhase)) * 0.03;

    // Contact shadow firmly on wooden bridge
    ctx.save();
    ctx.fillStyle = 'rgba(26, 19, 12, 0.42)';
    ctx.beginPath();
    ctx.ellipse(ex, ey + 2, drawW * 0.36, Math.max(6, drawH * 0.13), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Draw sprite (or crisp warm-white hit-flash / frost-blue tinted silhouette!)
    ctx.save();
    ctx.translate(ex, ey - waddleBob);
    ctx.rotate(tilt);
    // Sheet B robots face left by default (basic/fast/boss face left, heavy slightly left)
    const flipX = enemy.facingLeft ? 1 : -1;
    ctx.scale(flipX, stepSquash);

    if (enemy.hitFlash > 0 || enemy.slowTimer > 0) {
      const tw = Math.min(256, Math.max(32, Math.ceil(drawW * 2)));
      const th = Math.min(256, Math.max(32, Math.ceil(drawH * 2)));
      this.tintCtx.clearRect(0, 0, tw, th);
      this.tintCtx.globalCompositeOperation = 'source-over';
      this.tintCtx.drawImage(img, 0, 0, tw, th);
      this.tintCtx.globalCompositeOperation = 'source-atop';
      if (enemy.hitFlash > 0) {
        this.tintCtx.fillStyle = 'rgba(255, 250, 232, 0.72)';
      } else {
        this.tintCtx.fillStyle = 'rgba(110, 205, 255, 0.42)';
      }
      this.tintCtx.fillRect(0, 0, tw, th);
      this.tintCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.tintCanvas, 0, 0, tw, th, -drawW * 0.5, -drawH, drawW, drawH);
    } else {
      ctx.drawImage(img, -drawW * 0.5, -drawH, drawW, drawH);
    }
    ctx.restore();

    // Penguin ice crystal shell around feet when slowed!
    if (enemy.slowTimer > 0) {
      ctx.save();
      ctx.translate(ex, ey - 4);
      ctx.fillStyle = 'rgba(165, 232, 255, 0.55)';
      ctx.strokeStyle = '#3A82A8';
      ctx.lineWidth = 1.6;
      const r = drawW * 0.34;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(-r * 0.65, -14);
      ctx.lineTo(-r * 0.2, -5);
      ctx.lineTo(0, -18);
      ctx.lineTo(r * 0.28, -6);
      ctx.lineTo(r * 0.7, -13);
      ctx.lineTo(r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Mini wooden HP bar above injured enemies (Boss also has dedicated top HUD bar)
    if (enemy.hp < enemy.maxHp) {
      const barW = enemy.isBoss ? 86 : Math.max(36, drawW * 0.68);
      const barH = enemy.isBoss ? 8 : 6;
      const bx = ex - barW * 0.5;
      const by = ey - drawH - 12;
      const pct = Math.max(0, enemy.hp / enemy.maxHp);

      ctx.save();
      ctx.fillStyle = '#3E3429';
      ctx.beginPath();
      ctx.roundRect(bx - 1.5, by - 1.5, barW + 3, barH + 3, 4);
      ctx.fill();

      ctx.fillStyle = '#5C3A21';
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, barH, 3);
      ctx.fill();

      ctx.fillStyle = enemy.isBoss ? '#F24A2C' : pct > 0.45 ? '#91D22F' : '#FA9E32';
      if (pct > 0) {
        ctx.beginPath();
        ctx.roundRect(bx, by, barW * pct, barH, 3);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderProjectile(ctx: CanvasRenderingContext2D, proj: ProjectileEntity): void {
    // Soft storybook trail
    if (proj.trail.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(proj.trail[0].x, proj.trail[0].y);
      for (let i = 1; i < proj.trail.length; i++) {
        ctx.lineTo(proj.trail[i].x, proj.trail[i].y);
      }
      ctx.strokeStyle =
        proj.towerType === 'hamster'
          ? 'rgba(255, 208, 70, 0.55)'
          : proj.towerType === 'penguin'
            ? 'rgba(140, 206, 234, 0.65)'
            : proj.towerType === 'redpanda'
              ? 'rgba(145, 210, 47, 0.5)'
              : 'rgba(255, 183, 197, 0.65)';
      ctx.lineWidth = proj.towerType === 'rabbit' ? 7 : 4.5;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(proj.x, proj.y);

    if (proj.towerType === 'hamster') {
      ctx.rotate(proj.angle);
      ctx.fillStyle = proj.isCrit ? '#FFF0A0' : '#FFD046';
      ctx.strokeStyle = '#3E3429';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (proj.towerType === 'penguin') {
      // Faceted ice crystal shard
      ctx.rotate(proj.angle);
      ctx.fillStyle = '#B8ECFF';
      ctx.strokeStyle = '#2B6C8F';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-2, -6);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-2, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (proj.towerType === 'redpanda') {
      // Spinning 3-leaf hand-painted blade
      ctx.rotate(proj.spin);
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 3);
        ctx.fillStyle = i === 0 ? '#E8AC6A' : '#8AAB37';
        ctx.strokeStyle = '#3E3429';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(9, -6, 15, 0);
        ctx.quadraticCurveTo(9, 6, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#FCDDAA';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Rabbit glowing blossom shell
      ctx.rotate(proj.spin * 0.4);
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 5);
        ctx.fillStyle = '#FFB7C5';
        ctx.strokeStyle = '#8C4356';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(7, 0, 6.5, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#FFF5B8';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderParticle(ctx: CanvasRenderingContext2D, p: ParticleEntity): void {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    if (p.kind === 'windupKey') {
      const img = this.assets.windupKey;
      const asp = img.naturalWidth / Math.max(1, img.naturalHeight);
      const h = p.size;
      const w = h * asp;
      ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
    } else if (p.kind === 'shockwave') {
      const expand = 1 - alpha;
      const r = Math.max(4, p.size * (0.25 + expand * 0.85));
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 4.5 * alpha + 1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      if (p.accent) {
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 2 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (p.kind === 'muzzleStar') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.accent ?? '#3E3429';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? p.size : p.size * 0.4;
        const a = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'leaf') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#3E3429';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-p.size * 0.7, 0);
      ctx.quadraticCurveTo(0, -p.size * 0.6, p.size * 0.8, 0);
      ctx.quadraticCurveTo(0, p.size * 0.6, -p.size * 0.7, 0);
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'petal') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#9E4C63';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 0.65, p.size * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'iceShard') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#2B6C8F';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.size, 0);
      ctx.lineTo(0, -p.size * 0.5);
      ctx.lineTo(-p.size * 0.7, 0);
      ctx.lineTo(0, p.size * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'gear') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#3E3429';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBDBAF';
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderAmbientMotes(ctx: CanvasRenderingContext2D): void {
    for (const m of this.ambientMotes) {
      const a = 0.18 + 0.22 * Math.sin(this.elapsed * 2 + m.rotation);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const ft of this.floatingTexts) {
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      const px = Math.round(16 * ft.scale);
      ctx.font = `800 ${px}px "Fredoka", "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#3E3429';
      ctx.fillStyle = ft.color;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private renderWaveBanner(ctx: CanvasRenderingContext2D): void {
    const fade = Math.min(1, this.waveBannerTimer * 1.4);
    ctx.save();
    ctx.globalAlpha = fade;
    const text = this.waveBannerText;
    ctx.font = '800 22px "Noto Sans TC", "Fredoka", sans-serif';
    const tw = ctx.measureText(text).width;
    const boxW = Math.max(320, tw + 68);
    const boxH = 50;
    const bx = (LOGICAL_WIDTH - boxW) * 0.5;
    const by = 82;

    // Storybook stitched orange banner
    ctx.fillStyle = '#FA9E32';
    ctx.strokeStyle = '#3E3429';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#FCE8C6';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.roundRect(bx + 6, by + 6, boxW - 12, boxH - 12, 11);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#3E3429';
    ctx.fillStyle = '#FFF7E6';
    ctx.strokeText(text, LOGICAL_WIDTH * 0.5, by + boxH * 0.5 + 1);
    ctx.fillText(text, LOGICAL_WIDTH * 0.5, by + boxH * 0.5 + 1);
    ctx.restore();
  }
}
