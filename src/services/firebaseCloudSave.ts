import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { soundEngine } from '../audio/soundEngine';
import { progressionStore, type SaveProfile } from '../game/progression';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;
export type OperationType = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const u = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo:
        u?.providerData?.map((p) => ({ providerId: p.providerId, email: p.email })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export type CloudSyncStatus = 'guest' | 'signing_in' | 'syncing' | 'synced' | 'error';

export interface CloudAuthSnapshot {
  status: CloudSyncStatus;
  user: {
    uid: string;
    displayName: string;
    email: string;
  } | null;
  lastSyncedAt: number | null;
  errorMessage: string | null;
  openInBrowserUrl: string | null;
}

interface CloudSaveDocument {
  ownerId: string;
  version: number;
  gems: number;
  gears: number;
  treehouseLevel: 1 | 2 | 3;
  pilots: SaveProfile['pilots'];
  parts: SaveProfile['parts'];
  battlesWon: number;
  bestStarsCh1: number;
  nextPartSeq: number;
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  updatedAt: number;
  createdAt: Timestamp;
  syncedAt: Timestamp;
  playerName?: string;
  gachaPityCount?: number;
  ownedCards?: string[];
  activeLobbyPilot?: string;
  equippedSkins?: Record<string, string>;
}

function sanitizeEquippedSkins(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (VALID_TOWERS.has(k) && typeof v === 'string' && v.length <= 64) {
      out[k] = v;
    }
  }
  return out;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizePilotEntry(raw: unknown): { level: number; exp: number; evolutionStage: 1 | 2 | 3 } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    level: clampInt(r.level, 1, 10, 1),
    exp: clampInt(r.exp, 0, 100000, 0),
    evolutionStage: clampInt(r.evolutionStage, 1, 3, 1) as 1 | 2 | 3,
  };
}

const VALID_TOWERS = new Set(['hamster', 'penguin', 'redpanda', 'rabbit']);

function sanitizeParts(raw: unknown): SaveProfile['parts'] {
  if (!Array.isArray(raw)) return [];
  const out: SaveProfile['parts'] = [];
  for (const item of raw.slice(0, 100)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.uid !== 'string' || r.uid.length === 0 || r.uid.length > 64) continue;
    if (typeof r.templateId !== 'string' || r.templateId.length === 0 || r.templateId.length > 64) continue;
    const equippedTo =
      typeof r.equippedTo === 'string' && VALID_TOWERS.has(r.equippedTo)
        ? (r.equippedTo as SaveProfile['parts'][number]['equippedTo'])
        : null;
    const slotIndex =
      equippedTo !== null && (r.slotIndex === 0 || r.slotIndex === 1) ? (r.slotIndex as 0 | 1) : null;
    out.push({ uid: r.uid, templateId: r.templateId, equippedTo, slotIndex });
  }
  return out;
}

export function profileScore(p: SaveProfile): number {
  const pilotSum =
    p.pilots.hamster.level +
    p.pilots.penguin.level +
    p.pilots.redpanda.level +
    p.pilots.rabbit.level +
    (p.pilots.hamster.evolutionStage +
      p.pilots.penguin.evolutionStage +
      p.pilots.redpanda.evolutionStage +
      p.pilots.rabbit.evolutionStage) *
      5;
  return p.battlesWon * 50 + p.bestStarsCh1 * 30 + p.treehouseLevel * 40 + pilotSum * 10 + p.parts.length * 8 + Math.round((p.gems + p.gears) * 0.05);
}

