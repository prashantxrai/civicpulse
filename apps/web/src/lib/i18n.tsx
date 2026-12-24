'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type LocaleCode = 'en' | 'hi' | 'kn' | 'mr';

export const LOCALE_OPTIONS: Array<{ code: LocaleCode; label: string; native: string }> = [
  { code: 'en', label: 'EN', native: 'English' },
  { code: 'hi', label: 'HI', native: 'हिन्दी' },
  { code: 'kn', label: 'KN', native: 'ಕನ್ನಡ' },
  { code: 'mr', label: 'MR', native: 'मराठी' },
];

const MESSAGES: Record<LocaleCode, Record<string, string>> = {
  en: {
    'nav.maps': 'Maps',
    'nav.report': 'Report',
    'nav.authority': 'Authority',
    'nav.field': 'Field',
    'nav.contractors': 'Contractors',
    'nav.saas': 'City SaaS',
    'nav.scorecard': 'Scorecard',
    'nav.telemetry': 'System Telemetry',
    'nav.startReport': 'Start Report',
    'nav.signIn': 'Sign in',
    'report.heading': 'Report an issue',
    'report.subheading':
      'Attach a photo and drop a pin. Vision triage scores urgency and checks nearby duplicates before filing.',
    'report.submit': 'Submit civic report',
    'login.heading': 'Sign in to CivicPulse',
  },
  hi: {
    'nav.maps': 'मानचित्र',
    'nav.report': 'शिकायत',
    'nav.authority': 'प्रशासन',
    'nav.field': 'फील्ड',
    'nav.contractors': 'ठेकेदार',
    'nav.saas': 'सिटी SaaS',
    'nav.scorecard': 'स्कोरकार्ड',
    'nav.telemetry': 'सिस्टम टेलीमेट्री',
    'nav.startReport': 'शिकायत दर्ज करें',
    'nav.signIn': 'लॉगिन',
    'report.heading': 'नागरिक समस्या दर्ज करें',
    'report.subheading':
      'फोटो संलग्न करें और पिन चुनें। एआई गंभीरता का आकलन कर नजदीकी डुप्लिकेट जांचता है।',
    'report.submit': 'रिपोर्ट सबमिट करें',
    'login.heading': 'CivicPulse में साइन इन करें',
  },
  kn: {
    'nav.maps': 'ನಕ್ಷೆಗಳು',
    'nav.report': 'ದೂರು',
    'nav.authority': 'ಪ್ರಾಧಿಕಾರ',
    'nav.field': 'ಕ್ಷೇತ್ರ',
    'nav.contractors': 'ಗುತ್ತಿಗೆದಾರರು',
    'nav.saas': 'ನಗರ SaaS',
    'nav.scorecard': 'ಸ್ಕೋರ್‌ಕಾರ್ಡ್',
    'nav.telemetry': 'ಸಿಸ್ಟಮ್ ಟೆಲಿಮೆಟ್ರಿ',
    'nav.startReport': 'ದೂರು ದಾಖಲಿಸಿ',
    'nav.signIn': 'ಲಾಗಿನ್',
    'report.heading': 'ನಾಗರಿಕ ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ',
    'report.subheading':
      'ಫೋಟೋ ಲಗತ್ತಿಸಿ ಮತ್ತು ಸ್ಥಳವನ್ನು ಗುರುತಿಸಿ. AI ತುರ್ತು ಮಟ್ಟವನ್ನು ನಿರ್ಧರಿಸಿ ನಕಲು ದೂರುಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತದೆ.',
    'report.submit': 'ವರದಿ ಸಲ್ಲಿಸಿ',
    'login.heading': 'CivicPulse ಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ',
  },
  mr: {
    'nav.maps': 'नकाशे',
    'nav.report': 'तक्रार',
    'nav.authority': 'प्रशासन',
    'nav.field': 'फिल्ड',
    'nav.contractors': 'कंत्राटदार',
    'nav.saas': 'शहर SaaS',
    'nav.scorecard': 'स्कोअरकार्ड',
    'nav.telemetry': 'सिस्टम टेलीमेट्री',
    'nav.startReport': 'तक्रार नोंदवा',
    'nav.signIn': 'साइन इन',
    'report.heading': 'नागरी समस्या नोंदवा',
    'report.subheading':
      'फोटो जोडा आणि लोकेशन पिन निवडा. AI तातडीची पातळी ठरवून जवळच्या डुप्लिकेट तक्रारी तपासते.',
    'report.submit': 'तक्रार सबमिट करा',
    'login.heading': 'CivicPulse मध्ये साइन इन करा',
  },
};

interface I18nContextValue {
  locale: LocaleCode;
  setLocale: (next: LocaleCode) => void;
  t: (key: string, fallback?: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'en',
  setLocale: () => undefined,
  t: (k, f) => f || k,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>('en');

  useEffect(() => {
    const saved = window.localStorage.getItem('civicpulse_locale') as LocaleCode | null;
    if (saved && MESSAGES[saved]) {
      setLocaleState(saved);
    }
  }, []);

  const setLocale = (next: LocaleCode) => {
    setLocaleState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('civicpulse_locale', next);
    }
  };

  const t = (key: string, fallback?: string) => {
    return MESSAGES[locale]?.[key] || MESSAGES.en[key] || fallback || key;
  };

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>{children}</I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
