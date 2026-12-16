import React, { useEffect, useRef, useState } from 'react';
import {
  Shield,
  LayoutDashboard,
  Video,
  Mic,
  MapPin,
  FolderOpen,
  QrCode,
  Bell,
  Phone,
  MessageSquare,
  BarChart3,
  BatteryCharging,
  Wifi,
  WifiOff,
  RotateCcw,
  ExternalLink
} from 'lucide-react';
import {
  ActiveTab,
  AppUsageSummary,
  CallLogEntry,
  ContactEntry,
  FirebaseConfigData,
  GeofenceAlert,
  LiveDeviceSummary,
  PairedDevice,
  PhoneLinkSettings,
  RecordingItem,
  SafeZone,
  SmsMessageEntry,
  SyncedNotification
} from './types';
import { firebaseService } from './services/firebaseService';
import { getAppMode, getTenantId, isOfflineFileProtocol, scopedKey } from './utils/appMode';
import { calculateDistanceMeters } from './utils/geo';
import { OverviewPanel } from './components/OverviewPanel';
import { LiveCameraPanel } from './components/LiveCameraPanel';
import { LiveAudioPanel } from './components/LiveAudioPanel';
import { LiveMapPanel } from './components/LiveMapPanel';
import { RecordingsGallery } from './components/RecordingsGallery';
import { PairingSettingsPanel } from './components/PairingSettingsPanel';
import { NotificationsPanel } from './components/NotificationsPanel';
import { CallLogPanel } from './components/CallLogPanel';
import { MessagesContactsPanel } from './components/MessagesContactsPanel';
import { DigitalWellbeingPanel } from './components/DigitalWellbeingPanel';

const DEVICE_ID_BASE = 'homeguard_active_device_id_v1';
const SAFE_ZONES_BASE = 'homeguard_safe_zones_v1';

