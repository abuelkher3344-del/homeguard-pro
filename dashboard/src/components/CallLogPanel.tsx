import React, { useMemo, useState } from 'react';
import {
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  PhoneOff,
  Search,
  RefreshCw,
  Clock,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { CallLogEntry, CallType, PhoneLinkSettings } from '../types';
import { formatRelativeArabic } from '../utils/geo';

interface CallLogPanelProps {
  calls: CallLogEntry[];
  updatedAt: number;
  settings: PhoneLinkSettings;
  isLiveMode: boolean;
  onSyncNow: () => void;
}

function formatDurationArabic(seconds: number): string {
  if (!seconds || seconds <= 0) return '0 ث';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}س ${mins}د ${secs}ث`;
  if (mins > 0) return `${mins}د ${secs}ث`;
  return `${secs} ث`;
}

function formatFullDateTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

const CALL_TYPE_META: Record<
  CallType,
  {
    label: string;
    badgeClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  incoming: {
    label: 'واردة',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    icon: PhoneIncoming
  },
  outgoing: {
    label: 'صادرة',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    icon: PhoneOutgoing
  },
  missed: {
    label: 'فائتة',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    icon: PhoneMissed
  },
  rejected: {
    label: 'مرفوضة',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    icon: PhoneOff
  }
};

export const CallLogPanel: React.FC<CallLogPanelProps> = ({
  calls,
  updatedAt,
  settings,
  isLiveMode,
  onSyncNow
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | CallType>('ALL');

  const stats = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    let missed = 0;
    let totalSec = 0;
    calls.forEach((c) => {
      if (c.type === 'incoming') incoming++;
      else if (c.type === 'outgoing') outgoing++;
      else if (c.type === 'missed') missed++;
      totalSec += c.durationSec || 0;
    });
    return { incoming, outgoing, missed, totalSec };
  }, [calls]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return calls.filter((c) => {
      if (filterType !== 'ALL' && c.type !== filterType) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.number.toLowerCase().includes(q);
    });
  }, [calls, searchQuery, filterType]);

  return (
    <div className="space-y-5 pb-6 w-full">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Phone className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-extrabold text-slate-100">
                سجل المكالمات الأخيرة (Recent Calls Sync)
              </h2>
              {!isLiveMode && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  بيانات معاينة
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              مزامنة آمنة بصلاحية READ_CALL_LOG
              {updatedAt > 0 && ` • آخر مزامنة: ${formatRelativeArabic(updatedAt)}`}
            </p>
          </div>
        </div>

        <button
          onClick={onSyncNow}
          className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          مزامنة السجل الآن
        </button>
      </div>

      {/* Permission Notice if Live and Missing */}
      {isLiveMode && !settings.callLogGranted && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-200 leading-relaxed">
            <span className="font-bold block mb-0.5">بانتظار منح صلاحية سجل المكالمات على الهاتف</span>
            من تطبيق HomeGuard Pro على هاتف الأندرويد، اضغط على &laquo;منح إذن سجل المكالمات الأخيرة (READ_CALL_LOG)&raquo; ثم اضغط مزامنة الآن.
          </div>
        </div>
      )}

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="text-xs text-slate-400 font-semibold">إجمالي المكالمات</div>
          <div className="text-2xl font-extrabold text-slate-100 mt-1">{calls.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            المدة الكلية: {formatDurationArabic(stats.totalSec)}
          </div>
        </div>
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold">
            <span>مكالمات واردة</span>
            <PhoneIncoming className="w-4 h-4" />
          </div>
          <div className="text-2xl font-extrabold text-slate-100 mt-1">{stats.incoming}</div>
        </div>
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between text-xs text-sky-400 font-semibold">
            <span>مكالمات صادرة</span>
            <PhoneOutgoing className="w-4 h-4" />
          </div>
          <div className="text-2xl font-extrabold text-slate-100 mt-1">{stats.outgoing}</div>
        </div>
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
          <div className="flex items-center justify-between text-xs text-rose-400 font-semibold">
            <span>مكالمات فائتة</span>
            <PhoneMissed className="w-4 h-4" />
          </div>
          <div className="text-2xl font-extrabold text-rose-400 mt-1">{stats.missed}</div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بالاسم أو رقم الهاتف..."
            className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 transition"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'ALL', label: 'الكل' },
              { id: 'missed', label: 'فائتة' },
              { id: 'incoming', label: 'واردة' },
              { id: 'outgoing', label: 'صادرة' },
              { id: 'rejected', label: 'مرفوضة' }
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              onClick={() => setFilterType(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition cursor-pointer ${
                filterType === f.id
                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                  : 'bg-[#0F172A] text-slate-300 border-slate-700/70 hover:border-slate-500'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Organized Call Log Table (Desktop/Tablet) + Mobile Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-10 text-center">
          <Phone className="w-10 h-10 text-slate-600 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-300">لا توجد مكالمات مطابقة</p>
          <p className="text-xs text-slate-500 mt-1">ستظهر المكالمات الأخيرة والفائتة هنا تلقائياً بعد المزامنة.</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 overflow-hidden">
          {/* Desktop / Tablet Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[#0F172A]/80 border-b border-slate-700/70 text-xs font-bold text-slate-400">
                  <th className="py-3.5 px-4">الاسم</th>
                  <th className="py-3.5 px-4">الرقم</th>
                  <th className="py-3.5 px-4">نوع المكالمة</th>
                  <th className="py-3.5 px-4">المدة</th>
                  <th className="py-3.5 px-4">الوقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/50 text-sm">
                {filtered.map((call) => {
                  const meta = CALL_TYPE_META[call.type] || CALL_TYPE_META.incoming;
                  const TypeIcon = meta.icon;
                  return (
                    <tr
                      key={call.id}
                      className="hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-bold text-slate-100">
                        {call.name || 'رقم غير مسجل'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-300 font-mono text-xs" dir="ltr">
                        <span className="inline-block text-right">{call.number || '—'}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${meta.badgeClass}`}
                        >
                          <TypeIcon className="w-3.5 h-3.5" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300 text-xs font-semibold">
                        {formatDurationArabic(call.durationSec)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400 text-xs">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatFullDateTime(call.timestamp)}</span>
                          <span className="text-slate-500">({formatRelativeArabic(call.timestamp)})</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="md:hidden divide-y divide-slate-700/60">
            {filtered.map((call) => {
              const meta = CALL_TYPE_META[call.type] || CALL_TYPE_META.incoming;
              const TypeIcon = meta.icon;
              return (
                <div key={call.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-100 truncate">
                      {call.name || 'رقم غير مسجل'}
                    </div>
                    <div className="text-xs text-slate-400 font-mono mt-0.5" dir="ltr">
                      {call.number || '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatFullDateTime(call.timestamp)}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${meta.badgeClass}`}
                    >
                      <TypeIcon className="w-3 h-3" />
                      {meta.label}
                    </span>
                    <span className="text-xs font-semibold text-slate-300">
                      {formatDurationArabic(call.durationSec)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
