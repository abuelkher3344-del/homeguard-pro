import { initializeApp, deleteApp, FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  set,
  push,
  onValue,
  off,
  remove,
  Database,
  Unsubscribe
} from 'firebase/database';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject,
  FirebaseStorage
} from 'firebase/storage';
import {
  FirebaseConfigData,
  DeviceStatus,
  LocationPoint,
  RecordingItem,
  RemoteCommandType,
  SafeZone,
  SyncedNotification,
  CallLogEntry,
  SmsMessageEntry,
  ContactEntry,
  AppUsageSummary,
  PhoneLinkSettings
} from '../types';

import { getAppMode, scopedKey } from '../utils/appMode';

const CONFIG_STORAGE_BASE = 'homeguard_firebase_config_v1';
const DISCONNECTED_BASE = 'homeguard_firebase_manual_disconnect_v1';

const getConfigStorageKey = () => scopedKey(CONFIG_STORAGE_BASE);
const getDisconnectedKey = () => scopedKey(DISCONNECTED_BASE);

export const DEFAULT_DATABASE_URL = 'https://homeguard-pro-family-default-rtdb.firebaseio.com';
export const DEFAULT_FIREBASE_CONFIG: FirebaseConfigData = {
  apiKey: 'AIzaSyHomeGuardFamilyDefaultKey',
  databaseURL: DEFAULT_DATABASE_URL,
  projectId: 'homeguard-pro-family',
  storageBucket: 'homeguard-pro-family.firebasestorage.app',
  appId: '1:000000000000:web:homeguardpro'
};

class FirebaseService {
  private app: FirebaseApp | null = null;
  private db: Database | null = null;
  private storage: FirebaseStorage | null = null;
  private currentConfig: FirebaseConfigData | null = null;

  constructor() {
    const appMode = getAppMode();
    const manuallyDisconnected = localStorage.getItem(getDisconnectedKey()) === '1';
    const saved = this.loadSavedConfig();
    if (appMode === 'demo') {
      // Demo Preview mode stays isolated offline unless the user explicitly connects a custom config
      if (saved && !manuallyDisconnected) {
        try {
          this.connect(saved);
        } catch {
          // Ignore invalid saved config in demo mode
        }
      }
      return;
    }

    if (saved) {
      try {
        this.connect(saved);
      } catch {
        // Ignore invalid saved config until user updates it
      }
    } else if (!manuallyDisconnected) {
      try {
        this.connect(DEFAULT_FIREBASE_CONFIG, false);
      } catch {
        // Fallback silently if browser blocks network/init
      }
    }
  }

