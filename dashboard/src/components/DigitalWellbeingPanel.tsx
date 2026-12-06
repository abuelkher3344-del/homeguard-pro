import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Clock,
  RefreshCw,
  Smartphone,
  ShieldCheck,
  Search,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { AppUsageSummary, PhoneLinkSettings } from '../types';
import { formatRelativeArabic } from '../utils/geo';

interface DigitalWellbeingPanelProps {
  usage: AppUsageSummary;
  settings: PhoneLinkSettings;
  isLiveMode: boolean;
  onSyncNow: () => void;
}

const CHART_COLORS = [
  '#38BDF8', // sky-400
  '#34D399', // emerald-400
  '#A78BFA', // violet-400
  '#FBBF24', // amber-400
  '#FB7185', // rose-400
  '#22D3EE', // cyan-400
  '#F97316', // orange-500
  '#818CF8'  // indigo-400
];

function formatDurationMs(ms: number): string {
  const totalMin = Math.floor(ms / 60000);
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hrs > 0 && mins > 0) return `${hrs} س ${mins} د`;
  if (hrs > 0) return `${hrs} ساعة`;
  if (mins > 0) return `${mins} دقيقة`;
  const secs = Math.max(1, Math.floor(ms / 1000));
  return `${secs} ثانية`;
}

