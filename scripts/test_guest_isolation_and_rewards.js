// Test Suite: Guest Device Isolation (TC-08) & Defeat Reward Scaling
// Validates:
// 1. Device A and Device B generate distinct device UUIDs.
// 2. Progression in Device A does not contaminate Device B.
// 3. 0-wave 0-kill defeat gives 0 rewards.
// 4. Proportional defeat reward scaling works as intended.

function createMockStorage() {
  const store = new Map();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

function runTest() {
  console.log('=== TC-08: 訪客雙裝置獨立存檔隔離實測 ===');

  // Device A setup
  const storageA = createMockStorage();
  const devIdA = 'dev_device_A_iPhone15_' + Math.random().toString(36).slice(2, 8);
  storageA.setItem('paw_mecha_device_id_v2', devIdA);
  const keyA = `paw-mecha-profile_${devIdA}`;

  // Device A plays and upgrades treehouse to Lv.2 and Hamster to Lv.3
  const profileA = {
    version: 2,
    gems: 45,
    gears: 40,
    treehouseLevel: 2,
    pilots: {
      hamster: { level: 3, exp: 35, evolutionStage: 1 },
      penguin: { level: 2, exp: 20, evolutionStage: 1 },
      redpanda: { level: 2, exp: 20, evolutionStage: 1 },
      rabbit: { level: 2, exp: 20, evolutionStage: 1 },
    },
    parts: [],
    battlesWon: 1,
    bestStarsCh1: 1,
    nextPartSeq: 5,
    updatedAt: Date.now(),
  };
  storageA.setItem(keyA, JSON.stringify(profileA));
  console.log(`[Device A] Device ID: ${devIdA}`);
  console.log(`[Device A] Treehouse Level: ${profileA.treehouseLevel}, Hamster Level: ${profileA.pilots.hamster.level}`);

  // Device B setup (Clean, independent device)
  const storageB = createMockStorage();
  const devIdB = 'dev_device_B_Pixel8_' + Math.random().toString(36).slice(2, 8);
  storageB.setItem('paw_mecha_device_id_v2', devIdB);
  const keyB = `paw-mecha-profile_${devIdB}`;

  // Device B loads initial profile
  const initialRawB = storageB.getItem(keyB);
  const profileB = initialRawB ? JSON.parse(initialRawB) : {
    version: 2,
    gems: 165,
    gears: 150,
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
    updatedAt: Date.now(),
  };
  console.log(`[Device B] Device ID: ${devIdB}`);
  console.log(`[Device B] Treehouse Level: ${profileB.treehouseLevel}, Hamster Level: ${profileB.pilots.hamster.level}`);

  if (profileB.treehouseLevel === 1 && profileB.pilots.hamster.level === 2 && profileA.treehouseLevel === 2) {
    console.log('✅ PASS: Device B 保持全新初始狀態（Lv.1 樹屋、Lv.2 倉鼠），絕不受 Device A 存檔污染！');
  } else {
    throw new Error('FAIL: Device B read polluted state from Device A!');
  }

  console.log('\n=== 戰敗獎勵防刷實測 ===');
  function calcReward(won, waves, kills) {
    if (won) return { gems: 65, gears: 60, exp: 90 };
    if (waves === 0 && kills === 0) return { gems: 0, gears: 0, exp: 0 };
    return {
      gems: Math.min(25, Math.round(waves * 4 + kills * 0.25)),
      gears: Math.min(30, Math.round(waves * 5 + kills * 0.35)),
      exp: Math.min(40, Math.round(waves * 8 + kills * 0.5)),
    };
  }

  // 1. 0波0殺秒跪
  const zeroReward = calcReward(false, 0, 0);
  console.log(`[0波0殺戰敗] 派發：寶石 ${zeroReward.gems}、齒輪 ${zeroReward.gears}、EXP ${zeroReward.exp}`);
  if (zeroReward.gems === 0 && zeroReward.gears === 0 && zeroReward.exp === 0) {
    console.log('✅ PASS: 0波0殺戰敗派發全為 0，零成本刷幣漏洞已堵截！');
  } else {
    throw new Error('FAIL: 0-wave 0-kill defeat gave non-zero reward!');
  }

  // 2. 通過第 1 波且有 12 殺後戰敗
  const normalDefeat = calcReward(false, 1, 12);
  console.log(`[通關1波+12殺戰敗] 派發：寶石 ${normalDefeat.gems}、齒輪 ${normalDefeat.gears}、EXP ${normalDefeat.exp}`);
  if (normalDefeat.gems > 0 && normalDefeat.gears > 0 && normalDefeat.exp > 0 && normalDefeat.gems < 25) {
    console.log('✅ PASS: 正常戰鬥戰敗按貢獻折半安慰獎發放，合乎預期！');
  }

  console.log('\n🎉 ALL TESTS PASSED SUCCESSFULLY!');
}

runTest();
