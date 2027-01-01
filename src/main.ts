import './ui/styles.css';
import { loadAllAssets } from './assets/assetLoader';
import { soundEngine } from './audio/soundEngine';
import { TOWERS, TOWER_ORDER, type TowerType } from './data/gameData';
import { GameEngine } from './game/engine';
import { progressionStore, getTodayDateString } from './game/progression';
import type { GameSnapshot } from './game/types';
import { analytics } from './services/analytics';
import { cloudSave, type CloudAuthSnapshot } from './services/firebaseCloudSave';
import { NurtureHubController } from './ui/nurtureHub';

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

// Fallback for Safari where <dialog closedby="any"> is not yet supported (Modern Web Guidance)
function installClosedByFallback(): void {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e: PointerEvent, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

type AppScreen = 'title' | 'lobby' | 'chapter' | 'stage' | 'nurture' | 'battle';

interface StageConfig {
  num: number;
  name: string;
  x: number; // percentage along trail
  y: number;
  waves: number;
  enemies: string;
  rewards: string;
  boss: boolean;
}

const CH1_STAGES: StageConfig[] = [
  { num: 1, name: '林間小徑巡查', x: 6, y: 78, waves: 10, enemies: '基本發條兵', rewards: '🪙 65 金幣 · ⚙️ 15 齒輪 · 90 EXP', boss: false },
  { num: 2, name: '灌木迷宮阻截', x: 15, y: 64, waves: 10, enemies: '疾速發條犬', rewards: '🪙 70 金幣 · ⚙️ 20 齒輪 · 100 EXP', boss: false },
  { num: 3, name: '老橡樹分岔口', x: 24, y: 48, waves: 10, enemies: '發條兵＋發條犬', rewards: '🪙 75 金幣 · ⚙️ 25 齒輪 · 110 EXP', boss: false },
  { num: 4, name: '急湍木橋前哨', x: 33, y: 44, waves: 10, enemies: '重裝蒸汽兵', rewards: '🪙 80 金幣 · ⚙️ 30 齒輪 · 120 EXP', boss: false },
  { num: 5, name: '泥沼夾擊防線', x: 42, y: 60, waves: 10, enemies: '雙路夾擊部隊', rewards: '🪙 85 金幣 · ⚙️ 35 齒輪 · 130 EXP', boss: false },
  { num: 6, name: '巨石窄道伏擊', x: 52, y: 72, waves: 10, enemies: '疾速蜂突襲群', rewards: '🪙 90 金幣 · ⚙️ 40 齒輪 · 140 EXP', boss: false },
  { num: 7, name: '瀑布溪流隘口', x: 62, y: 58, waves: 10, enemies: '蒸汽先鋒裝甲隊', rewards: '🪙 95 金幣 · ⚙️ 45 齒輪 · 150 EXP', boss: false },
  { num: 8, name: '發條斥候營地', x: 72, y: 38, waves: 10, enemies: '混合高攻部隊', rewards: '🪙 100 金幣 · ⚙️ 50 齒輪 · 160 EXP', boss: false },
  { num: 9, name: '齒輪高地要塞', x: 82, y: 26, waves: 10, enemies: '全主力發條精英', rewards: '🪙 110 金幣 · ⚙️ 60 齒輪 · 180 EXP', boss: false },
  { num: 10, name: '決戰巨型四腳機械王', x: 92, y: 18, waves: 10, enemies: '巨型機械王 (BOSS)', rewards: '💎 50 寶石 · 🪙 200 金幣 · ⚙️ 80 齒輪 · 300 EXP', boss: true },
];

const PILOT_QUOTES: Record<TowerType, string[]> = {
  hamster: [
    '報告長官！雙聯連射機槍已滿油，隨時可以出發！',
    '只要有足夠發光橡果，我哋連射炮就絕唔會啞火！',
    '長官，今日要去邊度巡查？我已經迫不及待啦！',
  ],
  penguin: [
    '極地冷凍力場充能完畢！發條兵行埋嚟即刻變冰雕！',
    '報告！今日冰晶純度 99.8%，減速效果超一流！',
    '天氣越凍，我哋嘅冰晶重炮威力就越強大！',
  ],
  redpanda: [
    '旋風葉刃磨利咗啦，旋轉割草清怪最爽快！',
    '樹屋嘅發光橡果由我哋守護，發條怪休想掂到！',
    '呼！今日嘅風向非常啱旋轉葉刃切換攻擊！',
  ],
  rabbit: [
    '超導櫻花充能完畢！Boss 出現一炮打碎佢嘅齒輪！',
    '蓄力炮需要少少時間，但破甲威力包你滿意！',
    '報告長官！遠程瞄準鏡已鎖定木橋對岸目標！',
  ],
};

async function bootstrap(): Promise<void> {
  installClosedByFallback();

  const canvas = $('game-canvas') as HTMLCanvasElement;
  const titleScreen = $('title-screen');
  const lobbyScreen = $('lobby-screen');
  const chapterScreen = $('chapter-screen');
  const stageScreen = $('stage-screen');
  const nurtureScreen = $('nurture-screen');
  const battleHud = $('battle-hud');

  // HUD elements
  const hudGold = $('hud-gold');
  const hudLives = $('hud-lives');
  const hudWave = $('hud-wave');
  const bossBarWrap = $('boss-bar-wrap');
  const bossHpText = $('boss-hp-text');
  const bossBarFill = $('boss-bar-fill');

  const btnNextWave = $('btn-next-wave') as HTMLButtonElement;
  const btnNextWaveLabel = $('btn-next-wave-label');
  const btnSpeed = $('btn-speed') as HTMLButtonElement;
  const btnPause = $('btn-pause') as HTMLButtonElement;
  const btnPauseImg = $('btn-pause-img') as HTMLImageElement;
  const pauseIndicator = $('pause-indicator');

  const tacticalDeck = $('tactical-deck');
  const tacticalStumpsCount = $('tactical-stumps-count');
  const btnTacticalWave = $('btn-tactical-wave') as HTMLButtonElement;
  const btnTacticalWaveLabel = $('btn-tactical-wave-label');

  const buildDock = $('build-dock');
  const buildCardsEl = $('build-cards');
  const towerPanel = $('tower-panel');
  const tpPilotImg = $('tp-pilot-img') as HTMLImageElement;
  const tpName = $('tp-name');
  const tpLevelBadge = $('tp-level-badge');
  const tpSkill = $('tp-skill');
  const tpDmg = $('tp-dmg');
  const tpRange = $('tp-range');
  const tpRate = $('tp-rate');
  const btnUpgradeTower = $('btn-upgrade-tower') as HTMLButtonElement;
  const tpUpgradeCost = $('tp-upgrade-cost');
  const btnSellTower = $('btn-sell-tower') as HTMLButtonElement;
  const tpSellRefund = $('tp-sell-refund');

  // Dialogs
  const dialogSettings = $('dialog-settings') as HTMLDialogElement;
  const settingsIngameActions = $('settings-ingame-actions');
  const toggleSfx = $('toggle-sfx') as HTMLButtonElement;
  const toggleBgm = $('toggle-bgm') as HTMLButtonElement;
  const dialogHowto = $('dialog-howto') as HTMLDialogElement;
  const dialogHandbook = $('dialog-handbook') as HTMLDialogElement;
  const dialogProfile = $('dialog-profile') as HTMLDialogElement;
  const dialogShop = $('dialog-shop') as HTMLDialogElement;
  const dialogCheckin = $('dialog-checkin') as HTMLDialogElement;
  const dialogMissions = $('dialog-missions') as HTMLDialogElement;
  const dialogOutcome = $('dialog-outcome') as HTMLDialogElement;

  const outcomeTitle = $('outcome-title');
  const outcomeStars = $('outcome-stars');
  const outcomeDesc = $('outcome-desc');
  const outcomeRewards = $('outcome-rewards');
  const outLives = $('out-lives');
  const outKills = $('out-kills');
  const outDmg = $('out-dmg');

  // Lobby elements
  const lobbyAvatarImg = $('lobby-avatar-img') as HTMLImageElement;
  const lobbyPlayerName = $('lobby-player-name');
  const lobbyGuardBadge = $('lobby-guard-badge');
  const lobbyDeviceTag = $('lobby-device-tag');
  const lobbyGoldVal = $('lobby-gold-val');
  const lobbyGemsVal = $('lobby-gems-val');
  const lobbyGearsVal = $('lobby-gears-val');
  const lobbyPilotImg = $('lobby-pilot-img') as HTMLImageElement;
  const lobbyPilotTag = $('lobby-pilot-tag');
  const lobbySpeechBubble = $('lobby-speech-bubble');
  const lobbySpeechText = $('lobby-speech-text');

  // Chapter elements
  const chapterTotalStars = $('chapter-total-stars');
  const ch1StarsText = $('ch1-stars-text');

  // Stage elements
  const stageChStars = $('stage-ch-stars');
  const stageNodesContainer = $('stage-nodes-container');
  const drawerStageBadge = $('drawer-stage-badge');
  const drawerStageName = $('drawer-stage-name');
  const drawerEnemiesText = $('drawer-enemies-text');
  const drawerRewardsText = $('drawer-rewards-text');
  const btnStageStartBattle = $('btn-stage-start-battle') as HTMLButtonElement;

  let currentScreen: AppScreen = 'title';
  let selectedStageNum = 1;
  let lastOutcomeShown: 'none' | 'victory' | 'defeat' = 'none';
  let wasPausedBeforeSettings = false;

  const assets = await loadAllAssets();
  const engine = new GameEngine(canvas, assets, (snap) => renderHud(snap));

  const nurtureHub = new NurtureHubController(nurtureScreen, {
    onBackToTitle: () => {
      setScreen('lobby');
    },
    onStartBattle: () => {
      setScreen('battle');
      engine.startChapter1();
    },
  });

  function setScreen(next: AppScreen): void {
    currentScreen = next;
    titleScreen.classList.toggle('hidden', next !== 'title');
    lobbyScreen.classList.toggle('hidden', next !== 'lobby');
    chapterScreen.classList.toggle('hidden', next !== 'chapter');
    stageScreen.classList.toggle('hidden', next !== 'stage');
    nurtureScreen.classList.toggle('hidden', next !== 'nurture');
    battleHud.classList.toggle('hidden', next !== 'battle');

    if (next === 'lobby') {
      syncLobbyScreen();
      soundEngine.playBgm('title');
    } else if (next === 'chapter') {
      syncChapterScreen();
      soundEngine.playBgm('title');
    } else if (next === 'stage') {
      syncStageScreen();
      soundEngine.playBgm('title');
    } else if (next === 'battle') {
      soundEngine.playBgm('battle');
    } else if (next === 'title') {
      soundEngine.playBgm('title');
    }
  }

  function syncLobbyScreen(): void {
    const prof = progressionStore.getProfile();
    const activeType = progressionStore.getActiveLobbyPilot();
    const pilotCfg = TOWERS[activeType];
    const pilotData = prof.pilots[activeType];

    const curUser = cloudSave.getSnapshot().user;
    lobbyPlayerName.textContent = curUser ? curUser.displayName : progressionStore.getPlayerName();

    const skinDef = progressionStore.getEquippedSkinDef(activeType);
    lobbyAvatarImg.src = skinDef?.avatar || pilotCfg.pilotPath;
    lobbyPilotImg.src = pilotCfg.pilotPath;
    if (skinDef) {
      lobbyPilotTag.textContent = `${skinDef.name} · Lv.${pilotData.level}`;
    } else {
      lobbyPilotTag.textContent = `${pilotCfg.name} · Lv.${pilotData.level}`;
    }

    lobbyGoldVal.textContent = '220';
    lobbyGemsVal.textContent = String(prof.gems);
    lobbyGearsVal.textContent = String(prof.gears);
    lobbyGuardBadge.textContent = `Lv.${prof.treehouseLevel} 樹屋`;

    const devId = progressionStore.getDeviceId();
    lobbyDeviceTag.textContent = `本機獨立（${devId.slice(0, 8)}...）`;

    const today = getTodayDateString();
    const checkinDot = $('checkin-red-dot');
    if (checkinDot) {
      checkinDot.classList.toggle('hidden', prof.lastCheckinDate === today);
    }
  }

  function triggerPilotSpeech(): void {
    soundEngine.playWoodTap();
    const activeType = progressionStore.getActiveLobbyPilot();
    const quotes = PILOT_QUOTES[activeType];
    const idx = Math.floor(Math.random() * quotes.length);
    lobbySpeechText.textContent = quotes[idx];
    lobbySpeechBubble.classList.remove('hidden');
  }

  function cycleNextPilot(): void {
    soundEngine.playWoodTap();
    const cur = progressionStore.getActiveLobbyPilot();
    const idx = TOWER_ORDER.indexOf(cur);
    const nextType = TOWER_ORDER[(idx + 1) % TOWER_ORDER.length];
    progressionStore.setActiveLobbyPilot(nextType);
    syncLobbyScreen();
    triggerPilotSpeech();
  }

  function syncChapterScreen(): void {
    const totalStars = progressionStore.getTotalStarsCh1();
    chapterTotalStars.textContent = `總星數：${totalStars} / 120`;
    ch1StarsText.textContent = `獲得星數：⭐ ${totalStars} / 30`;
  }

  function syncStageScreen(): void {
    const totalStars = progressionStore.getTotalStarsCh1();
    stageChStars.textContent = `本章星數：${totalStars} / 30`;
    renderStageNodes();
    selectStageNode(selectedStageNum);
  }

  function renderStageNodes(): void {
    stageNodesContainer.innerHTML = '';
    const unlocked = progressionStore.getUnlockedStageCh1();

    CH1_STAGES.forEach((st) => {
      const nodeEl = document.createElement('div');
      nodeEl.className = 'stage-node-item';
      nodeEl.setAttribute('role', 'tab');
      nodeEl.setAttribute('aria-selected', st.num === selectedStageNum ? 'true' : 'false');

      const isUnlocked = st.num <= unlocked;
      const stars = progressionStore.getStageStars(st.num);
      const isCurrent = st.num === unlocked;
      const isSelected = st.num === selectedStageNum;

      if (!isUnlocked) {
        nodeEl.classList.add('stage-node-locked');
      } else if (stars > 0) {
        nodeEl.classList.add('stage-node-cleared');
      }
      if (isCurrent) {
        nodeEl.classList.add('stage-node-current');
      }
      if (isSelected) {
        nodeEl.classList.add('stage-node-selected');
      }

      if (st.boss) {
        nodeEl.classList.add('stage-node-boss');
      }

      // 恆常顯示 3 個星槽（已通關為金色，未通關為灰色空心，與頂部 30 星一致）
      const starsHtml = `
        <div class="stage-node-stars">
          ${Array.from({ length: 3 })
            .map((_, i) => `<img src="./assets/ui/${i < stars ? 'star-filled' : 'star-empty'}.png" alt="" />`)
            .join('')}
        </div>
      `;

      if (st.boss) {
        // §19 補 11: BOSS 牌大一號木牌＋銅齒輪＋皇冠（無編號、無 BOSS 字牌）＋獨立紅紫魔氣特效層
        nodeEl.innerHTML = `
          <div class="boss-aura-layer" aria-hidden="true">
            <span class="aura-smoke aura-smoke-1"></span>
            <span class="aura-smoke aura-smoke-2"></span>
            <span class="aura-spark"></span>
          </div>
          <div class="stage-node-disc boss-disc" aria-label="第 10 關 BOSS 戰">
            <span class="boss-gear-ring">⚙️</span>
            <span class="boss-crown-icon">👑</span>
          </div>
          <span class="stage-node-label">BOSS 首領戰</span>
          ${starsHtml}
        `;
      } else {
        nodeEl.innerHTML = `
          <div class="stage-node-disc" aria-label="第 ${st.num} 關">
            ${isUnlocked ? `1-${st.num}` : '🔒'}
          </div>
          <span class="stage-node-label">${st.name}</span>
          ${starsHtml}
        `;
      }

      nodeEl.addEventListener('click', () => {
        soundEngine.playWoodTap();
        selectStageNode(st.num);
        renderStageNodes();
      });

      stageNodesContainer.appendChild(nodeEl);
    });
  }

  function selectStageNode(stageNum: number): void {
    selectedStageNum = stageNum;
    const st = CH1_STAGES.find((s) => s.num === stageNum) ?? CH1_STAGES[0];
    const unlocked = progressionStore.getUnlockedStageCh1();
    const canPlay = stageNum <= unlocked;

    drawerStageBadge.textContent = `關卡 1-${st.num}`;
    drawerStageName.textContent = st.name;
    drawerEnemiesText.textContent = st.enemies;
    drawerRewardsText.textContent = st.rewards;
    btnStageStartBattle.disabled = !canPlay;
    btnStageStartBattle.innerHTML = canPlay
      ? `<span>⚔️ 開始戰鬥（第 ${st.num} 關）</span>`
      : '<span>🔒 尚未解鎖前置關卡</span>';
  }

  window.addEventListener('pointerdown', () => soundEngine.unlock(), { once: true });

  // Build 4 tower build cards dynamically synced with nurtured Pilot & Part stats
  const buildCardButtons = new Map<string, HTMLButtonElement>();
  function renderBuildCards(gold: number): void {
    buildCardsEl.innerHTML = '';
    buildCardButtons.clear();
    const profile = progressionStore.getProfile();
    for (const type of TOWER_ORDER) {
      const cfg = TOWERS[type];
      const eff = progressionStore.getEffectiveTowerStats(type, 1);
      const pilotLv = profile.pilots[type].level;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'build-card';
      btn.disabled = gold < eff.cost;
      btn.innerHTML = `
        <div class="build-card-top">
          <img src="${cfg.badgePath}" alt="${cfg.name}" class="build-badge-img" />
          <div class="build-card-meta">
            <div class="build-card-name">${cfg.name}</div>
            <span class="build-card-cost tabular">${eff.cost} 金 · Lv.${pilotLv}</span>
          </div>
        </div>
        <div class="build-card-stats tabular">傷 ${eff.damage} · 射程 ${eff.range} · ${eff.fireRate}/秒</div>
        <div class="build-card-skill">${eff.skillSummary}</div>
      `;
      btn.addEventListener('click', () => {
        engine.buildTower(type);
      });
      buildCardsEl.appendChild(btn);
      buildCardButtons.set(type, btn);
    }
  }

  let buildCardsLastGold = -1;
  let buildCardsVisible = false;

  function renderHud(snap: GameSnapshot): void {
    const isPlaying = snap.screen === 'playing';
    if (!isPlaying) {
      lastOutcomeShown = 'none';
      buildCardsVisible = false;
      if (dialogOutcome.open) dialogOutcome.close();
      if (currentScreen === 'battle') {
        setScreen('stage');
      }
      return;
    }

    hudGold.textContent = String(snap.gold);
    hudLives.textContent = `${snap.lives} / ${snap.maxLives}`;
    hudWave.textContent = `${snap.wave} / ${snap.totalWaves}`;

    // Boss HP Bar
    if (snap.bossActive && snap.bossMaxHp > 0) {
      bossBarWrap.classList.remove('hidden');
      bossHpText.textContent = `${snap.bossHp} / ${snap.bossMaxHp}`;
      const pct = Math.max(0, Math.min(100, (snap.bossHp / snap.bossMaxHp) * 100));
      bossBarFill.style.width = `${pct}%`;
    } else {
      bossBarWrap.classList.add('hidden');
    }

    // Wave Start button
    const canStartNext = !snap.waveActive && snap.wave < snap.totalWaves && snap.outcome === 'none';
    btnNextWave.disabled = !canStartNext;
    btnNextWave.classList.toggle('pulse-ready', canStartNext);
    if (snap.waveActive) {
      btnNextWaveLabel.textContent = `第 ${snap.wave} 波進行中`;
    } else if (snap.wave < snap.totalWaves) {
      const nextNum = snap.wave + 1;
      btnNextWaveLabel.textContent =
        nextNum === snap.totalWaves ? `迎戰第 ${nextNum} 波 BOSS` : `開始第 ${nextNum} 波`;
    } else {
      btnNextWaveLabel.textContent = '全部波次完成';
    }

    // Sync tactical deck wave button and stumps count
    btnTacticalWave.disabled = !canStartNext;
    btnTacticalWave.classList.toggle('pulse-ready', canStartNext);
    btnTacticalWaveLabel.textContent = btnNextWaveLabel.textContent;
    if (tacticalStumpsCount) {
      tacticalStumpsCount.textContent = `${snap.towersCount} / 12`;
    }

    // Speed & Pause buttons
    btnSpeed.textContent = `${snap.speed}×`;
    btnSpeed.classList.toggle('is-fast', snap.speed === 2);
    btnPauseImg.src = snap.paused ? './assets/ui/btn-play.png' : './assets/ui/btn-pause.png';
    pauseIndicator.classList.toggle(
      'hidden',
      !snap.paused || dialogSettings.open || snap.outcome !== 'none',
    );

    // Bottom Dock: Empty Stump -> Build Dock; Occupied Stump -> Tower Inspector
    if (snap.selectedStumpId !== null && snap.outcome === 'none') {
      tacticalDeck.classList.add('hidden');
      if (snap.selectedTower) {
        buildDock.classList.add('hidden');
        buildCardsVisible = false;
        towerPanel.classList.remove('hidden');

        const t = snap.selectedTower;
        const cfg = TOWERS[t.type];
        const cur = progressionStore.getEffectiveTowerStats(t.type, t.level);
        const next =
          t.level < 3
            ? progressionStore.getEffectiveTowerStats(t.type, (t.level + 1) as 2 | 3)
            : null;
        const pilotLv = progressionStore.getProfile().pilots[t.type].level;
        const partNote =
          cur.equippedPartNames.length > 0 ? ` ｜ 零件：${cur.equippedPartNames.join('、')}` : '';

        tpPilotImg.src = cfg.pilotPath;
        tpName.textContent = cfg.name;
        tpLevelBadge.textContent = `Lv.${t.level} ${cur.stageLabel}（機師Lv.${pilotLv}）`;

        if (next) {
          tpDmg.innerHTML = `${cur.damage} <span class="delta">→ ${next.damage}</span>`;
          tpRange.innerHTML = `${cur.range} <span class="delta">→ ${next.range}</span>`;
          tpRate.innerHTML = `${cur.fireRate} <span class="delta">→ ${next.fireRate}/秒</span>`;
          tpSkill.textContent = `現有：${cur.skillSummary} ｜ 升級後：${next.skillSummary}${partNote}`;
          btnUpgradeTower.disabled = snap.gold < next.cost;
          tpUpgradeCost.textContent = `${next.cost}金`;
        } else {
          tpDmg.textContent = `${cur.damage}（滿級）`;
          tpRange.textContent = `${cur.range}`;
          tpRate.textContent = `${cur.fireRate}/秒`;
          tpSkill.textContent = `究極形態：${cur.skillSummary}${partNote}`;
          btnUpgradeTower.disabled = true;
          tpUpgradeCost.textContent = '已滿級';
        }

        const refund = Math.round(t.totalSpent * snap.sellRefundRate);
        tpSellRefund.textContent = `+${refund}金`;
      } else {
        towerPanel.classList.add('hidden');
        buildDock.classList.remove('hidden');
        if (!buildCardsVisible || buildCardsLastGold !== snap.gold) {
          renderBuildCards(snap.gold);
          buildCardsLastGold = snap.gold;
          buildCardsVisible = true;
        }
      }
    } else {
      buildDock.classList.add('hidden');
      towerPanel.classList.add('hidden');
      buildCardsVisible = false;
      tacticalDeck.classList.toggle('hidden', snap.outcome !== 'none');
    }

    // Outcome Settlement Modal + Persistent Rewards
    if (snap.outcome !== 'none' && lastOutcomeShown !== snap.outcome) {
      lastOutcomeShown = snap.outcome;
      showOutcomeDialog(snap);
    }
  }

  function showOutcomeDialog(snap: GameSnapshot): void {
    const won = snap.outcome === 'victory';
    outcomeTitle.textContent = won ? '守城大勝！' : '樹屋失守…';
    const ratio = snap.lives / Math.max(1, snap.maxLives);
    const stars = won ? (ratio >= 0.9 ? 3 : ratio >= 0.5 ? 2 : 1) : 0;

    const rewards = progressionStore.awardBattleRewards({
      won,
      wavesCleared: snap.wavesCleared,
      enemiesDefeated: snap.enemiesDefeated,
      stars,
      isBoss: selectedStageNum === 10,
    });

    outcomeStars.innerHTML = '';
    for (let i = 1; i <= 3; i++) {
      const img = document.createElement('img');
      img.src = i <= stars ? './assets/ui/star-filled.png' : './assets/ui/star-empty.png';
      img.alt = i <= stars ? '獲得金星' : '未獲得星';
      outcomeStars.appendChild(img);
    }

    outcomeDesc.textContent = won
      ? stars === 3
        ? '完美守護！四位動物機師成功擊潰巨型四腳機械王！'
        : '成功撃退全部 10 波機械人軍團，發光橡果核心安全無恙！'
      : '發條機械人突破咗木橋防線，去養成工坊強化機師、裝零件同升級樹屋再挑戰吧！';

    outcomeRewards.innerHTML = `
      ${rewards.gems > 0 ? `<span class="reward-pill tabular"><img src="./assets/ui/icon-gem.png" alt="" />+${rewards.gems} 寶石</span>` : ''}
      <span class="reward-pill tabular"><img src="./assets/enemies/key.png" alt="" />+${rewards.gears} 齒輪</span>
      <span class="reward-pill tabular">全機師 +${rewards.pilotExp} EXP</span>
      ${rewards.droppedPartName ? `<span class="reward-pill">掉落零件：${rewards.droppedPartName}</span>` : ''}
    `;

    outLives.textContent = `${snap.lives} / ${snap.maxLives}`;
    outKills.textContent = `${snap.enemiesDefeated}`;
    outDmg.textContent = snap.totalDamageDealt.toLocaleString();

    if (won) {
      progressionStore.recordStageClear(selectedStageNum, stars);
      analytics.recordStageClear(selectedStageNum, stars);
    }

    if (!dialogOutcome.open) {
      dialogOutcome.showModal();
    }
  }

  function openSettingsModal(): void {
    soundEngine.playWoodTap();
    const snap = engine.getSnapshot();
    const inGame = snap.screen === 'playing';
    settingsIngameActions.classList.toggle('hidden', !inGame);
    if (inGame) {
      wasPausedBeforeSettings = snap.paused;
      engine.togglePause(true);
    }
    syncAudioToggles();
    const statsEl = document.getElementById('stats-summary-text');
    if (statsEl) {
      statsEl.textContent = analytics.getSummary();
    }
    analytics.syncCentralTelemetry().catch(() => {});
    dialogSettings.showModal();
  }

  function openProfileModal(): void {
    soundEngine.playWoodTap();
    const prof = progressionStore.getProfile();
    const activeType = progressionStore.getActiveLobbyPilot();
    const pilotCfg = TOWERS[activeType];

    const skinDef = progressionStore.getEquippedSkinDef(activeType);

    const partnerAvatar = $('profile-partner-avatar') as HTMLImageElement;
    if (partnerAvatar) partnerAvatar.src = skinDef?.avatar || pilotCfg.pilotPath;

    const cardName = $('profile-card-name');
    if (cardName) cardName.textContent = progressionStore.getPlayerName();

    const treeTier = $('profile-tree-tier');
    if (treeTier) treeTier.textContent = `Lv.${prof.treehouseLevel} 樹屋守衛長`;

    const statTotal = $('stat-total-stars');
    if (statTotal) statTotal.textContent = `${progressionStore.getTotalStarsCh1()} / 120`;

    const statBattles = $('stat-battles-won');
    if (statBattles) statBattles.textContent = `${prof.battlesWon || 0} 場`;

    const skinTag = $('profile-skin-tag');
    if (skinTag) {
      skinTag.textContent = skinDef ? `造型：${skinDef.name}` : `造型：預設原畫`;
    }

    dialogProfile.showModal();
  }

  function openShopModal(): void {
    soundEngine.playWoodTap();
    syncShopUI();
    dialogShop.showModal();
  }

  function syncShopUI(): void {
    const pityEl = $('shop-pity-counter');
    if (pityEl) {
      pityEl.textContent = `保底進度：${progressionStore.getGachaPityCount()} / 30 抽`;
    }
    const exchangeBtn = $('btn-exchange-gears') as HTMLButtonElement;
    if (exchangeBtn) {
      const remaining = progressionStore.getDailyGearExchangeRemaining();
      exchangeBtn.textContent = remaining > 0 ? `立即兌換（剩餘 ${remaining}/3）` : `今日已達上限（0/3）`;
      exchangeBtn.disabled = remaining <= 0;
    }
  }

  function renderGachaResults(cards: Array<{
    id: string;
    name: string;
    tier: 'epic' | 'rare' | 'common';
    isNew: boolean;
    refundGems: number;
    avatar: string;
  }>): void {
    const area = $('gacha-results-area');
    const container = $('gacha-cards-container');
    if (!area || !container) return;

    area.classList.remove('hidden');
    container.innerHTML = '';

    cards.forEach((c) => {
      const cardEl = document.createElement('div');
      cardEl.className = `gacha-card card-${c.tier}`;
      cardEl.innerHTML = `
        ${c.isNew ? '<span class="card-badge-new">NEW!</span>' : ''}
        ${c.refundGems > 0 ? `<span class="card-badge-refund">+${c.refundGems} 💎</span>` : ''}
        <img src="${c.avatar}" alt="" class="card-thumb" />
        <span class="card-name">${c.name}</span>
      `;
      container.appendChild(cardEl);
    });
  }

  function syncAudioToggles(): void {
    toggleSfx.textContent = soundEngine.sfxEnabled ? '開啟' : '關閉';
    toggleSfx.classList.toggle('is-on', soundEngine.sfxEnabled);
    toggleSfx.setAttribute('aria-pressed', String(soundEngine.sfxEnabled));

    toggleBgm.textContent = soundEngine.bgmEnabled ? '開啟' : '關閉';
    toggleBgm.classList.toggle('is-on', soundEngine.bgmEnabled);
    toggleBgm.setAttribute('aria-pressed', String(soundEngine.bgmEnabled));

    const sliderBgm = document.getElementById('slider-bgm') as HTMLInputElement | null;
    const sliderBgmVal = document.getElementById('slider-bgm-val');
    if (sliderBgm && sliderBgmVal) {
      const pct = Math.round(soundEngine.bgmVolume * 100);
      sliderBgm.value = String(pct);
      sliderBgmVal.textContent = `${pct}%`;
    }

    const sliderSfx = document.getElementById('slider-sfx') as HTMLInputElement | null;
    const sliderSfxVal = document.getElementById('slider-sfx-val');
    if (sliderSfx && sliderSfxVal) {
      const pct = Math.round(soundEngine.sfxVolume * 100);
      sliderSfx.value = String(pct);
      sliderSfxVal.textContent = `${pct}%`;
    }

    const toggleVib = document.getElementById('toggle-vibration') as HTMLButtonElement | null;
    if (toggleVib) {
      toggleVib.textContent = soundEngine.vibrationEnabled ? '開啟' : '關閉';
      toggleVib.classList.toggle('is-on', soundEngine.vibrationEnabled);
      toggleVib.setAttribute('aria-pressed', String(soundEngine.vibrationEnabled));
    }
  }

  // --- LAYER 1: TITLE EVENTS ---
  $('btn-start-game').addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.playWoodTap();
    setScreen('lobby');
  });

  const btnTitleSignIn = document.getElementById('btn-title-signin');
  if (btnTitleSignIn) {
    btnTitleSignIn.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playWoodTap();
      openSettingsModal();
    });
  }

  // --- LAYER 2: LOBBY EVENTS ---
  $('lobby-profile-card').addEventListener('click', openProfileModal);
  $('btn-lobby-settings').addEventListener('click', openSettingsModal);

  $('btn-profile-edit-name')?.addEventListener('click', () => {
    soundEngine.playWoodTap();
    const cur = progressionStore.getPlayerName();
    const input = prompt('請輸入新稱號／玩家暱稱（2 至 8 個字元）：', cur);
    if (input !== null) {
      const ok = progressionStore.setPlayerName(input);
      if (ok) {
        const cardName = $('profile-card-name');
        if (cardName) cardName.textContent = progressionStore.getPlayerName();
        syncLobbyScreen();
      } else {
        alert('暱稱長度需介於 2 至 8 個字元！');
      }
    }
  });

  $('btn-profile-switch-pilot')?.addEventListener('click', () => {
    cycleNextPilot();
    const activeType = progressionStore.getActiveLobbyPilot();
    const newDef = progressionStore.getEquippedSkinDef(activeType);
    const partnerAvatar = $('profile-partner-avatar') as HTMLImageElement;
    if (partnerAvatar) partnerAvatar.src = newDef?.avatar || TOWERS[activeType].pilotPath;
    const skinTag = $('profile-skin-tag');
    if (skinTag) {
      skinTag.textContent = newDef ? `造型：${newDef.name}` : `造型：預設原畫`;
    }
  });

  $('btn-profile-equip-skin')?.addEventListener('click', () => {
    soundEngine.playWoodTap();
    const activeType = progressionStore.getActiveLobbyPilot();
    const ownedSkins = progressionStore.getOwnedSkinsForPilot(activeType);
    if (ownedSkins.length === 0) {
      alert(`目前未擁有【${TOWERS[activeType].name}】的額外外觀造型！\n快去「補給商店」抽蛋獲取史詩或稀有造型啦！`);
      return;
    }
    const curEquipped = progressionStore.getEquippedSkin(activeType);
    let nextSkinId: string | null = null;
    if (!curEquipped) {
      nextSkinId = ownedSkins[0].id;
    } else {
      const curIdx = ownedSkins.findIndex((s) => s.id === curEquipped);
      if (curIdx >= 0 && curIdx < ownedSkins.length - 1) {
        nextSkinId = ownedSkins[curIdx + 1].id;
      } else {
        nextSkinId = null;
      }
    }
    progressionStore.equipSkin(activeType, nextSkinId);
    const skinTag = $('profile-skin-tag');
    const newDef = progressionStore.getEquippedSkinDef(activeType);
    if (skinTag) {
      skinTag.textContent = newDef ? `造型：${newDef.name}` : `造型：預設原畫`;
    }
    const partnerAvatar = $('profile-partner-avatar') as HTMLImageElement;
    if (partnerAvatar) partnerAvatar.src = newDef?.avatar || TOWERS[activeType].pilotPath;
    syncLobbyScreen();
  });

  $('btn-gacha-single')?.addEventListener('click', () => {
    soundEngine.playBuild();
    const res = progressionStore.performGachaDraw(1);
    if (!res.success) {
      alert(res.reason || '寶石不足！');
      return;
    }
    renderGachaResults(res.cards);
    syncShopUI();
    syncLobbyScreen();
  });

  $('btn-gacha-ten')?.addEventListener('click', () => {
    soundEngine.playBuild();
    const res = progressionStore.performGachaDraw(10);
    if (!res.success) {
      alert(res.reason || '寶石不足！');
      return;
    }
    renderGachaResults(res.cards);
    syncShopUI();
    syncLobbyScreen();
  });

  $('btn-exchange-gears')?.addEventListener('click', () => {
    soundEngine.playWoodTap();
    const res = progressionStore.exchangeGearsForGems();
    if (!res.ok) {
      if (res.reason === 'limit_reached') {
        alert('今日兌換次數已達上限（3/3 次）！明日再嚟啦！');
      } else if (res.reason === 'insufficient_gears') {
        alert('機械齒輪不足 50 個！');
      }
      return;
    }
    syncShopUI();
    syncLobbyScreen();
    alert(`🎉 成功兌換 10 橡果寶石！今日剩餘兌換次數：${res.remaining} 次`);
  });

  // Codex v5 Filter Buttons
  document.querySelectorAll('.codex-filter-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      soundEngine.playWoodTap();
      document.querySelectorAll('.codex-filter-btn').forEach((b) => b.classList.remove('active'));
      const target = e.currentTarget as HTMLButtonElement;
      target.classList.add('active');
      const elem = target.dataset.element;

      const items = document.querySelectorAll('#handbook-roster-list .handbook-item');
      items.forEach((item) => {
        const itemElem = (item as HTMLElement).dataset.element;
        if (elem === 'all' || itemElem === elem) {
          (item as HTMLElement).style.display = 'flex';
        } else {
          (item as HTMLElement).style.display = 'none';
        }
      });
    });
  });

  // Codex Tier Switcher
  document.querySelectorAll('.codex-tier-switcher .tier-switch-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      soundEngine.playWoodTap();
      document.querySelectorAll('.codex-tier-switcher .tier-switch-btn').forEach((b) => b.classList.remove('active'));
      const target = e.currentTarget as HTMLButtonElement;
      target.classList.add('active');
      const tier = Number(target.dataset.tier);

      document.querySelectorAll('#handbook-roster-list .stat-bar-base').forEach((bar) => {
        const baseWidth = tier === 1 ? 40 : tier === 2 ? 65 : 90;
        (bar as HTMLElement).style.width = `${baseWidth}%`;
      });
      document.querySelectorAll('#handbook-roster-list .stat-bar-ext').forEach((ext) => {
        if (tier >= 3) {
          (ext as HTMLElement).style.display = 'none';
        } else {
          (ext as HTMLElement).style.display = 'block';
          const left = tier === 1 ? 40 : 65;
          (ext as HTMLElement).style.left = `${left}%`;
          (ext as HTMLElement).style.width = '25%';
        }
      });
    });
  });

  $('lobby-event-card').addEventListener('click', () => {
    soundEngine.playWoodTap();
    alert('🎉 【限時活動：糯糯的樹屋派對】\n• 活動倒數：5天 12小時\n• 活動特權：通關首章獲取雙倍齒輪掉落，機師強化經驗 +50%！');
  });

  $('lobby-pilot-figure').addEventListener('click', triggerPilotSpeech);
  $('btn-switch-pilot').addEventListener('click', cycleNextPilot);

  $('btn-lobby-adventure').addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.playWoodTap();
    setScreen('chapter');
  });

  $('btn-lobby-nurture').addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.playWoodTap();
    setScreen('nurture');
    nurtureHub.open('pilots');
  });

  $('btn-lobby-handbook').addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.playWoodTap();
    dialogHandbook.showModal();
  });

  $('btn-lobby-shop').addEventListener('click', openShopModal);

  $('btn-lobby-checkin').addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.playWoodTap();
    dialogCheckin.showModal();
  });

  $('btn-lobby-missions').addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.playWoodTap();
    dialogMissions.showModal();
  });

  $('btn-lobby-back-title').addEventListener('click', () => {
    soundEngine.playWoodTap();
    setScreen('title');
  });

  // --- LAYER 3: CHAPTER EVENTS ---
  $('btn-chapter-back-lobby').addEventListener('click', () => {
    soundEngine.playWoodTap();
    setScreen('lobby');
  });

  $('card-chapter-1').addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.playWoodTap();
    setScreen('stage');
  });

  $('card-chapter-2').addEventListener('click', () => {
    soundEngine.playWoodTap();
    alert('🔒 第二章【溪流荒原阻截戰】尚未解鎖！需在第一章累積 20 星。');
  });
  $('card-chapter-3').addEventListener('click', () => {
    soundEngine.playWoodTap();
    alert('🔒 第三章【寒冰雪山隘口】尚未解鎖！需在第二章累積 20 星。');
  });
  $('card-chapter-4').addEventListener('click', () => {
    soundEngine.playWoodTap();
    alert('🔒 第四章【齒輪熔爐核心】尚未解鎖！需在第三章累積 20 星。');
  });

  $('btn-mode-endless').addEventListener('click', () => {
    soundEngine.playWoodTap();
    alert('⚔️ 【無盡模式】：通關第一章後正式開啟！迎戰無限波次發條軍團與全球排行榜。');
  });

  $('btn-mode-weekly').addEventListener('click', () => {
    soundEngine.playWoodTap();
    alert('🏆 【每週挑戰】：本週詞綴「發條加速」（機械人移速 +20%、金幣獎勵 +40%）。');
  });

  // --- LAYER 4: STAGE EVENTS ---
  $('btn-stage-back-chapter').addEventListener('click', () => {
    soundEngine.playWoodTap();
    setScreen('chapter');
  });

  btnStageStartBattle.addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.playBuild();
    analytics.recordGameStart();
    setScreen('battle');
    engine.startChapter1();
  });

  // --- DIALOGS & CLOUD SAVE ---
  $('btn-claim-checkin').addEventListener('click', () => {
    soundEngine.playWoodTap();
    const res = progressionStore.claimCheckinReward();
    const msgEl = $('checkin-status-msg');
    msgEl.classList.remove('hidden');
    if (res.success) {
      msgEl.textContent = `🎉 領取成功！獲得 +${res.gems} 寶石與 +${res.gears} 齒輪！`;
      syncLobbyScreen();
    } else {
      msgEl.textContent = '今日已經領取過簽到獎勵啦，聽日再嚟啦！';
    }
  });

  const btnTitleAccount = $('btn-title-account') as HTMLButtonElement;
  const titleAccountDot = $('title-account-dot');
  const titleAccountLabel = $('title-account-label');
  const cloudStatusBadge = $('cloud-status-badge');
  const cloudAccountDesc = $('cloud-account-desc');
  const cloudErrorMsg = $('cloud-error-msg');
  const cloudOpenBrowserLink = $('cloud-open-browser-link') as HTMLAnchorElement;
  const btnCloudSignIn = $('btn-cloud-signin') as HTMLButtonElement;
  const btnCloudSync = $('btn-cloud-sync') as HTMLButtonElement;
  const btnCloudSignOut = $('btn-cloud-signout') as HTMLButtonElement;

  function renderCloudAccount(snap: CloudAuthSnapshot): void {
    const signedIn = Boolean(snap.user);
    titleAccountDot.classList.toggle('is-online', signedIn && snap.status === 'synced');
    titleAccountDot.classList.toggle('is-syncing', snap.status === 'syncing' || snap.status === 'signing_in');
    titleAccountDot.classList.toggle('is-error', snap.status === 'error');

    if (signedIn && snap.user) {
      const shortName = snap.user.displayName.slice(0, 12);
      titleAccountLabel.textContent =
        snap.status === 'syncing' ? `${shortName} · 同步中...` : `${shortName} · 雲端已同步`;
      cloudStatusBadge.textContent =
        snap.status === 'syncing' ? '雲端同步中...' : 'Google 雲端已連線';
      cloudStatusBadge.classList.add('is-online');
      const syncTime = snap.lastSyncedAt
        ? new Date(snap.lastSyncedAt).toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' })
        : '剛剛';
      cloudAccountDesc.textContent = `已登入 ${snap.user.displayName}${snap.user.email ? `（${snap.user.email}）` : ''} · 上次同步 ${syncTime}。養成、寶石與關卡星級會自動備份。`;
      btnCloudSignIn.classList.add('hidden');
      btnCloudSync.classList.remove('hidden');
      btnCloudSignOut.classList.remove('hidden');
      btnCloudSync.disabled = snap.status === 'syncing';
    } else {
      const devId = progressionStore.getDeviceId();
      titleAccountLabel.textContent =
        snap.status === 'signing_in' ? 'Google 登入中...' : '訪客模式（本機獨立）';
      cloudStatusBadge.textContent =
        snap.status === 'signing_in' ? '等待 Google 登入...' : `本機獨立裝置（${devId.slice(0, 10)}...）`;
      cloudStatusBadge.classList.remove('is-online');
      cloudAccountDesc.textContent =
        `此裝置專屬獨立存檔（裝置識別碼：${devId}）。進度安全存放於此裝置本機；可選 Google 登入跨裝置同步雲端進度。`;
      btnCloudSignIn.classList.remove('hidden');
      btnCloudSignIn.disabled = snap.status === 'signing_in';
      btnCloudSync.classList.add('hidden');
      btnCloudSignOut.classList.add('hidden');
    }

    if (snap.errorMessage) {
      cloudErrorMsg.textContent = snap.errorMessage;
      cloudErrorMsg.classList.remove('hidden');
    } else {
      cloudErrorMsg.classList.add('hidden');
    }

    if (snap.openInBrowserUrl) {
      cloudOpenBrowserLink.href = snap.openInBrowserUrl;
      cloudOpenBrowserLink.classList.remove('hidden');
    } else {
      cloudOpenBrowserLink.classList.add('hidden');
    }
  }

  cloudSave.subscribe((snap) => renderCloudAccount(snap));
  cloudSave.init();

  btnTitleAccount.addEventListener('click', openSettingsModal);
  btnCloudSignIn.addEventListener('click', () => {
    soundEngine.playWoodTap();
    void cloudSave.signInWithGoogle();
  });
  btnCloudSync.addEventListener('click', () => {
    soundEngine.playWoodTap();
    void cloudSave.syncNow();
  });
  btnCloudSignOut.addEventListener('click', () => {
    soundEngine.playWoodTap();
    void cloudSave.signOutToGuest();
  });

  $('btn-export-save-code')?.addEventListener('click', () => {
    soundEngine.playWoodTap();
    const code = progressionStore.exportSaveCode();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(() => {
        alert('✅ 存檔代碼已成功複製至剪貼簿！\n可用於換裝置、備份或轉移至未來的 App 版！');
      }).catch(() => {
        prompt('請複製以下存檔代碼：', code);
      });
    } else {
      prompt('請複製以下存檔代碼：', code);
    }
  });

  $('btn-import-save-code')?.addEventListener('click', () => {
    soundEngine.playWoodTap();
    const input = prompt('請貼上存檔代碼（以 PML1_ 開頭）：');
    if (!input) return;
    const res = progressionStore.importSaveCode(input);
    if (res.success) {
      alert('🎉 存檔導入成功！遊戲進度已更新！');
      syncLobbyScreen();
    } else {
      alert(`❌ 存檔導入失敗：${res.error}`);
    }
  });

  $('btn-title-settings').addEventListener('click', openSettingsModal);
  $('btn-settings').addEventListener('click', openSettingsModal);

  dialogSettings.addEventListener('close', () => {
    dialogSettings.returnValue = '';
    const snap = engine.getSnapshot();
    if (snap.screen === 'playing' && !wasPausedBeforeSettings && snap.outcome === 'none') {
      engine.togglePause(false);
    }
  });

  dialogHowto.addEventListener('close', () => {
    dialogHowto.returnValue = '';
  });

  toggleSfx.addEventListener('click', () => {
    soundEngine.setSfx(!soundEngine.sfxEnabled);
    soundEngine.playWoodTap();
    syncAudioToggles();
    cloudSave.scheduleSync();
  });

  toggleBgm.addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.setBgm(!soundEngine.bgmEnabled);
    soundEngine.playWoodTap();
    syncAudioToggles();
    cloudSave.scheduleSync();
  });

  $('btn-settings-restart').addEventListener('click', () => {
    soundEngine.playWoodTap();
    wasPausedBeforeSettings = false;
    dialogSettings.close();
    engine.resetLevel();
  });

  $('btn-settings-exit').addEventListener('click', () => {
    wasPausedBeforeSettings = false;
    dialogSettings.close();
    engine.exitToTitle();
    setScreen('lobby');
  });

  const sliderBgm = document.getElementById('slider-bgm') as HTMLInputElement | null;
  if (sliderBgm) {
    sliderBgm.addEventListener('input', () => {
      const val = Number(sliderBgm.value) / 100;
      soundEngine.setBgmVolume(val);
      const valEl = document.getElementById('slider-bgm-val');
      if (valEl) valEl.textContent = `${sliderBgm.value}%`;
    });
  }

  const sliderSfx = document.getElementById('slider-sfx') as HTMLInputElement | null;
  if (sliderSfx) {
    sliderSfx.addEventListener('input', () => {
      const val = Number(sliderSfx.value) / 100;
      soundEngine.setSfxVolume(val);
      const valEl = document.getElementById('slider-sfx-val');
      if (valEl) valEl.textContent = `${sliderSfx.value}%`;
    });
  }

  const toggleVib = document.getElementById('toggle-vibration') as HTMLButtonElement | null;
  if (toggleVib) {
    toggleVib.addEventListener('click', () => {
      soundEngine.setVibration(!soundEngine.vibrationEnabled);
      soundEngine.vibrate(35);
      syncAudioToggles();
    });
  }

  const btnRestartGame = document.getElementById('btn-settings-restart-game');
  if (btnRestartGame) {
    btnRestartGame.addEventListener('click', () => {
      soundEngine.playWoodTap();
      if (window.confirm('確定要清除本機所有遊戲進度並重新開始遊戲？（金幣、機師等級、已解鎖關卡將全部重設，此操作無法復原！）')) {
        progressionStore.resetAllProgress();
        try { localStorage.removeItem('paw_mecha_anon_analytics_v1'); } catch {}
        window.location.reload();
      }
    });
  }

  const btnExitGame = document.getElementById('btn-settings-exit-game');
  if (btnExitGame) {
    btnExitGame.addEventListener('click', () => {
      soundEngine.playWoodTap();
      wasPausedBeforeSettings = false;
      dialogSettings.close();
      const snap = engine.getSnapshot();
      if (snap.screen === 'playing') {
        engine.exitToTitle();
      }
      setScreen('title');
    });
  }

  btnNextWave.addEventListener('click', () => engine.startNextWave());
  btnTacticalWave.addEventListener('click', () => engine.startNextWave());
  document.querySelectorAll<HTMLElement>('.tactical-mech-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      soundEngine.playWoodTap();
      const emptyId = engine.findFirstEmptyStumpId();
      if (emptyId !== null) {
        engine.selectStumpById(emptyId);
      }
    });
  });
  btnSpeed.addEventListener('click', () => engine.toggleSpeed());
  btnPause.addEventListener('click', () => {
    soundEngine.playWoodTap();
    engine.togglePause();
  });
  $('btn-resume-inline').addEventListener('click', () => {
    soundEngine.playWoodTap();
    engine.togglePause(false);
  });

  $('btn-close-build').addEventListener('click', () => {
    soundEngine.playWoodTap();
    engine.clearSelection();
  });
  $('btn-close-tower').addEventListener('click', () => {
    soundEngine.playWoodTap();
    engine.clearSelection();
  });

  btnUpgradeTower.addEventListener('pointerenter', () => engine.setPreviewUpgradeRange(true));
  btnUpgradeTower.addEventListener('pointerleave', () => engine.setPreviewUpgradeRange(false));
  btnUpgradeTower.addEventListener('click', () => engine.upgradeSelectedTower());
  btnSellTower.addEventListener('click', () => engine.sellSelectedTower());

  $('btn-outcome-retry').addEventListener('click', () => {
    dialogOutcome.close();
    dialogOutcome.returnValue = '';
    lastOutcomeShown = 'none';
    engine.resetLevel();
  });

  $('btn-outcome-stages').addEventListener('click', () => {
    dialogOutcome.close();
    dialogOutcome.returnValue = '';
    lastOutcomeShown = 'none';
    engine.exitToTitle();
    setScreen('stage');
  });

  $('btn-outcome-nurture').addEventListener('click', () => {
    dialogOutcome.close();
    dialogOutcome.returnValue = '';
    lastOutcomeShown = 'none';
    engine.exitToTitle();
    setScreen('nurture');
    nurtureHub.open('pilots');
  });

  $('btn-outcome-title').addEventListener('click', () => {
    dialogOutcome.close();
    dialogOutcome.returnValue = '';
    lastOutcomeShown = 'none';
    engine.exitToTitle();
    setScreen('lobby');
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const snap = engine.getSnapshot();
    if (snap.screen !== 'playing' || dialogSettings.open || dialogOutcome.open) return;
    if (e.code === 'Space') {
      e.preventDefault();
      engine.togglePause();
    } else if (e.key === '1' && snap.speed !== 1) {
      engine.toggleSpeed();
    } else if (e.key === '2' && snap.speed !== 2) {
      engine.toggleSpeed();
    } else if (e.key === 'Escape') {
      engine.clearSelection();
    }
  });

  window.addEventListener('resize', () => engine.handleResize());
  engine.startLoop();
  (window as any).__gameEngine = engine;
  (window as any).__getCurrentScreen = () => currentScreen;

  // Initialize Screen
  setScreen('title');
}

bootstrap().catch((err) => {
  console.error('Failed to initialize Paw Mecha League:', err);
});
