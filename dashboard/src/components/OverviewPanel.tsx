import React from 'react';
import {
  BatteryCharging,
  BatteryFull,
  BatteryMedium,
  BatteryLow,
  Wifi,
  WifiOff,
  Signal,
  Video,
  Mic,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  QrCode,
  Camera,
  Clock,
  Smartphone,
  Activity,
  Bell,
  Phone,
  BarChart3,
  MonitorSmartphone
} from 'lucide-react';
import { ActiveTab, GeofenceAlert, LiveDeviceSummary, PairedDevice, SafeZone } from '../types';
import { calculateDistanceMeters, formatRelativeArabic } from '../utils/geo';

interface OverviewPanelProps {
  device: PairedDevice;
  isLiveMode: boolean;
  isUsingLiveDevice: boolean;
  liveDevices: LiveDeviceSummary[];
  onSelectDevice: (deviceId: string) => void;
  safeZones: SafeZone[];
  alerts: GeofenceAlert[];
  recordingsCount: number;
  notificationsCount: number;
  callsCount: number;
  totalScreenTimeMs: number;
  onNavigate: (tab: ActiveTab) => void;
  onRefreshLocation: () => void;
  onRequestScreenSnapshot: () => void;
}

export const OverviewPanel: React.FC<OverviewPanelProps> = ({
  device,
  isLiveMode,
  isUsingLiveDevice,
  liveDevices,
  onSelectDevice,
  safeZones,
  alerts,
  recordingsCount,
  notificationsCount,
  callsCount,
  totalScreenTimeMs,
  onNavigate,
  onRefreshLocation,
  onRequestScreenSnapshot
}) => {
  const screenHours = Math.floor(totalScreenTimeMs / 3600000);
  const screenMins = Math.floor((totalScreenTimeMs % 3600000) / 60000);
  const screenTimeLabel = screenHours > 0 ? `${screenHours}س ${screenMins}د` : `${screenMins} دقيقة`;
  const { status, location } = device;

  const BatteryIcon = status.isCharging
    ? BatteryCharging
    : status.batteryLevel > 65
    ? BatteryFull
    : status.batteryLevel > 25
    ? BatteryMedium
    : BatteryLow;

  const batteryColor =
    status.isCharging
      ? 'text-emerald-400'
      : status.batteryLevel > 40
      ? 'text-sky-400'
      : status.batteryLevel > 20
      ? 'text-amber-400'
      : 'text-rose-400';

  const insideZones = safeZones.filter((z) => {
    if (!z.active) return false;
    const dist = calculateDistanceMeters(location.lat, location.lng, z.lat, z.lng);
    return dist <= z.radius;
  });

  const isInSafeZone = insideZones.length > 0;

  return (
    <div className="space-y-5 pb-6">
      {/* Live Connected Devices Bar (from Firebase RTDB) */}
      {isLiveMode && liveDevices.length > 0 && (
        <div className="rounded-2xl bg-[#1E293B] border border-emerald-500/30 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <h3 className="text-xs sm:text-sm font-extrabold text-emerald-300">
                الأجهزة المرتبطة حياً من Firebase ({liveDevices.length})
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">اضغط على أي جهاز لعرض بياناته الحية فوراً</span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {liveDevices.map((d) => {
              const selected = d.id === device.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDevice(d.id)}
                  className={`shrink-0 px-3.5 py-2 rounded-xl border text-right transition flex items-center gap-2.5 cursor-pointer ${
                    selected
                      ? 'bg-emerald-500/15 border-emerald-400/60 text-slate-100 shadow-sm'
                      : 'bg-[#0F172A] border-slate-700/80 text-slate-300 hover:border-sky-500/50'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      d.online ? 'bg-emerald-400' : 'bg-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate max-w-[180px]">{d.name}</div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-2">
                      <span>🔋 {d.batteryLevel}%</span>
                      <span>• {d.networkType}</span>
                      <span dir="ltr" className="font-mono opacity-75">
                        {d.id}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Status Banner */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="relative">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Smartphone className="w-6 h-6" />
            </div>
            <span
              className={`absolute -bottom-1 -left-1 w-4 h-4 rounded-full border-2 border-[#1E293B] ${
                status.online ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-slate-100">{device.name}</h2>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                  status.online
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                }`}
              >
                {status.online ? 'متصل الآن' : 'غير متصل'}
              </span>
              {isUsingLiveDevice ? (
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                  ● جهاز حي من Firebase
                </span>
              ) : (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {isLiveMode ? 'وضع تجريبي (بانتظار جهاز متصل)' : 'وضع المعاينة التجريبي'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-2">
              <Clock className="w-3.5 h-3.5" />
              آخر تحديث: {formatRelativeArabic(status.lastSeen)}
              {status.model ? ` • ${status.model}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={onRequestScreenSnapshot}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <MonitorSmartphone className="w-4 h-4" />
            لقطة شاشة للدعم الفني
          </button>
          <button
            onClick={() => onNavigate('camera')}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Video className="w-4 h-4" />
            بث الكاميرا HD
          </button>
          <button
            onClick={() => onNavigate('pairing')}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/70 text-slate-200 text-sm font-semibold transition flex items-center gap-2 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-sky-400" />
            ربط جهاز
          </button>
        </div>
      </div>

      {/* 4 Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Battery */}
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400">حالة البطارية</span>
            <BatteryIcon className={`w-5 h-5 ${batteryColor}`} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-100">{status.batteryLevel}%</span>
            <span className={`text-xs font-medium ${status.isCharging ? 'text-emerald-400' : 'text-slate-400'}`}>
              {status.isCharging ? 'جاري الشحن ⚡' : 'على البطارية'}
            </span>
          </div>
          <div className="mt-3 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                status.isCharging
                  ? 'bg-emerald-500'
                  : status.batteryLevel > 30
                  ? 'bg-sky-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, status.batteryLevel))}%` }}
            />
          </div>
        </div>

        {/* Network */}
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400">الاتصال بالإنترنت</span>
            {status.online ? (
              <Wifi className="w-5 h-5 text-emerald-400" />
            ) : (
              <WifiOff className="w-5 h-5 text-rose-400" />
            )}
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-100">{status.networkType}</span>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Signal className="w-3.5 h-3.5 text-sky-400" />
              {status.signalStrength}%
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-2.5">
            {status.online ? 'اتصال مستقر جاهز لبث WebRTC عالي الدقة' : 'في انتظار عودة الاتصال بالشبكة'}
          </p>
        </div>

        {/* Safe Zone */}
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400">منطقة الأمان (Geofence)</span>
            {isInSafeZone ? (
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-amber-400" />
            )}
          </div>
          <div className="text-lg font-extrabold text-slate-100 truncate">
            {isInSafeZone ? `داخل: ${insideZones[0].name}` : 'خارج مناطق الأمان'}
          </div>
          <p className="text-xs text-slate-400 mt-2 flex items-center justify-between">
            <span>دقة GPS: ±{Math.round(location.accuracy)}م</span>
            <button
              onClick={onRefreshLocation}
              className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
            >
              تحديث الموقع
            </button>
          </p>
        </div>

        {/* Active Protection & Storage */}
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400">حالة الحماية والتسجيلات</span>
            <Activity className="w-5 h-5 text-sky-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-100">{recordingsCount}</span>
            <span className="text-xs text-slate-400">ملف محفوظ سحابياً</span>
          </div>
          <div className="mt-2.5 flex items-center gap-2 text-xs">
            <span className={`px-2 py-0.5 rounded-md ${status.cameraActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-800 text-slate-400'}`}>
              الكاميرا: {status.cameraActive ? 'تعمل' : 'استعداد'}
            </span>
            <span className={`px-2 py-0.5 rounded-md ${status.audioActive ? 'bg-sky-500/15 text-sky-400' : 'bg-slate-800 text-slate-400'}`}>
              الصوت: {status.audioActive ? 'مفتوح' : 'استعداد'}
            </span>
          </div>
        </div>
      </div>

      {/* Quick Control Shortcuts + Recent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Quick Actions */}
        <div className="lg:col-span-2 rounded-2xl bg-[#1E293B] border border-slate-700/70 p-5">
          <h3 className="text-base font-bold text-slate-100 mb-4">التحكم السريع عن بُعد</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              onClick={() => onNavigate('camera')}
              className="p-4 rounded-xl bg-[#0F172A] hover:bg-slate-800/90 border border-slate-700/70 hover:border-sky-500/50 transition text-right group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
                <Camera className="w-5 h-5" />
              </div>
              <div className="font-bold text-sm text-slate-100">الكاميرا المباشرة</div>
              <div className="text-xs text-slate-400 mt-0.5">بث HD وتبديل العدسة</div>
            </button>

            <button
              onClick={() => onNavigate('audio')}
              className="p-4 rounded-xl bg-[#0F172A] hover:bg-slate-800/90 border border-slate-700/70 hover:border-emerald-500/50 transition text-right group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
                <Mic className="w-5 h-5" />
              </div>
              <div className="font-bold text-sm text-slate-100">الاستماع الصوتي</div>
              <div className="text-xs text-slate-400 mt-0.5">بث مباشر وتسجيل</div>
            </button>

            <button
              onClick={() => onNavigate('map')}
              className="p-4 rounded-xl bg-[#0F172A] hover:bg-slate-800/90 border border-slate-700/70 hover:border-amber-500/50 transition text-right group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="font-bold text-sm text-slate-100">تتبع الموقع GPS</div>
              <div className="text-xs text-slate-400 mt-0.5">الخريطة ومناطق الأمان</div>
            </button>

            <button
              onClick={() => onNavigate('gallery')}
              className="p-4 rounded-xl bg-[#0F172A] hover:bg-slate-800/90 border border-slate-700/70 hover:border-purple-500/50 transition text-right group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
                <Video className="w-5 h-5" />
              </div>
              <div className="font-bold text-sm text-slate-100">معرض التسجيلات</div>
              <div className="text-xs text-slate-400 mt-0.5">مشاهدة وتحميل HD</div>
            </button>

            <button
              onClick={() => onNavigate('notifications')}
              className="p-4 rounded-xl bg-[#0F172A] hover:bg-slate-800/90 border border-slate-700/70 hover:border-sky-500/50 transition text-right group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
                <Bell className="w-5 h-5" />
              </div>
              <div className="font-bold text-sm text-slate-100">الإشعارات المتزامنة</div>
              <div className="text-xs text-slate-400 mt-0.5">{notificationsCount} إشعار محفوظ</div>
            </button>

            <button
              onClick={() => onNavigate('calls')}
              className="p-4 rounded-xl bg-[#0F172A] hover:bg-slate-800/90 border border-slate-700/70 hover:border-emerald-500/50 transition text-right group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
                <Phone className="w-5 h-5" />
              </div>
              <div className="font-bold text-sm text-slate-100">سجل المكالمات</div>
              <div className="text-xs text-slate-400 mt-0.5">{callsCount} مكالمة أخيرة</div>
            </button>

            <button
              onClick={() => onNavigate('wellbeing')}
              className="p-4 rounded-xl bg-[#0F172A] hover:bg-slate-800/90 border border-slate-700/70 hover:border-violet-500/50 transition text-right group cursor-pointer col-span-2"
            >
              <div className="w-10 h-10 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center mb-3 group-hover:scale-105 transition">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div className="font-bold text-sm text-slate-100">الرفاهية الرقمية ووقت الشاشة</div>
              <div className="text-xs text-slate-400 mt-0.5">اليوم: {screenTimeLabel}</div>
            </button>
          </div>
        </div>

        {/* Recent Geofence Alerts */}
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-slate-100">آخر التنبيهات</h3>
            <span className="text-xs text-slate-400">{alerts.length} تنبيه</span>
          </div>
          {alerts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 text-slate-400">
              <ShieldCheck className="w-9 h-9 text-emerald-500/50 mb-2" />
              <p className="text-sm font-medium">كل شيء آمن ومستقر</p>
              <p className="text-xs text-slate-500 mt-1">ستظهر تنبيهات مناطق الأمان هنا فوراً</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-52 overflow-y-auto pl-1">
              {alerts.slice(0, 5).map((alert) => (
                <div
                  key={alert.id}
                  className="p-3 rounded-xl bg-[#0F172A] border border-slate-700/60 flex items-start gap-2.5"
                >
                  <div
                    className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                      alert.type === 'enter' ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-200">
                      {alert.type === 'enter'
                        ? `دخول منطقة الأمان: ${alert.zoneName}`
                        : `مغادرة منطقة الأمان: ${alert.zoneName}`}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {formatRelativeArabic(alert.timestamp)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
