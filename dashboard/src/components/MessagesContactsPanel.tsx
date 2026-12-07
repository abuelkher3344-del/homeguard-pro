import React, { useMemo, useState } from 'react';
import {
  MessageSquare,
  Users,
  Search,
  RefreshCw,
  Clock,
  ShieldCheck,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Phone
} from 'lucide-react';
import { ContactEntry, PhoneLinkSettings, SmsMessageEntry } from '../types';
import { formatRelativeArabic } from '../utils/geo';

interface MessagesContactsPanelProps {
  messages: SmsMessageEntry[];
  messagesUpdatedAt: number;
  contacts: ContactEntry[];
  contactsUpdatedAt: number;
  settings: PhoneLinkSettings;
  isLiveMode: boolean;
  onSyncNow: () => void;
}

function formatDateTime(ts: number): string {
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

export const MessagesContactsPanel: React.FC<MessagesContactsPanelProps> = ({
  messages,
  messagesUpdatedAt,
  contacts,
  contactsUpdatedAt,
  settings,
  isLiveMode,
  onSyncNow
}) => {
  const [subTab, setSubTab] = useState<'sms' | 'contacts'>('sms');
  const [searchQuery, setSearchQuery] = useState('');
  const [smsFilter, setSmsFilter] = useState<'ALL' | 'inbox' | 'sent'>('ALL');

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((m) => {
      if (smsFilter !== 'ALL' && m.type !== smsFilter) return false;
      if (!q) return true;
      return (
        m.senderName.toLowerCase().includes(q) ||
        m.address.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q)
      );
    });
  }, [messages, searchQuery, smsFilter]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.number.toLowerCase().includes(q);
    });
  }, [contacts, searchQuery]);

  const lastUpdate = subTab === 'sms' ? messagesUpdatedAt : contactsUpdatedAt;

  return (
    <div className="space-y-5 pb-6 w-full">
      {/* Header */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
            {subTab === 'sms' ? <MessageSquare className="w-6 h-6" /> : <Users className="w-6 h-6" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-extrabold text-slate-100">
                الرسائل النصية (SMS) وجهات الاتصال
              </h2>
              {!isLiveMode && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  بيانات معاينة
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              مزامنة آمنة بموافقة المستخدم (READ_SMS &amp; READ_CONTACTS)
              {lastUpdate > 0 && ` • آخر مزامنة: ${formatRelativeArabic(lastUpdate)}`}
            </p>
          </div>
        </div>

        <button
          onClick={onSyncNow}
          className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          مزامنة الآن
        </button>
      </div>

      {/* Sub-tabs switcher */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSubTab('sms')}
          className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border flex items-center justify-center gap-2 transition cursor-pointer ${
            subTab === 'sms'
              ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
              : 'bg-[#1E293B] border-slate-700/70 text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          الرسائل النصية ({messages.length})
        </button>
        <button
          onClick={() => setSubTab('contacts')}
          className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border flex items-center justify-center gap-2 transition cursor-pointer ${
            subTab === 'contacts'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-[#1E293B] border-slate-700/70 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          جهات الاتصال ({contacts.length})
        </button>
      </div>

      {/* Permission Banner */}
      {isLiveMode &&
        ((subTab === 'sms' && settings.smsGranted === false) ||
          (subTab === 'contacts' && settings.contactsGranted === false)) && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-200 leading-relaxed">
              <span className="font-bold block mb-0.5">
                {subTab === 'sms'
                  ? 'بانتظار منح إذن قراءة الرسائل النصية (READ_SMS) على الهاتف'
                  : 'بانتظار منح إذن جهات الاتصال (READ_CONTACTS) على الهاتف'}
              </span>
              افتح تطبيق HomeGuard Pro على الهاتف واضغط «منح الأذونات النظامية المطلوبة الآن» في البند رقم 1، ثم فعّل موافقة المزامنة في البند رقم 4.
            </div>
          </div>
        )}

      {/* Search & Filter */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              subTab === 'sms'
                ? 'ابحث بالمرسل، الرقم، أو نص الرسالة...'
                : 'ابحث في جهات الاتصال بالاسم أو الرقم...'
            }
            className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 transition"
          />
        </div>

        {subTab === 'sms' && (
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'الكل' },
                { id: 'inbox', label: 'واردة' },
                { id: 'sent', label: 'صادرة' }
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setSmsFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  smsFilter === f.id
                    ? 'bg-sky-500 text-slate-950 border-sky-400'
                    : 'bg-[#0F172A] text-slate-300 border-slate-700/70 hover:border-slate-500'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Content */}
      {subTab === 'sms' ? (
        filteredMessages.length === 0 ? (
          <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-10 text-center">
            <MessageSquare className="w-10 h-10 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-300">لا توجد رسائل نصية مطابقة</p>
            <p className="text-xs text-slate-500 mt-1">
              ستظهر الرسائل النصية الأخيرة هنا تلقائياً بعد منح إذن READ_SMS وتفعيل المزامنة على الهاتف.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
            {filteredMessages.map((msg) => {
              const isSent = msg.type === 'sent';
              return (
                <div
                  key={msg.id}
                  className="rounded-2xl bg-[#1E293B] border border-slate-700/70 hover:border-sky-500/40 p-4 transition"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border shrink-0 ${
                          isSent
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {isSent ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownLeft className="w-3 h-3" />}
                        {isSent ? 'صادرة' : 'واردة'}
                      </span>
                      <span className="text-sm font-bold text-slate-100 truncate">{msg.senderName}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3" />
                      {formatDateTime(msg.timestamp)}
                    </span>
                  </div>
                  {msg.address && msg.address !== msg.senderName && (
                    <div className="text-[11px] font-mono text-slate-400 mb-1" dir="ltr">
                      {msg.address}
                    </div>
                  )}
                  <p className="text-xs text-slate-200 leading-relaxed break-words">{msg.body}</p>
                </div>
              );
            })}
          </div>
        )
      ) : filteredContacts.length === 0 ? (
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-10 text-center">
          <Users className="w-10 h-10 text-slate-600 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-300">لا توجد جهات اتصال مطابقة</p>
          <p className="text-xs text-slate-500 mt-1">
            ستظهر جهات الاتصال هنا بعد منح إذن READ_CONTACTS وتفعيل المزامنة على الهاتف.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredContacts.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-3.5 flex items-center gap-3"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-extrabold text-sm flex items-center justify-center shrink-0">
                {(c.name || 'ج').trim().charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-slate-100 truncate">{c.name}</div>
                <div className="text-xs text-slate-400 font-mono flex items-center gap-1 mt-0.5" dir="ltr">
                  <Phone className="w-3 h-3 text-sky-400 shrink-0" />
                  <span className="truncate">{c.number}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
