import { soundEngine } from '../audio/soundEngine';
import { TOWERS, TOWER_ORDER, type TowerType } from '../data/gameData';
import {
  CRAFT_PART_COST,
  EVOLUTION_STAGES,
  MAX_PILOT_LEVEL,
  PART_TEMPLATES,
  TRAIN_PILOT_COST,
  TREEHOUSE_TIERS,
  expNeededForLevel,
  type PartCategory,
} from '../data/nurtureData';
import { progressionStore } from '../game/progression';

type NurtureTab = 'pilots' | 'parts' | 'treehouse';
type PartCategoryFilter = 'all' | PartCategory;

const PART_CATEGORY_TABS: { id: PartCategoryFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'power', label: '攻擊' },
  { id: 'speed', label: '射速' },
  { id: 'frost', label: '冰凍' },
  { id: 'crit', label: '暴擊' },
  { id: 'range', label: '射程' },
  { id: 'armor', label: '破甲' },
  { id: 'splash', label: '範圍' },
];

function partIconSvg(cat: PartCategory): string {
  // Hand-drawn wood-framed circular emblem icons matching Style Guide D (#3E3429 ink + wood bezel)
  const frame = `<circle cx="24" cy="24" r="22" fill="#B96423" stroke="#3E3429" stroke-width="2.6"/><circle cx="24" cy="24" r="18" fill="#FFF3DA" stroke="#7B5939" stroke-width="1.6"/>`;
  switch (cat) {
    case 'speed':
      return `<svg viewBox="0 0 48 48" aria-hidden="true">${frame}<circle cx="24" cy="24" r="11" fill="#FA9E32" stroke="#3E3429" stroke-width="2.4"/><circle cx="24" cy="24" r="4.5" fill="#FCDDAA" stroke="#3E3429" stroke-width="2"/><path d="M24 9v4M24 35v4M9 24h4M35 24h4M13.5 13.5l3 3M31.5 31.5l3 3M34.5 13.5l-3 3M16.5 31.5l-3 3" stroke="#3E3429" stroke-width="2.6" stroke-linecap="round"/></svg>`;
    case 'frost':
      return `<svg viewBox="0 0 48 48" aria-hidden="true">${frame}<polygon points="24,10 33,19 30,34 24,38 18,34 15,19" fill="#8CCEEA" stroke="#3E3429" stroke-width="2.4" stroke-linejoin="round"/><polygon points="24,14 29,20 27,31 24,34 21,31 19,20" fill="#E0F7FF"/></svg>`;
    case 'crit':
      return `<svg viewBox="0 0 48 48" aria-hidden="true">${frame}<circle cx="24" cy="24" r="12" fill="#F24A2C" stroke="#3E3429" stroke-width="2.4"/><circle cx="24" cy="24" r="7" fill="#FFD046" stroke="#3E3429" stroke-width="2"/><circle cx="24" cy="24" r="2.8" fill="#3E3429"/><path d="M24 9v5M24 34v5M9 24h5M34 24h5" stroke="#3E3429" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'power':
      return `<svg viewBox="0 0 48 48" aria-hidden="true">${frame}<rect x="12" y="18" width="18" height="12" rx="5" fill="#B96423" stroke="#3E3429" stroke-width="2.4"/><rect x="27" y="15" width="9" height="18" rx="3.5" fill="#FFD046" stroke="#3E3429" stroke-width="2.4"/><circle cx="19" cy="24" r="3" fill="#FCDDAA" stroke="#3E3429" stroke-width="1.8"/></svg>`;
    case 'range':
      return `<svg viewBox="0 0 48 48" aria-hidden="true">${frame}<circle cx="24" cy="24" r="11" fill="#8AAB37" stroke="#3E3429" stroke-width="2.4"/><circle cx="24" cy="24" r="5.5" fill="#FFF3DA" stroke="#3E3429" stroke-width="2"/><circle cx="24" cy="24" r="2.2" fill="#3E3429"/><path d="M24 10v4M24 34v4M10 24h4M34 24h4" stroke="#3E3429" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'armor':
      return `<svg viewBox="0 0 48 48" aria-hidden="true">${frame}<path d="M24 11L35 15.5v8.5c0 7-4.8 11.2-11 13.5C17.8 35.2 13 31 13 24v-8.5z" fill="#C8713A" stroke="#3E3429" stroke-width="2.4" stroke-linejoin="round"/><path d="M24 17v14M18 24h12" stroke="#FFD046" stroke-width="3.2" stroke-linecap="round"/></svg>`;
    case 'splash':
      return `<svg viewBox="0 0 48 48" aria-hidden="true">${frame}<path d="M24 24C24 14 32 11 36 14C36 22 32 27 24 24Z" fill="#91D22F" stroke="#3E3429" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 24C15 22 11 14 16 11C23 12 28 17 24 24Z" fill="#8AAB37" stroke="#3E3429" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 24C28 32 24 38 18 37C15 31 17 25 24 24Z" fill="#E8AC6A" stroke="#3E3429" stroke-width="2.2" stroke-linejoin="round"/><circle cx="24" cy="24" r="3.4" fill="#FCDDAA" stroke="#3E3429" stroke-width="2"/></svg>`;
  }
}

