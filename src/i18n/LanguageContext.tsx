import React, { createContext, useContext, useEffect, useState } from 'react';
import arDict from './ar.json';
import enDict from './en.json';

export type AppLang = 'ar' | 'en';
export type StaticI18nKey = keyof typeof arDict;

const LANG_STORAGE_KEY = 'alnimr_lang';

interface LanguageContextValue {
  lang: AppLang;
  isRtl: boolean;
  setLang: (lang: AppLang) => void;
  toggleLang: () => void;
  t: (ar: string, en: string) => string;
  tKey: (key: StaticI18nKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadInitialLang(): AppLang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY) || localStorage.getItem('gb_lang');
    if (saved === 'en' || saved === 'ar') return saved;
  } catch {
    // ignore
  }
  return 'ar';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => loadInitialLang());

  const setLang = (next: AppLang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
      localStorage.setItem('gb_lang', next);
    } catch {
      // ignore
    }
  };

  const toggleLang = () => {
    setLang(lang === 'ar' ? 'en' : 'ar');
  };

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const t = (ar: string, en: string) => (lang === 'en' ? en : ar);
  const tKey = (key: StaticI18nKey) => (lang === 'en' ? enDict[key] : arDict[key]);

  return (
    <LanguageContext.Provider
      value={{
        lang,
        isRtl: lang === 'ar',
        setLang,
        toggleLang,
        t,
        tKey,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
