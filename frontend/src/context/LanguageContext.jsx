import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { translations } from '../i18n/translations';

const LANG_STORAGE_KEY = 'spk_lang';

const LanguageContext = createContext({
  lang: 'id',
  isEnglish: false,
  setLang: () => {},
  toggleLang: () => {},
  t: (key) => key,
});

function getInitialLang() {
  if (typeof window === 'undefined') return 'id';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'id' || saved === 'en') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'id';
}

function resolveKey(dict, path) {
  if (!dict || !path) return undefined;
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), dict);
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(getInitialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage write errors
    }
  }, [lang]);

  const setLang = useCallback((nextLang) => {
    if (nextLang === 'id' || nextLang === 'en') {
      setLangState(nextLang);
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'id' ? 'en' : 'id'));
  }, []);

  const t = useCallback(
    (key, params = null) => {
      const activeDict = translations[lang] || translations.id;
      let raw = resolveKey(activeDict, key);
      if (raw === undefined) {
        raw = resolveKey(translations.id, key);
      }
      if (typeof raw !== 'string') {
        return key;
      }
      if (!params) return raw;
      return raw.replace(/\{(\w+)\}/g, (_, token) =>
        params[token] !== undefined && params[token] !== null ? String(params[token]) : `{${token}}`
      );
    },
    [lang]
  );

  const value = useMemo(
    () => ({
      lang,
      isEnglish: lang === 'en',
      setLang,
      toggleLang,
      t,
    }),
    [lang, setLang, toggleLang, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export default LanguageContext;