export const DigitalWellbeingPanel: React.FC<DigitalWellbeingPanelProps> = ({
  usage,
  settings,
  isLiveMode,
  onSyncNow
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredApp, setHoveredApp] = useState<string | null>(null);

  const sortedApps = useMemo(() => {
    return [...usage.apps].sort((a, b) => b.durationMs - a.durationMs);
  }, [usage.apps]);

  const totalMs = useMemo(() => {
    if (usage.totalDurationMs > 0) return usage.totalDurationMs;
    return sortedApps.reduce((acc, item) => acc + item.durationMs, 0);
  }, [usage.totalDurationMs, sortedApps]);

  const topChartApps = useMemo(() => sortedApps.slice(0, 6), [sortedApps]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedApps;
    return sortedApps.filter(
      (a) =>
        a.appName.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q)
    );
  }, [sortedApps, searchQuery]);

  // SVG Donut Chart Segments
  const donutSegments = useMemo(() => {
    if (totalMs <= 0 || topChartApps.length === 0) return [];
    const radius = 72;
    const circumference = 2 * Math.PI * radius;
    let accumulatedPct = 0;

    const topSum = topChartApps.reduce((s, a) => s + a.durationMs, 0);
    const othersMs = Math.max(0, totalMs - topSum);

    const items = topChartApps.map((app, idx) => ({
      id: app.packageName || app.appName,
      name: app.appName,
      durationMs: app.durationMs,
      color: CHART_COLORS[idx % CHART_COLORS.length]
    }));

    if (othersMs > 0) {
      items.push({
        id: '__others__',
        name: 'تطبيقات أخرى',
        durationMs: othersMs,
        color: '#475569'
      });
    }

    return items.map((item) => {
      const pct = item.durationMs / totalMs;
      const strokeLength = pct * circumference;
      const dashOffset = -accumulatedPct * circumference;
      accumulatedPct += pct;
      return {
        ...item,
        pct: Math.round(pct * 100),
        strokeDasharray: `${Math.max(0, strokeLength - 2)} ${circumference}`,
        strokeDashoffset: dashOffset
      };
    });
  }, [topChartApps, totalMs]);

  const topApp = sortedApps[0];
  const maxAppMs = topApp?.durationMs || 1;

  return (
    <div className="space-y-5 pb-6 w-full">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400 shrink-0">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-extrabold text-slate-100">
                الرفاهية الرقمية ووقت الشاشة (Digital Wellbeing)
              </h2>
              {!isLiveMode && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  بيانات معاينة
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              إحصائيات الاستخدام اليومية عبر UsageStatsManager
              {usage.updatedAt > 0 && ` • آخر تحديث: ${formatRelativeArabic(usage.updatedAt)}`}
            </p>
          </div>
        </div>

        <button
          onClick={onSyncNow}
          className="px-4 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-slate-950 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          تحديث الإحصائيات
        </button>
      </div>

      {/* Permission Notice if Live and Missing */}
      {isLiveMode && !settings.usageStatsGranted && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-200 leading-relaxed">
            <span className="font-bold block mb-0.5">بانتظار تفعيل إذن الوصول لبيانات الاستخدام (Usage Access)</span>
            من تطبيق HomeGuard Pro على هاتف الأندرويد، اضغط على &laquo;تفعيل إذن وقت الشاشة والرفاهية الرقمية&raquo; وفعّل التطبيق من شاشة النظام الرسمية.
          </div>
        </div>
      )}

      {/* Top 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span>إجمالي وقت الشاشة اليوم</span>
            <Clock className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-extrabold text-sky-300 mt-1.5">
            {formatDurationMs(totalMs)}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">منذ الساعة 12:00 صباحاً حتى الآن</p>
        </div>

        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span>التطبيق الأكثر استخداماً</span>
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-extrabold text-slate-100 mt-1.5 truncate">
            {topApp ? topApp.appName : '—'}
          </div>
          <p className="text-[11px] text-amber-300 mt-1">
            {topApp ? formatDurationMs(topApp.durationMs) : 'لا توجد بيانات بعد'}
          </p>
        </div>

        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span>عدد التطبيقات النشطة اليوم</span>
            <Smartphone className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 mt-1.5">
            {sortedApps.length}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">تطبيق تم استخدامه اليوم</p>
        </div>
      </div>

      {/* Visual Charts Row: Donut Chart + Horizontal Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* SVG Donut Chart Card */}
        <div className="lg:col-span-5 rounded-2xl bg-[#1E293B] border border-slate-700/70 p-5 flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-100">توزيع وقت الشاشة</h3>
            <span className="text-[11px] text-slate-400">أعلى 6 تطبيقات</span>
          </div>

          <div className="relative w-48 h-48 flex items-center justify-center my-2">
            <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90">
              <circle
                cx="90"
                cy="90"
                r="72"
                fill="none"
                stroke="#0F172A"
                strokeWidth="22"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.id}
                  cx="90"
                  cy="90"
                  r="72"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={hoveredApp === seg.id ? 26 : 22}
                  strokeDasharray={seg.strokeDasharray}
                  strokeDashoffset={seg.strokeDashoffset}
                  strokeLinecap="butt"
                  className="transition-all duration-300 cursor-pointer"
                  onMouseEnter={() => setHoveredApp(seg.id)}
                  onMouseLeave={() => setHoveredApp(null)}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              <span className="text-[11px] text-slate-400">الإجمالي</span>
              <span className="text-lg font-extrabold text-slate-100 leading-tight mt-0.5">
                {formatDurationMs(totalMs)}
              </span>
            </div>
          </div>

          {/* Legend */}
          <div className="w-full grid grid-cols-2 gap-2 mt-3">
            {donutSegments.map((seg) => (
              <div
                key={seg.id}
                onMouseEnter={() => setHoveredApp(seg.id)}
                onMouseLeave={() => setHoveredApp(null)}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0F172A] border text-xs transition ${
                  hoveredApp === seg.id ? 'border-sky-500/60' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="truncate text-slate-200 font-semibold">{seg.name}</span>
                </div>
                <span className="text-slate-400 font-bold shrink-0">{seg.pct}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* Horizontal Bar Chart Card */}
        <div className="lg:col-span-7 rounded-2xl bg-[#1E293B] border border-slate-700/70 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-100">مدة تشغيل التطبيقات اليوم</h3>
            <span className="text-[11px] text-slate-400">مرتبة من الأكثر استخداماً</span>
          </div>

          {topChartApps.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-slate-500 text-xs py-10">
              لا توجد بيانات استخدام مسجلة اليوم بعد.
            </div>
          ) : (
            <div className="space-y-3.5 flex-1">
              {topChartApps.map((app, idx) => {
                const widthPct = Math.max(4, Math.round((app.durationMs / maxAppMs) * 100));
                const sharePct = totalMs > 0 ? Math.round((app.durationMs / totalMs) * 100) : 0;
                const color = CHART_COLORS[idx % CHART_COLORS.length];
                return (
                  <div key={app.packageName || idx} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-100 truncate">{app.appName}</span>
                      <span className="text-slate-300 font-semibold shrink-0">
                        {formatDurationMs(app.durationMs)}{' '}
                        <span className="text-slate-500">({sharePct}%)</span>
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-[#0F172A] overflow-hidden border border-slate-800">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${widthPct}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Full Daily Apps Usage Table / List with Search */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-100">
            التفاصيل الكاملة لاستخدام التطبيقات ({filteredApps.length})
          </h3>
          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن تطبيق..."
              className="w-full pr-9 pl-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700/80 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 transition"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredApps.map((app, idx) => {
            const sharePct = totalMs > 0 ? Math.round((app.durationMs / totalMs) * 100) : 0;
            const color = CHART_COLORS[idx % CHART_COLORS.length];
            return (
              <div
                key={app.packageName || idx}
                className="p-3.5 rounded-xl bg-[#0F172A] border border-slate-700/60 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-950 font-extrabold text-sm shrink-0"
                    style={{ backgroundColor: color }}
                  >
                    {(app.appName || 'A').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-100 truncate">{app.appName}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      آخر فتح: {app.lastTimeUsed ? formatRelativeArabic(app.lastTimeUsed) : 'اليوم'}
                    </div>
                  </div>
                </div>
                <div className="text-left shrink-0">
                  <div className="text-xs font-extrabold text-sky-300">
                    {formatDurationMs(app.durationMs)}
                  </div>
                  <div className="text-[10px] text-slate-400">{sharePct}%</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