  loadSavedConfig(): FirebaseConfigData | null {
    try {
      const raw = localStorage.getItem(getConfigStorageKey());
      if (!raw) return null;
      const parsed = JSON.parse(raw) as FirebaseConfigData;
      if (parsed.databaseURL) {
        return {
          ...DEFAULT_FIREBASE_CONFIG,
          ...parsed,
          databaseURL: parsed.databaseURL.trim().replace(/\/+$/, '') || DEFAULT_DATABASE_URL
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  saveConfig(config: FirebaseConfigData): void {
    localStorage.setItem(getConfigStorageKey(), JSON.stringify(config));
  }

  clearConfig(): void {
    localStorage.removeItem(getConfigStorageKey());
    localStorage.setItem(getDisconnectedKey(), '1');
    if (this.app) {
      deleteApp(this.app).catch(() => {});
    }
    this.app = null;
    this.db = null;
    this.storage = null;
    this.currentConfig = null;
  }

  connect(config: FirebaseConfigData, persist = true): boolean {
    const normalizedUrl = (config.databaseURL || DEFAULT_DATABASE_URL).trim().replace(/\/+$/, '');
    if (!normalizedUrl.startsWith('https://')) {
      throw new Error('يرجى إدخال رابط Firebase Realtime Database صحيح يبدأ بـ https://');
    }
    const effectiveConfig: FirebaseConfigData = {
      ...DEFAULT_FIREBASE_CONFIG,
      ...config,
      apiKey: config.apiKey?.trim() || DEFAULT_FIREBASE_CONFIG.apiKey,
      databaseURL: normalizedUrl,
      projectId: config.projectId?.trim() || DEFAULT_FIREBASE_CONFIG.projectId,
      storageBucket: config.storageBucket?.trim() || DEFAULT_FIREBASE_CONFIG.storageBucket,
      appId: config.appId?.trim() || DEFAULT_FIREBASE_CONFIG.appId
    };
    if (this.app) {
      deleteApp(this.app).catch(() => {});
    }
    localStorage.removeItem(getDisconnectedKey());
    this.app = initializeApp(effectiveConfig, `homeguard-${Date.now()}`);
    this.db = getDatabase(this.app, normalizedUrl);
    this.storage = effectiveConfig.storageBucket ? getStorage(this.app) : null;
    this.currentConfig = effectiveConfig;
    if (persist) {
      this.saveConfig(effectiveConfig);
    }
    return true;
  }

  isConnected(): boolean {
    return this.db !== null && this.currentConfig !== null;
  }

  getConfig(): FirebaseConfigData | null {
    return this.currentConfig;
  }

  getDatabaseInstance(): Database | null {
    return this.db;
  }

  // Register a 6-digit pairing session in RTDB so Android can claim it
  async registerPairingCode(code: string, deviceId: string, deviceName: string): Promise<void> {
    if (!this.db) return;
    await set(ref(this.db, `pairing/${code}`), {
      deviceId,
      deviceName,
      createdAt: Date.now(),
      status: 'waiting'
    });
  }

  listenPairingStatus(
    code: string,
    callback: (data: { status: string; deviceId?: string; deviceName?: string; model?: string } | null) => void
  ): Unsubscribe {
    if (!this.db) return () => {};
    const pairingRef = ref(this.db, `pairing/${code}`);
    return onValue(pairingRef, (snap) => {
      callback(snap.val());
    });
  }

  listenDevices(callback: (devices: Record<string, any>) => void): Unsubscribe {
    if (!this.db) return () => {};
    const devicesRef = ref(this.db, 'devices');
    return onValue(devicesRef, (snap) => {
      callback(snap.val() || {});
    });
  }

  listenPairingRecords(callback: (pairings: Record<string, any>) => void): Unsubscribe {
    if (!this.db) return () => {};
    const pairingRef = ref(this.db, 'pairing');
    return onValue(pairingRef, (snap) => {
      callback(snap.val() || {});
    });
  }

  listenDeviceStatus(deviceId: string, callback: (status: DeviceStatus | null) => void): Unsubscribe {
    if (!this.db) return () => {};
    const statusRef = ref(this.db, `devices/${deviceId}/status`);
    return onValue(statusRef, (snap) => {
      callback(snap.val());
    });
  }

  listenDeviceLocation(
    deviceId: string,
    onCurrent: (loc: LocationPoint | null) => void,
    onHistory: (history: LocationPoint[]) => void
  ): () => void {
    if (!this.db) return () => {};
    const currentRef = ref(this.db, `devices/${deviceId}/location/current`);
    const historyRef = ref(this.db, `devices/${deviceId}/location/history`);

    const unsubCurrent = onValue(currentRef, (snap) => {
      onCurrent(snap.val());
    });
    const unsubHistory = onValue(historyRef, (snap) => {
      const val = snap.val();
      if (!val) {
        onHistory([]);
        return;
      }
      const list = Object.values(val) as LocationPoint[];
      list.sort((a, b) => a.timestamp - b.timestamp);
      onHistory(list.slice(-100));
    });

    return () => {
      unsubCurrent();
      unsubHistory();
    };
  }

  listenRecordings(deviceId: string, callback: (items: RecordingItem[]) => void): Unsubscribe {
    if (!this.db) return () => {};
    const recRef = ref(this.db, `devices/${deviceId}/recordings`);
    return onValue(recRef, (snap) => {
      const val = snap.val();
      if (!val) {
        callback([]);
        return;
      }
      const list: RecordingItem[] = Object.entries(val).map(([id, item]: [string, any]) => ({
        id,
        ...item
      }));
      list.sort((a, b) => b.timestamp - a.timestamp);
      callback(list);
    });
  }

  async sendCommand(deviceId: string, type: RemoteCommandType, payload: Record<string, any> = {}): Promise<void> {
    if (!this.db) return;
    await set(ref(this.db, `devices/${deviceId}/command`), {
      id: `cmd_${Date.now()}`,
      type,
      payload,
      timestamp: Date.now()
    });
  }

  async saveSafeZones(deviceId: string, zones: SafeZone[]): Promise<void> {
    if (!this.db) return;
    await set(ref(this.db, `devices/${deviceId}/safeZones`), zones);
  }

  async uploadRecordingBlob(
    deviceId: string,
    blob: Blob,
    type: 'video' | 'audio' | 'snapshot',
    ext: string,
    title: string,
    durationSec?: number
  ): Promise<RecordingItem | null> {
    if (!this.storage || !this.db) return null;
    const timestamp = Date.now();
    const folder = type === 'video' ? 'videos' : type === 'audio' ? 'audio' : 'snapshots';
    const path = `devices/${deviceId}/${folder}/${timestamp}.${ext}`;
    const fileRef = storageRef(this.storage, path);
    await uploadBytes(fileRef, blob);
    const url = await getDownloadURL(fileRef);

    const recListRef = ref(this.db, `devices/${deviceId}/recordings`);
    const newRecRef = push(recListRef);
    const item: RecordingItem = {
      id: newRecRef.key || `rec_${timestamp}`,
      type,
      title,
      url,
      storagePath: path,
      durationSec,
      sizeBytes: blob.size,
      timestamp
    };
    await set(newRecRef, item);
    return item;
  }

  async deleteRecording(deviceId: string, item: RecordingItem): Promise<void> {
    if (!this.db) return;
    await remove(ref(this.db, `devices/${deviceId}/recordings/${item.id}`));
    if (this.storage && item.storagePath) {
      try {
        await deleteObject(storageRef(this.storage, item.storagePath));
      } catch {
        // File might already be deleted
      }
    }
  }

  // WebRTC Signaling helpers
  async clearSignaling(deviceId: string): Promise<void> {
    if (!this.db) return;
    await remove(ref(this.db, `devices/${deviceId}/webrtc`));
  }

  listenWebRTCOffer(deviceId: string, callback: (offer: { type: RTCSdpType; sdp: string } | null) => void): Unsubscribe {
    if (!this.db) return () => {};
    const offerRef = ref(this.db, `devices/${deviceId}/webrtc/offer`);
    return onValue(offerRef, (snap) => {
      callback(snap.val());
    });
  }

  async sendWebRTCAnswer(deviceId: string, answer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.db) return;
    await set(ref(this.db, `devices/${deviceId}/webrtc/answer`), {
      type: answer.type,
      sdp: answer.sdp,
      timestamp: Date.now()
    });
  }

  async addViewerIceCandidate(deviceId: string, candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.db) return;
    await push(ref(this.db, `devices/${deviceId}/webrtc/viewerCandidates`), {
      candidate: candidate.candidate,
      sdpMid: candidate.sdpMid,
      sdpMLineIndex: candidate.sdpMLineIndex
    });
  }

  listenAndroidIceCandidates(deviceId: string, callback: (candidate: RTCIceCandidateInit) => void): () => void {
    if (!this.db) return () => {};
    const candRef = ref(this.db, `devices/${deviceId}/webrtc/androidCandidates`);
    const seen = new Set<string>();
    const unsub = onValue(candRef, (snap) => {
      const val = snap.val();
      if (!val) return;
      Object.entries(val).forEach(([key, data]: [string, any]) => {
        if (!seen.has(key) && data?.candidate) {
          seen.add(key);
          callback({
            candidate: data.candidate,
            sdpMid: data.sdpMid,
            sdpMLineIndex: data.sdpMLineIndex
          });
        }
      });
    });
    return () => {
      off(candRef);
      unsub();
    };
  }

  // Cross-Device Phone Link Sync Listeners & Actions
  listenNotifications(deviceId: string, callback: (items: SyncedNotification[]) => void): Unsubscribe {
    if (!this.db) return () => {};
    const notifRef = ref(this.db, `devices/${deviceId}/phoneLink/notifications`);
    return onValue(notifRef, (snap) => {
      const val = snap.val();
      if (!val) {
        callback([]);
        return;
      }
      const list: SyncedNotification[] = Object.entries(val).map(([id, item]: [string, any]) => ({
        id,
        packageName: item?.packageName || '',
        appName: item?.appName || 'تطبيق',
        title: item?.title || '',
        text: item?.text || '',
        timestamp: Number(item?.timestamp || Date.now()),
        category: item?.category,
        isOngoing: Boolean(item?.isOngoing)
      }));
      list.sort((a, b) => b.timestamp - a.timestamp);
      callback(list.slice(0, 150));
    });
  }

  listenCallLogs(deviceId: string, callback: (items: CallLogEntry[], updatedAt: number) => void): Unsubscribe {
    if (!this.db) return () => {};
    const callsRef = ref(this.db, `devices/${deviceId}/phoneLink/calls`);
    return onValue(callsRef, (snap) => {
      const val = snap.val();
      if (!val) {
        callback([], 0);
        return;
      }
      const rawItems = val.items;
      const arr: CallLogEntry[] = Array.isArray(rawItems)
        ? rawItems
        : rawItems
        ? Object.values(rawItems)
        : [];
      const cleaned = arr
        .filter((c: any) => c && (c.number || c.name))
        .map((c: any, idx: number) => ({
          id: String(c.id || `call_${idx}`),
          name: String(c.name || 'رقم غير مسجل'),
          number: String(c.number || ''),
          type: (c.type || 'incoming') as CallLogEntry['type'],
          durationSec: Number(c.durationSec || 0),
          timestamp: Number(c.timestamp || Date.now())
        }))
        .sort((a, b) => b.timestamp - a.timestamp);
      callback(cleaned, Number(val.updatedAt || 0));
    });
  }

  listenSmsMessages(deviceId: string, callback: (items: SmsMessageEntry[], updatedAt: number) => void): Unsubscribe {
    if (!this.db) return () => {};
    const smsRef = ref(this.db, `devices/${deviceId}/phoneLink/sms`);
    return onValue(smsRef, (snap) => {
      const val = snap.val();
      if (!val) {
        callback([], 0);
        return;
      }
      const rawItems = val.items;
      const arr: any[] = Array.isArray(rawItems) ? rawItems : rawItems ? Object.values(rawItems) : [];
      const cleaned: SmsMessageEntry[] = arr
        .filter((m) => m && (m.body || m.address))
        .map((m, idx) => ({
          id: String(m.id || `sms_${idx}`),
          senderName: String(m.senderName || m.address || 'مرسل غير معروف'),
          address: String(m.address || ''),
          body: String(m.body || ''),
          type: (m.type === 'sent' ? 'sent' : 'inbox') as 'inbox' | 'sent',
          timestamp: Number(m.timestamp || Date.now())
        }))
        .sort((a, b) => b.timestamp - a.timestamp);
      callback(cleaned, Number(val.updatedAt || 0));
    });
  }

  listenContacts(deviceId: string, callback: (items: ContactEntry[], updatedAt: number) => void): Unsubscribe {
    if (!this.db) return () => {};
    const contactsRef = ref(this.db, `devices/${deviceId}/phoneLink/contacts`);
    return onValue(contactsRef, (snap) => {
      const val = snap.val();
      if (!val) {
        callback([], 0);
        return;
      }
      const rawItems = val.items;
      const arr: any[] = Array.isArray(rawItems) ? rawItems : rawItems ? Object.values(rawItems) : [];
      const cleaned: ContactEntry[] = arr
        .filter((c) => c && (c.name || c.number))
        .map((c, idx) => ({
          id: String(c.id || `cnt_${idx}`),
          name: String(c.name || c.number || 'جهة اتصال'),
          number: String(c.number || '')
        }));
      callback(cleaned, Number(val.updatedAt || 0));
    });
  }

  listenAppUsage(deviceId: string, callback: (summary: AppUsageSummary | null) => void): Unsubscribe {
    if (!this.db) return () => {};
    const usageRef = ref(this.db, `devices/${deviceId}/phoneLink/appUsage`);
    return onValue(usageRef, (snap) => {
      const val = snap.val();
      if (!val) {
        callback(null);
        return;
      }
      const rawApps = val.apps;
      const apps = (Array.isArray(rawApps) ? rawApps : rawApps ? Object.values(rawApps) : [])
        .map((a: any) => ({
          packageName: String(a.packageName || ''),
          appName: String(a.appName || 'تطبيق'),
          durationMs: Number(a.durationMs || 0),
          lastTimeUsed: Number(a.lastTimeUsed || 0)
        }))
        .sort((a, b) => b.durationMs - a.durationMs);
      callback({
        updatedAt: Number(val.updatedAt || Date.now()),
        totalDurationMs: Number(val.totalDurationMs || 0),
        apps
      });
    });
  }

  listenPhoneLinkSettings(deviceId: string, callback: (settings: PhoneLinkSettings | null) => void): Unsubscribe {
    if (!this.db) return () => {};
    const settingsRef = ref(this.db, `devices/${deviceId}/phoneLink/settings`);
    return onValue(settingsRef, (snap) => {
      callback(snap.val());
    });
  }

  async clearSyncedNotifications(deviceId: string): Promise<void> {
    if (!this.db) return;
    await remove(ref(this.db, `devices/${deviceId}/phoneLink/notifications`));
    await this.sendCommand(deviceId, 'clear_notifications');
  }

  async setNotificationSync(deviceId: string, enabled: boolean): Promise<void> {
    if (!this.db) return;
    await set(ref(this.db, `devices/${deviceId}/phoneLink/settings/notificationSyncEnabled`), enabled);
    await this.sendCommand(deviceId, 'set_notification_sync', { enabled });
  }
}

export const firebaseService = new FirebaseService();