function mergeLocalAndCloud(local: SaveProfile, cloud: CloudSaveDocument): SaveProfile {
  const localTs = local.updatedAt ?? 0;
  const cloudTs = clampInt(cloud.updatedAt, 1, Number.MAX_SAFE_INTEGER, Date.now());

  // 1. Pilots: field-level merge (max level, max exp, max evolution stage)
  const mergePilot = (
    p1: { level: number; exp: number; evolutionStage: 1 | 2 | 3 },
    p2: { level: number; exp: number; evolutionStage: 1 | 2 | 3 }
  ) => ({
    level: Math.max(p1.level, p2.level),
    exp: Math.max(p1.exp, p2.exp),
    evolutionStage: Math.max(p1.evolutionStage, p2.evolutionStage) as 1 | 2 | 3,
  });

  const mergedPilots = {
    hamster: mergePilot(local.pilots.hamster, sanitizePilotEntry(cloud.pilots?.hamster)),
    penguin: mergePilot(local.pilots.penguin, sanitizePilotEntry(cloud.pilots?.penguin)),
    redpanda: mergePilot(local.pilots.redpanda, sanitizePilotEntry(cloud.pilots?.redpanda)),
    rabbit: mergePilot(local.pilots.rabbit, sanitizePilotEntry(cloud.pilots?.rabbit)),
  };

  // 2. Parts: union by UID so unique drops/crafts on either device are preserved
  const partMap = new Map<string, SaveProfile['parts'][number]>();
  for (const part of sanitizeParts(cloud.parts)) {
    partMap.set(part.uid, part);
  }
  for (const part of local.parts) {
    partMap.set(part.uid, part);
  }
  const mergedParts = Array.from(partMap.values()).slice(0, 100);

  // 3. Currencies & Treehouse: retain the higher value (anti-loss)
  const gems = Math.max(local.gems, clampInt(cloud.gems, 0, 1000000, local.gems));
  const gears = Math.max(local.gears, clampInt(cloud.gears, 0, 1000000, local.gears));
  const treehouseLevel = Math.max(
    local.treehouseLevel,
    clampInt(cloud.treehouseLevel, 1, 3, local.treehouseLevel)
  ) as 1 | 2 | 3;

  // 4. Combat stats
  const battlesWon = Math.max(local.battlesWon, clampInt(cloud.battlesWon, 0, 100000, local.battlesWon));
  const bestStarsCh1 = Math.max(local.bestStarsCh1, clampInt(cloud.bestStarsCh1, 0, 3, local.bestStarsCh1));
  const nextPartSeq = Math.max(local.nextPartSeq, clampInt(cloud.nextPartSeq, 1, 1000000, local.nextPartSeq));

  const mergedOwnedCards = Array.from(
    new Set([...(local.ownedCards ?? []), ...(cloud.ownedCards ?? [])])
  ).slice(0, 100);

  const mergedPity = Math.max(local.gachaPityCount ?? 0, cloud.gachaPityCount ?? 0);
  const playerName =
    local.playerName && local.playerName !== '聯盟守衛長'
      ? local.playerName
      : cloud.playerName || local.playerName || '聯盟守衛長';

  const mergedEquippedSkins = {
    ...(cloud.equippedSkins ?? {}),
    ...(local.equippedSkins ?? {}),
  };

  const activeLobbyPilot =
    local.activeLobbyPilot && VALID_TOWERS.has(local.activeLobbyPilot)
      ? local.activeLobbyPilot
      : cloud.activeLobbyPilot && VALID_TOWERS.has(cloud.activeLobbyPilot)
        ? (cloud.activeLobbyPilot as SaveProfile['activeLobbyPilot'])
        : 'hamster';

  return {
    ...local,
    version: 2,
    gems,
    gears,
    treehouseLevel,
    pilots: mergedPilots,
    parts: mergedParts,
    battlesWon,
    bestStarsCh1,
    nextPartSeq,
    updatedAt: Math.max(localTs, cloudTs, Date.now()),
    playerName,
    gachaPityCount: mergedPity,
    ownedCards: mergedOwnedCards,
    equippedSkins: mergedEquippedSkins,
    activeLobbyPilot,
  };
}

class CloudSaveController {
  private currentUser: User | null = null;
  private existingCreatedAt: Timestamp | null = null;
  private status: CloudSyncStatus = 'guest';
  private lastSyncedAt: number | null = null;
  private errorMessage: string | null = null;
  private openInBrowserUrl: string | null = null;
  private syncTimer: number | null = null;
  private listeners = new Set<(snap: CloudAuthSnapshot) => void>();

  public init(): void {
    // Subscribe to local progression changes for debounced cloud auto-sync when signed in
    progressionStore.subscribeLocalMutations(() => {
      if (this.currentUser) {
        this.scheduleSync();
      }
    });

    onAuthStateChanged(auth, (user) => {
      // 匿名用戶僅用於背景遙測上傳（方案 A），絕不作為雲端存檔使用者，不觸發存檔合併
      if (!user || user.isAnonymous) {
        this.currentUser = null;
        this.existingCreatedAt = null;
        this.status = 'guest';
        this.errorMessage = null;
        this.emit();
        return;
      }
      this.currentUser = user;
      this.existingCreatedAt = null;
      this.openInBrowserUrl = null;
      void this.reconcileWithCloud(user);
    });
  }

