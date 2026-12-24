import {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useEffect,
  type ReactNode,
} from "react";
import {
  type Locale,
  getStoredLocale,
  storeLocale,
  getLocaleDirection,
} from "./locale";
import { createTranslatorSync, type TFunction } from "./translator";

interface I18nContextValue {
  locale: Locale;
  t: TFunction;
  setLocale: (locale: Locale) => void;
  loading: boolean;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => getStoredLocale());
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = getLocaleDirection(locale);
  }, [locale]);

  // another device of this account changed it
  useEffect(() => {
    const follow = () => setLocaleState(getStoredLocale());
    window.addEventListener("feel:locale", follow);
    return () => window.removeEventListener("feel:locale", follow);
  }, []);

  const setLocale = useCallback((newLocale: Locale) => {
    storeLocale(newLocale);
    setLocaleState(newLocale);
  }, []);

  const t: TFunction = useMemo(() => createTranslatorSync(locale), [locale]);

  const value = useMemo(
    () => ({ locale, t, setLocale, loading: false }),
    [locale, t, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    // fallback gracefully so components never crash during hmr or outside provider
    const locale = getStoredLocale();
    return {
      locale,
      t: createTranslatorSync(locale),
      setLocale: storeLocale,
      loading: false,
    };
  }
  return ctx;
}
