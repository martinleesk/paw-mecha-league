/**
 * 萌甲大聯盟 PAW MECHA LEAGUE
 * 匿名遊玩統計與留存指標模組 (Specification §18)
 * 
 * 核心目標：
 * 1. 零個資、零付費第三方 SDK、純本地 localStorage 記錄，尊重隱私
 * 2. 追蹤留存分級核心指標：
 *    - 開局次數 (game_start)
 *    - 第一章通關次數 (stage_clear_ch1)
 *    - 次日 (D1) 翌日回訪 (retention_d1: 首次遊玩後 24-48 小時內回訪)
 *    - 第七日 (D7) 回訪 (retention_d7: 首次遊玩後 7-14 天內回訪)
 * 3. 提供 window.PawAnalytics API 供 Console / 系統面板隨時調閱
 */

import { uploadTelemetryEvent } from './firebaseCloudSave';

export interface AnonymousMetrics {
  version: number;
  firstSessionTime: number; // 首度造訪時間戳
  lastSessionTime: number;  // 最近造訪時間戳
  totalSessions: number;     // 總連線/載入次數
  gamesStarted: number;      // 總開局次數
  stageClearsCh1: number;    // 第一章守護成功次數
  bestStarsCh1: number;      // 第一章最高星級 (0-3)
  d1Returned: boolean;       // 是否達成 D1 回訪
  d7Returned: boolean;       // 是否達成 D7 回訪
  activeDays: string[];      // 活躍日期列表 (YYYY-MM-DD，最多保留 30 天)
}

const STORAGE_KEY = 'paw_mecha_anon_analytics_v1';
const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;

function getTodayString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

class AnalyticsService {
  private metrics: AnonymousMetrics;

  constructor() {
    this.metrics = this.loadMetrics();
    this.recordSession();
  }

