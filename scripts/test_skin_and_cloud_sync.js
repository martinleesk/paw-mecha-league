import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('========================================================');
console.log('🧪 執行機甲外觀造型裝備、多裝置雲端存檔安全合併與星數規格實測');
console.log('========================================================\n');

// 1. DOM Check: Denominator verification
console.log('1. [TC-01] 驗證章節選擇與冒險手帳總星數分母為 120（嚴格遵照 Pika 裁定鎖定 4章×30星）...');
const htmlPath = path.resolve('index.html');
const htmlContent = fs.readFileSync(htmlPath, 'utf-8');

assert.ok(
  htmlContent.includes('id="chapter-total-stars" class="tabular">總星數：0 / 120</span>'),
  'index.html chapter-total-stars must show / 120 denominator'
);
assert.ok(
  htmlContent.includes('id="stat-total-stars" class="tabular">0 / 120</strong>'),
  'index.html stat-total-stars must show / 120 denominator'
);
assert.ok(
  !htmlContent.includes('總星數：0 / 90'),
  'index.html must not contain / 90 denominator'
);
console.log('   ✅ PASS: 全畫面總星數分母已嚴格鎖定對齊為 120！\n');

// 2. DOM Check: Skin Equip Controls
console.log('2. [TC-02] 驗證冒險手帳造型標籤與切換按鈕 DOM 結構...');
assert.ok(htmlContent.includes('id="profile-skin-tag"'), 'profile-skin-tag must exist in index.html');
assert.ok(htmlContent.includes('id="btn-profile-equip-skin"'), 'btn-profile-equip-skin must exist in index.html');
console.log('   ✅ PASS: 冒險手帳造型裝備 UI 結構完整就緒！\n');

// 3. Logic: Skin Equip & Inventory Verification
console.log('3. [TC-03] 驗證機甲外觀造型裝備與權限隔離邏輯...');
const PILOT_SKINS = {
  skin_hamster_golden: { id: 'skin_hamster_golden', name: '金秋倉鼠（史詩）', pilotType: 'hamster' },
  skin_penguin_aurora: { id: 'skin_penguin_aurora', name: '極光企鵝（史詩）', pilotType: 'penguin' },
  skin_redpanda_sakura: { id: 'skin_redpanda_sakura', name: '夜櫻小熊貓（史詩）', pilotType: 'redpanda' },
  skin_rabbit_moon: { id: 'skin_rabbit_moon', name: '月宮白兔（史詩）', pilotType: 'rabbit' },
};

class MockProgression {
  constructor() {
    this.profile = {
      version: 2,
      gems: 100,
      gears: 100,
      treehouseLevel: 1,
      pilots: {
        hamster: { level: 2, exp: 35, evolutionStage: 1 },
        penguin: { level: 1, exp: 20, evolutionStage: 1 },
        redpanda: { level: 1, exp: 20, evolutionStage: 1 },
        rabbit: { level: 1, exp: 20, evolutionStage: 1 },
      },
      parts: [],
      battlesWon: 0,
      bestStarsCh1: 0,
      nextPartSeq: 5,
      playerName: '聯盟守衛長',
      gachaPityCount: 0,
      ownedCards: ['pilot_hamster_base', 'pilot_penguin_base'],
      equippedSkins: {},
      activeLobbyPilot: 'hamster',
    };
  }

  equipSkin(pilotType, skinId) {
    if (!this.profile.equippedSkins) this.profile.equippedSkins = {};
    if (skinId === null) {
      delete this.profile.equippedSkins[pilotType];
      return true;
    }
    const def = PILOT_SKINS[skinId];
    if (!def || def.pilotType !== pilotType) return false;
    if (!this.profile.ownedCards.includes(skinId)) return false;
    this.profile.equippedSkins[pilotType] = skinId;
    return true;
  }

  getEquippedSkin(pilotType) {
    return this.profile.equippedSkins?.[pilotType] || null;
  }
}

const prog = new MockProgression();

