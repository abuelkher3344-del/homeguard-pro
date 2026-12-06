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
  BatteryCharging,
  Wifi,
  WifiOff
} from 'lucide-react';
import {
  ActiveTab,
  FirebaseConfigData,
  GeofenceAlert,
  PairedDevice,
  RecordingItem,
  SafeZone
} from './types';
import { firebaseService } from './services/firebaseService';
import { calculateDistanceMeters } from './utils/geo';
import { OverviewPanel } from './components/OverviewPanel';
import { LiveCameraPanel } from './components/LiveCameraPanel';
import { LiveAudioPanel } from './components/LiveAudioPanel';
import { LiveMapPanel } from './components/LiveMapPanel';
import { RecordingsGallery } from './components/RecordingsGallery';
import { PairingSettingsPanel } from './components/PairingSettingsPanel';

const DEVICE_ID_KEY = 'homeguard_active_device_id_v1';
const SAFE_ZONES_KEY = 'homeguard_safe_zones_v1';

function getOrCreateDeviceId(): string {
  const existing = localStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  const created = `hg_${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem(DEVICE_ID_KEY, created);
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

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isLiveMode, setIsLiveMode] = useState<boolean>(() => firebaseService.isConnected());
  const [device, setDevice] = useState<PairedDevice>(() => ({
    id: getOrCreateDeviceId(),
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
  }));

  const [safeZones, setSafeZones] = useState<SafeZone[]>(() => {
    try {
      const raw = localStorage.getItem(SAFE_ZONES_KEY);
      return raw ? JSON.parse(raw) : INITIAL_SAFE_ZONES;
    } catch {
      return INITIAL_SAFE_ZONES;
    }
  });

  const [alerts, setAlerts] = useState<GeofenceAlert[]>([]);
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const zoneInsideMapRef = useRef<Record<string, boolean>>({});

  // Persist safe zones locally & sync to Firebase when live
  useEffect(() => {
    localStorage.setItem(SAFE_ZONES_KEY, JSON.stringify(safeZones));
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

    return () => {
      unsubStatus();
      unsubLoc();
      unsubRecs();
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

  const navItems: { id: ActiveTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'الرئيسية والحالة', shortLabel: 'الرئيسية', icon: LayoutDashboard },
    { id: 'camera', label: 'الكاميرا المباشرة HD', shortLabel: 'الكاميرا', icon: Video },
    { id: 'audio', label: 'الاستماع الصوتي', shortLabel: 'الصوت', icon: Mic },
    { id: 'map', label: 'تتبع الموقع GPS', shortLabel: 'الخريطة', icon: MapPin },
    { id: 'gallery', label: 'معرض التسجيلات', shortLabel: 'المعرض', icon: FolderOpen },
    { id: 'pairing', label: 'الربط السريع QR', shortLabel: 'الربط', icon: QrCode }
  ];

  return (
    <div className="h-dvh w-full bg-[#0F172A] text-slate-100 flex flex-col lg:flex-row overflow-hidden">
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

        <nav className="space-y-1.5 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3.5 py-3 rounded-xl flex items-center gap-3 text-sm font-bold transition cursor-pointer ${
                  active
                    ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                    : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-sky-400' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer Status */}
        <div className="mt-4 p-3.5 rounded-xl bg-[#0F172A] border border-slate-700/70 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">حالة الخادم</span>
            <span className={`font-bold ${isLiveMode ? 'text-emerald-400' : 'text-amber-300'}`}>
              {isLiveMode ? 'Firebase مباشر' : 'معاينة تجريبية'}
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
                isLiveMode
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
              }`}
            >
              {isLiveMode ? 'متصل بـ Firebase' : 'ربط Firebase'}
            </button>
            <button
              onClick={() => setActiveTab('map')}
              className="relative p-2 rounded-xl bg-[#0F172A] border border-slate-700/70 text-slate-300 hover:text-sky-400 transition cursor-pointer"
              title="التنبيهات"
            >
              <Bell className="w-4 h-4" />
              {alerts.length > 0 && (
                <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center">
                  {alerts.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Active Panel */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-7xl mx-auto">
            {activeTab === 'overview' && (
              <OverviewPanel
                device={device}
                isLiveMode={isLiveMode}
                safeZones={safeZones}
                alerts={alerts}
                recordingsCount={recordings.length}
                onNavigate={setActiveTab}
                onRefreshLocation={handleRefreshLocation}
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
              <RecordingsGallery recordings={recordings} onDelete={handleDeleteRecording} />
            )}
            {activeTab === 'pairing' && (
              <PairingSettingsPanel
                deviceId={device.id}
                deviceName={device.name}
                isLiveMode={isLiveMode}
                onFirebaseConnected={(_cfg: FirebaseConfigData) => setIsLiveMode(true)}
                onFirebaseDisconnected={() => setIsLiveMode(false)}
                onDeviceNameChange={(name) => setDevice((prev) => ({ ...prev, name }))}
              />
            )}
          </div>
        </main>

        {/* Mobile/Tablet Bottom Navigation */}
        <nav className="lg:hidden shrink-0 bg-[#1E293B] border-t border-slate-700/70 px-1.5 py-1.5 grid grid-cols-6 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                  active ? 'bg-sky-500/15 text-sky-400' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold truncate max-w-full">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