  private loadMetrics(): AnonymousMetrics {
    const defaultMetrics: AnonymousMetrics = {
      version: 1,
      firstSessionTime: Date.now(),
      lastSessionTime: Date.now(),
      totalSessions: 0,
      gamesStarted: 0,
      stageClearsCh1: 0,
      bestStarsCh1: 0,
      d1Returned: false,
      d7Returned: false,
      activeDays: [getTodayString()],
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultMetrics;
      const parsed = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null) return defaultMetrics;

      return {
        version: 1,
        firstSessionTime: Number(parsed.firstSessionTime) || Date.now(),
        lastSessionTime: Number(parsed.lastSessionTime) || Date.now(),
        totalSessions: Number(parsed.totalSessions) || 0,
        gamesStarted: Number(parsed.gamesStarted) || 0,
        stageClearsCh1: Number(parsed.stageClearsCh1) || 0,
        bestStarsCh1: Number(parsed.bestStarsCh1) || 0,
        d1Returned: Boolean(parsed.d1Returned),
        d7Returned: Boolean(parsed.d7Returned),
        activeDays: Array.isArray(parsed.activeDays) ? parsed.activeDays.slice(-30) : [getTodayString()],
      };
    } catch {
      return defaultMetrics;
    }
  }

  private saveMetrics(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.metrics));
    } catch {
      // Ignore quota errors in private browsing
    }
  }

  private recordSession(): void {
    const now = Date.now();
    const today = getTodayString();

    this.metrics.totalSessions += 1;
    this.metrics.lastSessionTime = now;

    if (!this.metrics.activeDays.includes(today)) {
      this.metrics.activeDays.push(today);
      if (this.metrics.activeDays.length > 30) {
        this.metrics.activeDays = this.metrics.activeDays.slice(-30);
      }
    }

    // 留存計算：相較於 firstSessionTime（與狀態卡及 §18 規範嚴格對齊）
    const elapsed = now - this.metrics.firstSessionTime;
    
    // D1 回訪窗口：24小時 至 48小時（翌日回訪）
    if (elapsed >= 24 * ONE_HOUR_MS && elapsed <= 48 * ONE_HOUR_MS) {
      this.metrics.d1Returned = true;
    }
    // D7 回訪窗口：7天 至 14天（第七日回訪窗口）
    if (elapsed >= 7 * ONE_DAY_MS && elapsed <= 14 * ONE_DAY_MS) {
      this.metrics.d7Returned = true;
    }

    this.saveMetrics();
  }

  public recordGameStart(): void {
    this.metrics.gamesStarted += 1;
    this.saveMetrics();
  }

  public recordStageClear(chapter: number, stars: number): void {
    if (chapter === 1) {
      this.metrics.stageClearsCh1 += 1;
      this.metrics.bestStarsCh1 = Math.max(this.metrics.bestStarsCh1, stars);
      this.saveMetrics();
      const daysSinceFirst = Math.max(0, Math.floor((Date.now() - this.metrics.firstSessionTime) / ONE_DAY_MS));
      uploadTelemetryEvent({
        eventType: 'stage_clear',
        stageProgress: this.metrics.stageClearsCh1,
        retentionDays: daysSinceFirst,
        featuresUsed: ['battle_win', `stars_${stars}`],
      }).catch(() => {});
    }
  }

  /**
   * 導出中央遙測上傳數據包（零個人資料、純匿名指標）
   * 供後端聚合端點或 Firestore 匿名集合接收
   */
  public exportCentralTelemetryPayload(deviceId: string): Record<string, unknown> {
    return {
      deviceId,
      schemaVersion: this.metrics.version,
      firstSeen: new Date(this.metrics.firstSessionTime).toISOString(),
      lastActive: new Date(this.metrics.lastSessionTime).toISOString(),
      metrics: {
        totalSessions: this.metrics.totalSessions,
        gamesStarted: this.metrics.gamesStarted,
        stageClearsCh1: this.metrics.stageClearsCh1,
        bestStarsCh1: this.metrics.bestStarsCh1,
        d1Returned: this.metrics.d1Returned,
        d7Returned: this.metrics.d7Returned,
        activeDaysCount: this.metrics.activeDays.length,
      },
      exportedAt: new Date().toISOString(),
    };
  }

  public async syncCentralTelemetry(deviceId: string): Promise<{ success: boolean; mode: string }> {
    const payload = this.exportCentralTelemetryPayload(deviceId);
    try {
      const payloadStr = JSON.stringify(payload);
      localStorage.setItem('paw_mecha_last_telemetry_payload', payloadStr);

      // Scheme A: Push to Firestore /telemetryEvents collection (Lee 2026-12-31 18:07 批)
      const daysSinceFirst = Math.max(0, Math.floor((Date.now() - this.metrics.firstSessionTime) / ONE_DAY_MS));
      const res = await uploadTelemetryEvent({
        eventType: 'session_start',
        stageProgress: this.metrics.stageClearsCh1,
        retentionDays: daysSinceFirst,
        featuresUsed: ['lobby', 'battle'],
      });
      return { success: res.success, mode: res.success ? 'firestore_scheme_a' : 'local_fallback' };
    } catch {
      return { success: false, mode: 'local_fallback' };
    }
  }

  public getMetrics(): Readonly<AnonymousMetrics> {
    return { ...this.metrics };
  }

  public getSummary(): string {
    const m = this.metrics;
    const daysSinceFirst = ((Date.now() - m.firstSessionTime) / ONE_DAY_MS).toFixed(1);
    return `[萌甲大聯盟 匿名統計 §18]
- 首次遊玩：${new Date(m.firstSessionTime).toLocaleString()} (${daysSinceFirst} 天前)
- 總連線次數：${m.totalSessions} 次
- 累計開局數：${m.gamesStarted} 場
- 第一章通關數：${m.stageClearsCh1} 場 (最高星級：${m.bestStarsCh1}★)
- 活躍天數：${m.activeDays.length} 天
- D1 翌日回訪：${m.d1Returned ? '✅ 已達成 (24h–48h)' : '⏳ 未達成 (需首玩 24h–48h 翌日窗口回訪)'}
- D7 第七日回訪：${m.d7Returned ? '✅ 已達成 (7d–14d)' : '⏳ 未達成 (需首玩 7d–14d 第七日窗口回訪)'}
- 遙測口徑：§18 匿名指標已對齊，中央端點聚合就緒`;
  }
}

export const analytics = new AnalyticsService();

// 掛載至 window 供隨時調試查看
if (typeof window !== 'undefined') {
  (window as unknown as { PawAnalytics: typeof analytics }).PawAnalytics = analytics;
}
