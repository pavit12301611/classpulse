import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Lang } from '../types';
import { safeGetLocal, safeSetLocal } from './storage';

const LANG_KEY = 'cp.v1.lang';

const STRINGS = {
  en: {
    brand: 'ClassPulse',
    heroTitle: 'One code for your whole class',
    heroSub: 'Timetable changes, homework deadlines, notices, and notes — one shared brain. WhatsApp stays the mouth.',
    createClass: 'Create a class',
    joinClass: 'Join with code',
    tryDemo: 'Try the demo',
    continueAs: 'Continue as',
    navHome: 'Home',
    navTimetable: 'Timetable',
    navRadar: 'Radar',
    navNotes: 'Notes',
    navMore: 'More',
    nowLabel: 'NOW',
    nextLabel: 'NEXT',
    adjustToday: 'Adjust today',
    shareWhatsApp: 'Share to WhatsApp',
    readAloud: 'Read aloud',
    stopReading: 'Stop reading',
    makeItYours: 'Make it yours (Sandbox)',
    showcaseBanner: 'Read-only showcase class — explore freely, or clone your own 24h sandbox to edit anything.',
    offlineBanner: 'You are offline — showing saved board (times approximate). Changes need a connection.',
    flagCorrection: 'Flag correction',
    settings: 'Settings',
    privacy: 'Privacy',
    terms: 'Terms',
    feedback: 'Feedback',
    whatsNew: "What's new",
    saveAccess: 'Save my access',
    recoverAccess: 'Recover access',
    addHomework: 'Add homework',
    addNotice: 'Post notice',
    addNote: 'Add note',
    exportIcs: 'Add to Calendar (.ics)',
    noAssignments: 'Nothing pending right now — enjoy the calm.',
    noNotices: 'No notices posted yet.',
    noNotes: 'No notes uploaded yet.',
    noEvents: 'No upcoming exams, opportunities, or community events.',
  },
  hi: {
    brand: 'ClassPulse',
    heroTitle: 'पूरी क्लास के लिए एक ही कोड',
    heroSub: 'टाइमटेबल बदलाव, होमवर्क डेडलाइन, नोटिस और नोट्स — सब एक जगह। व्हाट्सऐप सिर्फ शेयर करने के लिए।',
    createClass: 'क्लास बनाएं',
    joinClass: 'कोड से जुड़ें',
    tryDemo: 'डेमो देखें',
    continueAs: 'जारी रखें:',
    navHome: 'होम',
    navTimetable: 'टाइमटेबल',
    navRadar: 'रडार',
    navNotes: 'नोट्स',
    navMore: 'और',
    nowLabel: 'अभी',
    nextLabel: 'अगला',
    adjustToday: 'आज बदलें',
    shareWhatsApp: 'व्हाट्सऐप पर शेयर करें',
    readAloud: 'बोलकर सुनें',
    stopReading: 'रोकें',
    makeItYours: 'अपना सैंडबॉक्स बनाएं',
    showcaseBanner: 'यह केवल देखने के लिए डेमो क्लास है — बदलाव करने के लिए अपना 24 घंटे का सैंडबॉक्स बनाएं।',
    offlineBanner: 'आप ऑफलाइन हैं — सेव किया हुआ डेटा दिख रहा है (समय लगभग)। बदलाव के लिए इंटरनेट चाहिए।',
    flagCorrection: 'गलती बताएं',
    settings: 'सेटिंग्स',
    privacy: 'गोपनीयता',
    terms: 'नियम',
    feedback: 'सुझाव',
    whatsNew: 'नया क्या है',
    saveAccess: 'एक्सेस सेव करें',
    recoverAccess: 'एक्सेस वापस पाएं',
    addHomework: 'होमवर्क जोड़ें',
    addNotice: 'नोटिस डालें',
    addNote: 'नोट जोड़ें',
    exportIcs: 'कैलेंडर में जोड़ें (.ics)',
    noAssignments: 'अभी कोई पेंडिंग होमवर्क नहीं है।',
    noNotices: 'अभी कोई नोटिस नहीं है।',
    noNotes: 'अभी कोई नोट नहीं है।',
    noEvents: 'अभी कोई परीक्षा, अवसर या कम्युनिटी इवेंट नहीं है।',
  },
} as const;

export type StringKey = keyof typeof STRINGS.en;

interface I18nCtx {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: StringKey) => string;
}

const I18nContext = createContext<I18nCtx>({
  lang: 'en',
  setLang: () => {},
  t: (k) => STRINGS.en[k],
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (safeGetLocal(LANG_KEY) === 'hi' ? 'hi' : 'en'));

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = (next: Lang) => {
    setLangState(next);
    safeSetLocal(LANG_KEY, next);
    document.documentElement.lang = next;
  };

  const t = (key: StringKey) => STRINGS[lang][key];

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nCtx {
  return useContext(I18nContext);
}
