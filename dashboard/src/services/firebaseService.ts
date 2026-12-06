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
  SafeZone
} from '../types';

const CONFIG_STORAGE_KEY = 'homeguard_firebase_config_v1';

class FirebaseService {
  private app: FirebaseApp | null = null;
  private db: Database | null = null;
  private storage: FirebaseStorage | null = null;
  private currentConfig: FirebaseConfigData | null = null;

  constructor() {
    const saved = this.loadSavedConfig();
    if (saved) {
      try {
        this.connect(saved);
      } catch {
        // Ignore invalid saved config until user updates it
      }
    }
  }

  loadSavedConfig(): FirebaseConfigData | null {
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as FirebaseConfigData;
      if (parsed.apiKey && parsed.databaseURL && parsed.projectId) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  saveConfig(config: FirebaseConfigData): void {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  }

  clearConfig(): void {
    localStorage.removeItem(CONFIG_STORAGE_KEY);
    if (this.app) {
      deleteApp(this.app).catch(() => {});
    }
    this.app = null;
    this.db = null;
    this.storage = null;
    this.currentConfig = null;
  }

  connect(config: FirebaseConfigData): boolean {
    if (!config.apiKey || !config.databaseURL || !config.projectId) {
      throw new Error('يرجى إدخال apiKey و databaseURL و projectId على الأقل.');
    }
    if (this.app) {
      deleteApp(this.app).catch(() => {});
    }
    this.app = initializeApp(config, `homeguard-${Date.now()}`);
    this.db = getDatabase(this.app);
    this.storage = config.storageBucket ? getStorage(this.app) : null;
    this.currentConfig = config;
    this.saveConfig(config);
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

  listenPairingStatus(code: string, callback: (data: { status: string; deviceId?: string; model?: string } | null) => void): Unsubscribe {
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
}

export const firebaseService = new FirebaseService();
