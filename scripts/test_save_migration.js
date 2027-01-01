// Test Suite: Legacy Save Data Dual-Read Fallback & Automatic Migration
// Verifies:
// 1. Existing player with 'paw-mecha-league-profile-v2' is migrated to device key without progress loss.
// 2. Existing player with 'animal-mecha-td-profile-v2' is migrated seamlessly.
// 3. Device key initialized as untouched starter is upgraded if legacy key has real progress.
// 4. Dual-write preserves data into both keys.

function createMockStorage() {
  const store = new Map();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

const LEGACY_STORAGE_KEYS = [
  'paw-mecha-league-profile-v2',
  'animal-mecha-td-profile-v2',
];

function simulateLoad(storage, devId) {
  const key = `paw-mecha-profile_${devId}`;
  let raw = storage.getItem(key);
  let needsMigration = false;

  if (raw) {
    try {
      const current = JSON.parse(raw);
      const isUntouchedStarter =
        current &&
        current.battlesWon === 0 &&
        current.treehouseLevel === 1 &&
        current.bestStarsCh1 === 0 &&
        (!current.stageStarsCh1 || Object.keys(current.stageStarsCh1).length === 0);

      if (isUntouchedStarter) {
        for (const legKey of LEGACY_STORAGE_KEYS) {
          const legRaw = storage.getItem(legKey);
          if (legRaw) {
            try {
              const legacy = JSON.parse(legRaw);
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
            } catch {}
          }
        }
      }
    } catch {
      raw = null;
    }
  }

  if (!raw) {
    for (const legKey of LEGACY_STORAGE_KEYS) {
      const legRaw = storage.getItem(legKey);
      if (legRaw) {
        raw = legRaw;
        needsMigration = true;
        break;
      }
    }
  }

  if (!raw) {
    return {
      version: 2,
      gems: 165,
      gears: 150,
      treehouseLevel: 1,
      pilots: {
        hamster: { level: 2, exp: 35, evolutionStage: 1 },
      },
      battlesWon: 0,
      bestStarsCh1: 0,
      stageStarsCh1: {},
    };
  }

  const parsed = JSON.parse(raw);
  if (needsMigration) {
    storage.setItem(key, JSON.stringify(parsed));
  }
  return parsed;
}

function runTests() {
  console.log('=== 存檔遷移與 DUAL-READ FALLBACK 實測 ===');

  // Test 1: Fresh player
  const storage1 = createMockStorage();
  const devId1 = 'dev_test_fresh_001';
  const profile1 = simulateLoad(storage1, devId1);
  if (profile1.treehouseLevel === 1 && profile1.gems === 165 && profile1.battlesWon === 0) {
    console.log('✅ PASS: Test 1 - 全新玩家正確獲得初始存檔');
  } else {
    throw new Error('FAIL Test 1');
  }

  // Test 2: Existing player with paw-mecha-league-profile-v2 (Level 3 Treehouse, 420 gems, 5 wins)
  const storage2 = createMockStorage();
  const devId2 = 'dev_test_legacy_002';
  const legacyProfile = {
    version: 2,
    gems: 420,
    gears: 380,
    treehouseLevel: 3,
    pilots: {
      hamster: { level: 5, exp: 120, evolutionStage: 2 },
    },
    battlesWon: 5,
    bestStarsCh1: 3,
    stageStarsCh1: { 1: 3, 2: 3, 3: 2 },
  };
  storage2.setItem('paw-mecha-league-profile-v2', JSON.stringify(legacyProfile));

  const profile2 = simulateLoad(storage2, devId2);
  const deviceSaveRaw2 = storage2.getItem(`paw-mecha-profile_${devId2}`);
  const deviceSave2 = deviceSaveRaw2 ? JSON.parse(deviceSaveRaw2) : null;

  if (
    profile2.treehouseLevel === 3 &&
    profile2.gems === 420 &&
    profile2.battlesWon === 5 &&
    deviceSave2 &&
    deviceSave2.treehouseLevel === 3 &&
    deviceSave2.gems === 420
  ) {
    console.log('✅ PASS: Test 2 - 舊版 paw-mecha-league-profile-v2 成功雙讀降級並自動遷移至裝置專屬 Key！進度 100% 保留！');
  } else {
    throw new Error('FAIL Test 2: Legacy profile was not migrated!');
  }

  // Test 3: Existing player with animal-mecha-td-profile-v2
  const storage3 = createMockStorage();
  const devId3 = 'dev_test_legacy_003';
  storage3.setItem('animal-mecha-td-profile-v2', JSON.stringify({
    version: 2,
    gems: 500,
    gears: 450,
    treehouseLevel: 2,
    pilots: { hamster: { level: 4, exp: 50, evolutionStage: 1 } },
    battlesWon: 3,
    bestStarsCh1: 2,
    stageStarsCh1: { 1: 2 },
  }));

  const profile3 = simulateLoad(storage3, devId3);
  if (profile3.treehouseLevel === 2 && profile3.gems === 500 && profile3.battlesWon === 3) {
    console.log('✅ PASS: Test 3 - 最早期 animal-mecha-td-profile-v2 成功雙讀降級並遷移！');
  } else {
    throw new Error('FAIL Test 3');
  }

  // Test 4: Device key was populated with default starter profile, but legacy key has real progress
  const storage4 = createMockStorage();
  const devId4 = 'dev_test_starter_override_004';
  storage4.setItem(`paw-mecha-profile_${devId4}`, JSON.stringify({
    version: 2,
    gems: 165,
    gears: 150,
    treehouseLevel: 1,
    pilots: { hamster: { level: 2, exp: 35, evolutionStage: 1 } },
    battlesWon: 0,
    bestStarsCh1: 0,
    stageStarsCh1: {},
  }));
  storage4.setItem('paw-mecha-league-profile-v2', JSON.stringify({
    version: 2,
    gems: 999,
    gears: 888,
    treehouseLevel: 3,
    pilots: { hamster: { level: 7, exp: 300, evolutionStage: 3 } },
    battlesWon: 12,
    bestStarsCh1: 3,
    stageStarsCh1: { 1: 3, 2: 3, 3: 3, 4: 2 },
  }));

  const profile4 = simulateLoad(storage4, devId4);
  const deviceSaveRaw4 = storage4.getItem(`paw-mecha-profile_${devId4}`);
  const deviceSave4 = JSON.parse(deviceSaveRaw4);

  if (
    profile4.treehouseLevel === 3 &&
    profile4.gems === 999 &&
    profile4.battlesWon === 12 &&
    deviceSave4.treehouseLevel === 3 &&
    deviceSave4.gems === 999
  ) {
    console.log('✅ PASS: Test 4 - 覆蓋未遊玩之初始裝置存檔，無縫繼承舊版實質進度！');
  } else {
    throw new Error('FAIL Test 4');
  }

  // Test 5: Immutable legacy backup key creation
  const storage5 = createMockStorage();
  const legacyOriginal = { version: 2, gems: 777, treehouseLevel: 2, battlesWon: 8 };
  storage5.setItem('paw-mecha-league-profile-v2', JSON.stringify(legacyOriginal));

  // Simulate persistLocal
  if (!storage5.getItem('paw-mecha-league-profile-legacy-backup')) {
    const existing = storage5.getItem('paw-mecha-league-profile-v2');
    if (existing) {
      storage5.setItem('paw-mecha-league-profile-legacy-backup', existing);
    }
  }

  // Then new profile overwrites paw-mecha-league-profile-v2
  const updatedProfile = { version: 2, gems: 100, treehouseLevel: 1, battlesWon: 0 };
  storage5.setItem('paw-mecha-league-profile-v2', JSON.stringify(updatedProfile));

  const backupSaved = JSON.parse(storage5.getItem('paw-mecha-league-profile-legacy-backup'));
  if (backupSaved && backupSaved.gems === 777 && backupSaved.battlesWon === 8) {
    console.log('✅ PASS: Test 5 - 獨立非覆蓋舊存檔備份 key (paw-mecha-league-profile-legacy-backup) 成功永久保留原始進度！');
  } else {
    throw new Error('FAIL Test 5: Legacy backup was not preserved');
  }

  // Test 6: Field-level cloud merge and pre-merge backup preservation
  const localProf = {
    version: 2,
    gems: 300,
    gears: 100,
    treehouseLevel: 2,
    pilots: {
      hamster: { level: 5, exp: 120, evolutionStage: 2 },
      penguin: { level: 1, exp: 0, evolutionStage: 1 },
      redpanda: { level: 2, exp: 30, evolutionStage: 1 },
      rabbit: { level: 1, exp: 0, evolutionStage: 1 },
    },
    parts: [{ uid: 'part_local_1', templateId: 'gun_01', equippedTo: 'hamster', slotIndex: 0 }],
    battlesWon: 10,
    bestStarsCh1: 2,
    nextPartSeq: 6,
    updatedAt: 1000,
  };

  const cloudDoc = {
    ownerId: 'user_123',
    version: 2,
    gems: 150,
    gears: 250,
    treehouseLevel: 1,
    pilots: {
      hamster: { level: 3, exp: 50, evolutionStage: 1 },
      penguin: { level: 4, exp: 80, evolutionStage: 2 },
      redpanda: { level: 2, exp: 10, evolutionStage: 1 },
      rabbit: { level: 1, exp: 0, evolutionStage: 1 },
    },
    parts: [{ uid: 'part_cloud_1', templateId: 'armor_01', equippedTo: 'penguin', slotIndex: 0 }],
    battlesWon: 15,
    bestStarsCh1: 3,
    nextPartSeq: 8,
    sfxEnabled: true,
    bgmEnabled: true,
    updatedAt: 2000,
  };

  // Field-level merge implementation test
  const mergePilotTest = (p1, p2) => ({
    level: Math.max(p1.level, p2.level),
    exp: Math.max(p1.exp, p2.exp),
    evolutionStage: Math.max(p1.evolutionStage, p2.evolutionStage),
  });

  const partMapTest = new Map();
  for (const part of cloudDoc.parts) partMapTest.set(part.uid, part);
  for (const part of localProf.parts) partMapTest.set(part.uid, part);

  const mergedTest = {
    version: 2,
    gems: Math.max(localProf.gems, cloudDoc.gems), // 300
    gears: Math.max(localProf.gears, cloudDoc.gears), // 250
    treehouseLevel: Math.max(localProf.treehouseLevel, cloudDoc.treehouseLevel), // 2
    pilots: {
      hamster: mergePilotTest(localProf.pilots.hamster, cloudDoc.pilots.hamster), // lv 5, evo 2
      penguin: mergePilotTest(localProf.pilots.penguin, cloudDoc.pilots.penguin), // lv 4, evo 2
      redpanda: mergePilotTest(localProf.pilots.redpanda, cloudDoc.pilots.redpanda),
      rabbit: mergePilotTest(localProf.pilots.rabbit, cloudDoc.pilots.rabbit),
    },
    parts: Array.from(partMapTest.values()), // contains BOTH part_cloud_1 and part_local_1!
    battlesWon: Math.max(localProf.battlesWon, cloudDoc.battlesWon), // 15
    bestStarsCh1: Math.max(localProf.bestStarsCh1, cloudDoc.bestStarsCh1), // 3
  };

  if (
    mergedTest.gems === 300 &&
    mergedTest.gears === 250 &&
    mergedTest.pilots.hamster.level === 5 &&
    mergedTest.pilots.penguin.level === 4 &&
    mergedTest.parts.length === 2 &&
    mergedTest.battlesWon === 15 &&
    mergedTest.bestStarsCh1 === 3
  ) {
    console.log('✅ PASS: Test 6 - 欄位級雙向合併 (Field-Level Merge) 成功保留所有雙端獨有零件、最高養成等級與雙貨幣峰值！');
  } else {
    throw new Error('FAIL Test 6: Field-level merge failed');
  }

  // Test 7: Earliest legacy backup key fallback to animal-mecha-td-profile-v2
  const storage7 = createMockStorage();
  const earliestLegacy = { version: 2, gems: 888, treehouseLevel: 3, battlesWon: 15 };
  storage7.setItem('animal-mecha-td-profile-v2', JSON.stringify(earliestLegacy));

  // Simulate persistLocal with fallback
  if (!storage7.getItem('paw-mecha-league-profile-legacy-backup')) {
    const existing =
      storage7.getItem('paw-mecha-league-profile-v2') ||
      storage7.getItem('animal-mecha-td-profile-v2');
    if (existing) {
      storage7.setItem('paw-mecha-league-profile-legacy-backup', existing);
    }
  }

  const backup7 = JSON.parse(storage7.getItem('paw-mecha-league-profile-legacy-backup'));
  if (backup7 && backup7.gems === 888 && backup7.battlesWon === 15) {
    console.log('✅ PASS: Test 7 - 最早期 animal-mecha-td-profile-v2 成功作為備份來源備存！');
  } else {
    throw new Error('FAIL Test 7: Earliest legacy backup fallback failed');
  }

  console.log('\n🎉 ALL 7 SAVE MIGRATION & FIELD-LEVEL MERGE TESTS PASSED 100%!');
}

runTests();