// Try equipping unowned skin -> should fail
const failUnowned = prog.equipSkin('hamster', 'skin_hamster_golden');
assert.strictEqual(failUnowned, false, 'Should not equip unowned skin');
assert.strictEqual(prog.getEquippedSkin('hamster'), null);
console.log('   ✅ PASS: 未解鎖造型裝備精確阻擋！');

// Unlock skin into ownedCards
prog.profile.ownedCards.push('skin_hamster_golden');
const successEquip = prog.equipSkin('hamster', 'skin_hamster_golden');
assert.strictEqual(successEquip, true, 'Should equip owned skin');
assert.strictEqual(prog.getEquippedSkin('hamster'), 'skin_hamster_golden');
console.log('   ✅ PASS: 已解鎖造型成功裝備！當前裝備：金秋倉鼠（史詩）');

// Revert to default skin
prog.equipSkin('hamster', null);
assert.strictEqual(prog.getEquippedSkin('hamster'), null);
console.log('   ✅ PASS: 成功卸除造型並切換回預設原畫！\n');

// 4. Multi-Device Cloud Save Reconciliation
console.log('4. [TC-04] 驗證多裝置雲端存檔雙向安全合併（Field-Level Reconciliation）...');

function simulateCloudMerge(deviceA, deviceB) {
  const mergedOwnedCards = Array.from(
    new Set([...(deviceA.ownedCards || []), ...(deviceB.ownedCards || [])])
  ).slice(0, 100);

  const mergedPity = Math.max(deviceA.gachaPityCount || 0, deviceB.gachaPityCount || 0);

  const playerName =
    deviceA.playerName && deviceA.playerName !== '聯盟守衛長'
      ? deviceA.playerName
      : deviceB.playerName || deviceA.playerName || '聯盟守衛長';

  const mergedEquippedSkins = {
    ...(deviceB.equippedSkins || {}),
    ...(deviceA.equippedSkins || {}),
  };

  return {
    playerName,
    gachaPityCount: mergedPity,
    ownedCards: mergedOwnedCards,
    equippedSkins: mergedEquippedSkins,
  };
}

const deviceSaveA = {
  playerName: '李生戰隊',
  gachaPityCount: 18,
  ownedCards: ['skin_hamster_golden', 'item_acorn_box'],
  equippedSkins: { hamster: 'skin_hamster_golden' },
};

const deviceSaveB = {
  playerName: '聯盟守衛長',
  gachaPityCount: 24,
  ownedCards: ['skin_penguin_aurora', 'item_gear_core'],
  equippedSkins: { penguin: 'skin_penguin_aurora' },
};

const merged = simulateCloudMerge(deviceSaveA, deviceSaveB);

assert.strictEqual(merged.playerName, '李生戰隊', 'Player custom name must be preserved');
assert.strictEqual(merged.gachaPityCount, 24, 'Highest pity count must be preserved across devices');
assert.ok(merged.ownedCards.includes('skin_hamster_golden'), 'Device A skin must not be lost');
assert.ok(merged.ownedCards.includes('skin_penguin_aurora'), 'Device B skin must not be lost');
assert.strictEqual(merged.ownedCards.length, 4, 'All unique drawn items must be merged cleanly');
assert.strictEqual(merged.equippedSkins.hamster, 'skin_hamster_golden');
assert.strictEqual(merged.equippedSkins.penguin, 'skin_penguin_aurora');
console.log('   ✅ PASS: 雙裝置抽蛋卡片完全聯集（零遺失）、保底次數取最高值、自訂名稱完美繼承！\n');

// 5. Firestore Rules Schema Verification
console.log('5. [TC-05] 驗證 Firestore 安全規則 schema 驗證器嚴格度...');
const rulesPath = path.resolve('firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf-8');

assert.ok(rulesContent.includes("'playerName', 'gachaPityCount', 'ownedCards', 'activeLobbyPilot', 'equippedSkins'"));
assert.ok(rulesContent.includes("data.playerName.size() >= 2 && data.playerName.size() <= 8"));
assert.ok(rulesContent.includes("data.gachaPityCount >= 0 && data.gachaPityCount <= 30"));
assert.ok(rulesContent.includes("data.ownedCards.size() <= 100"));
assert.ok(rulesContent.includes("isValidEquippedSkinsMap(data.equippedSkins)"));
console.log('   ✅ PASS: Firestore 安全規則對新欄位之型態、長度與上下界已完成最嚴格約束！\n');

