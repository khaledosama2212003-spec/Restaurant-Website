import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, MapPin, RotateCcw } from 'lucide-react';
import { getActiveMapProvider, MAP_CONFIG } from '../config/mapConfig';

interface DeliveryMapProps {
  lat?: number;
  lng?: number;
  onChangeLocation: (lat: number, lng: number) => void;
  onClearLocation: () => void;
}

export default function DeliveryMap({
  lat,
  lng,
  onChangeLocation,
  onClearLocation,
}: DeliveryMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const provider = getActiveMapProvider();

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = lat ?? MAP_CONFIG.defaultCenter.lat;
    const initialLng = lng ?? MAP_CONFIG.defaultCenter.lng;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: lat && lng ? MAP_CONFIG.locatedZoom : MAP_CONFIG.defaultZoom,
      attributionControl: false, // We render explicit OpenStreetMap attribution clearly below the map
    });

    L.tileLayer(provider.tileUrl, {
      maxZoom: provider.maxZoom,
      subdomains: provider.subdomains ?? [],
    }).addTo(map);

    const customPin = L.divIcon({
      className: 'getboatk-map-pin',
      html: `<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;background:#D4A43A;border:3px solid #0D0C0B;transform:rotate(-45deg);box-shadow:0 4px 12px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#0D0C0B;transform:rotate(45deg);"></div></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 30],
    });

    const marker = L.marker([initialLat, initialLng], {
      draggable: true,
      icon: customPin,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangeLocation(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const nextLat = Number(ev.latlng.lat.toFixed(6));
      const nextLng = Number(ev.latlng.lng.toFixed(6));
      marker.setLatLng([nextLat, nextLng]);
      onChangeLocation(nextLat, nextLng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    if (typeof lat === 'number' && typeof lng === 'number') {
      markerRef.current.setLatLng([lat, lng]);
    }
  }, [lat, lng]);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('المتصفح لا يدعم تحديد الموقع الجغرافي؛ يمكنك تحريك الدبوس يدوياً على الخريطة.');
      return;
    }
    setGeoError('');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([nextLat, nextLng]);
          mapRef.current.setView([nextLat, nextLng], MAP_CONFIG.locatedZoom, { animate: true });
        }
        onChangeLocation(nextLat, nextLng);
        setLocating(false);
      },
      () => {
        setGeoError('تعذر الوصول للموقع (تم رفض الإذن أو تعذرت الإشارة). حرّك الدبوس يدوياً على الخريطة.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleDetectLocation}
          disabled={locating}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16] disabled:opacity-60"
        >
          <Crosshair className="h-4 w-4" />
          <span>{locating ? 'جاري تحديد موقعك...' : 'تحديد موقعي الحالي'}</span>
        </button>

        {typeof lat === 'number' && typeof lng === 'number' && (
          <div className="flex items-center gap-2">
            <span className="font-mono-num inline-flex items-center gap-1 text-xs font-bold text-[#12100E]/75">
              <MapPin className="h-3.5 w-3.5 text-[#9C6F14]" />
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </span>
            <button
              type="button"
              onClick={onClearLocation}
              className="inline-flex items-center gap-1 rounded-lg border border-[#12100E]/15 px-2 py-1 text-[11px] font-bold text-[#12100E]/70 hover:bg-[#FAF6EE]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>مسح الدبوس</span>
            </button>
          </div>
        )}
      </div>

      {geoError && (
        <p className="rounded-xl border border-[#B58420]/30 bg-[#D4A43A]/10 px-3 py-2 text-xs font-semibold text-[#12100E]">
          {geoError}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#12100E]/15 bg-[#E8E2D5]">
        <div ref={containerRef} className="h-60 w-full sm:h-72" />
      </div>

      {/* Explicit OpenStreetMap Attribution & Privacy Note */}
      <div className="flex flex-col gap-1 text-[11px] text-[#12100E]/65 sm:flex-row sm:items-center sm:justify-between">
        <span
          dangerouslySetInnerHTML={{ __html: provider.attribution }}
          className="[&_a]:font-bold [&_a]:text-[#9C6F14] [&_a]:underline"
        />
        <span>تحديد الخريطة اختياري لتأكيد الموقع فقط ولا يستبدل العنوان المكتوب.</span>
      </div>
    </div>
  );
}
