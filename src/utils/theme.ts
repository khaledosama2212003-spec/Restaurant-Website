import { ThemeConfig, ThemeFont } from '../types';

export interface WebsitePalettePreset {
  id: string;
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
}

export const WEBSITE_PALETTES: WebsitePalettePreset[] = [
  {
    id: 'classic-restaurant',
    nameAr: 'كلاسيك مطعم',
    nameEn: 'Classic Restaurant',
    subtitleAr: 'أسود + ذهبي',
    primaryColor: '#0D0C0B',
    secondaryColor: '#D4A43A',
    backgroundColor: '#FAF6EE',
    textColor: '#12100E',
  },
  {
    id: 'red-white',
    nameAr: 'أحمر وأبيض',
    nameEn: 'Crimson & White',
    subtitleAr: 'أحمر غامق + أبيض',
    primaryColor: '#8B151B',
    secondaryColor: '#DC2626',
    backgroundColor: '#FFFFFF',
    textColor: '#1A1111',
  },
  {
    id: 'olive-beige',
    nameAr: 'أخضر زيتي',
    nameEn: 'Olive & Beige',
    subtitleAr: 'أخضر غامق + بيج',
    primaryColor: '#2D4F2E',
    secondaryColor: '#8C6D3F',
    backgroundColor: '#F5EFE2',
    textColor: '#1B241B',
  },
  {
    id: 'navy-white',
    nameAr: 'أزرق داكن',
    nameEn: 'Navy & White',
    subtitleAr: 'كحلي + أبيض',
    primaryColor: '#0F2547',
    secondaryColor: '#2563EB',
    backgroundColor: '#FFFFFF',
    textColor: '#0F172A',
  },
  {
    id: 'coffee-cream',
    nameAr: 'بني قهوة',
    nameEn: 'Coffee & Cream',
    subtitleAr: 'بني + كريمي',
    primaryColor: '#5C3A21',
    secondaryColor: '#B45309',
    backgroundColor: '#FBF6EE',
    textColor: '#2B1B10',
  },
  {
    id: 'pink-sweets',
    nameAr: 'وردي حلويات',
    nameEn: 'Sweet Pink & White',
    subtitleAr: 'وردي + أبيض',
    primaryColor: '#BE185D',
    secondaryColor: '#EC4899',
    backgroundColor: '#FFFFFF',
    textColor: '#2A101B',
  },
  {
    id: 'orange-black',
    nameAr: 'برتقالي',
    nameEn: 'Orange & Black',
    subtitleAr: 'برتقالي + أسود',
    primaryColor: '#EA580C',
    secondaryColor: '#12100E',
    backgroundColor: '#FFFDF8',
    textColor: '#12100E',
  },
  {
    id: 'purple-white',
    nameAr: 'بنفسجي',
    nameEn: 'Purple & White',
    subtitleAr: 'بنفسجي + أبيض',
    primaryColor: '#6D28D9',
    secondaryColor: '#9333EA',
    backgroundColor: '#FFFFFF',
    textColor: '#1E1035',
  },
];

export const THEME_FONTS_6: { id: ThemeFont; labelAr: string; labelEn: string }[] = [
  { id: 'Cairo', labelAr: 'Cairo — كايرو (افتراضي)', labelEn: 'Cairo (Default)' },
  { id: 'Tajawal', labelAr: 'Tajawal — تجول', labelEn: 'Tajawal' },
  { id: 'Poppins', labelAr: 'Poppins — بوبينز', labelEn: 'Poppins' },
  { id: 'Roboto', labelAr: 'Roboto — روبوتو', labelEn: 'Roboto' },
  { id: 'Amiri', labelAr: 'Amiri — أميري كلاسيك', labelEn: 'Amiri Classic' },
  { id: 'Changa', labelAr: 'Changa — تشانجا', labelEn: 'Changa' },
];

export const DEFAULT_THEME: Required<ThemeConfig> = {
  primaryColor: '#0D0C0B',
  secondaryColor: '#D4A43A',
  backgroundColor: '#FAF6EE',
  textColor: '#12100E',
  fontFamily: 'Cairo',
};

export function normalizeHex(raw: string | undefined, fallback = '#0D0C0B'): string {
  const clean = (raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const [, r, g, b] = clean;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function getRelativeLuminance(hex: string): number {
  const norm = normalizeHex(hex, '#0D0C0B');
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function isLightHex(hex: string): boolean {
  return getRelativeLuminance(hex) > 0.58;
}

export function getContrastTextColor(hex: string): '#12100E' | '#FFFFFF' {
  return isLightHex(hex) ? '#12100E' : '#FFFFFF';
}

export function applyDocumentTheme(theme: ThemeConfig, colorMode: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const primary = normalizeHex(theme.primaryColor, DEFAULT_THEME.primaryColor);
  const secondary = normalizeHex(theme.secondaryColor, DEFAULT_THEME.secondaryColor);
  const background = normalizeHex(theme.backgroundColor, DEFAULT_THEME.backgroundColor);
  const text = normalizeHex(theme.textColor, DEFAULT_THEME.textColor);

  const primaryInk = getContrastTextColor(primary);
  const secondaryInk = getContrastTextColor(secondary);
  const activeBg = colorMode === 'dark' ? '#121212' : background;
  const activeText = colorMode === 'dark' ? '#F5F5F5' : text;

  // Ensure accents rendered directly as text on the page background always stay legible
  const bgIsLight = !isLightHex(activeBg) ? false : true;
  const secondaryOnBg =
    bgIsLight && isLightHex(secondary)
      ? isLightHex(primary)
        ? activeText
        : primary
      : secondary;
  const primaryOnBg =
    bgIsLight && isLightHex(primary) ? activeText : !bgIsLight && !isLightHex(primary) ? secondary : primary;

  if (colorMode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  root.style.setProperty('--primary', primary);
  root.style.setProperty('--primary-ink', primaryInk);
  root.style.setProperty('--secondary', secondary);
  root.style.setProperty('--secondary-ink', secondaryInk);
  root.style.setProperty('--background', activeBg);
  root.style.setProperty('--text', activeText);
  root.style.setProperty('--primary-on-bg', primaryOnBg);
  root.style.setProperty('--secondary-on-bg', secondaryOnBg);

  // Backwards-compatible aliases
  root.style.setProperty('--gb-primary', primary);
  root.style.setProperty('--gb-primary-ink', primaryInk);
  root.style.setProperty('--gb-secondary', primary);
  root.style.setProperty('--gb-secondary-ink', primaryInk);
  root.style.setProperty('--gb-font', `'${theme.fontFamily}', 'Cairo', system-ui, sans-serif`);
}
