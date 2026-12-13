import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Clock, Crosshair, ExternalLink, MapPin, RotateCcw } from 'lucide-react';
import { getActiveMapProvider, MAP_CONFIG } from '../config/mapConfig';
import { useLanguage } from '../i18n/LanguageContext';

interface DeliveryMapProps {
  lat?: number;
  lng?: number;
  defaultZoom?: number;
  branchLat?: number;
  branchLng?: number;
  branchName?: string;
  onChangeLocation: (lat: number, lng: number) => void;
  onClearLocation: () => void;
  onEtaCalculated?: (eta: string, distanceKm: number) => void;
}

function calcHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

function estimateDeliveryEta(km: number, lang: 'ar' | 'en'): string {
  if (km <= 2) return lang === 'en' ? '15-25 min' : '15-25 دقيقة';
  if (km <= 5) return lang === 'en' ? '25-35 min' : '25-35 دقيقة';
  if (km <= 10) return lang === 'en' ? '35-45 min' : '35-45 دقيقة';
  return lang === 'en' ? '45-60 min' : '45-60 دقيقة';
}

export default function DeliveryMap({
  lat,
  lng,
  defaultZoom,
  branchLat,
  branchLng,
  branchName,
  onChangeLocation,
  onClearLocation,
  onEtaCalculated,
}: DeliveryMapProps) {
  const { lang, t } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const branchMarkerRef = useRef<L.Marker | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [geoSuccess, setGeoSuccess] = useState('');
  const provider = getActiveMapProvider();

  const resolvedDefaultZoom = defaultZoom ?? MAP_CONFIG.defaultZoom;

  const hasCoords = typeof lat === 'number' && typeof lng === 'number';
  const hasBranchCoords = typeof branchLat === 'number' && typeof branchLng === 'number';

  const distanceInfo = useMemo(() => {
    if (!hasCoords || !hasBranchCoords || lat === undefined || lng === undefined || branchLat === undefined || branchLng === undefined) {
      return null;
    }
    const km = calcHaversineKm(branchLat, branchLng, lat, lng);
    const eta = estimateDeliveryEta(km, lang);
    return { km, eta };
  }, [hasCoords, hasBranchCoords, lat, lng, branchLat, branchLng, lang]);

  useEffect(() => {
    if (distanceInfo && onEtaCalculated) {
      onEtaCalculated(distanceInfo.eta, distanceInfo.km);
    }
  }, [distanceInfo, onEtaCalculated]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = lat ?? branchLat ?? MAP_CONFIG.defaultCenter.lat;
    const initialLng = lng ?? branchLng ?? MAP_CONFIG.defaultCenter.lng;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: hasCoords ? MAP_CONFIG.locatedZoom : resolvedDefaultZoom,
      attributionControl: false,
    });

    L.tileLayer(provider.tileUrl, {
      maxZoom: provider.maxZoom,
      subdomains: provider.subdomains ?? [],
    }).addTo(map);

    const customPin = L.divIcon({
      className: 'alnimr-customer-pin',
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
      setGeoSuccess('');
      onChangeLocation(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const nextLat = Number(ev.latlng.lat.toFixed(6));
      const nextLng = Number(ev.latlng.lng.toFixed(6));
      marker.setLatLng([nextLat, nextLng]);
      setGeoError('');
      setGeoSuccess('');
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
      branchMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update customer marker
  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    if (typeof lat === 'number' && typeof lng === 'number') {
      markerRef.current.setLatLng([lat, lng]);
    } else {
      const fallbackLat = branchLat ?? MAP_CONFIG.defaultCenter.lat;
      const fallbackLng = branchLng ?? MAP_CONFIG.defaultCenter.lng;
      markerRef.current.setLatLng([fallbackLat, fallbackLng]);
      mapRef.current.setView([fallbackLat, fallbackLng], resolvedDefaultZoom);
    }
  }, [lat, lng, branchLat, branchLng, resolvedDefaultZoom]);

  // Render distinct branch marker
  useEffect(() => {
    if (!mapRef.current) return;
    if (branchMarkerRef.current) {
      branchMarkerRef.current.remove();
      branchMarkerRef.current = null;
    }
    if (typeof branchLat === 'number' && typeof branchLng === 'number') {
      const branchPin = L.divIcon({
        className: 'alnimr-branch-pin',
        html: `<div style="width:28px;height:28px;border-radius:50%;background:#9E1C22;border:3px solid #FAF6EE;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:900;">★</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const bm = L.marker([branchLat, branchLng], {
        draggable: false,
        icon: branchPin,
      }).addTo(mapRef.current);
      if (branchName) {
        bm.bindTooltip(branchName, { direction: 'top', offset: [0, -10] });
      }
      branchMarkerRef.current = bm;
    }
  }, [branchLat, branchLng, branchName]);

  const permissionErrorMsg = t(
    'من فضلك فعل الموقع من المتصفح أو حرّك الدبوس بإيدك على الخريطة',
    'Please enable location in your browser or click/drag the pin manually on the map.'
  );

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGeoError(permissionErrorMsg);
      setGeoSuccess('');
      return;
    }
    setGeoError('');
    setGeoSuccess('');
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
        setGeoSuccess(t('تم تحديد موقعك بنجاح', 'Your location was detected successfully'));
        setLocating(false);
      },
      () => {
        setGeoError(permissionErrorMsg);
        setGeoSuccess('');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const googleMapsLink = hasCoords ? `https://www.google.com/maps?q=${lat},${lng}` : '';

  return (
    <div className="space-y-3">
      <div className="w-full overflow-hidden rounded-2xl border border-[#12100E]/15 bg-[#E8E2D5]">
        <div ref={containerRef} style={{ height: '300px', width: '100%' }} className="rounded-2xl" />
      </div>

      {geoSuccess && (
        <div className="rounded-xl border border-[#1B6B3A]/30 bg-[#1B6B3A]/10 px-3.5 py-2 text-xs font-extrabold text-[#1B6B3A]">
          {geoSuccess}
        </div>
      )}

      {geoError && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900">
          {geoError}
        </div>
      )}

      {distanceInfo && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4A43A]/45 bg-[#0D0C0B] px-3.5 py-2.5 text-xs font-extrabold text-[#FAF6EE]">
          <span className="flex items-center gap-1.5 text-[#D4A43A]">
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              {t(`الوقت المتوقع للتوصيل: ${distanceInfo.eta}`, `Estimated Delivery: ${distanceInfo.eta}`)}
            </span>
          </span>
          <span className="font-mono-num text-[#FAF6EE]/80">
            {distanceInfo.km} {t('كم من الفرع', 'km from branch')}
          </span>
        </div>
      )}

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
              : t('تحديد موقعي الحالي (GPS)', 'Use My Current Location')}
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
                {lat?.toFixed(5)}, {lng?.toFixed(5)}
              </span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={() => {
                setGeoSuccess('');
                onClearLocation();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#12100E]/15 px-2.5 py-1 text-[11px] font-bold text-[#12100E]/70 hover:bg-[#FAF6EE]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{t('إعادة ضبط الدبوس', 'Reset Pin')}</span>
            </button>
          </div>
        )}
      </div>

      <div className="space-y-1 text-xs">
        <p className="font-semibold text-[#12100E]/75" dir="ltr">
          © OpenStreetMap contributors © CARTO
        </p>
        <p className="font-bold text-[#12100E]/70">
          {t(
            'الدبوس الذهبي يحدد موقعك، والدبوس الأحمر يوضح الفرع المختار لحساب المسافة ووقت التوصيل.',
            'Gold pin shows your location and red star pin shows the selected branch for ETA calculation.'
          )}
        </p>
      </div>
    </div>
  );
}
