import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  RefreshCw,
  Copy,
  Check,
  Database,
  ShieldCheck,
  Smartphone,
  AlertCircle,
  Unplug
} from 'lucide-react';
import { FirebaseConfigData } from '../types';
import {
  DEFAULT_DATABASE_URL,
  DEFAULT_FIREBASE_CONFIG,
  firebaseService
} from '../services/firebaseService';
import { generatePairingCode } from '../utils/geo';

interface PairingSettingsPanelProps {
  deviceId: string;
  deviceName: string;
  isLiveMode: boolean;
  onFirebaseConnected: (config: FirebaseConfigData) => void;
  onFirebaseDisconnected: () => void;
  onDeviceNameChange: (name: string) => void;
  onDevicePaired: (deviceId: string, deviceName?: string) => void;
}

export const PairingSettingsPanel: React.FC<PairingSettingsPanelProps> = ({
  deviceId,
  deviceName,
  isLiveMode,
  onFirebaseConnected,
  onFirebaseDisconnected,
  onDeviceNameChange,
  onDevicePaired
}) => {
  const [pairingCode, setPairingCode] = useState<string>(() => generatePairingCode());
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [pairingStatus, setPairingStatus] = useState<'waiting' | 'paired'>('waiting');
  const [availableDevices, setAvailableDevices] = useState<
    { id: string; model?: string; online: boolean; batteryLevel?: number; lastSeen?: number }[]
  >([]);

  const activeCfg = firebaseService.getConfig() || firebaseService.loadSavedConfig() || DEFAULT_FIREBASE_CONFIG;
  const [apiKey, setApiKey] = useState(activeCfg.apiKey || DEFAULT_FIREBASE_CONFIG.apiKey);
  const [databaseURL, setDatabaseURL] = useState(activeCfg.databaseURL || DEFAULT_DATABASE_URL);
  const [projectId, setProjectId] = useState(activeCfg.projectId || DEFAULT_FIREBASE_CONFIG.projectId);
  const [storageBucket, setStorageBucket] = useState(activeCfg.storageBucket || DEFAULT_FIREBASE_CONFIG.storageBucket);
  const [appId, setAppId] = useState(activeCfg.appId || DEFAULT_FIREBASE_CONFIG.appId);
  const [jsonPaste, setJsonPaste] = useState('');
  const [fbMessage, setFbMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Discover already-paired devices in Firebase RTDB for instant remote switching
  useEffect(() => {
    if (!firebaseService.isConnected()) {
      setAvailableDevices([]);
      return;
    }
    const unsub = firebaseService.listenDevices((devicesMap) => {
      const list = Object.entries(devicesMap || {}).map(([id, data]: [string, any]) => {
        const status = data?.status || {};
        const lastSeen = Number(status.lastSeen || 0);
        return {
          id,
          model: status.model || id,
          online: lastSeen > 0 && Date.now() - lastSeen < 90000,
          batteryLevel: typeof status.batteryLevel === 'number' ? status.batteryLevel : undefined,
          lastSeen
        };
      });
      list.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
      setAvailableDevices(list);
    });
    return () => unsub();
  }, [isLiveMode]);

  // Generate QR code whenever code, deviceId, or firebase config changes
  useEffect(() => {
    const cfg = firebaseService.getConfig();
    const payload = JSON.stringify({
      app: 'HomeGuardPro',
      v: 1,
      code: pairingCode,
      deviceId,
      deviceName,
      fb: cfg
        ? {
            apiKey: cfg.apiKey,
            databaseURL: cfg.databaseURL,
            projectId: cfg.projectId,
            storageBucket: cfg.storageBucket,
            appId: cfg.appId
          }
        : null
    });

    QRCode.toDataURL(payload, {
      width: 260,
      margin: 2,
      color: {
        dark: '#0F172A',
        light: '#F8FAFC'
      }
    })
      .then(setQrDataUrl)
      .catch(() => {});

    if (firebaseService.isConnected()) {
      firebaseService.registerPairingCode(pairingCode, deviceId, deviceName).catch(() => {});
      const unsub = firebaseService.listenPairingStatus(pairingCode, (data) => {
        if (data?.status === 'paired') {
          setPairingStatus('paired');
          if (data.deviceId && data.deviceId !== deviceId) {
            onDevicePaired(data.deviceId, data.deviceName || data.model);
          }
        }
      });
      return () => unsub();
    }
  }, [pairingCode, deviceId, deviceName, isLiveMode, onDevicePaired]);

  const handleRegenerate = () => {
    setPairingStatus('waiting');
    setPairingCode(generatePairingCode());
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(pairingCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleParseJson = () => {
    try {
      // Allow pasting raw JS object from Firebase Console or valid JSON
      const cleaned = jsonPaste
        .replace(/const\s+\w+\s*=\s*/, '')
        .replace(/;?\s*$/, '')
        .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
        .replace(/'/g, '"');
      const parsed = JSON.parse(cleaned);
      if (parsed.apiKey) setApiKey(parsed.apiKey);
      if (parsed.databaseURL) setDatabaseURL(parsed.databaseURL);
      if (parsed.projectId) setProjectId(parsed.projectId);
      if (parsed.storageBucket) setStorageBucket(parsed.storageBucket);
      if (parsed.appId) setAppId(parsed.appId);
      setFbMessage({ type: 'ok', text: 'تم استخراج إعدادات Firebase بنجاح — اضغط "حفظ والاتصال الآن"' });
    } catch {
      setFbMessage({ type: 'err', text: 'تعذر قراءة كود JSON، يرجى التأكد من نسخه بالكامل من Firebase Console' });
    }
  };

  const handleConnectFirebase = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cfg: FirebaseConfigData = {
        apiKey: apiKey.trim(),
        databaseURL: databaseURL.trim(),
        projectId: projectId.trim(),
        storageBucket: storageBucket.trim(),
        appId: appId.trim()
      };
      firebaseService.connect(cfg);
      onFirebaseConnected(cfg);
      setFbMessage({
        type: 'ok',
        text: 'تم الاتصال بـ Firebase بنجاح! امسح كود QR من هاتف الأندرويد لربطه في ثانية واحدة.'
      });
    } catch (err: any) {
      setFbMessage({ type: 'err', text: err?.message || 'حدث خطأ أثناء الاتصال بـ Firebase' });
    }
  };

  const handleDisconnect = () => {
    firebaseService.clearConfig();
    onFirebaseDisconnected();
    setFbMessage({ type: 'ok', text: 'تم قطع الاتصال والعودة إلى وضع المعاينة التجريبي.' });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pb-6">
      {/* Easy 1-Second QR Pairing Card */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-5 flex flex-col items-center text-center">
        <div className="w-full flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-sky-400" />
            <h2 className="text-base font-bold text-slate-100">الربط السريع (Easy QR Pairing)</h2>
          </div>
          <span
            className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
              pairingStatus === 'paired'
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
            }`}
          >
            {pairingStatus === 'paired' ? 'تم الربط بنجاح ✓' : 'جاهز للمسح'}
          </span>
        </div>

        <p className="text-xs text-slate-400 mb-4 max-w-md">
          افتح تطبيق <strong className="text-slate-200">HomeGuard Pro</strong> على هاتف الأندرويد، ثم امسح كود QR التالي أو أدخل الرمز المكون من 6 أرقام لربط الجهاز خلال ثانية واحدة.
        </p>

        {/* QR Code Box */}
        <div className="p-3.5 rounded-2xl bg-white shadow-xl border-4 border-sky-500/30">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="HomeGuard Pairing QR Code" className="w-52 h-52 sm:w-56 sm:h-56" />
          ) : (
            <div className="w-52 h-52 flex items-center justify-center text-slate-900 text-xs">
              جاري التوليد...
            </div>
          )}
        </div>

        {/* 6-Digit Pairing Code */}
        <div className="mt-5 w-full max-w-xs">
          <div className="text-xs text-slate-400 mb-1.5">رمز الربط المكوّن من 6 أرقام</div>
          <div className="flex items-center justify-center gap-2 bg-[#0F172A] border border-slate-700 rounded-xl px-4 py-3">
            <span className="text-3xl font-extrabold tracking-[0.28em] text-sky-400 font-mono" dir="ltr">
              {pairingCode}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button
              onClick={handleCopyCode}
              className="flex-1 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-sky-400" />}
              {copied ? 'تم النسخ' : 'نسخ الرمز'}
            </button>
            <button
              onClick={handleRegenerate}
              className="flex-1 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              توليد رمز جديد
            </button>
          </div>
        </div>

        {/* Device Name */}
        <div className="mt-5 w-full text-right pt-4 border-t border-slate-700/60">
          <label className="text-xs text-slate-400 flex items-center gap-1.5 mb-1.5">
            <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            اسم الجهاز المرتبط
          </label>
          <input
            type="text"
            value={deviceName}
            onChange={(e) => onDeviceNameChange(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
          />
          <div className="text-[11px] text-slate-400 mt-1.5 font-mono" dir="ltr">
            Active Device ID: {deviceId}
          </div>
        </div>

        {/* Live Firebase Devices Quick Switcher */}
        {availableDevices.length > 0 && (
          <div className="mt-4 w-full text-right pt-4 border-t border-slate-700/60">
            <div className="text-xs font-bold text-slate-200 mb-2">
              الأجهزة المتصلة في Firebase ({availableDevices.length}) — اضغط للاختيار الفوري:
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {availableDevices.map((d) => {
                const isSelected = d.id === deviceId;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onDevicePaired(d.id, d.model)}
                    className={`w-full px-3 py-2 rounded-xl border text-right flex items-center justify-between gap-2 transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#0F172A] border-slate-700/70 text-slate-300 hover:border-sky-500/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{d.model || d.id}</div>
                      <div className="text-[10px] text-slate-400 font-mono truncate" dir="ltr">
                        {d.id}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px]">
                      {d.batteryLevel !== undefined && <span>🔋 {d.batteryLevel}%</span>}
                      <span className={d.online ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                        {d.online ? '● متصل' : '○ غير متصل'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Firebase Connection Configuration Card */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-emerald-400" />
              <h2 className="text-base font-bold text-slate-100">إعدادات الربط السحابي (Firebase)</h2>
            </div>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                isLiveMode
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              }`}
            >
              {isLiveMode ? 'متصل مباشر (Live)' : 'وضع تجريبي (Demo)'}
            </span>
          </div>

          <p className="text-xs text-slate-400 mb-4">
            أدخل بيانات مشروع Firebase الخاص بك مرة واحدة هنا، وسيتم تضمينها تلقائياً داخل كود QR لربط هاتف الأندرويد فوراً دون الحاجة لإعادة بناء التطبيق. راجع ملف{' '}
            <code className="text-sky-300 bg-[#0F172A] px-1.5 py-0.5 rounded">firebase-setup-guide.md</code> للخطوات الكاملة بالعربية.
          </p>

          {/* Quick JSON Paste */}
          <div className="mb-4 p-3 rounded-xl bg-[#0F172A] border border-slate-700/70">
            <label className="text-xs text-slate-300 font-semibold block mb-1.5">
              لصق سريع لـ firebaseConfig من لوحة Firebase
            </label>
            <textarea
              rows={3}
              value={jsonPaste}
              onChange={(e) => setJsonPaste(e.target.value)}
              placeholder='{ "apiKey": "...", "databaseURL": "https://...firebaseio.com", "projectId": "...", "storageBucket": "..." }'
              dir="ltr"
              className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-200 focus:outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={handleParseJson}
              className="mt-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold cursor-pointer"
            >
              استخراج الحقول تلقائياً
            </button>
          </div>

          {/* Individual Fields */}
          <form onSubmit={handleConnectFirebase} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">API Key *</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Project ID *</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  placeholder="homeguard-pro-xxxx"
                  className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div>
                <label className="text-[11px] text-slate-400 block mb-1">Realtime Database URL * (مُثبّت تلقائياً)</label>
                <input
                  type="url"
                  required
                  dir="ltr"
                  value={databaseURL}
                  onChange={(e) => setDatabaseURL(e.target.value)}
                  placeholder={DEFAULT_DATABASE_URL}
                  className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-400"
                />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Storage Bucket</label>
                <input
                  type="text"
                  dir="ltr"
                  value={storageBucket}
                  onChange={(e) => setStorageBucket(e.target.value)}
                  placeholder="homeguard-pro.firebasestorage.app"
                  className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">App ID</label>
                <input
                  type="text"
                  dir="ltr"
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  placeholder="1:123456:web:abcdef"
                  className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            {fbMessage && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  fbMessage.type === 'ok'
                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/15 border border-rose-500/30 text-rose-300'
                }`}
              >
                {fbMessage.type === 'ok' ? (
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{fbMessage.text}</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition cursor-pointer"
              >
                حفظ والاتصال بـ Firebase
              </button>
              {isLiveMode && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Unplug className="w-4 h-4" />
                  فصل
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
