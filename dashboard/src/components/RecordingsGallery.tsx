import React, { useState } from 'react';
import { Video, Mic, Image as ImageIcon, Download, Trash2, FolderOpen, X, MonitorSmartphone, Loader2 } from 'lucide-react';
import { RecordingItem } from '../types';
import { formatArabicTime, formatBytes, formatDuration } from '../utils/geo';

interface RecordingsGalleryProps {
  recordings: RecordingItem[];
  isLiveMode: boolean;
  screenCaptureReady?: boolean;
  isRequestingSnapshot?: boolean;
  snapshotNotice?: string | null;
  onRequestScreenSnapshot: () => void;
  onDelete: (item: RecordingItem) => void;
}

export const RecordingsGallery: React.FC<RecordingsGalleryProps> = ({
  recordings,
  isLiveMode,
  screenCaptureReady,
  isRequestingSnapshot,
  snapshotNotice,
  onRequestScreenSnapshot,
  onDelete
}) => {
  const [filter, setFilter] = useState<'all' | 'video' | 'audio' | 'snapshot'>('all');
  const [previewImage, setPreviewImage] = useState<RecordingItem | null>(null);

  const filtered = recordings.filter((r) => (filter === 'all' ? true : r.type === filter));

  const tabs = [
    { id: 'all', label: `الكل (${recordings.length})` },
    { id: 'video', label: `فيديو HD (${recordings.filter((r) => r.type === 'video').length})` },
    { id: 'audio', label: `صوت (${recordings.filter((r) => r.type === 'audio').length})` },
    { id: 'snapshot', label: `صور ولقطات شاشة (${recordings.filter((r) => r.type === 'snapshot').length})` }
  ] as const;

  return (
    <div className="space-y-4 pb-6 w-full">
      {/* Filter Header + Remote Support Screen Snapshot Action */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-100">معرض التسجيلات ولقطات الشاشة السحابي</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              جميع مقاطع الفيديو HD والمقاطع الصوتية ولقطات الشاشة للدعم الفني المحفوظة في Firebase Storage
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={onRequestScreenSnapshot}
              disabled={isRequestingSnapshot}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-sky-500 to-emerald-500 hover:opacity-95 disabled:opacity-60 text-slate-950 font-extrabold text-xs sm:text-sm transition flex items-center gap-2 cursor-pointer shadow-lg shadow-sky-500/15"
            >
              {isRequestingSnapshot ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <MonitorSmartphone className="w-4 h-4" />
              )}
              طلب لقطة شاشة للدعم الفني
            </button>
            {isLiveMode && (
              <span
                className={`text-[11px] font-bold px-2.5 py-1.5 rounded-xl border ${
                  screenCaptureReady
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                {screenCaptureReady ? 'إذن MediaProjection جاهز ✓' : 'يتطلب موافقة الهاتف'}
              </span>
            )}
          </div>
        </div>

        {snapshotNotice && (
          <div className="px-3.5 py-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-200 font-semibold">
            {snapshotNotice}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-700/60">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filter === t.id
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-[#0F172A] text-slate-300 hover:bg-slate-800 border border-slate-700/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-12 flex flex-col items-center justify-center text-center">
          <FolderOpen className="w-12 h-12 text-slate-500 mb-3" />
          <h3 className="text-base font-bold text-slate-200">لا توجد تسجيلات في هذا القسم بعد</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            ابدأ تسجيل فيديو HD أو التقط صورة فورية من الكاميرا المباشرة أو سجّل مقطعاً صوتياً ليظهر هنا فوراً للمشاهدة والتحميل.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-[#1E293B] border border-slate-700/70 overflow-hidden flex flex-col"
            >
              {/* Media Preview */}
              <div className="bg-[#0F172A] relative">
                {item.type === 'video' && (
                  <video
                    src={item.url}
                    controls
                    preload="metadata"
                    className="w-full aspect-video object-cover bg-black"
                  />
                )}
                {item.type === 'snapshot' && (
                  <img
                    src={item.url}
                    alt={item.title}
                    onClick={() => setPreviewImage(item)}
                    className="w-full aspect-video object-cover cursor-zoom-in hover:opacity-90 transition"
                  />
                )}
                {item.type === 'audio' && (
                  <div className="p-5 flex flex-col items-center justify-center aspect-video bg-gradient-to-br from-slate-900 to-slate-950">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mb-3">
                      <Mic className="w-6 h-6" />
                    </div>
                    <audio src={item.url} controls className="w-full max-w-xs h-9" />
                  </div>
                )}

                <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-lg bg-slate-950/80 border border-slate-700/80 text-[11px] font-bold text-slate-200 flex items-center gap-1">
                  {item.type === 'video' && <Video className="w-3 h-3 text-sky-400" />}
                  {item.type === 'audio' && <Mic className="w-3 h-3 text-emerald-400" />}
                  {item.type === 'snapshot' && <ImageIcon className="w-3 h-3 text-amber-400" />}
                  {item.type === 'video' ? 'فيديو HD' : item.type === 'audio' ? 'صوت' : 'صورة'}
                </span>
              </div>

              {/* Card Meta & Actions */}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-100 truncate">{item.title}</h4>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1 flex-wrap">
                    <span>{formatArabicTime(item.timestamp)}</span>
                    {item.durationSec ? <span>• {formatDuration(item.durationSec)}</span> : null}
                    {item.sizeBytes ? <span>• {formatBytes(item.sizeBytes)}</span> : null}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-700/60">
                  <a
                    href={item.url}
                    download={`${item.title}.${
                      item.type === 'video' ? 'webm' : item.type === 'audio' ? 'wav' : 'jpg'
                    }`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    تحميل الملف
                  </a>
                  <button
                    onClick={() => onDelete(item)}
                    className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-400 transition cursor-pointer"
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox Modal for Snapshots */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl overflow-hidden bg-[#1E293B] border border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-3 border-b border-slate-700">
              <span className="text-sm font-bold text-slate-100">{previewImage.title}</span>
              <button
                onClick={() => setPreviewImage(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img src={previewImage.url} alt={previewImage.title} className="w-full max-h-[75vh] object-contain bg-black" />
          </div>
        </div>
      )}
    </div>
  );
};
