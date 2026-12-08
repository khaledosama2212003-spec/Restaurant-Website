export interface MapTileProviderConfig {
  id: string;
  label: string;
  tileUrl: string;
  attribution: string;
  maxZoom: number;
  subdomains?: string[];
  usageNote: string;
}

export const MAP_TILE_PROVIDERS: Record<string, MapTileProviderConfig> = {
  carto_voyager: {
    id: 'carto_voyager',
    label: 'Carto Voyager (OSM)',
    tileUrl: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
    maxZoom: 19,
    subdomains: ['a', 'b', 'c', 'd'],
    usageNote:
      'مزود خرائط متوافق مع بيانات OpenStreetMap — يُستخدم للعرض المباشر فقط بدون تخزين مسبق للبلاطات.',
  },
  osm_standard: {
    id: 'osm_standard',
    label: 'OpenStreetMap Standard',
    tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    maxZoom: 19,
    usageNote:
      'خادم OpenStreetMap القياسي — للعرض التفاعلي عند الطلب فقط وفق سياسة الاستخدام العادل.',
  },
  carto_dark: {
    id: 'carto_dark',
    label: 'Carto Dark Matter (OSM)',
    tileUrl: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
    maxZoom: 19,
    subdomains: ['a', 'b', 'c', 'd'],
    usageNote: 'مظهر ليلي متوافق مع OpenStreetMap.',
  },
};

export const MAP_CONFIG = {
  // Change this key (or set localStorage 'gb_map_provider') to switch providers without rebuilding.
  defaultProviderId: 'carto_voyager' as keyof typeof MAP_TILE_PROVIDERS,
  defaultCenter: {
    lat: 30.0444,
    lng: 31.2357,
  },
  defaultZoom: 14,
  locatedZoom: 16,
  // Privacy policy: never transmit customer name, phone, email, or written address to tile servers.
  sendPersonalDataToMapProvider: false,
};

export function getActiveMapProvider(): MapTileProviderConfig {
  try {
    const override = localStorage.getItem('gb_map_provider');
    if (override && MAP_TILE_PROVIDERS[override]) {
      return MAP_TILE_PROVIDERS[override];
    }
  } catch {
    // Ignore storage access issues
  }
  return MAP_TILE_PROVIDERS[MAP_CONFIG.defaultProviderId] ?? MAP_TILE_PROVIDERS.carto_voyager;
}