  public subscribe(listener: (snap: CloudAuthSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  public getSnapshot(): CloudAuthSnapshot {
    return {
      status: this.status,
      user: this.currentUser
        ? {
            uid: this.currentUser.uid,
            displayName: this.currentUser.displayName || '萌甲指揮官',
            email: this.currentUser.email || '',
          }
        : null,
      lastSyncedAt: this.lastSyncedAt,
      errorMessage: this.errorMessage,
      openInBrowserUrl: this.openInBrowserUrl,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public async signInWithGoogle(): Promise<void> {
    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
      return;
    }

    if (window.self !== window.top) {
      this.openInBrowserUrl = standaloneUrl.toString();
      this.errorMessage = '嵌入式預覽視窗無法彈出 Google 登入，請點擊下方連結於新瀏覽器分頁登入。';
      this.status = 'error';
      this.emit();
      return;
    }

    this.status = 'signing_in';
    this.errorMessage = null;
    this.openInBrowserUrl = null;
    this.emit();

    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        this.openInBrowserUrl = standaloneUrl.toString();
        this.errorMessage =
          code === 'auth/unauthorized-domain'
            ? '授權網域尚未生效（最多需約 60 秒）或請於正式網址開啟登入。'
            : '瀏覽器封鎖或關閉咗 Google 登入彈窗，請再試或點擊下方於新分頁開啟登入。';
      } else {
        this.errorMessage = 'Google 登入暫時未能完成，本機訪客存檔仍然安全保留。';
      }
      this.status = this.currentUser ? 'synced' : 'error';
      this.emit();
    }
  }

  public async signOutToGuest(): Promise<void> {
    if (this.syncTimer !== null) {
      window.clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    try {
      await signOut(auth);
    } catch {
      // Fall back to guest cleanly
    }
    this.currentUser = null;
    this.existingCreatedAt = null;
    this.status = 'guest';
    this.errorMessage = null;
    this.emit();
  }

  public scheduleSync(): void {
    if (!this.currentUser) return;
    if (this.syncTimer !== null) window.clearTimeout(this.syncTimer);
    this.syncTimer = window.setTimeout(() => {
      this.syncTimer = null;
      void this.syncNow();
    }, 800);
  }

  public async syncNow(): Promise<void> {
    const user = this.currentUser;
    if (!user) return;
    const path = `playerSaves/${user.uid}`;
    this.status = 'syncing';
    this.errorMessage = null;
    this.emit();

    const ref = doc(db, 'playerSaves', user.uid);
    try {
      // Guard against offline/race startup: check if doc already exists so immutable createdAt is preserved
      if (!this.existingCreatedAt) {
        const preCheck = await getDoc(ref);
        if (preCheck.exists()) {
          const existing = preCheck.data()?.createdAt;
          if (existing instanceof Timestamp) {
            this.existingCreatedAt = existing;
          }
        }
      }

      const p = progressionStore.getProfile();
      const payload = {
        ownerId: user.uid,
        version: 2,
        gems: clampInt(p.gems, 0, 1000000, 165),
        gears: clampInt(p.gears, 0, 1000000, 150),
        treehouseLevel: clampInt(p.treehouseLevel, 1, 3, 1),
        pilots: {
          hamster: sanitizePilotEntry(p.pilots.hamster),
          penguin: sanitizePilotEntry(p.pilots.penguin),
          redpanda: sanitizePilotEntry(p.pilots.redpanda),
          rabbit: sanitizePilotEntry(p.pilots.rabbit),
        },
        parts: sanitizeParts(p.parts),
        battlesWon: clampInt(p.battlesWon, 0, 100000, 0),
        bestStarsCh1: clampInt(p.bestStarsCh1, 0, 3, 0),
        nextPartSeq: clampInt(p.nextPartSeq, 1, 1000000, 5),
        sfxEnabled: Boolean(soundEngine.sfxEnabled),
        bgmEnabled: Boolean(soundEngine.bgmEnabled),
        playerName: (p.playerName && typeof p.playerName === 'string' && p.playerName.length >= 2 && p.playerName.length <= 8)
          ? p.playerName
          : '聯盟守衛長',
        gachaPityCount: clampInt(p.gachaPityCount ?? 0, 0, 30, 0),
        ownedCards: (p.ownedCards ?? ['pilot_hamster_base', 'pilot_penguin_base'])
          .filter((c): c is string => typeof c === 'string' && c.length <= 64)
          .slice(0, 100),
        activeLobbyPilot: (p.activeLobbyPilot && VALID_TOWERS.has(p.activeLobbyPilot)) ? p.activeLobbyPilot : 'hamster',
        equippedSkins: sanitizeEquippedSkins(p.equippedSkins),
        updatedAt: clampInt(p.updatedAt ?? Date.now(), 1, Number.MAX_SAFE_INTEGER, Date.now()),
        createdAt: this.existingCreatedAt ?? serverTimestamp(),
        syncedAt: serverTimestamp(),
      };

      await setDoc(ref, payload);
      if (!this.existingCreatedAt) {
        const check = await getDoc(ref);
        const created = check.data()?.createdAt;
        if (created instanceof Timestamp) {
          this.existingCreatedAt = created;
        }
      }
      this.status = 'synced';
      this.lastSyncedAt = Date.now();
      this.emit();
    } catch (err) {
      this.status = 'error';
      this.errorMessage = '雲端同步失敗，進度已安全保留於本機。';
      this.emit();
      try {
        handleFirestoreError(err, this.existingCreatedAt ? OperationType.UPDATE : OperationType.CREATE, path);
      } catch {
        // Structured JSON logged by handleFirestoreError
      }
    }
  }

  private async reconcileWithCloud(user: User): Promise<void> {
    const path = `playerSaves/${user.uid}`;
    this.status = 'syncing';
    this.errorMessage = null;
    this.emit();

    try {
      const ref = doc(db, 'playerSaves', user.uid);
      const snap = await getDoc(ref);
      const local = progressionStore.getProfile();

      if (snap.exists()) {
        const cloud = snap.data() as CloudSaveDocument;
        if (cloud.createdAt instanceof Timestamp) {
          this.existingCreatedAt = cloud.createdAt;
        }
        // Safety: backup local profile to an independent key prior to cloud merge
        try {
          localStorage.setItem('paw-mecha-league-profile-cloud-merge-backup', JSON.stringify(local));
        } catch {}
        const merged = mergeLocalAndCloud(local, cloud);
        progressionStore.replaceProfileFromCloud(merged);
        if (typeof cloud.sfxEnabled === 'boolean') soundEngine.setSfx(cloud.sfxEnabled);
        if (typeof cloud.bgmEnabled === 'boolean') soundEngine.setBgm(cloud.bgmEnabled);
      }
      await this.syncNow();
    } catch (err) {
      this.status = 'error';
      const msg = err instanceof Error ? err.message : String(err);
      this.errorMessage = msg.includes('the client is offline')
        ? '目前離線，已繼續使用本機存檔，連線後自動同步。'
        : '讀取雲端存檔失敗，本機進度不受影響。';
      this.emit();
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch {
        // Structured JSON logged by handleFirestoreError
      }
    }
  }
}

export const cloudSave = new CloudSaveController();

export interface TelemetryPayload {
  eventType: 'session_start' | 'stage_clear' | 'feature_usage' | 'retention_ping';
  stageProgress: number;
  retentionDays: number;
  featuresUsed: string[];
}

export async function uploadTelemetryEvent(
  payload: TelemetryPayload,
): Promise<{ success: boolean; eventId?: string; error?: string }> {
  try {
    let user = auth.currentUser;
    if (!user) {
      const res = await signInAnonymously(auth);
      user = res.user;
    }
    const eventId = `${user.uid}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const eventRef = doc(db, 'telemetryEvents', eventId);
    await setDoc(eventRef, {
      userId: user.uid,
      eventType: payload.eventType,
      stageProgress: Math.max(0, Math.min(100, Math.floor(payload.stageProgress))),
      retentionDays: Math.max(0, Math.min(365, Math.floor(payload.retentionDays))),
      featuresUsed: payload.featuresUsed.slice(0, 20),
      timestamp: serverTimestamp(),
    });
    return { success: true, eventId };
  } catch (err: unknown) {
    console.warn('[Telemetry Scheme A] push fallback:', err);
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