function getOrCreateDeviceId(): string {
  const key = scopedKey(DEVICE_ID_BASE);
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const created = `hg_${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem(key, created);
  return created;
}

const DEFAULT_LOCATION = {
  lat: 24.7136,
  lng: 46.6753,
  accuracy: 14,
  timestamp: Date.now()
};

const INITIAL_HISTORY = [
  { lat: 24.7112, lng: 46.6725, accuracy: 18, timestamp: Date.now() - 1800000 },
  { lat: 24.7124, lng: 46.6739, accuracy: 16, timestamp: Date.now() - 900000 },
  { lat: 24.7136, lng: 46.6753, accuracy: 14, timestamp: Date.now() - 120000 }
];

const INITIAL_SAFE_ZONES: SafeZone[] = [
  {
    id: 'zone_home',
    name: 'المنزل',
    lat: 24.7136,
    lng: 46.6753,
    radius: 300,
    active: true,
    alertOnEnter: true,
    alertOnExit: true
  }
];

const DEMO_NOTIFICATIONS: SyncedNotification[] = [
  {
    id: 'demo_n1',
    packageName: 'com.whatsapp',
    appName: 'WhatsApp',
    title: 'أحمد العتيبي',
    text: 'السلام عليكم، هل وصلت للمكتب؟ سأرسل لك الملفات الآن.',
    timestamp: Date.now() - 180000
  },
  {
    id: 'demo_n2',
    packageName: 'com.google.android.gm',
    appName: 'Gmail',
    title: 'تقرير الأداء الشهري',
    text: 'تم تحديث ملخص المشروع وجاهز للمراجعة على الكمبيوتر.',
    timestamp: Date.now() - 900000
  },
  {
    id: 'demo_n3',
    packageName: 'org.telegram.messenger',
    appName: 'Telegram',
    title: 'مجموعة العمل',
    text: 'تذكير باجتماع الفريق اليوم الساعة 8:00 مساءً.',
    timestamp: Date.now() - 2400000
  },
  {
    id: 'demo_n4',
    packageName: 'com.google.android.calendar',
    appName: 'تقويم Google',
    title: 'موعد قادم خلال 30 دقيقة',
    text: 'مراجعة التصميم النهائي للتطبيق.',
    timestamp: Date.now() - 4200000
  }
];

const DEMO_CALLS: CallLogEntry[] = [
  {
    id: 'demo_c1',
    name: 'أحمد العتيبي',
    number: '+966 50 482 1930',
    type: 'incoming',
    durationSec: 245,
    timestamp: Date.now() - 600000
  },
  {
    id: 'demo_c2',
    name: 'خالد المنصور',
    number: '+966 55 910 3342',
    type: 'missed',
    durationSec: 0,
    timestamp: Date.now() - 1800000
  },
  {
    id: 'demo_c3',
    name: 'المنزل',
    number: '+966 54 221 8874',
    type: 'outgoing',
    durationSec: 512,
    timestamp: Date.now() - 5400000
  },
  {
    id: 'demo_c4',
    name: 'رقم غير مسجل',
    number: '+966 11 400 7781',
    type: 'rejected',
    durationSec: 0,
    timestamp: Date.now() - 10800000
  }
];

const DEMO_USAGE: AppUsageSummary = {
  updatedAt: Date.now() - 120000,
  totalDurationMs: 14760000, // 4h 6m
  apps: [
    { packageName: 'com.whatsapp', appName: 'WhatsApp', durationMs: 4680000, lastTimeUsed: Date.now() - 180000 },
    { packageName: 'com.google.android.youtube', appName: 'YouTube', durationMs: 3960000, lastTimeUsed: Date.now() - 900000 },
    { packageName: 'com.android.chrome', appName: 'Chrome', durationMs: 2520000, lastTimeUsed: Date.now() - 1500000 },
    { packageName: 'org.telegram.messenger', appName: 'Telegram', durationMs: 1620000, lastTimeUsed: Date.now() - 2400000 },
    { packageName: 'com.google.android.gm', appName: 'Gmail', durationMs: 1080000, lastTimeUsed: Date.now() - 3200000 },
    { packageName: 'com.instagram.android', appName: 'Instagram', durationMs: 900000, lastTimeUsed: Date.now() - 4800000 }
  ]
};

const DEMO_SMS: SmsMessageEntry[] = [
  {
    id: 'demo_sms_1',
    senderName: 'أحمد العتيبي',
    address: '+966 50 482 1930',
    body: 'وصلنا إلى المدرسة بسلام والحمد لله، سأكون في البيت الساعة 2:30 مساءً.',
    type: 'inbox',
    timestamp: Date.now() - 420000
  },
  {
    id: 'demo_sms_2',
    senderName: 'تنبيه البنك',
    address: 'AlRajhiBank',
    body: 'تم إيداع مبلغ 1,250.00 ر.س في حسابك بنجاح.',
    type: 'inbox',
    timestamp: Date.now() - 1800000
  },
  {
    id: 'demo_sms_3',
    senderName: 'الوالدة',
    address: '+966 54 221 8874',
    body: 'تمام، سأمر بالصيدلية قبل العودة للمنزل إن شاء الله.',
    type: 'sent',
    timestamp: Date.now() - 3600000
  },
  {
    id: 'demo_sms_4',
    senderName: 'شركة التوصيل',
    address: 'SMSA-Express',
    body: 'شحنتك رقم 2904184 في طريقها إليك اليوم.',
    type: 'inbox',
    timestamp: Date.now() - 7200000
  }
];

const DEMO_CONTACTS: ContactEntry[] = [
  { id: 'demo_cnt_1', name: 'الوالدة — المنزل', number: '+966 54 221 8874' },
  { id: 'demo_cnt_2', name: 'أحمد العتيبي', number: '+966 50 482 1930' },
  { id: 'demo_cnt_3', name: 'خالد المنصور', number: '+966 55 910 3342' },
  { id: 'demo_cnt_4', name: 'د. سارة — العيادة', number: '+966 11 488 2210' },
  { id: 'demo_cnt_5', name: 'باص المدرسة', number: '+966 56 774 0019' },
  { id: 'demo_cnt_6', name: 'طوارئ الصيانة', number: '+966 53 310 9944' }
];

const DEMO_ALERTS: GeofenceAlert[] = [
  {
    id: 'demo_al_1',
    zoneId: 'zone_home',
    zoneName: 'المنزل',
    type: 'enter',
    timestamp: Date.now() - 900000,
    read: false
  },
  {
    id: 'demo_al_2',
    zoneId: 'zone_school',
    zoneName: 'المدرسة',
    type: 'exit',
    timestamp: Date.now() - 3900000,
    read: true
  }
];

const DEFAULT_PHONE_LINK_SETTINGS: PhoneLinkSettings = {
  consentAccepted: true,
  notificationSyncEnabled: true,
  callLogSyncEnabled: true,
  usageStatsSyncEnabled: true,
  notificationAccessGranted: true,
  callLogGranted: true,
  smsGranted: true,
  contactsGranted: true,
  usageStatsGranted: true,
  updatedAt: Date.now()
};

function createInitialDemoDevice(id: string): PairedDevice {
  return {
    id,
    name: 'هاتف المنزل الرئيسي',
    pairingCode: '000000',
    pairedAt: Date.now(),
    status: {
      online: true,
      batteryLevel: 84,
      isCharging: true,
      networkType: 'Wi-Fi',
      signalStrength: 92,
      cameraActive: false,
      cameraFacing: 'back',
      audioActive: false,
      isRecordingVideo: false,
      isRecordingAudio: false,
      lastSeen: Date.now(),
      model: 'Android Guard Device'
    },
    location: DEFAULT_LOCATION,
    locationHistory: INITIAL_HISTORY
  };
}

export default function App() {
  const appMode = getAppMode();
  const tenantId = getTenantId();
  const isOfflineFile = isOfflineFileProtocol();
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isLiveMode, setIsLiveMode] = useState<boolean>(() => firebaseService.isConnected());
  const [device, setDevice] = useState<PairedDevice>(() => createInitialDemoDevice(getOrCreateDeviceId()));

  const [safeZones, setSafeZones] = useState<SafeZone[]>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(SAFE_ZONES_BASE));
      return raw ? JSON.parse(raw) : INITIAL_SAFE_ZONES;
    } catch {
      return INITIAL_SAFE_ZONES;
    }
  });

  const [alerts, setAlerts] = useState<GeofenceAlert[]>(() =>
    firebaseService.isConnected() ? [] : DEMO_ALERTS
  );
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [syncedNotifications, setSyncedNotifications] = useState<SyncedNotification[]>(() =>
    firebaseService.isConnected() ? [] : DEMO_NOTIFICATIONS
  );
  const [callLogs, setCallLogs] = useState<CallLogEntry[]>(() =>
    firebaseService.isConnected() ? [] : DEMO_CALLS
  );
  const [callsUpdatedAt, setCallsUpdatedAt] = useState<number>(Date.now() - 300000);
  const [smsMessages, setSmsMessages] = useState<SmsMessageEntry[]>(() =>
    firebaseService.isConnected() ? [] : DEMO_SMS
  );
  const [smsUpdatedAt, setSmsUpdatedAt] = useState<number>(() =>
    firebaseService.isConnected() ? 0 : Date.now() - 420000
  );
  const [contacts, setContacts] = useState<ContactEntry[]>(() =>
    firebaseService.isConnected() ? [] : DEMO_CONTACTS
  );
  const [contactsUpdatedAt, setContactsUpdatedAt] = useState<number>(() =>
    firebaseService.isConnected() ? 0 : Date.now() - 600000
  );
  const [appUsage, setAppUsage] = useState<AppUsageSummary>(() =>
    firebaseService.isConnected() ? { updatedAt: 0, totalDurationMs: 0, apps: [] } : DEMO_USAGE
  );
  const [phoneLinkSettings, setPhoneLinkSettings] = useState<PhoneLinkSettings>(DEFAULT_PHONE_LINK_SETTINGS);
  const [isRequestingSnapshot, setIsRequestingSnapshot] = useState<boolean>(false);
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null);
  const [liveDevices, setLiveDevices] = useState<LiveDeviceSummary[]>([]);
  const pairingNamesRef = useRef<Record<string, string>>({});
  const lastDevicesMapRef = useRef<Record<string, any>>({});
  const zoneInsideMapRef = useRef<Record<string, boolean>>({});
  const activeDeviceIdRef = useRef<string>(device.id);
  activeDeviceIdRef.current = device.id;

  const isUsingLiveDevice = isLiveMode && liveDevices.some((d) => d.id === device.id);

  // Discover all paired devices live from Firebase RTDB and auto-bind if current deviceId is not live
  useEffect(() => {
    if (!isLiveMode || !firebaseService.isConnected()) {
      setLiveDevices([]);
      return;
    }

    const rebuildLiveDevices = (devicesMap: Record<string, any>) => {
      const now = Date.now();
      const nameMap = pairingNamesRef.current;
      const entries = Object.entries(devicesMap || {}).map(([id, data]: [string, any]) => {
        const st = data?.status || {};
        const lastSeen = Number(st.lastSeen || 0);
        const model = st.model ? String(st.model).trim() : undefined;
        const friendlyName =
          nameMap[id] ||
          (model && model.length > 0 ? model : id);
        return {
          id,
          name: friendlyName,
          model,
          online: Boolean(st.online) && lastSeen > 0 && now - lastSeen < 90000,
          batteryLevel: typeof st.batteryLevel === 'number' ? st.batteryLevel : 0,
          isCharging: Boolean(st.isCharging),
          networkType: String(st.networkType || 'Offline'),
          lastSeen
        } as LiveDeviceSummary;
      });

      entries.sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        return (b.lastSeen || 0) - (a.lastSeen || 0);
      });

      setLiveDevices(entries);

      if (entries.length > 0) {
        const currentId = activeDeviceIdRef.current;
        const matched = entries.find((d) => d.id === currentId);
        if (!matched) {
          // Auto-select the most recently active live device instead of staying on demo/random ID
          const best = entries[0];
          localStorage.setItem(scopedKey(DEVICE_ID_BASE), best.id);
          setDevice((prev) => ({
            ...prev,
            id: best.id,
            name: best.name,
            status: {
              ...prev.status,
              online: best.online,
              batteryLevel: best.batteryLevel,
              isCharging: best.isCharging,
              networkType: best.networkType,
              lastSeen: best.lastSeen || prev.status.lastSeen,
              model: best.model || prev.status.model
            }
          }));
        } else {
          // Replace default placeholder name with actual device model/name
          setDevice((prev) => {
            if (prev.name === 'هاتف المنزل الرئيسي' && matched.name && matched.name !== prev.name) {
              return { ...prev, name: matched.name };
            }
            return prev;
          });
        }
      }
    };

    const unsubPairings = firebaseService.listenPairingRecords((pairingsMap) => {
      const nameMap: Record<string, string> = {};
      Object.values(pairingsMap || {}).forEach((p: any) => {
        if (p?.deviceId && (p?.deviceName || p?.model)) {
          nameMap[String(p.deviceId)] = String(p.deviceName || p.model);
        }
      });
      pairingNamesRef.current = nameMap;
      if (Object.keys(lastDevicesMapRef.current).length > 0) {
        rebuildLiveDevices(lastDevicesMapRef.current);
      }
    });

    const unsubDevices = firebaseService.listenDevices((devicesMap) => {
      lastDevicesMapRef.current = devicesMap || {};
      rebuildLiveDevices(lastDevicesMapRef.current);
    });

    return () => {
      unsubPairings();
      unsubDevices();
    };
  }, [isLiveMode]);

  const handleSelectLiveDevice = (targetId: string, customName?: string) => {
    const found = liveDevices.find((d) => d.id === targetId);
    localStorage.setItem(scopedKey(DEVICE_ID_BASE), targetId);
    setDevice((prev) => ({
      ...prev,
      id: targetId,
      name: customName || found?.name || prev.name,
      status: found
        ? {
            ...prev.status,
            online: found.online,
            batteryLevel: found.batteryLevel,
            isCharging: found.isCharging,
            networkType: found.networkType,
            lastSeen: found.lastSeen || prev.status.lastSeen,
            model: found.model || prev.status.model
          }
        : prev.status
    }));
  };

  // Persist safe zones locally & sync to Firebase when live
  useEffect(() => {
    localStorage.setItem(scopedKey(SAFE_ZONES_BASE), JSON.stringify(safeZones));
    if (isLiveMode && firebaseService.isConnected()) {
      firebaseService.saveSafeZones(device.id, safeZones).catch(() => {});
    }
  }, [safeZones, isLiveMode, device.id]);

  // Geofence evaluation whenever location or safeZones change
  useEffect(() => {
    safeZones.forEach((zone) => {
      if (!zone.active) return;
      const dist = calculateDistanceMeters(
        device.location.lat,
        device.location.lng,
        zone.lat,
        zone.lng
      );
      const isInside = dist <= zone.radius;
      const prev = zoneInsideMapRef.current[zone.id];
      if (prev !== undefined && prev !== isInside) {
        if (isInside && zone.alertOnEnter) {
          setAlerts((old) => [
            {
              id: `al_${Date.now()}_${zone.id}`,
              zoneId: zone.id,
              zoneName: zone.name,
              type: 'enter',
              timestamp: Date.now(),
              read: false
            },
            ...old
          ]);
        } else if (!isInside && zone.alertOnExit) {
          setAlerts((old) => [
            {
              id: `al_${Date.now()}_${zone.id}`,
              zoneId: zone.id,
              zoneName: zone.name,
              type: 'exit',
              timestamp: Date.now(),
              read: false
            },
            ...old
          ]);
        }
      }
      zoneInsideMapRef.current[zone.id] = isInside;
    });
  }, [device.location, safeZones]);

  // Subscribe to Firebase Realtime Database when connected
  useEffect(() => {
    if (!isLiveMode || !firebaseService.isConnected()) return;

    const unsubStatus = firebaseService.listenDeviceStatus(device.id, (status) => {
      if (!status) return;
      setDevice((prev) => ({
        ...prev,
        status: {
          ...prev.status,
          ...status,
          online: Date.now() - (status.lastSeen || 0) < 90000
        }
      }));
    });

    const unsubLoc = firebaseService.listenDeviceLocation(
      device.id,
      (loc) => {
        if (!loc) return;
        setDevice((prev) => ({ ...prev, location: loc }));
      },
      (history) => {
        if (history.length > 0) {
          setDevice((prev) => ({ ...prev, locationHistory: history }));
        }
      }
    );

    const unsubRecs = firebaseService.listenRecordings(device.id, (items) => {
      setRecordings(items);
    });

    const unsubNotifs = firebaseService.listenNotifications(device.id, (items) => {
      setSyncedNotifications(items);
    });

    const unsubCalls = firebaseService.listenCallLogs(device.id, (items, updatedAt) => {
      setCallLogs(items);
      setCallsUpdatedAt(updatedAt);
    });

    const unsubSms = firebaseService.listenSmsMessages(device.id, (items, updatedAt) => {
      setSmsMessages(items);
      setSmsUpdatedAt(updatedAt);
    });

    const unsubContacts = firebaseService.listenContacts(device.id, (items, updatedAt) => {
      setContacts(items);
      setContactsUpdatedAt(updatedAt);
    });

    const unsubUsage = firebaseService.listenAppUsage(device.id, (summary) => {
      if (summary) {
        setAppUsage(summary);
      } else {
        setAppUsage({ updatedAt: 0, totalDurationMs: 0, apps: [] });
      }
    });

    const unsubPhoneLinkSettings = firebaseService.listenPhoneLinkSettings(device.id, (settings) => {
      if (settings) {
        setPhoneLinkSettings((prev) => ({ ...prev, ...settings }));
      }
    });

    return () => {
      unsubStatus();
      unsubLoc();
      unsubRecs();
      unsubNotifs();
      unsubCalls();
      unsubSms();
      unsubContacts();
      unsubUsage();
      unsubPhoneLinkSettings();
    };
  }, [isLiveMode, device.id]);

  const handleRefreshLocation = () => {
    if (isLiveMode && firebaseService.isConnected()) {
      firebaseService.sendCommand(device.id, 'request_location').catch(() => {});
    } else {
      // Gentle GPS movement simulation in Demo Mode
      setDevice((prev) => {
        const nextLat = prev.location.lat + (Math.random() - 0.5) * 0.0008;
        const nextLng = prev.location.lng + (Math.random() - 0.5) * 0.0008;
        const nextPoint = {
          lat: nextLat,
          lng: nextLng,
          accuracy: 12 + Math.floor(Math.random() * 10),
          timestamp: Date.now()
        };
        return {
          ...prev,
          status: { ...prev.status, lastSeen: Date.now() },
          location: nextPoint,
          locationHistory: [...prev.locationHistory.slice(-29), nextPoint]
        };
      });
    }
  };

  const handleAddLocalRecording = (item: RecordingItem) => {
    setRecordings((prev) => [item, ...prev]);
  };

  const handleDeleteRecording = async (item: RecordingItem) => {
    if (isLiveMode && firebaseService.isConnected()) {
      await firebaseService.deleteRecording(device.id, item);
    } else {
      setRecordings((prev) => prev.filter((r) => r.id !== item.id));
    }
  };

  const handleStatusPatch = (patch: Partial<PairedDevice['status']>) => {
    setDevice((prev) => ({
      ...prev,
      status: { ...prev.status, ...patch, lastSeen: Date.now() }
    }));
  };

  const handleToggleNotificationSync = (enabled: boolean) => {
    setPhoneLinkSettings((prev) => ({ ...prev, notificationSyncEnabled: enabled }));
    if (isLiveMode && firebaseService.isConnected()) {
      firebaseService.setNotificationSync(device.id, enabled).catch(() => {});
    }
  };

  const handleClearNotifications = () => {
    setSyncedNotifications([]);
    if (isLiveMode && firebaseService.isConnected()) {
      firebaseService.clearSyncedNotifications(device.id).catch(() => {});
    }
  };

  const handleSyncPhoneLinkNow = () => {
    if (isLiveMode && firebaseService.isConnected()) {
      firebaseService.sendCommand(device.id, 'sync_phone_link').catch(() => {});
    } else {
      const now = Date.now();
      setCallsUpdatedAt(now);
      setSmsUpdatedAt(now);
      setContactsUpdatedAt(now);
      setAppUsage((prev) => ({ ...prev, updatedAt: now }));
    }
  };

  const handleResetDemoData = () => {
    localStorage.removeItem(scopedKey(DEVICE_ID_BASE));
    localStorage.removeItem(scopedKey(SAFE_ZONES_BASE));
    firebaseService.clearConfig();
    setIsLiveMode(false);
    setDevice(createInitialDemoDevice(getOrCreateDeviceId()));
    setSafeZones(INITIAL_SAFE_ZONES);
    setAlerts(DEMO_ALERTS);
    setRecordings([]);
    setSyncedNotifications(DEMO_NOTIFICATIONS);
    setCallLogs(DEMO_CALLS);
    setCallsUpdatedAt(Date.now() - 300000);
    setSmsMessages(DEMO_SMS);
    setSmsUpdatedAt(Date.now() - 420000);
    setContacts(DEMO_CONTACTS);
    setContactsUpdatedAt(Date.now() - 600000);
    setAppUsage(DEMO_USAGE);
    setSnapshotNotice('تمت إعادة ضبط بيانات المعاينة التجريبية بنجاح ✓');
  };

  const handleRequestScreenSnapshot = async () => {
    setIsRequestingSnapshot(true);
    setActiveTab('gallery');
    if (isLiveMode && firebaseService.isConnected()) {
      try {
        await firebaseService.sendCommand(device.id, 'take_screen_snapshot');
        setSnapshotNotice(
          device.status.screenCaptureReady
            ? 'تم إرسال طلب لقطة شاشة فورية للهاتف — ستظهر الصورة هنا تلقائياً فور رفعها إلى Firebase Storage ✓'
            : 'تم إرسال الطلب للهاتف — إذا لم تكن قد منحت إذن MediaProjection بعد، سيظهر إشعار على الهاتف للموافقة الفورية.'
        );
      } catch {
        setSnapshotNotice('تعذّر إرسال الطلب حالياً — تأكد من اتصال Firebase.');
      } finally {
        setTimeout(() => setIsRequestingSnapshot(false), 1200);
      }
      return;
    }

    // Demo Mode: Generate a crisp sample support screen snapshot on canvas
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 720, 1280);
        grad.addColorStop(0, '#0F172A');
        grad.addColorStop(1, '#1E293B');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 720, 1280);

        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 42px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('HomeGuard Pro — Support Snapshot', 360, 180);

        ctx.fillStyle = '#94A3B8';
        ctx.font = '28px Cairo, sans-serif';
        ctx.fillText(new Date().toLocaleString('ar-EG'), 360, 240);

        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3;
        ctx.fillRect(60, 320, 600, 340);
        ctx.strokeRect(60, 320, 600, 340);

        ctx.fillStyle = '#34D399';
        ctx.font = 'bold 34px Cairo, sans-serif';
        ctx.fillText(`البطارية: ${device.status.batteryLevel}%  •  الشبكة: ${device.status.networkType}`, 360, 420);

        ctx.fillStyle = '#F8FAFC';
        ctx.font = '28px Cairo, sans-serif';
        ctx.fillText('لقطة شاشة تجريبية للدعم الفني (MediaProjection)', 360, 500);
        ctx.fillStyle = '#38BDF8';
        ctx.fillText('بموافقة المستخدم الصريحة ✓', 360, 570);
      }
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const item: RecordingItem = {
        id: `screen_${Date.now()}`,
        type: 'snapshot',
        title: 'لقطة شاشة للدعم الفني (معاينة)',
        url: dataUrl,
        sizeBytes: Math.round((dataUrl.length * 3) / 4),
        timestamp: Date.now()
      };
      setRecordings((prev) => [item, ...prev]);
      setSnapshotNotice('تم التقاط لقطة شاشة معاينة وإضافتها للمعرض ✓ (في الوضع المباشر تُلتقط من شاشة هاتفك عبر MediaProjection).');
    } finally {
      setIsRequestingSnapshot(false);
    }
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'الرئيسية والحالة', shortLabel: 'الرئيسية', icon: LayoutDashboard },
    {
      id: 'notifications',
      label: 'الإشعارات المتزامنة',
      shortLabel: 'الإشعارات',
      icon: Bell,
      badge: syncedNotifications.length > 0 ? syncedNotifications.length : undefined
    },
    { id: 'calls', label: 'سجل المكالمات', shortLabel: 'المكالمات', icon: Phone },
    {
      id: 'messages',
      label: 'الرسائل وجهات الاتصال',
      shortLabel: 'الرسائل',
      icon: MessageSquare,
      badge: smsMessages.length > 0 ? smsMessages.length : undefined
    },
    { id: 'wellbeing', label: 'الرفاهية الرقمية', shortLabel: 'الرفاهية', icon: BarChart3 },
    { id: 'camera', label: 'الكاميرا المباشرة HD', shortLabel: 'الكاميرا', icon: Video },
    { id: 'audio', label: 'الاستماع الصوتي', shortLabel: 'الصوت', icon: Mic },
    { id: 'map', label: 'تتبع الموقع GPS', shortLabel: 'الخريطة', icon: MapPin },
    { id: 'gallery', label: 'معرض التسجيلات', shortLabel: 'المعرض', icon: FolderOpen },
    { id: 'pairing', label: 'الربط السريع QR', shortLabel: 'الربط', icon: QrCode }
  ];

  return (
    <div className="h-dvh w-full bg-[#0F172A] text-slate-100 flex flex-col overflow-hidden">
      {appMode === 'demo' && (
        <div className="shrink-0 bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-200 font-bold">
            <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 font-extrabold text-[11px]">
              DEMO PREVIEW
            </span>
            <span>
              النسخة التجريبية للمعاينة — بيانات نموذجية معزولة ({tenantId})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDemoData}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              إعادة ضبط بيانات المعاينة
            </button>
            {!isOfflineFile && (
              <a
                href="../"
                className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold flex items-center gap-1.5 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                النسخة النهائية
              </a>
            )}
          </div>
        </div>
      )}
      <div className="flex-1 min-h-0 w-full flex flex-col lg:flex-row overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-68 shrink-0 flex-col bg-[#1E293B] border-l border-slate-700/70 p-4">
        <div className="flex items-center gap-3 px-2 py-2 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center text-slate-950 shadow-lg shadow-sky-500/20">
            <Shield className="w-6 h-6 stroke-[2.4]" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-100 leading-tight">حارس العائلة</h1>
            <p className="text-[11px] font-semibold text-sky-400">HomeGuard Pro</p>
          </div>
        </div>

        <nav className="space-y-1 flex-1 overflow-y-auto pl-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition cursor-pointer ${
                  active
                    ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                    : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-sky-400' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-500/20 text-sky-300 border border-sky-500/30 shrink-0">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer Status */}
        <div className="mt-4 p-3.5 rounded-xl bg-[#0F172A] border border-slate-700/70 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">حالة الخادم</span>
            <span
              className={`font-bold ${
                isUsingLiveDevice
                  ? 'text-emerald-400'
                  : isLiveMode
                  ? 'text-sky-300'
                  : 'text-amber-300'
              }`}
            >
              {isUsingLiveDevice
                ? `جهاز حي (${liveDevices.length})`
                : isLiveMode
                ? 'Firebase متصل'
                : 'معاينة تجريبية'}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="flex items-center gap-1">
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
              {device.status.batteryLevel}%
            </span>
            <span className="flex items-center gap-1">
              {device.status.online ? (
                <Wifi className="w-3.5 h-3.5 text-sky-400" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-rose-400" />
              )}
              {device.status.networkType}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Mobile/Desktop Header */}
        <header className="shrink-0 h-15 bg-[#1E293B]/95 border-b border-slate-700/70 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center text-slate-950">
              <Shield className="w-5 h-5 stroke-[2.4]" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-slate-100 leading-tight">حارس العائلة</h1>
              <p className="text-[10px] text-sky-400 font-semibold">HomeGuard Pro</p>
            </div>
          </div>

          <div className="hidden lg:block">
            <h2 className="text-base font-bold text-slate-100">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setActiveTab('pairing')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                isUsingLiveDevice
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : isLiveMode
                  ? 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
              }`}
            >
              {isUsingLiveDevice
                ? `جهاز حي متصل (${liveDevices.length})`
                : isLiveMode
                ? 'Firebase متصل (بانتظار جهاز)'
                : 'ربط Firebase'}
            </button>
            <button
              onClick={() => setActiveTab('notifications')}
              className="relative p-2 rounded-xl bg-[#0F172A] border border-slate-700/70 text-slate-300 hover:text-sky-400 transition cursor-pointer"
              title="الإشعارات المتزامنة"
            >
              <Bell className="w-4 h-4" />
              {(syncedNotifications.length > 0 || alerts.length > 0) && (
                <span className="absolute -top-1 -left-1 min-w-4 h-4 px-1 rounded-full bg-sky-500 text-[10px] font-bold text-slate-950 flex items-center justify-center">
                  {syncedNotifications.length + alerts.length > 99
                    ? '99+'
                    : syncedNotifications.length + alerts.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Active Panel (Full-Width 100dvh Responsive) */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 w-full">
          <div className="w-full">
            {activeTab === 'overview' && (
              <OverviewPanel
                device={device}
                isLiveMode={isLiveMode}
                isUsingLiveDevice={isUsingLiveDevice}
                liveDevices={liveDevices}
                onSelectDevice={(id) => handleSelectLiveDevice(id)}
                safeZones={safeZones}
                alerts={alerts}
                recordingsCount={recordings.length}
                notificationsCount={syncedNotifications.length}
                callsCount={callLogs.length}
                totalScreenTimeMs={appUsage.totalDurationMs}
                onNavigate={setActiveTab}
                onRefreshLocation={handleRefreshLocation}
                onRequestScreenSnapshot={handleRequestScreenSnapshot}
              />
            )}
            {activeTab === 'notifications' && (
              <NotificationsPanel
                notifications={syncedNotifications}
                settings={phoneLinkSettings}
                isLiveMode={isLiveMode}
                onToggleSync={handleToggleNotificationSync}
                onClearAll={handleClearNotifications}
                onSyncNow={handleSyncPhoneLinkNow}
              />
            )}
            {activeTab === 'calls' && (
              <CallLogPanel
                calls={callLogs}
                updatedAt={callsUpdatedAt}
                settings={phoneLinkSettings}
                isLiveMode={isLiveMode}
                onSyncNow={handleSyncPhoneLinkNow}
              />
            )}
            {activeTab === 'messages' && (
              <MessagesContactsPanel
                messages={smsMessages}
                messagesUpdatedAt={smsUpdatedAt}
                contacts={contacts}
                contactsUpdatedAt={contactsUpdatedAt}
                settings={phoneLinkSettings}
                isLiveMode={isLiveMode}
                onSyncNow={handleSyncPhoneLinkNow}
              />
            )}
            {activeTab === 'wellbeing' && (
              <DigitalWellbeingPanel
                usage={appUsage}
                settings={phoneLinkSettings}
                isLiveMode={isLiveMode}
                onSyncNow={handleSyncPhoneLinkNow}
              />
            )}
            {activeTab === 'camera' && (
              <LiveCameraPanel
                device={device}
                isLiveMode={isLiveMode}
                onAddLocalRecording={handleAddLocalRecording}
                onStatusPatch={handleStatusPatch}
              />
            )}
            {activeTab === 'audio' && (
              <LiveAudioPanel
                device={device}
                isLiveMode={isLiveMode}
                onAddLocalRecording={handleAddLocalRecording}
                onStatusPatch={handleStatusPatch}
              />
            )}
            {activeTab === 'map' && (
              <LiveMapPanel
                device={device}
                safeZones={safeZones}
                alerts={alerts}
                onAddZone={(z) => setSafeZones((prev) => [...prev, z])}
                onDeleteZone={(id) => setSafeZones((prev) => prev.filter((z) => z.id !== id))}
                onRefreshLocation={handleRefreshLocation}
              />
            )}
            {activeTab === 'gallery' && (
              <RecordingsGallery
                recordings={recordings}
                isLiveMode={isLiveMode}
                screenCaptureReady={device.status.screenCaptureReady}
                isRequestingSnapshot={isRequestingSnapshot}
                snapshotNotice={snapshotNotice}
                onRequestScreenSnapshot={handleRequestScreenSnapshot}
                onDelete={handleDeleteRecording}
              />
            )}
            {activeTab === 'pairing' && (
              <PairingSettingsPanel
                deviceId={device.id}
                deviceName={device.name}
                isLiveMode={isLiveMode}
                onFirebaseConnected={(_cfg: FirebaseConfigData) => setIsLiveMode(true)}
                onFirebaseDisconnected={() => {
                  setIsLiveMode(false);
                  setAlerts(DEMO_ALERTS);
                  setSyncedNotifications(DEMO_NOTIFICATIONS);
                  setCallLogs(DEMO_CALLS);
                  setSmsMessages(DEMO_SMS);
                  setSmsUpdatedAt(Date.now() - 420000);
                  setContacts(DEMO_CONTACTS);
                  setContactsUpdatedAt(Date.now() - 600000);
                  setAppUsage(DEMO_USAGE);
                }}
                onDeviceNameChange={(name) => setDevice((prev) => ({ ...prev, name }))}
                onDevicePaired={(newDeviceId, newDeviceName) => {
                  handleSelectLiveDevice(newDeviceId, newDeviceName);
                }}
              />
            )}
          </div>
        </main>

        {/* Mobile/Tablet Bottom Navigation (Smooth horizontal scroll for 9 tabs) */}
        <nav className="lg:hidden shrink-0 bg-[#1E293B] border-t border-slate-700/70 px-2 py-1.5 flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative min-w-[68px] flex-1 py-1.5 px-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer shrink-0 ${
                  active ? 'bg-sky-500/15 text-sky-400' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold truncate max-w-full">{item.shortLabel}</span>
                {item.badge !== undefined && (
                  <span className="absolute top-0.5 left-1.5 w-2 h-2 rounded-full bg-sky-400" />
                )}
              </button>
            );
          })}
        </nav>
      </div>
      </div>
    </div>
  );
}