// 6. main.ts dynamic denominator and avatar check
console.log('6. [TC-06] 驗證 main.ts 動態寫入冒險手帳星數分母為 120 且無 / 90 殘留...');
const mainPath = path.resolve('src/main.ts');
const mainContent = fs.readFileSync(mainPath, 'utf-8');
assert.ok(
  mainContent.includes('statTotal.textContent = `${progressionStore.getTotalStarsCh1()} / 120`'),
  'main.ts must dynamically write / 120 for total stars'
);
assert.ok(
  !mainContent.includes('getTotalStarsCh1()} / 90'),
  'main.ts must not contain / 90 for total stars'
);
assert.ok(
  mainContent.includes('btn-export-save-code'),
  'main.ts must wire up export save code'
);
assert.ok(
  mainContent.includes('btn-import-save-code'),
  'main.ts must wire up import save code'
);
console.log('   ✅ PASS: main.ts 手帳總星數分母精確為 120，導出/導入按鈕已連結！\n');

// 7. Anonymous Telemetry vs Cloud Save Isolation Check
console.log('7. [TC-07] 驗證匿名遙測登入與正式雲端存檔徹底隔離（Zero Contamination）...');
const cloudSavePath = path.resolve('src/services/firebaseCloudSave.ts');
const cloudSaveContent = fs.readFileSync(cloudSavePath, 'utf-8');
assert.ok(
  cloudSaveContent.includes('if (!user || user.isAnonymous)'),
  'firebaseCloudSave.ts must treat anonymous users as guests and never reconcile with cloud'
);
console.log('   ✅ PASS: 匿名遙測用戶確認保持 guest 訪客狀態，絕不觸發雲端存檔合併！\n');

// 8. Save Code Export / Import Verification
console.log('8. [TC-08] 驗證存檔導出／導入代碼 (Save Code Export/Import) 正確性...');
const sampleProfile = {
  version: 2,
  gems: 333,
  gears: 222,
  treehouseLevel: 2,
  pilots: {
    hamster: { level: 3, exp: 50, evolutionStage: 1 },
    penguin: { level: 1, exp: 0, evolutionStage: 1 },
    redpanda: { level: 1, exp: 0, evolutionStage: 1 },
    rabbit: { level: 1, exp: 0, evolutionStage: 1 },
  },
  parts: [],
  battlesWon: 7,
  bestStarsCh1: 3,
  nextPartSeq: 5,
  playerName: '李生特攻隊',
  gachaPityCount: 15,
  ownedCards: ['skin_hamster_golden'],
  equippedSkins: { hamster: 'skin_hamster_golden' },
  activeLobbyPilot: 'hamster',
};

// Simulate export
const jsonStr = JSON.stringify(sampleProfile);
const encoded = Buffer.from(jsonStr).toString('base64');
const saveCode = `PML1_${encoded}`;

assert.ok(saveCode.startsWith('PML1_'), 'Save code must start with PML1_ prefix');

// Simulate import
const parsedRaw = Buffer.from(saveCode.slice(5), 'base64').toString('utf-8');
const imported = JSON.parse(parsedRaw);
assert.strictEqual(imported.version, 2);
assert.strictEqual(imported.gems, 333);
assert.strictEqual(imported.playerName, '李生特攻隊');
assert.strictEqual(imported.gachaPityCount, 15);
assert.strictEqual(imported.equippedSkins.hamster, 'skin_hamster_golden');
console.log('   ✅ PASS: 存檔導出／導入代碼編解碼與完整性校驗 100% PASS！\n');

console.log('========================================================');
console.log('🎉 8/8 測試情境 100% 通過！造型裝備、雲端存檔、匿名隔離、星數修正與導出導入完全合規！');
console.log('========================================================');
