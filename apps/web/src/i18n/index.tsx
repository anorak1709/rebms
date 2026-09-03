import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

/**
 * Translation without a library.
 *
 * react-i18next brings interpolation, plural rules, namespaces and lazy
 * catalogue loading. This application needs a dictionary lookup and a fallback,
 * which is thirty lines — and thirty lines that do not add a dependency to a
 * bundle already being trimmed for phones. Swap it for i18next the day plural
 * rules or per-route catalogues actually matter.
 */
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'mr', label: 'मराठी' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

/** English is the key set as well as a locale: a missing key still reads. */
const en = {
  'nav.dashboard': 'Dashboard',
  'nav.search': 'Search',
  'nav.listings': 'Listings',
  'nav.myListings': 'My listings',
  'nav.leads': 'Leads',
  'nav.myLeads': 'My leads',
  'nav.myRequirements': 'My requirements',
  'nav.visits': 'Visits',
  'nav.deals': 'Deals',
  'nav.reports': 'Reports',
  'nav.brokers': 'Brokers',
  'nav.verification': 'Verification',
  'nav.localities': 'Localities',
  'nav.users': 'Users',
  'nav.settings': 'Settings',
  'nav.status': 'System status',
  'nav.administration': 'Administration',
  'nav.openMenu': 'Open menu',
  'nav.closeMenu': 'Close menu',
  'nav.sections': 'Sections',
  'auth.signIn': 'Sign in',
  'auth.signOut': 'Sign out',
  'auth.email': 'Email',
  'auth.password': 'Password',
  'auth.createAccount': 'Create your account',
  'auth.noAccount': 'No account yet?',
  'auth.createOne': 'Create one',
  'auth.haveAccount': 'Already registered?',
  'auth.signInInstead': 'Sign in instead',
  'auth.pitch': 'Verified listings, routed leads, and every rupee of brokerage accounted for.',
  'auth.subPitch':
    'Owners list, administrators verify, brokers negotiate, and the commission trail behind each closed deal stays intact.',
  'common.language': 'Language',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.loading': 'Loading…',
} as const;

export type MessageKey = keyof typeof en;

const hi: Partial<Record<MessageKey, string>> = {
  'nav.dashboard': 'डैशबोर्ड',
  'nav.search': 'खोजें',
  'nav.listings': 'लिस्टिंग',
  'nav.myListings': 'मेरी लिस्टिंग',
  'nav.leads': 'लीड',
  'nav.myLeads': 'मेरी लीड',
  'nav.myRequirements': 'मेरी आवश्यकताएँ',
  'nav.visits': 'साइट विज़िट',
  'nav.deals': 'सौदे',
  'nav.reports': 'रिपोर्ट',
  'nav.brokers': 'ब्रोकर',
  'nav.verification': 'सत्यापन',
  'nav.localities': 'इलाके',
  'nav.users': 'उपयोगकर्ता',
  'nav.settings': 'सेटिंग्स',
  'nav.status': 'सिस्टम स्थिति',
  'nav.administration': 'प्रशासन',
  'nav.openMenu': 'मेन्यू खोलें',
  'nav.closeMenu': 'मेन्यू बंद करें',
  'nav.sections': 'अनुभाग',
  'auth.signIn': 'साइन इन',
  'auth.signOut': 'साइन आउट',
  'auth.email': 'ईमेल',
  'auth.password': 'पासवर्ड',
  'auth.createAccount': 'अपना खाता बनाएँ',
  'auth.noAccount': 'खाता नहीं है?',
  'auth.createOne': 'बनाएँ',
  'auth.haveAccount': 'पहले से पंजीकृत हैं?',
  'auth.signInInstead': 'साइन इन करें',
  'auth.pitch': 'सत्यापित लिस्टिंग, सही ब्रोकर तक पहुँचती लीड, और ब्रोकरेज का पूरा हिसाब।',
  'auth.subPitch':
    'मालिक लिस्ट करते हैं, प्रशासक सत्यापित करते हैं, ब्रोकर बातचीत करते हैं, और हर पूरे हुए सौदे के पीछे कमीशन का रिकॉर्ड बना रहता है।',
  'common.language': 'भाषा',
  'common.save': 'सहेजें',
  'common.cancel': 'रद्द करें',
  'common.loading': 'लोड हो रहा है…',
};

const mr: Partial<Record<MessageKey, string>> = {
  'nav.dashboard': 'डॅशबोर्ड',
  'nav.search': 'शोधा',
  'nav.listings': 'मालमत्ता सूची',
  'nav.myListings': 'माझ्या मालमत्ता',
  'nav.leads': 'लीड',
  'nav.myLeads': 'माझ्या लीड',
  'nav.myRequirements': 'माझ्या आवश्यकता',
  'nav.visits': 'साइट भेटी',
  'nav.deals': 'व्यवहार',
  'nav.reports': 'अहवाल',
  'nav.brokers': 'दलाल',
  'nav.verification': 'पडताळणी',
  'nav.localities': 'परिसर',
  'nav.users': 'वापरकर्ते',
  'nav.settings': 'सेटिंग्ज',
  'nav.status': 'प्रणाली स्थिती',
  'nav.administration': 'प्रशासन',
  'nav.openMenu': 'मेनू उघडा',
  'nav.closeMenu': 'मेनू बंद करा',
  'nav.sections': 'विभाग',
  'auth.signIn': 'साइन इन',
  'auth.signOut': 'साइन आउट',
  'auth.email': 'ईमेल',
  'auth.password': 'पासवर्ड',
  'auth.createAccount': 'तुमचे खाते तयार करा',
  'auth.noAccount': 'खाते नाही?',
  'auth.createOne': 'तयार करा',
  'auth.haveAccount': 'आधीच नोंदणी केली आहे?',
  'auth.signInInstead': 'साइन इन करा',
  'auth.pitch': 'पडताळलेल्या मालमत्ता, योग्य दलालाकडे जाणाऱ्या लीड, आणि दलालीचा पूर्ण हिशेब.',
  'auth.subPitch':
    'मालक नोंदवतात, प्रशासक पडताळतात, दलाल वाटाघाटी करतात, आणि प्रत्येक पूर्ण झालेल्या व्यवहारामागचा कमिशनचा माग शाबूत राहतो.',
  'common.language': 'भाषा',
  'common.save': 'जतन करा',
  'common.cancel': 'रद्द करा',
  'common.loading': 'लोड होत आहे…',
};

const CATALOGUES: Record<Language, Partial<Record<MessageKey, string>>> = { en, hi, mr };

const STORAGE_KEY = 'rebms.language';

function initialLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && stored in CATALOGUES) return stored as Language;
  } catch {
    /* private mode: fall through to the browser's own preference */
  }
  const preferred = navigator.languages?.find((tag) =>
    LANGUAGES.some((language) => tag.toLowerCase().startsWith(language.code)),
  );
  return (preferred?.slice(0, 2) as Language | undefined) ?? 'en';
}

interface I18nValue {
  language: Language;
  setLanguage(language: Language): void;
  t(key: MessageKey): string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);

  useEffect(() => {
    // Screen readers and hyphenation both depend on this being right.
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* the choice simply does not persist */
    }
  }, []);

  // An untranslated key falls back to English rather than to the key itself:
  // a half-translated catalogue should read as mixed language, never as
  // "nav.dashboard" in the middle of a page.
  const t = useCallback((key: MessageKey) => CATALOGUES[language][key] ?? en[key], [language]);

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside <I18nProvider>');
  return context;
}
