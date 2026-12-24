import {
  Backpack,
  BookOpen,
  CalendarClock,
  ChevronDown,
  Download,
  FileText,
  FlaskConical,
  HeartHandshake,
  Home,
  LayoutGrid,
  MessageCircle,
  Moon,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Timer,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AuthModal } from './components/AuthModal';
import { HomeTab } from './components/class/HomeTab';
import { CommandSearch, type JumpTab } from './components/CommandSearch';
import { ConnectionChip } from './components/ConnectionChip';
import { ModalSheet } from './components/Sheets';
import {
  ADMIN_SECRET_PATH,
  checkIsPlatformAdminRpc,
  isAdminEmail,
  isAdminSecretRoute,
} from './lib/admin';
import {
  cloneDemoClassRpc,
  fetchClassSnapshot,
  fetchUserClasses,
  getClassJoinCodeRpc,
  SHOWCASE_CLASS_ID,
} from './lib/api';
import { APK_DOWNLOAD_URL } from './lib/whatsappDigest';
import { ensureExplicitAnonymousSession, friendlyAuthError, signOutSession, switchToLocalProfile } from './lib/auth';
import { useOnlineStatus } from './lib/dataSaver';
import { useI18n } from './lib/i18n';
import {
  bumpEpoch,
  captureEpoch,
  isEpochCurrent,
  listSavedProfiles,
  removeLocalProfile,
  saveLocalProfile,
  subscribeProfileSwitch,
} from './lib/profiles';
import { buildShowcasePreviewSnapshot } from './lib/showcaseFallback';
import {
  cacheClassSnapshot,
  readCachedClassSnapshot,
  requestPersistentStorage,
  safeGetLocal,
  safeRemoveLocal,
  safeSetLocal,
} from './lib/storage';
import { getSupabase, subscribeToClassChannel } from './lib/supabase';
import { createServerClock, type ServerClock } from './lib/time';
import type { ClassRecord, ClassSnapshot, RealtimeStatus, SavedProfile, ThemeMode } from './types';
import { FixAccessView } from './views/FixAccessView';
import { JoinCreateView } from './views/JoinView';
import { LandingView } from './views/LandingView';
import { ChangelogSheet, FeedbackSheet, PrivacyView, TermsView } from './views/StaticPages';

// Lazy-load secondary class tabs, native app welcome screen & heavy modals
const AppWelcomeView = lazy(() =>
  import('./views/AppWelcomeView').then((m) => ({ default: m.AppWelcomeView })),
);
const AdminPanelView = lazy(() =>
  import('./views/AdminPanelView').then((m) => ({ default: m.AdminPanelView })),
);
const ClassBrainModal = lazy(() => import('./components/class/ClassBrainModal'));
const PdfQuestionnaireModal = lazy(() =>
  import('./components/class/PdfQuestionnaireModal').then((m) => ({ default: m.PdfQuestionnaireModal })),
);
const AbsentCatchUpModal = lazy(() =>
  import('./components/class/AbsentCatchUpModal').then((m) => ({ default: m.AbsentCatchUpModal })),
);
const BagPackerTab = lazy(() =>
  import('./components/class/BagPackerTab').then((m) => ({ default: m.BagPackerTab })),
);
const BoardTab = lazy(() =>
  import('./components/class/BoardTab').then((m) => ({ default: m.BoardTab })),
);
const DigestTab = lazy(() =>
  import('./components/class/DigestTab').then((m) => ({ default: m.DigestTab })),
);
const FocusTab = lazy(() =>
  import('./components/class/FocusTab').then((m) => ({ default: m.FocusTab })),
);
const GroupDoubtsTab = lazy(() =>
  import('./components/class/GroupDoubtsTab').then((m) => ({ default: m.GroupDoubtsTab })),
);
const NotesNoticesTab = lazy(() =>
  import('./components/class/NotesNoticesTab').then((m) => ({ default: m.NotesNoticesTab })),
);
const QuizTab = lazy(() =>
  import('./components/class/QuizTab').then((m) => ({ default: m.QuizTab })),
);
const RadarTab = lazy(() =>
  import('./components/class/RadarTab').then((m) => ({ default: m.RadarTab })),
);
const SettingsTab = lazy(() =>
  import('./components/class/SettingsTab').then((m) => ({ default: m.SettingsTab })),
);
const TimetableTab = lazy(() =>
  import('./components/class/TimetableTab').then((m) => ({ default: m.TimetableTab })),
);
const TeacherQuickView = lazy(() =>
  import('./views/TeacherPosterViews').then((m) => ({ default: m.TeacherQuickView })),
);
const PosterView = lazy(() =>
  import('./views/TeacherPosterViews').then((m) => ({ default: m.PosterView })),
);

function TabFallback() {
  return (
    <div className="space-y-3" aria-busy="true">
      <div className="cp-skeleton h-28 w-full" />
      <div className="cp-skeleton h-20 w-full" />
    </div>
  );
}

type Route =
  | { name: 'landing' }
  | { name: 'join'; mode: 'join' | 'create'; code: string }
  | { name: 'fix-access'; reason?: string; initialTab?: 'email' | 'code' }
  | { name: 'class'; classId: string }
  | { name: 'teacher'; classId: string }
  | { name: 'poster'; classId: string; code: string | null }
  | { name: 'privacy' }
  | { name: 'terms' }
  | { name: 'admin' }
  | { name: 'not-found'; path: string };

function parseRoute(): Route {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  if (path === '/' || path === '') return { name: 'landing' };
  if (isAdminSecretRoute(path)) return { name: 'admin' };
  if (path.startsWith('/join')) {
    const mode = params.get('mode') === 'create' ? 'create' : 'join';
    return { name: 'join', mode, code: params.get('code') ?? '' };
  }
  if (path.startsWith('/fix-access')) {
    const initialTab = params.get('tab') === 'email' ? 'email' : 'code';
    return { name: 'fix-access', initialTab };
  }
  if (path.startsWith('/privacy')) return { name: 'privacy' };
  if (path.startsWith('/terms')) return { name: 'terms' };
  const cMatch = path.match(/^\/c\/([^/]+)/);
  if (cMatch) return { name: 'class', classId: cMatch[1]! };
  const tMatch = path.match(/^\/teacher\/([^/]+)/);
  if (tMatch) return { name: 'teacher', classId: tMatch[1]! };
  const pMatch = path.match(/^\/poster\/([^/]+)/);
  if (pMatch) return { name: 'poster', classId: pMatch[1]!, code: params.get('code') };
  return { name: 'not-found', path };
}

const APP_PRIVACY_KEY = 'cp.v1.appPrivacyAccepted';
const LAST_CLASS_KEY = 'cp.v1.lastActiveClassId';
const APP_MODE_KEY = 'cp.v1.isAppMode';

function detectAppMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('app') === '1';
  const fromUa = navigator.userAgent.includes('ClassPulseAPK');
  const fromStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  if (fromQuery || fromUa || fromStandalone) {
    safeSetLocal(APP_MODE_KEY, '1');
    return true;
  }
  return false;
}