export class NurtureHubController {
  private root: HTMLElement;
  private onBackToTitle: () => void;
  private onStartBattle: () => void;

  private activeTab: NurtureTab = 'pilots';
  private selectedPilot: TowerType = 'hamster';
  private previewEvoStage: 1 | 2 | 3 = 1;
  private selectedPartsTower: TowerType = 'hamster';
  private selectedSlot: 0 | 1 = 0;
  private partCategoryFilter: PartCategoryFilter = 'all';
  private previewTreehouseLv: 1 | 2 | 3 = 1;
  private toastMessage = '';
  private toastTimer: number | null = null;

  constructor(
    root: HTMLElement,
    callbacks: { onBackToTitle: () => void; onStartBattle: () => void },
  ) {
    this.root = root;
    this.onBackToTitle = callbacks.onBackToTitle;
    this.onStartBattle = callbacks.onStartBattle;

    progressionStore.subscribe(() => {
      if (!this.root.classList.contains('hidden')) {
        this.render();
      }
    });
  }

  public open(initialTab: NurtureTab = 'pilots'): void {
    soundEngine.playWoodTap();
    this.activeTab = initialTab;
    this.previewEvoStage = progressionStore.getProfile().pilots[this.selectedPilot].evolutionStage;
    this.previewTreehouseLv = progressionStore.getProfile().treehouseLevel;
    this.root.classList.remove('hidden');
    this.render();
  }

  public close(): void {
    this.root.classList.add('hidden');
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.render();
    this.toastTimer = window.setTimeout(() => {
      this.toastMessage = '';
      this.toastTimer = null;
      if (!this.root.classList.contains('hidden')) this.render();
    }, 2400);
  }

  public render(): void {
    const profile = progressionStore.getProfile();

    this.root.innerHTML = `
      <div class="nurture-shell">
        <header class="nurture-topbar">
          <div class="nurture-topbar-row1">
            <div class="nurture-nav-left">
              <button type="button" class="wood-cta wood-cta-cream wood-cta-sm" data-action="back">← 標題</button>
              <button type="button" class="wood-cta wood-cta-green wood-cta-sm" data-action="battle">出戰</button>
            </div>

            <nav class="nurture-tabs" aria-label="養成工坊分頁">
              <button type="button" class="nurture-tab ${this.activeTab === 'pilots' ? 'is-active' : ''}" data-tab="pilots">機師進化</button>
              <button type="button" class="nurture-tab ${this.activeTab === 'parts' ? 'is-active' : ''}" data-tab="parts">機甲零件</button>
              <button type="button" class="nurture-tab ${this.activeTab === 'treehouse' ? 'is-active' : ''}" data-tab="treehouse">樹屋基地</button>
            </nav>
          </div>

          <div class="nurture-topbar-row2">
            <div class="nurture-resources">
              <div class="resource-pill resource-pill-sm" title="橡果寶石">
                <img src="./assets/ui/icon-gem.png" alt="寶石" class="resource-emblem" />
                <span class="resource-value tabular">${profile.gems}</span>
              </div>
              <div class="resource-pill resource-pill-sm" title="機械齒輪">
                <img src="./assets/enemies/key.png" alt="齒輪素材" class="resource-emblem resource-emblem-key" />
                <span class="resource-value tabular">${profile.gears}</span>
              </div>
            </div>
          </div>
        </header>

        <main class="nurture-body">
          ${this.activeTab === 'pilots' ? this.renderPilotsTab() : ''}
          ${this.activeTab === 'parts' ? this.renderPartsTab() : ''}
          ${this.activeTab === 'treehouse' ? this.renderTreehouseTab() : ''}
        </main>

        ${this.toastMessage ? `<div class="nurture-toast" role="status">${this.toastMessage}</div>` : ''}
      </div>
    `;

    this.bindEvents();
  }

