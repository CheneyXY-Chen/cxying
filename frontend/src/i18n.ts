import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import zhCommon from './locales/zh/common.json';
import zhAuth from './locales/zh/auth.json';
import zhGomoku from './locales/zh/gomoku.json';
import enCommon from './locales/en/common.json';
import enAuth from './locales/en/auth.json';
import enGomoku from './locales/en/gomoku.json';

const STORAGE_KEY = 'lingxi_lang';

function getStoredLang(): string {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'zh' || stored === 'en') return stored;
  return 'zh';
}

i18n.use(initReactI18next).init({
  resources: {
    zh: { common: zhCommon, auth: zhAuth, gomoku: zhGomoku },
    en: { common: enCommon, auth: enAuth, gomoku: enGomoku },
  },
  lng: getStoredLang(),
  fallbackLng: 'zh',
  defaultNS: 'common',
  ns: ['common', 'auth', 'gomoku'],
  interpolation: { escapeValue: false },
});

export function setLang(lang: 'zh' | 'en') {
  localStorage.setItem(STORAGE_KEY, lang);
  i18n.changeLanguage(lang);
}

export function getLang(): 'zh' | 'en' {
  return (i18n.language as 'zh' | 'en') || 'zh';
}

export default i18n;