export function App() {
  const { t } = useI18n();
  const online = useOnlineStatus();

  const [isAppMode] = useState<boolean>(() => detectAppMode());
  const [privacyAccepted, setPrivacyAccepted] = useState<boolean>(
    () => safeGetLocal(APP_PRIVACY_KEY) === '1',
  );
  const [route, setRoute] = useState<Route>(() => parseRoute());
  const [tab, setTab] = useState<JumpTab>('home');
  const [userId, setUserId] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(() => !getSupabase());
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [authProvider, setAuthProvider] = useState<string | null>(null);
  const [authBanner, setAuthBanner] = useState<string | null>(null);
  const [myClasses, setMyClasses] = useState<ClassRecord[]>([]);
  const [savedProfiles, setSavedProfiles] = useState<SavedProfile[]>(() => listSavedProfiles());
  const [snapshot, setSnapshot] = useState<ClassSnapshot | null>(null);
  const [loadingClass, setLoadingClass] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLocalPreview, setIsLocalPreview] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('connecting');
  const [clock, setClock] = useState<ServerClock>(() => createServerClock(null));
  const [busyDemo, setBusyDemo] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [undoItem, setUndoItem] = useState<{ label: string; run: () => Promise<void>; expiresAt: number } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [createdBanner, setCreatedBanner] = useState<string | null>(null);
  const [posterCode, setPosterCode] = useState<string | null>(null);
  const [classJoinCode, setClassJoinCode] = useState<string | null>(null);
  const [showApkSheet, setShowApkSheet] = useState(false);

  // Sheets & Modals
  const [showAuth, setShowAuth] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showAbsent, setShowAbsent] = useState(false);
  const [showPdfQuiz, setShowPdfQuiz] = useState(false);
  const [showAi, setShowAi] = useState(false);
  const [aiInitialTask, setAiInitialTask] = useState<'chat' | 'doubt' | 'parse_timetable' | 'parse_datesheet' | 'parse_syllabus' | 'parse_notices'>('chat');
  const [aiInitialPrompt, setAiInitialPrompt] = useState('');
  const openAiTask = (
    nextTask: 'chat' | 'doubt' | 'parse_timetable' | 'parse_datesheet' | 'parse_syllabus' | 'parse_notices',
    prefill = '',
  ) => {
    setAiInitialTask(nextTask);
    setAiInitialPrompt(prefill);
    setShowAi(true);
  };
  const [showFeedback, setShowFeedback] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [showClassSwitcher, setShowClassSwitcher] = useState(false);

  // Preferences — default to calm daylight "Warm Study Desk" clay theme for students
  const [theme, setTheme] = useState<ThemeMode>(() => (safeGetLocal('cp_theme_v5') === 'dark' ? 'dark' : 'light'));
  const [textScale, setTextScale] = useState<'100' | '112' | '125'>(() => {
    const v = safeGetLocal('cp_text_scale');
    return v === '112' || v === '125' ? v : '100';
  });
  const [readingComfort, setReadingComfort] = useState<boolean>(() => safeGetLocal('cp_reading_comfort') === 'true');
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => safeGetLocal('cp_reduce_motion') === 'true');
  const [dataSaverPref, setDataSaverPref] = useState<'auto' | 'on' | 'off'>(() => {
    const v = safeGetLocal('cp_data_saver');
    return v === 'on' || v === 'off' ? v : 'auto';
  });

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const clearUndo = useCallback(() => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = null;
    setUndoItem(null);
  }, []);

  const offerUndo = useCallback(
    (label: string, run: () => Promise<void>) => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      const expiresAt = Date.now() + 5 * 60_000;
      setUndoItem({ label, run, expiresAt });
      undoTimerRef.current = window.setTimeout(() => {
        setUndoItem(null);
        undoTimerRef.current = null;
      }, 5 * 60_000);
    },
    [],
  );

  const navigate = useCallback((next: Route, url: string) => {
    window.history.pushState({}, '', url);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Apply theme & text scale to root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    safeSetLocal('cp_theme_v5', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-text-scale', textScale);
    safeSetLocal('cp_text_scale', textScale);
  }, [textScale]);

  useEffect(() => {
    if (readingComfort) document.documentElement.setAttribute('data-reading-comfort', 'true');
    else document.documentElement.removeAttribute('data-reading-comfort');
    safeSetLocal('cp_reading_comfort', readingComfort ? 'true' : 'false');
  }, [readingComfort]);

  useEffect(() => {
    if (reduceMotion) document.documentElement.setAttribute('data-reduce-motion', 'true');
    else document.documentElement.removeAttribute('data-reduce-motion');
    safeSetLocal('cp_reduce_motion', reduceMotion ? 'true' : 'false');
  }, [reduceMotion]);

  // Verify owner status server-side ONLY when the signed-in email matches the owner email.
  // Non-owners never trigger an admin RPC and always stay false.
  useEffect(() => {
    if (!authReady || !isAdminEmail(userEmail)) {
      setIsAdminVerified(false);
      return;
    }
    let cancelled = false;
    void checkIsPlatformAdminRpc().then((ok) => {
      if (!cancelled) setIsAdminVerified(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, userEmail]);

  const isAdminOwner = isAdminEmail(userEmail) && isAdminVerified;

  // Fetch creator's join code once per loaded class so HomeTab & DigestTab include the exact /join?code=... link.
  useEffect(() => {
    const cid = snapshot?.classRecord.id;
    const isCreator = snapshot?.classRecord.my_role === 'creator';
    const isShowcase = Boolean(snapshot?.classRecord.is_showcase);
    if (!cid || !isCreator || isShowcase) {
      setClassJoinCode(isShowcase ? '10-DEMO' : null);
      return;
    }
    let cancelled = false;
    void getClassJoinCodeRpc(cid)
      .then((code) => {
        if (!cancelled) setClassJoinCode(code || null);
      })
      .catch(() => {
        if (!cancelled) setClassJoinCode(null);
      });
    return () => {
      cancelled = true;
    };
  }, [snapshot?.classRecord.id, snapshot?.classRecord.my_role, snapshot?.classRecord.is_showcase]);

  const isInsideApk = typeof navigator !== 'undefined' && navigator.userAgent.includes('ClassPulseAPK');

  // Dynamic route-level document title, description, robots & canonical URL
  useEffect(() => {
    const ORIGIN = 'https://classpulse-blond.vercel.app';
    let title = 'ClassPulse — One code for your whole class';
    let description =
      'ClassPulse — one shared brain for every classroom. Live timetable, deadline radar, notices, notes, bag packer, and daily WhatsApp digest. No registration wall.';
    let robots = 'index,follow';
    let canonical = `${ORIGIN}/`;

    if (route.name === 'privacy') {
      title = 'Privacy Notice — ClassPulse';
      description = 'Plain-language English and Hindi privacy notice explaining what ClassPulse stores, how student data is protected, and how to delete your account.';
      canonical = `${ORIGIN}/privacy`;
    } else if (route.name === 'terms') {
      title = 'Terms & Disclaimer — ClassPulse';
      description = 'Terms of use, disclaimers, and classroom moderation rules for ClassPulse.';
      canonical = `${ORIGIN}/terms`;
    } else if (route.name === 'class') {
      const clsName = snapshot?.classRecord.name;
      title = clsName ? `${clsName} — ClassPulse` : 'Classroom Desk — ClassPulse';
      description = 'Shared classroom workspace on ClassPulse.';
      robots = 'noindex,nofollow';
      canonical = `${ORIGIN}/c/${route.classId}`;
    } else if (route.name === 'teacher') {
      const clsName = snapshot?.classRecord.name;
      title = clsName ? `${clsName} (Teacher View) — ClassPulse` : 'Teacher Quick View — ClassPulse';
      description = 'Read-only teacher view for a ClassPulse classroom.';
      robots = 'noindex,nofollow';
      canonical = `${ORIGIN}/teacher/${route.classId}`;
    } else if (route.name === 'poster') {
      const clsName = snapshot?.classRecord.name;
      title = clsName ? `${clsName} Poster — ClassPulse` : 'Printable Join Poster — ClassPulse';
      description = 'Printable A4 QR join poster for a ClassPulse classroom.';
      robots = 'noindex,nofollow';
      canonical = `${ORIGIN}/poster/${route.classId}`;
    } else if (route.name === 'join') {
      title =
        route.mode === 'create' ? 'Create a Class — ClassPulse' : 'Join a Class — ClassPulse';
      description =
        'Enter your class code or create a shared classroom desk on ClassPulse — no registration wall.';
      canonical = `${ORIGIN}/join`;
    } else if (route.name === 'fix-access') {
      title = 'Fix Access — ClassPulse';
      description = 'Recover classroom access using a saved recovery code or verified email.';
      robots = 'noindex,nofollow';
      canonical = `${ORIGIN}/fix-access`;
    } else if (route.name === 'admin') {
      title = 'ClassPulse';
      description = 'Private page.';
      robots = 'noindex,nofollow';
      canonical = `${ORIGIN}/`;
    } else if (route.name === 'not-found') {
      title = 'Page not found — ClassPulse';
      description = 'The requested ClassPulse page does not exist.';
      robots = 'noindex,nofollow';
      canonical = `${ORIGIN}/`;
    }

    document.title = title;
    const setMeta = (attr: 'name' | 'property', key: string, value: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
    };
    setMeta('name', 'description', description);
    setMeta('name', 'robots', robots);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', canonical);
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', canonical);
  }, [route, snapshot?.classRecord.name]);

  useEffect(() => {
    safeSetLocal('cp_data_saver', dataSaverPref);
  }, [dataSaverPref]);

  // Global Cmd/Ctrl + K Quick Search shortcut inside a class
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && route.name === 'class' && snapshot) {
        e.preventDefault();
        setShowSearch((s) => !s);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route.name, snapshot]);

  // Listen to browser back/forward
  useEffect(() => {
    const onPop = () => setRoute(parseRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Cross-tab profile switch notice
  useEffect(() => {
    return subscribeProfileSwitch(() => {
      setSavedProfiles(listSavedProfiles());
      showToast('Another tab switched class profile — reloading latest state.');
    });
  }, [showToast]);

  // Passive auth listener (NEVER creates anon user automatically!)
  // Shows unmistakable confirmation after Google OAuth / Email sign-in & strips ?code= from URL.
  // Tracks `authReady` so App Mode & direct /c/:id loads wait for session hydration before
  // ever considering /fix-access.
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setAuthReady(true);
      return;
    }
    let cancelled = false;
    const initialParams = new URLSearchParams(window.location.search);
    const hadOAuthCallback = initialParams.has('code') || window.location.hash.includes('access_token=');
    const oauthErr = initialParams.get('error_description') || initialParams.get('error');
    if (oauthErr) {
      showToast(`Sign-in error: ${oauthErr}`);
      const clean = isAppMode ? '/?app=1' : window.location.pathname;
      window.history.replaceState({}, '', clean);
    }

    const extractProvider = (u: { app_metadata?: Record<string, unknown>; email?: string | null } | null | undefined): string | null => {
      if (!u) return null;
      const p = u.app_metadata?.provider;
      if (typeof p === 'string' && p.length > 0) return p;
      return u.email ? 'email' : 'guest';
    };

    const stripOAuthParams = () => {
      const sp = new URLSearchParams(window.location.search);
      let changed = false;
      for (const k of ['code', 'state', 'error', 'error_description']) {
        if (sp.has(k)) {
          sp.delete(k);
          changed = true;
        }
      }
      if (changed || window.location.hash.includes('access_token=')) {
        const qs = sp.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
      }
    };

    let notifiedEmail: string | null = null;
    void sb.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        const u = data.session?.user;
        if (u) {
          setUserId(u.id);
          setUserEmail(u.email ?? null);
          setAuthProvider(extractProvider(u));
          if (hadOAuthCallback && u.email && notifiedEmail !== u.email) {
            notifiedEmail = u.email;
            setShowAuth(false);
            setAuthBanner(`Signed in as ${u.email}`);
            showToast(`Signed in as ${u.email}!`);
            stripOAuthParams();
          }
        }
        setAuthReady(true);
      })
      .catch(() => {
        if (!cancelled) setAuthReady(true);
      });
    const { data } = sb.auth.onAuthStateChange((ev, session) => {
      if (cancelled) return;
      const u = session?.user ?? null;
      setUserId(u?.id ?? null);
      setUserEmail(u?.email ?? null);
      setAuthProvider(extractProvider(u));
      setAuthReady(true);
      if (ev === 'SIGNED_IN' && u?.email) {
        if (hadOAuthCallback || notifiedEmail !== u.email) {
          notifiedEmail = u.email;
          setShowAuth(false);
          setAuthBanner(`Signed in as ${u.email}`);
          showToast(`Signed in as ${u.email}!`);
        }
        stripOAuthParams();
      } else if (ev === 'SIGNED_OUT') {
        notifiedEmail = null;
        setAuthBanner(null);
      }
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [isAppMode, showToast]);

  // Load user's joined classes for the My Classes dashboard on landing
  useEffect(() => {
    if (!userId || !online) {
      setMyClasses([]);
      return;
    }
    void fetchUserClasses(userId)
      .then((list) => setMyClasses(list))
      .catch(() => setMyClasses([]));
  }, [userId, online]);

  // Remember last opened real/demo class so App Mode always opens straight back into it
  useEffect(() => {
    if (route.name === 'class' && route.classId) {
      safeSetLocal(LAST_CLASS_KEY, route.classId);
    }
  }, [route]);

  // In App Mode (ClassPulse.apk / standalone PWA), skip marketing homepage and jump
  // straight into the last active class once Privacy Policy is accepted AND auth session
  // hydration has finished (prevents false /fix-access flash while getSession() resolves).
  useEffect(() => {
    if (!isAppMode || !privacyAccepted || !authReady || route.name !== 'landing') return;
    const savedLast = safeGetLocal(LAST_CLASS_KEY);
    const target = savedLast || savedProfiles[0]?.lastClassId || myClasses[0]?.id;
    if (!target) return;
    if (userId || target === SHOWCASE_CLASS_ID) {
      navigate({ name: 'class', classId: target }, `/c/${target}`);
    }
  }, [isAppMode, privacyAccepted, authReady, route.name, userId, savedProfiles, myClasses, navigate]);

  // Load class snapshot with offline cache fallback + epoch guard
  const refreshClass = useCallback(
    async (classId: string, activeUserId: string | null) => {
      const myEpoch = captureEpoch();
      if (isLocalPreview && classId === SHOWCASE_CLASS_ID) return;

      // Wait for initial Supabase session restoration before checking anon cache or
      // redirecting to /fix-access (avoids false "session not active" bounce on cold open).
      if (!authReady && !activeUserId && classId !== SHOWCASE_CLASS_ID) {
        setLoadingClass(true);
        return;
      }

      if (!online) {
        const cached = await readCachedClassSnapshot(activeUserId ?? 'anon', classId);
        if (cached && isEpochCurrent(myEpoch)) {
          setSnapshot(cached);
          setRealtimeStatus('offline');
          setClock((prev) => ({ ...prev, isStale: true }));
        } else {
          setLoadError('You are offline and this class is not cached yet.');
        }
        return;
      }

      if (!activeUserId) {
        const cached = await readCachedClassSnapshot('anon', classId);
        if (cached) {
          setSnapshot(cached);
          setRealtimeStatus('readonly');
          return;
        }
        if (classId === SHOWCASE_CLASS_ID) {
          setSnapshot(buildShowcasePreviewSnapshot());
          setIsLocalPreview(true);
          setRealtimeStatus('readonly');
          setLoadingClass(false);
          return;
        }
        setLoadingClass(false);
        navigate({ name: 'fix-access', reason: 'Your saved session is not active on this browser.' }, '/fix-access');
        return;
      }

      setLoadingClass(true);
      setLoadError(null);
      try {
        const snap = await fetchClassSnapshot(classId, activeUserId);
        if (!isEpochCurrent(myEpoch)) return;
        setSnapshot(snap);
        setIsLocalPreview(false);
        setClock(createServerClock(snap.serverTimeIso));
        await cacheClassSnapshot(activeUserId, classId, snap);
        void requestPersistentStorage();
      } catch (err) {
        if (!isEpochCurrent(myEpoch)) return;
        const cached = await readCachedClassSnapshot(activeUserId, classId);
        if (cached) {
          setSnapshot(cached);
          setRealtimeStatus('offline');
          setClock((prev) => ({ ...prev, isStale: true }));
          showToast('Showing saved board — could not reach server.');
        } else {
          setLoadError(friendlyAuthError(err));
        }
      } finally {
        if (isEpochCurrent(myEpoch)) setLoadingClass(false);
      }
    },
    [online, isLocalPreview, authReady, navigate, showToast],
  );

  useEffect(() => {
    if (route.name === 'class' || route.name === 'teacher' || route.name === 'poster') {
      void refreshClass(route.classId, userId);
    }
  }, [route.name, route.name === 'class' || route.name === 'teacher' || route.name === 'poster' ? route.classId : '', userId, refreshClass]);

  useEffect(() => {
    if (route.name !== 'class' || !snapshot || isLocalPreview || !online || !userId) {
      if (!online) setRealtimeStatus('offline');
      return;
    }
    return subscribeToClassChannel({
      classId: route.classId,
      onChange: () => {
        void refreshClass(route.classId, userId);
      },
      onStatus: (status) => setRealtimeStatus(status),
    });
  }, [route, snapshot?.classRecord.id, isLocalPreview, online, userId, refreshClass]);

  const handleTryDemo = async () => {
    setBusyDemo(true);
    try {
      const authRes = await ensureExplicitAnonymousSession();
      if ('error' in authRes) {
        setSnapshot(buildShowcasePreviewSnapshot());
        setIsLocalPreview(true);
        setRealtimeStatus('readonly');
        setTab('home');
        navigate({ name: 'class', classId: SHOWCASE_CLASS_ID }, `/c/${SHOWCASE_CLASS_ID}`);
        showToast('Preview mode (enable anonymous sign-ins in Supabase for live sync).');
        return;
      }
      setUserId(authRes.userId);
      setIsLocalPreview(false);
      setTab('home');
      bumpEpoch();
      navigate({ name: 'class', classId: SHOWCASE_CLASS_ID }, `/c/${SHOWCASE_CLASS_ID}`);
    } catch {
      setSnapshot(buildShowcasePreviewSnapshot());
      setIsLocalPreview(true);
      setRealtimeStatus('readonly');
      setTab('home');
      navigate({ name: 'class', classId: SHOWCASE_CLASS_ID }, `/c/${SHOWCASE_CLASS_ID}`);
    } finally {
      setBusyDemo(false);
    }
  };

  const handleCloneSandbox = async () => {
    if (isLocalPreview || !userId) {
      navigate({ name: 'join', mode: 'create', code: '' }, '/join?mode=create');
      return;
    }
    try {
      const res = await cloneDemoClassRpc();
      showToast(`Personal 24h sandbox created! Code: ${res.code}`);
      setCreatedBanner(res.code);
      bumpEpoch();
      navigate({ name: 'class', classId: res.class_id }, `/c/${res.class_id}`);
    } catch (err) {
      showToast(friendlyAuthError(err));
    }
  };

  const handleSignOut = async () => {
    clearUndo();
    safeRemoveLocal(LAST_CLASS_KEY);
    await signOutSession();
    setUserId(null);
    setUserEmail(null);
    setMyClasses([]);
    setSnapshot(null);
    bumpEpoch();
    showToast('Signed out.');
    if (route.name !== 'landing') navigate({ name: 'landing' }, '/');
  };

  const handleSwitchSavedProfile = async (profile: SavedProfile) => {
    clearUndo();
    const res = await switchToLocalProfile(profile);
    if ('error' in res) {
      showToast(res.error);
      return;
    }
    setUserId(res.userId);
    setUserEmail(res.email);
    setSavedProfiles(listSavedProfiles());
    setSnapshot(null);
    const list = await fetchUserClasses(res.userId).catch(() => []);
    setMyClasses(list);
    showToast(`Switched to ${profile.avatarEmoji} ${profile.displayName}.`);
    const target = profile.lastClassId || list[0]?.id;
    if (target) {
      setTab('home');
      navigate({ name: 'class', classId: target }, `/c/${target}`);
    } else {
      navigate({ name: 'landing' }, '/');
    }
  };

  const handleForgetSavedProfile = (profileId: string) => {
    removeLocalProfile(profileId);
    setSavedProfiles(listSavedProfiles());
    showToast('Removed saved profile from this phone.');
  };

  const handleDeletedMyData = async () => {
    clearUndo();
    safeRemoveLocal(LAST_CLASS_KEY);
    const uid = userId;
    if (uid) {
      for (const p of listSavedProfiles()) {
        if (p.userId === uid) removeLocalProfile(p.id);
      }
      setSavedProfiles(listSavedProfiles());
    }
    await signOutSession();
    setUserId(null);
    setUserEmail(null);
    setMyClasses([]);
    setSnapshot(null);
    bumpEpoch();
    setTab('home');
    showToast('Your personal data was deleted and you are signed out.');
    navigate({ name: 'landing' }, '/');
  };

  const toastEl = (
    <>
      {undoItem && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[86px] left-1/2 z-50 flex w-[min(94vw,440px)] -translate-x-1/2 items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-xl"
          style={{ background: 'var(--cp-ink)', color: 'var(--cp-bg)' }}
        >
          <span className="min-w-0 truncate">{undoItem.label}</span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const action = undoItem.run;
                clearUndo();
                try {
                  await action();
                  showToast('Restored!');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Could not restore.');
                }
              }}
              className="rounded-lg px-2.5 py-1 text-xs font-extrabold"
              style={{ background: 'var(--cp-copper-strong)', color: 'var(--cp-on-accent)' }}
            >
              Undo (5m)
            </button>
            <button type="button" onClick={clearUndo} className="opacity-75 hover:opacity-100" aria-label="Dismiss undo">
              ✕
            </button>
          </div>
        </div>
      )}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 rounded-xl px-4 py-3 text-center text-sm font-semibold shadow-xl"
          style={{ background: 'var(--cp-ink)', color: 'var(--cp-bg)' }}
        >
          {toast}
        </div>
      ) : null}
    </>
  );

  const authModalEl = (
    <AuthModal
      open={showAuth}
      onClose={() => setShowAuth(false)}
      onSignedIn={(uid, email) => {
        setUserId(uid);
        setUserEmail(email);
        bumpEpoch();
        if (email) setAuthBanner(`Signed in as ${email}`);
        showToast(email ? `Signed in as ${email}!` : 'Signed in!');
      }}
      onOpenRecoveryCode={() => navigate({ name: 'fix-access', initialTab: 'code' }, '/fix-access?tab=code')}
      onOpenPrivacy={() => {
        setShowAuth(false);
        navigate({ name: 'privacy' }, '/privacy');
      }}
      onOpenTerms={() => {
        setShowAuth(false);
        navigate({ name: 'terms' }, '/terms');
      }}
    />
  );

  const accountModalEl = (
    <AccountModal
      open={showAccount}
      onClose={() => setShowAccount(false)}
      userId={userId}
      userEmail={userEmail}
      authProvider={authProvider}
      isAdmin={isAdminOwner}
      onOpenAdmin={() => navigate({ name: 'admin' }, ADMIN_SECRET_PATH)}
      myClasses={myClasses}
      savedProfiles={savedProfiles}
      onOpenAuth={() => setShowAuth(true)}
      onOpenRecoveryCode={() => navigate({ name: 'fix-access', initialTab: 'code' }, '/fix-access?tab=code')}
      onOpenClass={(cid) => {
        setTab('home');
        safeSetLocal(LAST_CLASS_KEY, cid);
        navigate({ name: 'class', classId: cid }, `/c/${cid}`);
      }}
      onSwitchSavedProfile={handleSwitchSavedProfile}
      onSignOut={() => void handleSignOut()}
    />
  );

  // Top-level route views
  if (route.name === 'landing') {
    if (isAppMode) {
      // Hold a calm skeleton while the saved session hydrates so we don't flash
      // AppWelcomeView or prematurely bounce to /fix-access on cold open.
      if (privacyAccepted && !authReady && safeGetLocal(LAST_CLASS_KEY)) {
        return (
          <main id="main-content" className="flex min-h-dvh items-center justify-center p-4">
            <div className="cp-card w-full max-w-md space-y-3 p-6" aria-busy="true">
              <div className="cp-skeleton h-8 w-2/3" />
              <div className="cp-skeleton h-28 w-full" />
              <div className="cp-skeleton h-10 w-1/2" />
            </div>
            {toastEl}
          </main>
        );
      }
      return (
        <>
          <a href="#main-content" className="cp-skip-link">Skip to content</a>
          <Suspense fallback={<TabFallback />}>
            <AppWelcomeView
              privacyAccepted={privacyAccepted}
              onAcceptPrivacy={() => {
                safeSetLocal(APP_PRIVACY_KEY, '1');
                setPrivacyAccepted(true);
              }}
              onJoinWithCode={(code) =>
                navigate({ name: 'join', mode: 'join', code }, `/join?code=${encodeURIComponent(code)}`)
              }
              onJoin={() => navigate({ name: 'join', mode: 'join', code: '' }, '/join')}
              onCreate={() => navigate({ name: 'join', mode: 'create', code: '' }, '/join?mode=create')}
              onTryDemo={handleTryDemo}
              onOpenAuth={() => setShowAuth(true)}
              onOpenAccount={() => setShowAccount(true)}
              onOpenRecover={() => navigate({ name: 'fix-access', initialTab: 'code' }, '/fix-access?tab=code')}
              onOpenPrivacy={() => navigate({ name: 'privacy' }, '/privacy')}
              onOpenTerms={() => navigate({ name: 'terms' }, '/terms')}
              userEmail={userEmail}
              authBanner={authBanner}
              onDismissAuthBanner={() => setAuthBanner(null)}
              myClasses={myClasses}
              savedProfiles={savedProfiles}
              onOpenClass={(cid) => {
                setTab('home');
                safeSetLocal(LAST_CLASS_KEY, cid);
                navigate({ name: 'class', classId: cid }, `/c/${cid}`);
              }}
              onSwitchSavedProfile={handleSwitchSavedProfile}
              busyDemo={busyDemo}
            />
          </Suspense>
          {authModalEl}
          {accountModalEl}
          {toastEl}
        </>
      );
    }
    return (
      <>
        <a href="#main-content" className="cp-skip-link">Skip to content</a>
        <LandingView
          savedProfiles={savedProfiles}
          userEmail={userEmail}
          isAdmin={isAdminOwner}
          onOpenAdmin={() => navigate({ name: 'admin' }, ADMIN_SECRET_PATH)}
          authBanner={authBanner}
          onDismissAuthBanner={() => setAuthBanner(null)}
          myClasses={myClasses}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          onOpenAuth={() => setShowAuth(true)}
          onOpenAccount={() => setShowAccount(true)}
          onOpenRecoveryCode={() => navigate({ name: 'fix-access', initialTab: 'code' }, '/fix-access?tab=code')}
          onSignOut={() => void handleSignOut()}
          busyDemo={busyDemo}
          onCreate={() => navigate({ name: 'join', mode: 'create', code: '' }, '/join?mode=create')}
          onJoin={() => navigate({ name: 'join', mode: 'join', code: '' }, '/join')}
          onJoinWithCode={(code) =>
            navigate(
              { name: 'join', mode: 'join', code },
              `/join?code=${encodeURIComponent(code)}`,
            )
          }
          onTryDemo={handleTryDemo}
          onOpenClass={(cid) => {
            setTab('home');
            navigate({ name: 'class', classId: cid }, `/c/${cid}`);
          }}
          onResume={(p) => {
            void handleSwitchSavedProfile(p);
          }}
          onOpenPrivacy={() => navigate({ name: 'privacy' }, '/privacy')}
          onOpenTerms={() => navigate({ name: 'terms' }, '/terms')}
          onOpenFeedback={() => setShowFeedback(true)}
          onOpenChangelog={() => setShowChangelog(true)}
          onToast={showToast}
        />
        {authModalEl}
        {accountModalEl}
        <FeedbackSheet open={showFeedback} onClose={() => setShowFeedback(false)} classId={null} userId={userId} />
        <ChangelogSheet open={showChangelog} onClose={() => setShowChangelog(false)} />
        {toastEl}
      </>
    );
  }

  if (route.name === 'join') {
    return (
      <>
        <a href="#main-content" className="cp-skip-link">Skip to content</a>
        <JoinCreateView
          initialMode={route.mode}
          prefillCode={route.code}
          savedProfiles={savedProfiles}
          onBack={() => navigate({ name: 'landing' }, '/')}
          onOpenRecover={() => navigate({ name: 'fix-access', initialTab: 'code' }, '/fix-access?tab=code')}
          onSwitchSavedProfile={handleSwitchSavedProfile}
          onSuccess={async (info) => {
            setUserId(info.userId);
            const sb = getSupabase();
            const session = sb ? (await sb.auth.getSession()).data.session : null;
            saveLocalProfile({
              id: info.userId,
              userId: info.userId,
              displayName: info.displayName,
              avatarEmoji: info.emoji,
              lastClassId: info.classId,
              lastClassName: info.className,
              accessToken: session?.access_token ?? '',
              refreshToken: session?.refresh_token ?? '',
              updatedAt: Date.now(),
            });
            setSavedProfiles(listSavedProfiles());
            bumpEpoch();
            if (info.createdCode) setCreatedBanner(info.createdCode);
            setTab('home');
            navigate({ name: 'class', classId: info.classId }, `/c/${info.classId}`);
          }}
        />
        {toastEl}
      </>
    );
  }

  if (route.name === 'fix-access') {
    return (
      <>
        <a href="#main-content" className="cp-skip-link">Skip to content</a>
        <FixAccessView
          reason={route.reason}
          initialTab={route.initialTab ?? 'code'}
          onBack={() => navigate({ name: 'landing' }, '/')}
          onRecovered={(uid, msg) => {
            setUserId(uid);
            bumpEpoch();
            showToast(msg);
            navigate({ name: 'landing' }, '/');
          }}
          onContinueFresh={() => navigate({ name: 'join', mode: 'join', code: '' }, '/join')}
        />
        {toastEl}
      </>
    );
  }

  if (route.name === 'privacy') {
    return <PrivacyView onBack={() => navigate({ name: 'landing' }, '/')} />;
  }
  if (route.name === 'terms') {
    return <TermsView onBack={() => navigate({ name: 'landing' }, '/')} />;
  }
  if (route.name === 'admin') {
    return (
      <>
        <a href="#main-content" className="cp-skip-link">Skip to content</a>
        <Suspense fallback={<TabFallback />}>
          <AdminPanelView
            authReady={authReady}
            userEmail={userEmail}
            isAdminVerified={isAdminVerified}
            theme={theme}
            onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            onOpenAuth={() => setShowAuth(true)}
            onBackHome={() => navigate({ name: 'landing' }, '/')}
            onOpenClass={(cid) => {
              setTab('home');
              navigate({ name: 'class', classId: cid }, `/c/${cid}`);
            }}
            onToast={showToast}
          />
        </Suspense>
        {authModalEl}
        {toastEl}
      </>
    );
  }

  if (route.name === 'not-found') {
    return (
      <main id="main-content" className="flex min-h-dvh items-center justify-center p-4">
        <div className="cp-card-elevated max-w-md space-y-4 p-7 text-center" style={{ borderRadius: '32px 24px 32px 24px' }}>
          <span className="cp-pill mx-auto">404 · Page not found</span>
          <h1 className="text-2xl font-black tracking-tight">Oops! Wrong classroom door.</h1>
          <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
            We couldn’t find <code className="rounded px-1.5 py-0.5 text-xs" style={{ background: 'var(--cp-surface-alt)' }}>{route.path}</code>. Let’s get you back to your desk!
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button type="button" onClick={() => navigate({ name: 'landing' }, '/')} className="cp-btn cp-btn-primary">
              Go home
            </button>
            <button type="button" onClick={() => navigate({ name: 'join', mode: 'join', code: '' }, '/join')} className="cp-btn cp-btn-secondary">
              Join a class
            </button>
          </div>
        </div>
        {toastEl}
      </main>
    );
  }

  if (route.name === 'poster') {
    const fallbackName =
      snapshot?.classRecord.id === route.classId
        ? snapshot.classRecord.name
        : savedProfiles.find((p) => p.lastClassId === route.classId)?.lastClassName ?? 'ClassPulse';
    if (loadingClass && !snapshot) {
      return (
        <main id="main-content" className="flex min-h-dvh items-center justify-center p-4">
          <div className="cp-card w-full max-w-md space-y-3 p-6" aria-busy="true">
            <div className="cp-skeleton h-8 w-2/3" />
            <div className="cp-skeleton h-48 w-full" />
            <div className="cp-skeleton h-10 w-1/2" />
          </div>
        </main>
      );
    }
    return (
      <Suspense fallback={<TabFallback />}>
        <PosterView
          className={fallbackName}
          joinCode={route.code ?? posterCode}
          onBack={() => navigate({ name: 'class', classId: route.classId }, `/c/${route.classId}`)}
        />
      </Suspense>
    );
  }

  if (route.name === 'teacher' && snapshot) {
    return (
      <Suspense fallback={<TabFallback />}>
        <TeacherQuickView
          snapshot={snapshot}
          clock={clock}
          onBack={() => navigate({ name: 'class', classId: route.classId }, `/c/${route.classId}`)}
        />
      </Suspense>
    );
  }

  // Class Workspace Shell (/c/:classId)
  const canEdit = Boolean(
    snapshot && (snapshot.classRecord.my_role === 'creator' || snapshot.classRecord.my_role === 'teacher'),
  );
  const readOnly = Boolean(
    isLocalPreview ||
      snapshot?.classRecord.is_showcase ||
      snapshot?.classRecord.archived_at ||
      !online,
  );

  const navItems: { id: JumpTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t('navHome'), icon: Home },
    { id: 'timetable', label: t('navTimetable'), icon: CalendarClock },
    { id: 'radar', label: t('navRadar'), icon: BookOpen },
    { id: 'notes', label: t('navNotes'), icon: FileText },
  ];

  return (
    <div className="flex min-h-dvh flex-col pb-[calc(5.75rem+env(safe-area-inset-bottom))]">
      <a href="#main-content" className="cp-skip-link">Skip to content</a>

      {/* Frosted Sticky App Bar (zero-blur crisp mobile glass + safe-area top) */}
      <header
        className="no-print cp-glass sticky top-0 z-30 border-b px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-4"
        style={{ borderColor: 'var(--cp-border)' }}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (isAppMode) setShowClassSwitcher(true);
                else navigate({ name: 'landing' }, '/');
              }}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center transition active:scale-95"
              aria-label={isAppMode ? 'Open class switcher' : 'Back to ClassPulse home'}
            >
              <img src="/logo-mark.webp" alt="" width={40} height={40} decoding="async" className="h-10 w-10 object-contain drop-shadow-sm" />
            </button>
            <div className="min-w-0">
              {myClasses.length > 1 || isAppMode || savedProfiles.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setShowClassSwitcher(true)}
                  className="flex max-w-full items-center gap-1 rounded-lg px-1 py-0.5 text-left transition active:scale-[0.98]"
                  aria-label="Switch class or student"
                >
                  <h1 className="truncate text-sm font-bold leading-tight sm:text-base">
                    {snapshot?.classRecord.name ?? 'Loading class...'}
                  </h1>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                </button>
              ) : (
                <h1 className="truncate text-sm font-bold leading-tight sm:text-base">
                  {snapshot?.classRecord.name ?? 'Loading class...'}
                </h1>
              )}
              <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                <span>{snapshot?.classRecord.my_avatar_emoji ?? '🎓'} {snapshot?.classRecord.my_display_name ?? ''}</span>
                {snapshot?.classRecord.my_role && <span>· {snapshot.classRecord.my_role}</span>}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {isAdminOwner && (
              <button
                type="button"
                onClick={() => navigate({ name: 'admin' }, ADMIN_SECRET_PATH)}
                className="inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-extrabold text-white"
                style={{ background: 'var(--cp-grad-brand)' }}
                aria-label="Open owner admin panel"
                title="Admin Panel"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}
            {snapshot && (
              <button
                type="button"
                onClick={() => openAiTask('chat')}
                className="inline-flex h-9 items-center gap-1 rounded-full border px-2.5 text-xs font-bold"
                style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-grad-soft)', color: 'var(--cp-copper-strong)' }}
                aria-label="Open ClassBrain AI Chat & helper"
                title="ClassBrain AI Chat & Scanner"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">AI</span>
              </button>
            )}
            {snapshot && (
              <button
                type="button"
                onClick={() => setShowSearch(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border"
                style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
                aria-label="Quick Search (Cmd+K)"
                title="Search (⌘K)"
              >
                <Search className="h-4 w-4" />
              </button>
            )}
            {!isInsideApk && (
              <button
                type="button"
                onClick={() => setShowApkSheet(true)}
                className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition active:scale-95"
                style={{
                  borderColor: 'color-mix(in srgb, var(--cp-success) 55%, var(--cp-border))',
                  background: 'var(--cp-success-soft)',
                  color: 'var(--cp-success)',
                }}
                aria-label="Download Android app"
                title="Get Android App (APK)"
              >
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                <span
                  className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--cp-surface)]"
                  style={{ background: 'var(--cp-copper-strong)' }}
                  aria-hidden="true"
                />
              </button>
            )}
            <ConnectionChip status={realtimeStatus} staleTime={clock.isStale} />
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border"
              style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
              aria-label={`Switch to ${theme === 'dark' ? 'Paper light' : 'Ink dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Banners */}
      <div className="mx-auto w-full max-w-4xl space-y-2 px-3.5 pt-3 sm:px-6">
        {authBanner && (
          <div
            className="flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-xs font-bold"
            style={{
              background: 'var(--cp-success-soft)',
              borderColor: 'color-mix(in srgb, var(--cp-success) 38%, transparent)',
              color: 'var(--cp-success)',
            }}
            role="status"
          >
            <span className="min-w-0 break-all">✓ {authBanner}</span>
            <button type="button" onClick={() => setAuthBanner(null)} className="shrink-0 underline">OK</button>
          </div>
        )}
        {createdBanner && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-sm" style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}>
            <span>
              Class ready! Share join code: <strong className="font-mono tracking-widest">{createdBanner}</strong>
            </span>
            <button type="button" onClick={() => setCreatedBanner(null)} className="text-xs font-bold underline">Dismiss</button>
          </div>
        )}
        {snapshot?.classRecord.is_showcase && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs" style={{ background: 'var(--cp-gold-soft)', borderColor: 'color-mix(in srgb, var(--cp-gold) 45%, var(--cp-border))' }}>
            <span>
              <strong>{isLocalPreview ? 'Preview showcase:' : 'Showcase demo (read-only):'}</strong>{' '}
              {isLocalPreview
                ? 'Enable anonymous sign-ins in Supabase Dashboard for live cloud sync.'
                : 'Make it yours to edit a private 24h sandbox.'}
            </span>
            <button type="button" onClick={handleCloneSandbox} className="font-bold underline" style={{ color: 'var(--cp-copper-strong)' }}>
              {t('makeItYours')}
            </button>
          </div>
        )}
        {snapshot?.classRecord.archived_at && (
          <div className="rounded-xl p-3 text-xs font-semibold" style={{ background: 'var(--cp-surface-alt)', color: 'var(--cp-muted)' }}>
            This class session is archived (read-only).
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 px-3.5 py-4 sm:px-6">
        {loadingClass && !snapshot ? (
          <div className="space-y-3" aria-busy="true">
            <div className="cp-skeleton h-36 w-full" />
            <div className="cp-skeleton h-20 w-full" />
            <div className="cp-skeleton h-20 w-full" />
          </div>
        ) : loadError && !snapshot ? (
          <div className="cp-card space-y-3 p-6 text-center">
            <p className="font-semibold" style={{ color: 'var(--cp-danger)' }}>{loadError}</p>
            <div className="flex justify-center gap-2">
              <button type="button" onClick={() => navigate({ name: 'join', mode: 'join', code: '' }, '/join')} className="cp-btn cp-btn-primary">
                Join a class
              </button>
              <button type="button" onClick={() => navigate({ name: 'landing' }, '/')} className="cp-btn cp-btn-secondary">
                Home
              </button>
            </div>
          </div>
        ) : snapshot ? (
          <>
            {tab === 'home' && (
              <HomeTab
                snapshot={snapshot}
                clock={clock}
                canEdit={canEdit && !readOnly}
                joinCode={classJoinCode}
                onOpenTimetable={() => setTab('timetable')}
                onOpenRadar={() => setTab('radar')}
                onOpenNotes={() => setTab('notes')}
                onOpenQuiz={() => setTab('quiz')}
                onOpenBag={() => setTab('bag')}
                onOpenAbsent={() => setShowAbsent(true)}
                onOpenChat={() => setTab('hub')}
                onOpenAiChat={() => openAiTask('chat')}
                onOpenPdfQuiz={() => setShowPdfQuiz(true)}
                onOpenFocus={() => setTab('focus')}
                onOpenDigest={() => setTab('digest')}
                onOpenSearch={() => setShowSearch(true)}
                onCloneSandbox={handleCloneSandbox}
                onToast={showToast}
              />
            )}
            <Suspense fallback={<TabFallback />}>
              {tab === 'bag' && (
                <BagPackerTab snapshot={snapshot} clock={clock} onToast={showToast} />
              )}
              {tab === 'timetable' && (
                <TimetableTab
                  snapshot={snapshot}
                  clock={clock}
                  userId={userId}
                  canEdit={canEdit}
                  readOnly={readOnly}
                  onRefresh={() => refreshClass(snapshot.classRecord.id, userId)}
                  onOfferUndo={offerUndo}
                  onOpenAiScan={() => openAiTask('parse_timetable')}
                  onToast={showToast}
                />
              )}
              {tab === 'radar' && (
                <RadarTab
                  snapshot={snapshot}
                  clock={clock}
                  userId={userId}
                  canModerate={canEdit}
                  readOnly={readOnly}
                  onRefresh={() => refreshClass(snapshot.classRecord.id, userId)}
                  onOfferUndo={offerUndo}
                  onOpenAiDatesheet={() => openAiTask('parse_datesheet')}
                  onToast={showToast}
                />
              )}
              {tab === 'notes' && (
                <NotesNoticesTab
                  snapshot={snapshot}
                  userId={userId}
                  canEdit={canEdit}
                  readOnly={readOnly}
                  onRefresh={() => refreshClass(snapshot.classRecord.id, userId)}
                  onOfferUndo={offerUndo}
                  onOpenAiScan={(nextTask) => openAiTask(nextTask)}
                  onToast={showToast}
                />
              )}
              {tab === 'board' && (
                <BoardTab
                  snapshot={snapshot}
                  userId={userId}
                  canEdit={canEdit}
                  readOnly={readOnly}
                  onRefresh={() => refreshClass(snapshot.classRecord.id, userId)}
                  onOpenAiDatesheet={() => openAiTask('parse_datesheet')}
                  onToast={showToast}
                />
              )}
              {tab === 'hub' && (
                <GroupDoubtsTab
                  snapshot={snapshot}
                  clock={clock}
                  userId={userId}
                  canModerate={canEdit}
                  readOnly={readOnly}
                  onAskAi={(prefill) => openAiTask('chat', prefill)}
                  onToast={showToast}
                />
              )}
              {tab === 'quiz' && (
                <QuizTab
                  snapshot={snapshot}
                  userId={userId}
                  canModerate={canEdit}
                  readOnly={readOnly}
                  onRefresh={() => refreshClass(snapshot.classRecord.id, userId)}
                  onOpenPdfQuiz={() => setShowPdfQuiz(true)}
                  onToast={showToast}
                />
              )}
              {tab === 'focus' && (
                <FocusTab snapshot={snapshot} onToast={showToast} />
              )}
              {tab === 'digest' && (
                <DigestTab
                  snapshot={snapshot}
                  clock={clock}
                  canEdit={canEdit && !readOnly}
                  joinCode={classJoinCode}
                  onToast={showToast}
                />
              )}
              {tab === 'settings' && (
                <SettingsTab
                  snapshot={snapshot}
                  userId={userId}
                  userEmail={userEmail}
                  realtimeStatus={realtimeStatus}
                  theme={theme}
                  onSetTheme={setTheme}
                  textScale={textScale}
                  onSetTextScale={setTextScale}
                  readingComfort={readingComfort}
                  onSetReadingComfort={setReadingComfort}
                  reduceMotion={reduceMotion}
                  onSetReduceMotion={setReduceMotion}
                  dataSaverOverride={dataSaverPref}
                  onSetDataSaverOverride={setDataSaverPref}
                  savedProfiles={savedProfiles}
                  onOpenPoster={(code) => {
                    setPosterCode(code);
                    navigate({ name: 'poster', classId: snapshot.classRecord.id, code }, `/poster/${snapshot.classRecord.id}${code ? `?code=${code}` : ''}`);
                  }}
                  onOpenTeacher={() => navigate({ name: 'teacher', classId: snapshot.classRecord.id }, `/teacher/${snapshot.classRecord.id}`)}
                  onOpenPrivacy={() => navigate({ name: 'privacy' }, '/privacy')}
                  onOpenFeedback={() => setShowFeedback(true)}
                  onRefresh={() => refreshClass(snapshot.classRecord.id, userId)}
                  onSwitchProfile={() => navigate({ name: 'join', mode: 'join', code: '' }, '/join')}
                  onSwitchSavedProfile={handleSwitchSavedProfile}
                  onForgetSavedProfile={handleForgetSavedProfile}
                  onDeletedMyData={() => void handleDeletedMyData()}
                  onLeftOrDestroyed={(classId, msg) => {
                    clearUndo();
                    if (safeGetLocal(LAST_CLASS_KEY) === classId) {
                      safeRemoveLocal(LAST_CLASS_KEY);
                    }
                    setMyClasses((prev) => prev.filter((c) => c.id !== classId));
                    for (const p of listSavedProfiles()) {
                      if (p.lastClassId === classId) removeLocalProfile(p.id);
                    }
                    setSavedProfiles(listSavedProfiles());
                    setSnapshot(null);
                    setTab('home');
                    showToast(msg);
                    navigate({ name: 'landing' }, '/');
                  }}
                  onToast={showToast}
                />
              )}
            </Suspense>
          </>
        ) : null}
      </main>

      {/* Bottom Navigation Bar — plush soft clay dock (zero-blur crisp mobile glass, un-clipped labels) */}
      <nav
        className="no-print cp-glass fixed bottom-0 left-0 right-0 z-30 rounded-t-[26px] border-t px-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2 sm:rounded-t-[30px] sm:px-3"
        style={{
          borderColor: 'var(--cp-border)',
          boxShadow: '0 -10px 26px rgba(67,76,122,0.12)',
        }}
        aria-label="Class navigation"
      >
        <div className="mx-auto grid max-w-4xl grid-cols-5 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="flex min-h-[48px] min-w-0 flex-col items-center justify-center rounded-[18px] px-1 text-[10px] font-bold transition sm:text-[11px]"
                style={{
                  color: active ? 'var(--cp-copper-strong)' : 'var(--cp-muted)',
                  background: active ? 'var(--cp-grad-soft)' : 'transparent',
                  boxShadow: active ? 'var(--cp-shadow-inset)' : 'none',
                }}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="mb-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowMoreSheet(true)}
            className="flex min-h-[48px] min-w-0 flex-col items-center justify-center rounded-[18px] px-1 text-[10px] font-bold transition sm:text-[11px]"
            style={{
              color: ['bag', 'hub', 'board', 'quiz', 'focus', 'digest', 'settings'].includes(tab) ? 'var(--cp-copper-strong)' : 'var(--cp-muted)',
              background: ['bag', 'hub', 'board', 'quiz', 'focus', 'digest', 'settings'].includes(tab) ? 'var(--cp-grad-soft)' : 'transparent',
              boxShadow: ['bag', 'hub', 'board', 'quiz', 'focus', 'digest', 'settings'].includes(tab) ? 'var(--cp-shadow-inset)' : 'none',
            }}
          >
            <LayoutGrid className="mb-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">{t('navMore')}</span>
          </button>
        </div>
      </nav>

      {/* More Studio Sheet — real-life student tools front & center, Pomodoro tucked safely here */}
      <ModalSheet open={showMoreSheet} title="Study & Class Tools" onClose={() => setShowMoreSheet(false)}>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setTab('bag');
              setShowMoreSheet(false);
            }}
            className="cp-card cp-card-interactive flex flex-col items-start gap-1.5 p-4 text-left"
          >
            <Backpack className="h-5 w-5" style={{ color: 'var(--cp-gold)' }} />
            <span className="font-bold">Bag Packer</span>
            <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>Tomorrow&apos;s books &amp; gear</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMoreSheet(false);
              setShowAbsent(true);
            }}
            className="cp-card cp-card-interactive flex flex-col items-start gap-1.5 p-4 text-left"
          >
            <HeartHandshake className="h-5 w-5" style={{ color: 'var(--cp-danger)' }} />
            <span className="font-bold">I Was Absent</span>
            <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>1-tap catch-up packet</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('hub');
              setShowMoreSheet(false);
            }}
            className="cp-card cp-card-interactive flex flex-col items-start gap-1.5 p-4 text-left"
          >
            <MessageCircle className="h-5 w-5" style={{ color: 'var(--cp-gold)' }} />
            <span className="font-bold">Class Chat &amp; Doubts</span>
            <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>Channels, tasks &amp; anon doubts</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMoreSheet(false);
              setShowPdfQuiz(true);
            }}
            className="cp-card cp-card-interactive flex flex-col items-start gap-1.5 p-4 text-left"
          >
            <FileText className="h-5 w-5" style={{ color: 'var(--cp-success)' }} />
            <span className="font-bold">PDF → Quiz</span>
            <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>Offline or AI practice set</span>
          </button>
          {([
            { id: 'quiz', label: 'Quiz & Audio', desc: '3D cards + bus ride audio', icon: FlaskConical },
            { id: 'board', label: 'Board', desc: 'Exams & opportunities', icon: LayoutGrid },
            { id: 'digest', label: 'Digest', desc: 'Tomorrow for WhatsApp', icon: Send },
            { id: 'focus', label: 'Calm & Focus', desc: 'Box breathing + timer', icon: Timer },
            { id: 'settings', label: 'Settings', desc: 'Code, QR, access & theme', icon: Settings },
          ] as const).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setShowMoreSheet(false);
                }}
                className="cp-card cp-card-interactive flex flex-col items-start gap-1.5 p-4 text-left"
              >
                <Icon className="h-5 w-5" style={{ color: 'var(--cp-copper-strong)' }} />
                <span className="font-bold">{item.label}</span>
                <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>{item.desc}</span>
              </button>
            );
          })}
        </div>
      </ModalSheet>

      {snapshot && showAbsent && (
        <Suspense fallback={null}>
          <AbsentCatchUpModal
            open={showAbsent}
            onClose={() => setShowAbsent(false)}
            snapshot={snapshot}
            clock={clock}
            onToast={showToast}
          />
        </Suspense>
      )}

      <ModalSheet open={showClassSwitcher} title="Switch class & student" onClose={() => setShowClassSwitcher(false)}>
        <div className="space-y-3">
          {/* Account status strip */}
          <div
            className="flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
            style={{
              borderColor: userEmail
                ? 'color-mix(in srgb, var(--cp-success) 35%, transparent)'
                : 'var(--cp-border)',
              background: userEmail ? 'var(--cp-success-soft)' : 'var(--cp-surface-alt)',
            }}
          >
            <span className="min-w-0 truncate font-bold" style={{ color: userEmail ? 'var(--cp-success)' : 'var(--cp-muted)' }}>
              {userEmail ? `● Signed in: ${userEmail}` : '○ Guest session (device only)'}
            </span>
            <button
              type="button"
              onClick={() => {
                setShowClassSwitcher(false);
                if (userEmail) setShowAccount(true);
                else setShowAuth(true);
              }}
              className="shrink-0 font-extrabold underline"
              style={{ color: 'var(--cp-copper-strong)' }}
            >
              {userEmail ? 'Account' : 'Sign in'}
            </button>
          </div>
          {myClasses.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                Your classes
              </p>
              {myClasses.map((c) => {
                const active = c.id === snapshot?.classRecord.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setShowClassSwitcher(false);
                      if (!active) {
                        setTab('home');
                        safeSetLocal(LAST_CLASS_KEY, c.id);
                        navigate({ name: 'class', classId: c.id }, `/c/${c.id}`);
                      }
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left text-sm"
                    style={{
                      borderColor: active ? 'var(--cp-copper-strong)' : 'var(--cp-border)',
                      background: active ? 'var(--cp-grad-soft)' : 'var(--cp-surface-alt)',
                    }}
                  >
                    <span className="min-w-0">
                      <strong className="block truncate">{c.name}</strong>
                      <span className="block text-[11px] uppercase" style={{ color: 'var(--cp-muted)' }}>
                        {c.my_role ?? 'member'}{c.is_showcase ? ' · demo' : ''}{c.archived_at ? ' · archived' : ''}
                      </span>
                    </span>
                    {active && (
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}>
                        Active
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {savedProfiles.length > 1 && (
            <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--cp-border)' }}>
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                Switch student / sibling
              </p>
              {savedProfiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setShowClassSwitcher(false);
                    if (p.userId !== userId) void handleSwitchSavedProfile(p);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs"
                  style={{
                    borderColor: p.userId === userId ? 'var(--cp-copper-strong)' : 'var(--cp-border)',
                    background: p.userId === userId ? 'var(--cp-grad-soft)' : 'var(--cp-surface-alt)',
                  }}
                >
                  <span className="min-w-0 truncate">
                    <strong>{p.avatarEmoji} {p.displayName}</strong>
                    <span className="ml-1.5" style={{ color: 'var(--cp-muted)' }}>· {p.lastClassName}</span>
                  </span>
                  <span className="shrink-0 font-bold" style={{ color: 'var(--cp-copper-strong)' }}>
                    {p.userId === userId ? 'Active' : 'Switch →'}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowClassSwitcher(false);
                navigate({ name: 'join', mode: 'join', code: '' }, '/join');
              }}
              className="cp-btn cp-btn-primary text-xs"
            >
              Join class
            </button>
            <button
              type="button"
              onClick={() => {
                setShowClassSwitcher(false);
                navigate({ name: 'join', mode: 'create', code: '' }, '/join?mode=create');
              }}
              className="cp-btn cp-btn-gold text-xs"
            >
              Create class
            </button>
          </div>
          <div className="flex items-center justify-between border-t pt-2.5 text-[11px] font-bold" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
            <button
              type="button"
              onClick={() => {
                setShowClassSwitcher(false);
                navigate({ name: 'privacy' }, '/privacy');
              }}
              className="hover:underline"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => {
                setShowClassSwitcher(false);
                void handleSignOut();
              }}
              className="hover:underline"
            >
              Sign out
            </button>
          </div>
        </div>
      </ModalSheet>

      {snapshot && showPdfQuiz && (
        <Suspense fallback={null}>
          <PdfQuestionnaireModal
            open={showPdfQuiz}
            onClose={() => setShowPdfQuiz(false)}
            snapshot={snapshot}
            userId={userId}
            readOnly={readOnly}
            onRefresh={() => refreshClass(snapshot.classRecord.id, userId)}
            onToast={showToast}
          />
        </Suspense>
      )}

      {snapshot && showAi && (
        <Suspense fallback={null}>
          <ClassBrainModal
            open={showAi}
            onClose={() => setShowAi(false)}
            snapshot={snapshot}
            clock={clock}
            userId={userId}
            canEdit={canEdit}
            readOnly={readOnly}
            initialTask={aiInitialTask}
            initialPrompt={aiInitialPrompt}
            onRefresh={() => refreshClass(snapshot.classRecord.id, userId)}
            onToast={showToast}
          />
        </Suspense>
      )}

      {snapshot && (
        <CommandSearch
          open={showSearch}
          onClose={() => setShowSearch(false)}
          snapshot={snapshot}
          onJump={(nextTab) => setTab(nextTab)}
        />
      )}

      <ModalSheet
        open={showApkSheet}
        title="Get the ClassPulse App"
        onClose={() => setShowApkSheet(false)}
      >
        <div className="space-y-4 text-sm">
          <p style={{ color: 'var(--cp-muted)' }}>
            Install ClassPulse directly on Android for instant home-screen access, faster offline timetable loading, and smoother daily WhatsApp Digest sharing.
          </p>
          <a
            href={APK_DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="cp-btn cp-btn-primary w-full justify-center gap-2"
            onClick={() => setShowApkSheet(false)}
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Download Android APK
          </a>
          <p className="text-center text-[11px]" style={{ color: 'var(--cp-muted)' }}>
            Free · Zero ads · Zero trackers · No Play Store needed
          </p>
        </div>
      </ModalSheet>

      {authModalEl}

      <FeedbackSheet
        open={showFeedback}
        onClose={() => setShowFeedback(false)}
        classId={snapshot?.classRecord.id ?? null}
        userId={userId}
      />

      {accountModalEl}
      {toastEl}
    </div>
  );
}