  private renderPilotsTab(): string {
    const profile = progressionStore.getProfile();
    const cfg = TOWERS[this.selectedPilot];
    const prog = profile.pilots[this.selectedPilot];
    const needExp = expNeededForLevel(prog.level);
    const expPct = prog.level >= MAX_PILOT_LEVEL ? 100 : Math.min(100, Math.round((prog.exp / needExp) * 100));

    const previewInfo = EVOLUTION_STAGES[this.previewEvoStage - 1];
    const nextEvo = prog.evolutionStage < 3 ? EVOLUTION_STAGES[prog.evolutionStage as 1 | 2] : null;
    const canTrain =
      prog.level < MAX_PILOT_LEVEL &&
      profile.gems >= TRAIN_PILOT_COST.gems &&
      profile.gears >= TRAIN_PILOT_COST.gears;
    const canEvolve = Boolean(
      nextEvo &&
        prog.level >= nextEvo.reqPilotLevel &&
        profile.gems >= nextEvo.gemsCost &&
        profile.gears >= nextEvo.gearsCost,
    );

    const effLv1 = progressionStore.getEffectiveTowerStats(this.selectedPilot, 1);

    const rosterHtml = TOWER_ORDER.map((t) => {
      const tc = TOWERS[t];
      const tp = profile.pilots[t];
      const stars = [1, 2, 3]
        .map(
          (i) =>
            `<img src="./assets/ui/${i <= tp.evolutionStage ? 'star-filled' : 'star-empty'}.png" alt="" class="mini-star" />`,
        )
        .join('');
      return `
        <button type="button" class="pilot-roster-card ${t === this.selectedPilot ? 'is-selected' : ''}" data-select-pilot="${t}">
          <img src="${tc.badgePath}" alt="${tc.name}" class="roster-badge" />
          <div class="roster-meta">
            <div class="roster-name">${tc.name}</div>
            <div class="roster-sub tabular">Lv.${tp.level} · ${EVOLUTION_STAGES[tp.evolutionStage - 1].label}</div>
            <div class="roster-stars">${stars}</div>
          </div>
        </button>
      `;
    }).join('');

    const evoButtons = EVOLUTION_STAGES.map((ev) => {
      const unlocked = prog.evolutionStage >= ev.stage;
      const isViewing = this.previewEvoStage === ev.stage;
      return `
        <button type="button" class="evo-stage-btn ${isViewing ? 'is-viewing' : ''} ${unlocked ? 'is-unlocked' : 'is-locked'}" data-preview-evo="${ev.stage}">
          <span>${ev.stage}段 · ${ev.label}</span>
          <small>${unlocked ? '已解鎖' : `需 Lv.${ev.reqPilotLevel}`}</small>
        </button>
      `;
    }).join('');

    return `
      <div class="nurture-pilots-layout">
        <aside class="wood-panel-box pilot-roster">
          <div class="roster-header-row">
            <h2 class="section-heading">機師名單</h2>
            <span class="roster-count-pill tabular">共 ${TOWER_ORDER.length} 位</span>
          </div>
          <div class="pilot-roster-list">${rosterHtml}</div>
        </aside>

        <section class="wood-panel-box pilot-detail">
          <div class="pilot-detail-top">
            <div class="pilot-stage-showcase">
              <div class="showcase-sprites">
                <div class="showcase-slot">
                  <img src="${cfg.pilotPath}" alt="${cfg.pilotName}" class="showcase-pilot-img" />
                  <span class="showcase-tag">機師本體</span>
                </div>
                <div class="showcase-slot">
                  <img src="${cfg.spritePaths[this.previewEvoStage - 1]}" alt="${cfg.name} ${previewInfo.label}" class="showcase-mecha-img" />
                  <span class="showcase-tag">${previewInfo.label}</span>
                </div>
              </div>
              <div class="evo-switcher">${evoButtons}</div>
              <p class="evo-perk-note">${previewInfo.label}：${previewInfo.perkDesc}</p>
            </div>

            <div class="pilot-info-col">
              <div class="pilot-title-bar">
                <h2>${cfg.name}</h2>
                <span class="role-tag">${cfg.role}</span>
              </div>

              <div class="exp-block">
                <div class="exp-header tabular">
                  <strong>機師等級 Lv.${prog.level} / ${MAX_PILOT_LEVEL}</strong>
                  <span>${prog.level >= MAX_PILOT_LEVEL ? '已達滿級' : `EXP ${prog.exp} / ${needExp}`}</span>
                </div>
                <div class="wood-progress-track">
                  <div class="wood-progress-fill fill-green" style="width:${expPct}%"></div>
                </div>
                <p class="exp-hint">每升 1 級永久提升：攻擊力 +5%、射速 +2%（目前共 +${(prog.level - 1) * 5}% 傷 / +${(prog.level - 1) * 2}% 射速）</p>
              </div>

              <div class="pilot-stats-compare">
                <div class="compare-chip">
                  <span>實戰攻擊 (Lv.1塔)</span>
                  <strong class="tabular">${effLv1.baseDamage}${effLv1.damage > effLv1.baseDamage ? ` → <em>${effLv1.damage}</em>` : ''}</strong>
                </div>
                <div class="compare-chip">
                  <span>實戰射程</span>
                  <strong class="tabular">${effLv1.baseRange}${effLv1.range > effLv1.baseRange ? ` → <em>${effLv1.range}</em>` : ''}</strong>
                </div>
                <div class="compare-chip">
                  <span>實戰射速</span>
                  <strong class="tabular">${effLv1.baseFireRate}${effLv1.fireRate > effLv1.baseFireRate ? ` → <em>${effLv1.fireRate}</em>` : ''}/秒</strong>
                </div>
                <div class="compare-chip">
                  <span>已裝零件</span>
                  <strong>${effLv1.equippedPartNames.length > 0 ? effLv1.equippedPartNames.join('、') : '未裝備'}</strong>
                </div>
              </div>

              <div class="pilot-action-row">
                <button type="button" class="wood-cta wood-cta-green wood-cta-sm" data-action="train-pilot" ${canTrain ? '' : 'disabled'}>
                  ${prog.level >= MAX_PILOT_LEVEL ? '機師已滿級' : `訓練升級 +${TRAIN_PILOT_COST.expGain} EXP（${TRAIN_PILOT_COST.gems}寶石＋${TRAIN_PILOT_COST.gears}齒輪）`}
                </button>

                ${
                  nextEvo
                    ? `<button type="button" class="wood-cta wood-cta-orange wood-cta-sm" data-action="evolve-pilot" ${canEvolve ? '' : 'disabled'}>
                        突破至 ${nextEvo.label}（需 Lv.${nextEvo.reqPilotLevel}｜${nextEvo.gemsCost}寶石＋${nextEvo.gearsCost}齒輪）
                      </button>`
                    : `<div class="max-badge">★ 已完成究極三段進化！</div>`
                }
              </div>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  private renderPartsTab(): string {
    const profile = progressionStore.getProfile();
    const cfg = TOWERS[this.selectedPartsTower];
    const [slot0, slot1] = progressionStore.getEquippedParts(this.selectedPartsTower);
    const eff = progressionStore.getEffectiveTowerStats(this.selectedPartsTower, 1);
    const canCraft = profile.gems >= CRAFT_PART_COST.gems && profile.gears >= CRAFT_PART_COST.gears;

    const towerStrip = TOWER_ORDER.map((t) => {
      const tc = TOWERS[t];
      const eq = progressionStore.getEquippedParts(t).filter(Boolean).length;
      return `
        <button type="button" class="parts-tower-pill ${t === this.selectedPartsTower ? 'is-selected' : ''}" data-parts-tower="${t}">
          <img src="${tc.badgePath}" alt="${tc.name}" />
          <div>
            <strong>${tc.name}</strong>
            <span class="tabular">零件 ${eq} / 2</span>
          </div>
        </button>
      `;
    }).join('');

    const renderSlot = (slotIdx: 0 | 1) => {
      const part = slotIdx === 0 ? slot0 : slot1;
      const def = part ? PART_TEMPLATES[part.templateId] : null;
      const isActive = this.selectedSlot === slotIdx;
      return `
        <div class="part-socket-card ${isActive ? 'is-active' : ''}" data-select-slot="${slotIdx}">
          <div class="socket-label">插槽 ${slotIdx + 1}</div>
          ${
            def && part
              ? `
                <div class="socket-icon">${partIconSvg(def.category)}</div>
                <div class="socket-name">${def.name}</div>
                <div class="socket-bonus">${def.summary}</div>
                <button type="button" class="socket-unequip-btn" data-unequip-slot="${slotIdx}">卸下</button>
              `
              : `
                <div class="socket-empty-plus">＋</div>
                <div class="socket-empty-text">點擊右側零件裝入</div>
              `
          }
        </div>
      `;
    };

    // Category filter tabs with counts (Lee revision #5)
    const catTabsHtml = PART_CATEGORY_TABS.map((cat) => {
      const cnt =
        cat.id === 'all'
          ? profile.parts.length
          : profile.parts.filter((p) => PART_TEMPLATES[p.templateId]?.category === cat.id).length;
      return `
        <button type="button" class="part-cat-pill ${this.partCategoryFilter === cat.id ? 'is-active' : ''}" data-part-cat="${cat.id}">
          ${cat.label} <span class="tabular">(${cnt})</span>
        </button>
      `;
    }).join('');

    const filteredParts =
      this.partCategoryFilter === 'all'
        ? profile.parts
        : profile.parts.filter((p) => PART_TEMPLATES[p.templateId]?.category === this.partCategoryFilter);

    const inventoryHtml =
      filteredParts.length === 0
        ? `<div class="parts-empty-note">此分類暫時未有零件，可點擊右上方「鍛造新零件」打造或切換「全部」檢視。</div>`
        : filteredParts
            .map((p) => {
              const def = PART_TEMPLATES[p.templateId];
              if (!def) return '';
              const catLabel = PART_CATEGORY_TABS.find((c) => c.id === def.category)?.label ?? def.category;
              const equippedHere = p.equippedTo === this.selectedPartsTower;
              const equippedOther = p.equippedTo && p.equippedTo !== this.selectedPartsTower;
              const holderLabel = p.equippedTo ? `已裝於：${TOWERS[p.equippedTo].name}` : '未裝備';
              return `
                <div class="part-inv-card rarity-${def.rarity} ${equippedHere ? 'is-equipped' : ''}">
                  <div class="part-inv-icon">${partIconSvg(def.category)}</div>
                  <div class="part-inv-info">
                    <div class="part-inv-head">
                      <strong>${def.name}</strong>
                      <span class="cat-badge">${catLabel}</span>
                      <span class="rarity-tag rarity-tag-${def.rarity}">${def.rarityLabel}</span>
                    </div>
                    <div class="part-inv-summary">${def.summary}</div>
                    <div class="part-inv-holder">${holderLabel}</div>
                  </div>
                  <button
                    type="button"
                    class="part-equip-btn"
                    data-equip-part="${p.uid}"
                    ${equippedHere ? 'disabled' : ''}
                  >
                    ${equippedHere ? '已裝上' : equippedOther ? `改裝入槽${this.selectedSlot + 1}` : `裝入槽${this.selectedSlot + 1}`}
                  </button>
                </div>
              `;
            })
            .join('');

    return `
      <div class="nurture-parts-layout">
        <div class="parts-tower-strip">${towerStrip}</div>

        <div class="parts-main-grid">
          <section class="wood-panel-box parts-loadout-panel">
            <div class="loadout-header">
              <img src="${cfg.spritePaths[progressionStore.getProfile().pilots[this.selectedPartsTower].evolutionStage - 1]}" alt="${cfg.name}" class="loadout-mecha-thumb" />
              <div class="loadout-title-wrap">
                <h2>${cfg.name}・零件插槽</h2>
                <p class="loadout-sub">先選插槽 1 或 2，再從右側按分類挑選裝配（即時生效）</p>
              </div>
            </div>

            <div class="part-sockets-row">
              ${renderSlot(0)}
              ${renderSlot(1)}
            </div>

            <div class="loadout-live-stats">
              <div class="compare-chip">
                <span>最終攻擊力</span>
                <strong class="tabular">${eff.baseDamage}${eff.damage > eff.baseDamage ? ` → <em>${eff.damage}</em>` : ''}</strong>
              </div>
              <div class="compare-chip">
                <span>最終射速</span>
                <strong class="tabular">${eff.baseFireRate}${eff.fireRate > eff.baseFireRate ? ` → <em>${eff.fireRate}</em>` : ''}/秒</strong>
              </div>
              <div class="compare-chip">
                <span>最終射程</span>
                <strong class="tabular">${eff.baseRange}${eff.range > eff.baseRange ? ` → <em>${eff.range}</em>` : ''}</strong>
              </div>
              <div class="compare-chip">
                <span>暴擊 / 減速</span>
                <strong class="tabular">暴擊 ${Math.round(eff.critChance * 100)}% · 減速 ${Math.round(eff.slowPercent * 100)}%</strong>
              </div>
            </div>
          </section>

          <section class="wood-panel-box parts-inventory-panel">
            <div class="inv-header-row">
              <h2 class="section-heading">零件倉庫（共 ${profile.parts.length} 件）</h2>
            </div>
            <div class="part-category-bar-wrap">
              <div class="part-category-bar" role="tablist" aria-label="零件分類">${catTabsHtml}</div>
            </div>
            <div class="parts-inventory-list">${inventoryHtml}</div>
            <div class="parts-craft-sticky-bar">
              <button type="button" class="wood-cta wood-cta-orange parts-craft-btn" data-action="craft-part" ${canCraft ? '' : 'disabled'}>
                鍛造新零件（${CRAFT_PART_COST.gems}寶石＋${CRAFT_PART_COST.gears}齒輪）
              </button>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  private renderTreehouseTab(): string {
    const profile = progressionStore.getProfile();
    const curTier = TREEHOUSE_TIERS[profile.treehouseLevel - 1];
    const viewTier = TREEHOUSE_TIERS[this.previewTreehouseLv - 1];
    const nextTier = profile.treehouseLevel < 3 ? TREEHOUSE_TIERS[profile.treehouseLevel as 1 | 2] : null;
    const canUpgrade = Boolean(
      nextTier && profile.gems >= nextTier.upgradeGems && profile.gears >= nextTier.upgradeGears,
    );

    const tierPills = TREEHOUSE_TIERS.map((t) => {
      const unlocked = profile.treehouseLevel >= t.level;
      return `
        <button type="button" class="evo-stage-btn ${this.previewTreehouseLv === t.level ? 'is-viewing' : ''} ${unlocked ? 'is-unlocked' : 'is-locked'}" data-preview-treehouse="${t.level}">
          <span>Lv.${t.level} ${t.name}</span>
          <small>${profile.treehouseLevel === t.level ? '現時外觀' : unlocked ? '已解鎖' : '外觀預覽'}</small>
        </button>
      `;
    }).join('');

    const fmtDelta = (cur: string, nxt: string | null) =>
      nxt ? `${cur} <span class="delta">→ ${nxt}</span>` : `${cur}（滿級）`;

    return `
      <div class="nurture-treehouse-layout">
        <section class="wood-panel-box treehouse-visual-panel">
          <div class="treehouse-frame">
            <img src="${viewTier.imagePath}" alt="${viewTier.name}" class="treehouse-art-img" />
            <div class="treehouse-art-caption">
              <strong>Lv.${viewTier.level} ${viewTier.name}</strong>
              <span>${viewTier.subtitle}</span>
            </div>
          </div>
          <div class="evo-switcher">${tierPills}</div>
        </section>

        <section class="wood-panel-box treehouse-upgrade-panel">
          <h2 class="section-heading">樹屋基地強化與外觀升級</h2>
          <p class="treehouse-intro">升級樹屋唔單止會令基地外觀全面華麗進化，仲會同步點亮戰場上嘅守望吊燈、旗幟同水晶燈塔，並永久強化全軍資源！</p>

          <div class="treehouse-stat-list tabular">
            <div class="th-stat-row">
              <span>橡果核心血量</span>
              <strong>${fmtDelta(`${curTier.maxLives}`, nextTier ? `${nextTier.maxLives}` : null)}</strong>
            </div>
            <div class="th-stat-row">
              <span>開局軍費金幣</span>
              <strong>${fmtDelta(`${curTier.startGold}金`, nextTier ? `${nextTier.startGold}金` : null)}</strong>
            </div>
            <div class="th-stat-row">
              <span>波次通關獎金加成</span>
              <strong>${fmtDelta(`+${Math.round(curTier.waveBonusPct * 100)}%`, nextTier ? `+${Math.round(nextTier.waveBonusPct * 100)}%` : null)}</strong>
            </div>
            <div class="th-stat-row">
              <span>賣塔退還比例</span>
              <strong>${fmtDelta(`${Math.round(curTier.sellRefundRate * 100)}%`, nextTier ? `${Math.round(nextTier.sellRefundRate * 100)}%` : null)}</strong>
            </div>
          </div>

          <div class="th-highlights">
            <h3>${nextTier ? `Lv.${nextTier.level} 升級外觀與效果亮點：` : '已達成 Lv.3 黃金聖樹要塞全部外觀：'}</h3>
            <ul>
              ${(nextTier ?? curTier).visualHighlights.map((h) => `<li>${h}</li>`).join('')}
            </ul>
          </div>

          <div class="th-action-wrap">
            ${
              nextTier
                ? `<button type="button" class="wood-cta wood-cta-green" data-action="upgrade-treehouse" ${canUpgrade ? '' : 'disabled'}>
                    升級至 Lv.${nextTier.level} ${nextTier.name}（${nextTier.upgradeGems}寶石＋${nextTier.upgradeGears}齒輪）
                  </button>`
                : `<div class="max-badge">★ 樹屋基地已升至最高級 Lv.3 黃金聖樹要塞！</div>`
            }
          </div>
        </section>
      </div>
    `;
  }

  private bindEvents(): void {
    this.root.querySelector('[data-action="back"]')?.addEventListener('click', () => {
      soundEngine.playWoodTap();
      this.close();
      this.onBackToTitle();
    });

    this.root.querySelector('[data-action="battle"]')?.addEventListener('click', () => {
      soundEngine.playBuild();
      this.close();
      this.onStartBattle();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playWoodTap();
        this.activeTab = btn.dataset.tab as NurtureTab;
        if (this.activeTab === 'treehouse') {
          this.previewTreehouseLv = progressionStore.getProfile().treehouseLevel;
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-select-pilot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playWoodTap();
        this.selectedPilot = btn.dataset.selectPilot as TowerType;
        this.previewEvoStage = progressionStore.getProfile().pilots[this.selectedPilot].evolutionStage;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-preview-evo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playWoodTap();
        this.previewEvoStage = Number(btn.dataset.previewEvo) as 1 | 2 | 3;
        this.render();
      });
    });

    this.root.querySelector('[data-action="train-pilot"]')?.addEventListener('click', () => {
      const res = progressionStore.trainPilot(this.selectedPilot);
      if (res.ok) {
        soundEngine.playBuild();
        const name = TOWERS[this.selectedPilot].name;
        const lv = progressionStore.getProfile().pilots[this.selectedPilot].level;
        this.showToast(res.leveledUp ? `${name} 升至 Lv.${lv}！戰力永久提升！` : `${name} 獲得 +${TRAIN_PILOT_COST.expGain} EXP`);
      }
    });

    this.root.querySelector('[data-action="evolve-pilot"]')?.addEventListener('click', () => {
      const ok = progressionStore.evolvePilot(this.selectedPilot);
      if (ok) {
        const st = progressionStore.getProfile().pilots[this.selectedPilot].evolutionStage;
        this.previewEvoStage = st;
        soundEngine.playFanfare(true);
        this.showToast(`${TOWERS[this.selectedPilot].name} 成功突破至「${EVOLUTION_STAGES[st - 1].label}」！`);
      }
    });

    // Parts tab events
    this.root.querySelectorAll<HTMLButtonElement>('[data-parts-tower]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playWoodTap();
        this.selectedPartsTower = btn.dataset.partsTower as TowerType;
        const [s0, s1] = progressionStore.getEquippedParts(this.selectedPartsTower);
        this.selectedSlot = !s0 ? 0 : !s1 ? 1 : 0;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-part-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playWoodTap();
        this.partCategoryFilter = btn.dataset.partCat as PartCategoryFilter;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-select-slot]').forEach((card) => {
      card.addEventListener('click', () => {
        soundEngine.playWoodTap();
        this.selectedSlot = Number(card.dataset.selectSlot) as 0 | 1;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-unequip-slot]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.unequipSlot) as 0 | 1;
        if (progressionStore.unequipSlot(this.selectedPartsTower, idx)) {
          soundEngine.playSell();
          this.showToast(`已從插槽 ${idx + 1} 卸下零件`);
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-equip-part]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.equipPart!;
        if (progressionStore.equipPart(uid, this.selectedPartsTower, this.selectedSlot)) {
          soundEngine.playBuild();
          const part = progressionStore.getProfile().parts.find((p) => p.uid === uid);
          const pname = part ? PART_TEMPLATES[part.templateId]?.name : '零件';
          const [, s1] = progressionStore.getEquippedParts(this.selectedPartsTower);
          if (this.selectedSlot === 0 && !s1) this.selectedSlot = 1;
          this.showToast(`已為 ${TOWERS[this.selectedPartsTower].name} 裝備「${pname}」`);
        }
      });
    });

    this.root.querySelector('[data-action="craft-part"]')?.addEventListener('click', () => {
      const crafted = progressionStore.craftPart();
      if (crafted) {
        soundEngine.playFanfare(true);
        const def = PART_TEMPLATES[crafted.templateId];
        this.showToast(`工坊鍛造成功！獲得【${def.rarityLabel}】${def.name}（${def.summary}）`);
      }
    });

    // Treehouse tab events
    this.root.querySelectorAll<HTMLButtonElement>('[data-preview-treehouse]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playWoodTap();
        this.previewTreehouseLv = Number(btn.dataset.previewTreehouse) as 1 | 2 | 3;
        this.render();
      });
    });

    this.root.querySelector('[data-action="upgrade-treehouse"]')?.addEventListener('click', () => {
      if (progressionStore.upgradeTreehouse()) {
        const lv = progressionStore.getProfile().treehouseLevel;
        this.previewTreehouseLv = lv;
        soundEngine.playFanfare(true);
        this.showToast(`樹屋已升級至 Lv.${lv} ${TREEHOUSE_TIERS[lv - 1].name}！基地外觀與開局加成已更新！`);
      }
    });
  }
}
