import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Search,
  Filter,
  Trash2,
  RefreshCw,
  ShieldCheck,
  Clock,
  Smartphone,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { PhoneLinkSettings, SyncedNotification } from '../types';
import { formatRelativeArabic } from '../utils/geo';

interface NotificationsPanelProps {
  notifications: SyncedNotification[];
  settings: PhoneLinkSettings;
  isLiveMode: boolean;
  onToggleSync: (enabled: boolean) => void;
  onClearAll: () => void;
  onSyncNow: () => void;
}

const APP_BADGE_COLORS = [
  'bg-sky-500/15 text-sky-300 border-sky-500/30',
  'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'bg-violet-500/15 text-violet-300 border-violet-500/30',
  'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'bg-rose-500/15 text-rose-300 border-rose-500/30',
  'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
];

function getAppColorClass(appName: string): string {
  let hash = 0;
  for (let i = 0; i < appName.length; i++) {
    hash = (hash * 31 + appName.charCodeAt(i)) | 0;
  }
  return APP_BADGE_COLORS[Math.abs(hash) % APP_BADGE_COLORS.length];
}

function formatClockTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  notifications,
  settings,
  isLiveMode,
  onToggleSync,
  onClearAll,
  onSyncNow
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedApp, setSelectedApp] = useState<string>('ALL');

  const appCounts = useMemo(() => {
    const map = new Map<string, number>();
    notifications.forEach((n) => {
      const name = n.appName || 'تطبيق';
      map.set(name, (map.get(name) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [notifications]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((n) => {
      if (selectedApp !== 'ALL' && n.appName !== selectedApp) return false;
      if (!q) return true;
      return (
        n.appName.toLowerCase().includes(q) ||
        n.title.toLowerCase().includes(q) ||
        n.text.toLowerCase().includes(q)
      );
    });
  }, [notifications, searchQuery, selectedApp]);

  return (
    <div className="space-y-5 pb-6 w-full">
      {/* Top Header + Master Sync Switch */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
              settings.notificationSyncEnabled
                ? 'bg-sky-500/15 border-sky-500/30 text-sky-400'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            {settings.notificationSyncEnabled ? (
              <Bell className="w-6 h-6" />
            ) : (
              <BellOff className="w-6 h-6" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-extrabold text-slate-100">
                عارض الإشعارات المتزامن (Notification Mirroring)
              </h2>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${
                  settings.notificationSyncEnabled
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                {settings.notificationSyncEnabled ? 'المزامنة مفعّلة' : 'المزامنة متوقفة مؤقتاً'}
              </span>
              {!isLiveMode && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  بيانات معاينة
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              مزامنة شفافة بموافقة المستخدم وإشعار دائم ظاهر على الهاتف • {notifications.length} إشعار محفوظ
            </p>
          </div>
        </div>

        {/* Controls: Toggle + Refresh + Clear */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            role="switch"
            aria-checked={settings.notificationSyncEnabled}
            onClick={() => onToggleSync(!settings.notificationSyncEnabled)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2.5 transition cursor-pointer ${
              settings.notificationSyncEnabled
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-slate-800 border-slate-600/70 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <span>{settings.notificationSyncEnabled ? 'إيقاف المزامنة' : 'تشغيل المزامنة'}</span>
            <span
              className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                settings.notificationSyncEnabled ? 'bg-emerald-500 justify-start' : 'bg-slate-600 justify-end'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
            </span>
          </button>

          <button
            onClick={onSyncNow}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/70 text-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
            تحديث
          </button>

          {notifications.length > 0 && (
            <button
              onClick={onClearAll}
              className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              مسح الكل
            </button>
          )}
        </div>
      </div>

      {/* Permission Transparency Banner (Live mode if not granted yet) */}
      {isLiveMode && !settings.notificationAccessGranted && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-200 leading-relaxed">
            <span className="font-bold block mb-0.5">بانتظار تفعيل إذن الإشعارات على الهاتف</span>
            افتح تطبيق HomeGuard Pro على هاتف الأندرويد، ثم من قسم &laquo;مزامنة الهاتف مع الكمبيوتر&raquo; وافق على المزامنة وفعّل إذن قراءة الإشعارات من شاشة النظام الرسمية.
          </div>
        </div>
      )}

      {/* Search Bar & App Filter Chips */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في الإشعارات بالاسم، العنوان، أو نص الرسالة..."
              className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 transition"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={selectedApp}
              onChange={(e) => setSelectedApp(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700/80 text-sm text-slate-200 focus:outline-none focus:border-sky-500 cursor-pointer"
            >
              <option value="ALL">جميع التطبيقات ({notifications.length})</option>
              {appCounts.map(([app, count]) => (
                <option key={app} value={app}>
                  {app} ({count})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick App Filter Pills */}
        {appCounts.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setSelectedApp('ALL')}
              className={`px-3 py-1 rounded-lg text-xs font-bold shrink-0 border transition cursor-pointer ${
                selectedApp === 'ALL'
                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                  : 'bg-[#0F172A] text-slate-300 border-slate-700/70 hover:border-slate-500'
              }`}
            >
              الكل ({notifications.length})
            </button>
            {appCounts.map(([app, count]) => (
              <button
                key={app}
                onClick={() => setSelectedApp(app)}
                className={`px-3 py-1 rounded-lg text-xs font-bold shrink-0 border transition cursor-pointer ${
                  selectedApp === app
                    ? 'bg-sky-500 text-slate-950 border-sky-400'
                    : 'bg-[#0F172A] text-slate-300 border-slate-700/70 hover:border-slate-500'
                }`}
              >
                {app} <span className="opacity-75">({count})</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Notifications List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-slate-800 text-slate-500 flex items-center justify-center mx-auto mb-3">
            <Bell className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-200">لا توجد إشعارات مطابقة</h3>
          <p className="text-xs text-slate-400 mt-1">
            {notifications.length === 0
              ? 'ستظهر إشعارات هاتفك الواردة هنا فور وصولها بمجرد تفعيل المزامنة.'
              : 'جرّب تغيير كلمة البحث أو اختيار تطبيق آخر من الفلتر.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          {filtered.map((item) => {
            const badgeClass = getAppColorClass(item.appName);
            const initial = (item.appName || 'ت').trim().charAt(0).toUpperCase();
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-[#1E293B] border border-slate-700/70 hover:border-sky-500/40 p-4 transition flex items-start gap-3.5"
              >
                <div
                  className={`w-11 h-11 rounded-xl border flex items-center justify-center font-extrabold text-base shrink-0 ${badgeClass}`}
                >
                  {initial}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${badgeClass}`}>
                      {item.appName}
                    </span>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3" />
                      {formatClockTime(item.timestamp)} • {formatRelativeArabic(item.timestamp)}
                    </span>
                  </div>
                  {item.title && (
                    <h4 className="text-sm font-bold text-slate-100 truncate">{item.title}</h4>
                  )}
                  {item.text && (
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed break-words line-clamp-3">
                      {item.text}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Sync Status Pill */}
      <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
        <span className="flex items-center gap-1.5">
          <Smartphone className="w-3.5 h-3.5" />
          مرتبط بنظام NotificationListenerService الرسمي
        </span>
        <span className="flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          إظهار {filtered.length} من {notifications.length}
        </span>
      </div>
    </div>
  );
};
