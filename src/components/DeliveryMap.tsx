import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, ExternalLink, MapPin, RotateCcw } from 'lucide-react';
import { getActiveMapProvider, MAP_CONFIG } from '../config/mapConfig';
import { useLanguage } from '../i18n/LanguageContext';

interface DeliveryMapProps {
  lat?: number;
  lng?: number;
  defaultZoom?: number;
  onChangeLocation: (lat: number, lng: number) => void;
  onClearLocation: () => void;
}

export default function DeliveryMap({
  lat,
  lng,
  defaultZoom,
  onChangeLocation,
  onClearLocation,
}: DeliveryMapProps) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const provider = getActiveMapProvider();

  const resolvedDefaultZoom = defaultZoom ?? MAP_CONFIG.defaultZoom;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = lat ?? MAP_CONFIG.defaultCenter.lat;
    const initialLng = lng ?? MAP_CONFIG.defaultCenter.lng;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom:
        typeof lat === 'number' && typeof lng === 'number'
          ? MAP_CONFIG.locatedZoom
          : resolvedDefaultZoom,
      attributionControl: false,
    });

    L.tileLayer(provider.tileUrl, {
      maxZoom: provider.maxZoom,
      subdomains: provider.subdomains ?? [],
    }).addTo(map);

    const customPin = L.divIcon({
      className: 'getboatk-map-pin',
      html: `<div style="width:32px;height:32px;border-radius:50% 50% 50% 0;background:#D4A43A;border:3px solid #0D0C0B;transform:rotate(-45deg);box-shadow:0 4px 12px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;"><div style="width:9px;height:9px;border-radius:9999px;background:#0D0C0B;transform:rotate(45deg);"></div></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 32],
    });

    const marker = L.marker([initialLat, initialLng], {
      draggable: true,
      icon: customPin,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setGeoError('');
      onChangeLocation(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const nextLat = Number(ev.latlng.lat.toFixed(6));
      const nextLng = Number(ev.latlng.lng.toFixed(6));
      marker.setLatLng([nextLat, nextLng]);
      setGeoError('');
      onChangeLocation(nextLat, nextLng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(resizeTimer);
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
    } else {
      markerRef.current.setLatLng([MAP_CONFIG.defaultCenter.lat, MAP_CONFIG.defaultCenter.lng]);
      mapRef.current.setView(
        [MAP_CONFIG.defaultCenter.lat, MAP_CONFIG.defaultCenter.lng],
        resolvedDefaultZoom
      );
    }
  }, [lat, lng, resolvedDefaultZoom]);

  const friendlyNotice = t(
    'مقدرناش نوصل لمكانك أوتوماتيك، مفيش مشكلة، حرّك الدبوس بإيدك على بيتك بالظبط',
    "We couldn't get your GPS automatically, no problem — drag or click the pin manually on the map."
  );

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGeoError(friendlyNotice);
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
        setGeoError(friendlyNotice);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const hasCoords = typeof lat === 'number' && typeof lng === 'number';
  const googleMapsLink = hasCoords ? `https://www.google.com/maps?q=${lat},${lng}` : '';

  return (
    <div className="space-y-3">
      {/* Always open, 300px height, full width, rounded corners */}
      <div className="w-full overflow-hidden rounded-2xl border border-[#12100E]/15 bg-[#E8E2D5]">
        <div ref={containerRef} style={{ height: '300px', width: '100%' }} className="rounded-2xl" />
      </div>

      {/* Friendly yellow hint box right under the map when GPS fails or is denied */}
      {geoError && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900">
          {geoError}
        </div>
      )}

      {/* Optional GPS helper & coordinates bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleDetectLocation}
          disabled={locating}
          className="inline-flex items-center gap-2 rounded-xl border border-[#12100E]/20 bg-[#FAF6EE] px-3.5 py-2 text-xs font-bold text-[#12100E] transition hover:border-[#D4A43A] hover:bg-[#D4A43A]/15 disabled:opacity-60"
        >
          <Crosshair className="h-3.5 w-3.5 text-[#9C6F14]" />
          <span>
            {locating
              ? t('جاري تحديد موقعك...', 'Detecting location...')
              : t(
                  'Use My Current Location · تحديد موقعي الحالي (اختياري)',
                  'Use My Current Location (Optional)'
                )}
          </span>
        </button>

        {hasCoords && (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={googleMapsLink}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono-num inline-flex items-center gap-1 text-xs font-bold text-[#9C6F14] hover:underline"
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>
                {lat.toFixed(5)}, {lng.toFixed(5)}
              </span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={onClearLocation}
              className="inline-flex items-center gap-1 rounded-lg border border-[#12100E]/15 px-2.5 py-1 text-[11px] font-bold text-[#12100E]/70 hover:bg-[#FAF6EE]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{t('إعادة ضبط الدبوس', 'Reset Pin')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Required always-visible attribution and note */}
      <div className="space-y-1 text-xs">
        <p className="font-semibold text-[#12100E]/75" dir="ltr">
          © OpenStreetMap contributors © CARTO
        </p>
        <p className="font-bold text-[#12100E]/70">
          {t(
            'تحديد الخريطة اختياري لتأكيد الموقع فقط ولا يستبدل العنوان المكتوب.',
            'Map pin confirms your location only and does not replace your written address.'
          )}
        </p>
      </div>
    </div>
  );
}
