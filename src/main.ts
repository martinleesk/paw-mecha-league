import './ui/styles.css';
import { loadAllAssets } from './assets/assetLoader';
import { soundEngine } from './audio/soundEngine';
import { SELL_REFUND_RATE, TOWERS, TOWER_ORDER } from './data/gameData';
import { GameEngine } from './game/engine';
import type { GameSnapshot } from './game/types';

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

async function bootstrap(): Promise<void> {
  installClosedByFallback();

  const canvas = $('game-canvas') as HTMLCanvasElement;
  const titleScreen = $('title-screen');
  const battleHud = $('battle-hud');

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

  const dialogSettings = $('dialog-settings') as HTMLDialogElement;
  const settingsIngameActions = $('settings-ingame-actions');
  const toggleSfx = $('toggle-sfx') as HTMLButtonElement;
  const toggleBgm = $('toggle-bgm') as HTMLButtonElement;
  const dialogHowto = $('dialog-howto') as HTMLDialogElement;
  const dialogOutcome = $('dialog-outcome') as HTMLDialogElement;

  const outcomeTitle = $('outcome-title');
  const outcomeStars = $('outcome-stars');
  const outcomeDesc = $('outcome-desc');
  const outLives = $('out-lives');
  const outKills = $('out-kills');
  const outDmg = $('out-dmg');

  const assets = await loadAllAssets();
  let lastOutcomeShown: 'none' | 'victory' | 'defeat' = 'none';
  let wasPausedBeforeSettings = false;

  const engine = new GameEngine(canvas, assets, (snap) => renderHud(snap));

  // Build static 4 tower build cards once
  const buildCardButtons = new Map<string, HTMLButtonElement>();
  for (const type of TOWER_ORDER) {
    const cfg = TOWERS[type];
    const lv1 = cfg.levels[0];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'build-card';
    btn.innerHTML = `
      <div class="build-card-top">
        <img src="${cfg.badgePath}" alt="${cfg.name}" class="build-badge-img" />
        <div class="build-card-meta">
          <div class="build-card-name">${cfg.name}</div>
          <span class="build-card-cost tabular">${lv1.cost} 金</span>
        </div>
      </div>
      <div class="build-card-stats tabular">傷 ${lv1.damage} · 射程 ${lv1.range} · ${lv1.fireRate}/秒</div>
      <div class="build-card-skill">${lv1.skillSummary}</div>
    `;
    btn.addEventListener('click', () => {
      engine.buildTower(type);
    });
    buildCardsEl.appendChild(btn);
    buildCardButtons.set(type, btn);
  }

  function renderHud(snap: GameSnapshot): void {
    const isPlaying = snap.screen === 'playing';
    titleScreen.classList.toggle('hidden', isPlaying);
    battleHud.classList.toggle('hidden', !isPlaying);
    if (!isPlaying) {
      lastOutcomeShown = 'none';
      if (dialogOutcome.open) dialogOutcome.close();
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
      btnNextWaveLabel.textContent = nextNum === snap.totalWaves ? `迎戰第 ${nextNum} 波 BOSS` : `開始第 ${nextNum} 波`;
    } else {
      btnNextWaveLabel.textContent = '全部波次完成';
    }

    // Speed & Pause buttons
    btnSpeed.textContent = `${snap.speed}×`;
    btnSpeed.classList.toggle('is-fast', snap.speed === 2);
    btnPauseImg.src = snap.paused ? './assets/ui/btn-play.png' : './assets/ui/btn-pause.png';
    pauseIndicator.classList.toggle('hidden', !snap.paused || dialogSettings.open || snap.outcome !== 'none');

    // Bottom Dock: Empty Stump -> Build Dock; Occupied Stump -> Tower Inspector
    if (snap.selectedStumpId !== null && snap.outcome === 'none') {
      if (snap.selectedTower) {
        buildDock.classList.add('hidden');
        towerPanel.classList.remove('hidden');

        const t = snap.selectedTower;
        const cfg = TOWERS[t.type];
        const cur = cfg.levels[t.level - 1];
        const next = t.level < 3 ? cfg.levels[t.level as 1 | 2] : null;

        tpPilotImg.src = cfg.pilotPath;
        tpName.textContent = cfg.name;
        tpLevelBadge.textContent = `Lv.${t.level} ${cur.stageLabel}`;

        if (next) {
          tpDmg.innerHTML = `${cur.damage} <span class="delta">→ ${next.damage}</span>`;
          tpRange.innerHTML = `${cur.range} <span class="delta">→ ${next.range}</span>`;
          tpRate.innerHTML = `${cur.fireRate} <span class="delta">→ ${next.fireRate}/秒</span>`;
          tpSkill.textContent = `現有：${cur.skillSummary} ｜ 升級後：${next.skillSummary}`;
          btnUpgradeTower.disabled = snap.gold < next.cost;
          tpUpgradeCost.textContent = `${next.cost}金`;
        } else {
          tpDmg.textContent = `${cur.damage}（滿級）`;
          tpRange.textContent = `${cur.range}`;
          tpRate.textContent = `${cur.fireRate}/秒`;
          tpSkill.textContent = `究極形態：${cur.skillSummary}`;
          btnUpgradeTower.disabled = true;
          tpUpgradeCost.textContent = '已滿級';
        }

        const refund = Math.round(t.totalSpent * SELL_REFUND_RATE);
        tpSellRefund.textContent = `+${refund}金`;
      } else {
        towerPanel.classList.add('hidden');
        buildDock.classList.remove('hidden');
        for (const type of TOWER_ORDER) {
          const btn = buildCardButtons.get(type);
          if (btn) btn.disabled = snap.gold < TOWERS[type].levels[0].cost;
        }
      }
    } else {
      buildDock.classList.add('hidden');
      towerPanel.classList.add('hidden');
    }

    // Outcome Settlement Modal
    if (snap.outcome !== 'none' && lastOutcomeShown !== snap.outcome) {
      lastOutcomeShown = snap.outcome;
      showOutcomeDialog(snap);
    }
  }

  function showOutcomeDialog(snap: GameSnapshot): void {
    const won = snap.outcome === 'victory';
    outcomeTitle.textContent = won ? '守城大勝！' : '樹屋失守…';
    const stars = won ? (snap.lives >= 18 ? 3 : snap.lives >= 10 ? 2 : 1) : 0;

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
      : '發條機械人突破咗木橋防線，調整一下機甲配搭再挑戰吧！';

    outLives.textContent = `${snap.lives} / ${snap.maxLives}`;
    outKills.textContent = `${snap.enemiesDefeated}`;
    outDmg.textContent = snap.totalDamageDealt.toLocaleString();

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
    dialogSettings.showModal();
  }

  function syncAudioToggles(): void {
    toggleSfx.textContent = soundEngine.sfxEnabled ? '開啟' : '關閉';
    toggleSfx.classList.toggle('is-on', soundEngine.sfxEnabled);
    toggleSfx.setAttribute('aria-pressed', String(soundEngine.sfxEnabled));

    toggleBgm.textContent = soundEngine.bgmEnabled ? '開啟' : '關閉';
    toggleBgm.classList.toggle('is-on', soundEngine.bgmEnabled);
    toggleBgm.setAttribute('aria-pressed', String(soundEngine.bgmEnabled));
  }

  // Event Bindings
  $('btn-start-game').addEventListener('click', () => {
    soundEngine.playBuild();
    engine.startChapter1();
  });

  $('btn-title-howto').addEventListener('click', () => {
    soundEngine.playWoodTap();
    dialogHowto.showModal();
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
  });

  toggleBgm.addEventListener('click', () => {
    soundEngine.unlock();
    soundEngine.setBgm(!soundEngine.bgmEnabled);
    soundEngine.playWoodTap();
    syncAudioToggles();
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
  });

  btnNextWave.addEventListener('click', () => engine.startNextWave());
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

  $('btn-outcome-title').addEventListener('click', () => {
    dialogOutcome.close();
    dialogOutcome.returnValue = '';
    lastOutcomeShown = 'none';
    engine.exitToTitle();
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
}

bootstrap().catch((err) => {
  console.error('Failed to initialize Animal Mecha TD:', err);
});
