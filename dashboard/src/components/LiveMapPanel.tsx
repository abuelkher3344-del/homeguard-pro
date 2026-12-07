import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapPin,
  Plus,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Navigation,
  History,
  Bell
} from 'lucide-react';
import { GeofenceAlert, PairedDevice, SafeZone } from '../types';
import { calculateDistanceMeters, formatArabicTime } from '../utils/geo';

interface LiveMapPanelProps {
  device: PairedDevice;
  safeZones: SafeZone[];
  alerts: GeofenceAlert[];
  onAddZone: (zone: SafeZone) => void;
  onDeleteZone: (id: string) => void;
  onRefreshLocation: () => void;
}

export const LiveMapPanel: React.FC<LiveMapPanelProps> = ({
  device,
  safeZones,
  alerts,
  onAddZone,
  onDeleteZone,
  onRefreshLocation
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const accuracyRef = useRef<L.Circle | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const zonesLayerRef = useRef<L.LayerGroup | null>(null);

  const [newZoneName, setNewZoneName] = useState('المنزل');
  const [newZoneRadius, setNewZoneRadius] = useState(250);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [addingZone, setAddingZone] = useState(false);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [device.location.lat, device.location.lng],
      zoom: 15,
      zoomControl: true
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(map);

    const zonesLayer = L.layerGroup().addTo(map);
    zonesLayerRef.current = zonesLayer;

    map.on('click', (e: L.LeafletMouseEvent) => {
      setPickedCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
      setAddingZone(true);
    });

    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update device marker, accuracy circle, and movement history trail
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const { lat, lng, accuracy } = device.location;

    const popupHtml = `<b>${device.name}</b><br/>الموقع المباشر الحالي<br/><span dir="ltr">${lat.toFixed(5)}, ${lng.toFixed(5)} (±${Math.round(accuracy || 0)}m)</span>`;
    if (!markerRef.current) {
      markerRef.current = L.circleMarker([lat, lng], {
        radius: 10,
        color: '#0284C7',
        weight: 3,
        fillColor: '#10B981',
        fillOpacity: 1
      })
        .bindPopup(popupHtml)
        .addTo(map);
      map.setView([lat, lng], 15);
    } else {
      const prev = markerRef.current.getLatLng();
      markerRef.current.setLatLng([lat, lng]);
      markerRef.current.setPopupContent(popupHtml);
      if (Math.abs(prev.lat - lat) > 0.0001 || Math.abs(prev.lng - lng) > 0.0001) {
        map.panTo([lat, lng], { animate: true });
      }
    }

    if (!accuracyRef.current) {
      accuracyRef.current = L.circle([lat, lng], {
        radius: Math.max(15, accuracy || 25),
        color: '#38BDF8',
        weight: 1,
        fillColor: '#38BDF8',
        fillOpacity: 0.14
      }).addTo(map);
    } else {
      accuracyRef.current.setLatLng([lat, lng]);
      accuracyRef.current.setRadius(Math.max(15, accuracy || 25));
    }

    const trailPoints: L.LatLngExpression[] = device.locationHistory.map((p) => [p.lat, p.lng]);
    if (trailPoints.length > 1) {
      if (!polylineRef.current) {
        polylineRef.current = L.polyline(trailPoints, {
          color: '#38BDF8',
          weight: 3,
          opacity: 0.75,
          dashArray: '6, 8'
        }).addTo(map);
      } else {
        polylineRef.current.setLatLngs(trailPoints);
      }
    }
  }, [device.location, device.locationHistory, device.name]);

  // Render Safe Zones (Geofences) on Map
  useEffect(() => {
    const layer = zonesLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    safeZones.forEach((zone) => {
      const dist = calculateDistanceMeters(
        device.location.lat,
        device.location.lng,
        zone.lat,
        zone.lng
      );
      const inside = dist <= zone.radius;
      L.circle([zone.lat, zone.lng], {
        radius: zone.radius,
        color: inside ? '#10B981' : '#F59E0B',
        weight: 2,
        fillColor: inside ? '#10B981' : '#F59E0B',
        fillOpacity: 0.12
      })
        .bindPopup(
          `<b>منطقة الأمان: ${zone.name}</b><br/>نصف القطر: ${zone.radius}م<br/>الحالة: ${
            inside ? 'داخل المنطقة ✓' : `خارج المنطقة (${Math.round(dist)}م)`
          }`
        )
        .addTo(layer);
    });
  }, [safeZones, device.location]);

  const handleCenterOnDevice = () => {
    mapRef.current?.flyTo([device.location.lat, device.location.lng], 16, { duration: 0.8 });
  };

  const handleCreateZone = (e: React.FormEvent) => {
    e.preventDefault();
    const target = pickedCoords || { lat: device.location.lat, lng: device.location.lng };
    if (!newZoneName.trim()) return;
    onAddZone({
      id: `zone_${Date.now()}`,
      name: newZoneName.trim(),
      lat: target.lat,
      lng: target.lng,
      radius: newZoneRadius,
      active: true,
      alertOnEnter: true,
      alertOnExit: true
    });
    setAddingZone(false);
    setPickedCoords(null);
    setNewZoneName('');
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Map Header Controls */}
      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100">تتبع الموقع المباشر ومناطق الأمان (GPS)</h2>
            <p className="text-xs text-slate-400 font-mono" dir="ltr">
              {device.location.lat.toFixed(5)}, {device.location.lng.toFixed(5)} • ±{Math.round(device.location.accuracy)}m
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCenterOnDevice}
            className="px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Navigation className="w-3.5 h-3.5 text-sky-400" />
            توسيط على الجهاز
          </button>
          <button
            onClick={onRefreshLocation}
            className="px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
            تحديث فوري
          </button>
          <button
            onClick={() => {
              setPickedCoords({ lat: device.location.lat, lng: device.location.lng });
              setAddingZone((v) => !v);
            }}
            className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            إضافة منطقة أمان
          </button>
        </div>
      </div>

      {/* Map + Side Info Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Interactive Leaflet Map */}
        <div className="lg:col-span-2 rounded-2xl overflow-hidden border border-slate-700/80 bg-[#0F172A] relative h-[420px] sm:h-[480px]">
          <div ref={mapContainerRef} className="w-full h-full z-0" />
          <div className="absolute bottom-3 right-3 z-[400] px-3 py-1.5 rounded-lg bg-[#0F172A]/90 border border-slate-700 text-[11px] text-slate-300 pointer-events-none">
            انقر على أي نقطة في الخريطة لإنشاء منطقة أمان (Geofence)
          </div>
        </div>

        {/* Right Side Panel: Add Safe Zone + Zones List + History */}
        <div className="space-y-4 flex flex-col">
          {addingZone && (
            <form
              onSubmit={handleCreateZone}
              className="rounded-2xl bg-[#1E293B] border border-sky-500/40 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-sky-300">إضافة منطقة أمان جديدة</h3>
              <div>
                <label className="text-xs text-slate-400 block mb-1">اسم المنطقة (مثلاً: المنزل، المدرسة)</label>
                <input
                  type="text"
                  required
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  placeholder="مثال: المنزل"
                  className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 flex justify-between mb-1">
                  <span>نصف القطر</span>
                  <span className="text-sky-400 font-bold">{newZoneRadius} متر</span>
                </label>
                <input
                  type="range"
                  min={50}
                  max={2000}
                  step={50}
                  value={newZoneRadius}
                  onChange={(e) => setNewZoneRadius(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  حفظ المنطقة
                </button>
                <button
                  type="button"
                  onClick={() => setAddingZone(false)}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}

          {/* Safe Zones List */}
          <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-amber-400" />
                مناطق الأمان ({safeZones.length})
              </h3>
            </div>
            <div className="space-y-2 max-h-44 overflow-y-auto pl-1">
              {safeZones.map((zone) => {
                const dist = calculateDistanceMeters(
                  device.location.lat,
                  device.location.lng,
                  zone.lat,
                  zone.lng
                );
                const inside = dist <= zone.radius;
                return (
                  <div
                    key={zone.id}
                    className="p-3 rounded-xl bg-[#0F172A] border border-slate-700/60 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {inside ? (
                          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                        )}
                        <span className="text-xs font-bold text-slate-100 truncate">{zone.name}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        نطاق {zone.radius}م • {inside ? 'داخل المنطقة' : `يبعد ${Math.round(dist)}م`}
                      </p>
                    </div>
                    <button
                      onClick={() => onDeleteZone(zone.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 transition cursor-pointer"
                      title="حذف المنطقة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Movement History */}
          <div className="rounded-2xl bg-[#1E293B] border border-slate-700/70 p-4 flex-1">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5 mb-3">
              <History className="w-4 h-4 text-sky-400" />
              سجل التحركات الأخيرة
            </h3>
            <div className="space-y-2 max-h-44 overflow-y-auto pl-1">
              {[...device.locationHistory].reverse().slice(0, 8).map((pt, idx) => (
                <div
                  key={`${pt.timestamp}_${idx}`}
                  className="p-2.5 rounded-xl bg-[#0F172A] border border-slate-700/50 flex items-center justify-between text-xs"
                >
                  <span className="font-mono text-slate-300" dir="ltr">
                    {pt.lat.toFixed(4)}, {pt.lng.toFixed(4)}
                  </span>
                  <span className="text-[11px] text-slate-400">{formatArabicTime(pt.timestamp)}</span>
                </div>
              ))}
            </div>
            {alerts.length > 0 && (
              <p className="text-[11px] text-amber-300 mt-3">
                آخر تنبيه جغرافي: {alerts[0].type === 'enter' ? 'دخول' : 'مغادرة'} {alerts[0].zoneName}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
