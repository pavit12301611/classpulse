import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function luminance(hex: string): number {
  const clean = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => {
    const v = parseInt(clean.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
}

function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1! + 0.05) / (l2! + 0.05);
}

function extractThemeVars(css: string, blockMarker: string): Record<string, string> {
  const idx = css.indexOf(blockMarker);
  expect(idx).toBeGreaterThanOrEqual(0);
  const blockEnd = css.indexOf('}', idx);
  const block = css.slice(idx, blockEnd);
  const vars: Record<string, string> = {};
  for (const m of block.matchAll(/(--cp-[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)) {
    vars[m[1]!] = m[2]!;
  }
  return vars;
}

describe('design system WCAG AA contrast & SEO/PWA contract', () => {
  const css = readFileSync(resolve('src/index.css'), 'utf8');
  const light = extractThemeVars(css, '[data-theme="light"]');
  const dark = extractThemeVars(css, '[data-theme="dark"]');

  it('passes WCAG AA (>= 4.5:1) on light theme core & accent pairs', () => {
    expect(contrastRatio(light['--cp-ink']!, light['--cp-bg']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--cp-muted']!, light['--cp-bg']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--cp-ink']!, light['--cp-surface']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--cp-muted']!, light['--cp-surface']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--cp-copper-strong']!, light['--cp-surface']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--cp-on-accent']!, light['--cp-copper']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--cp-on-accent']!, light['--cp-copper-strong']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--cp-success']!, light['--cp-success-soft']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--cp-danger']!, light['--cp-danger-soft']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light['--cp-gold']!, light['--cp-surface']!)).toBeGreaterThanOrEqual(4.5);
  });

  it('passes WCAG AA (>= 4.5:1) on dark theme core & accent pairs', () => {
    expect(contrastRatio(dark['--cp-ink']!, dark['--cp-bg']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark['--cp-muted']!, dark['--cp-bg']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark['--cp-ink']!, dark['--cp-surface']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark['--cp-muted']!, dark['--cp-surface']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark['--cp-copper-strong']!, dark['--cp-surface']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark['--cp-gold']!, dark['--cp-surface']!)).toBeGreaterThanOrEqual(4.5);
    // Gradient brand start (#5B5EEB) & end (#4338CA) with on-accent
    expect(contrastRatio(dark['--cp-on-accent']!, '#5B5EEB')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark['--cp-on-accent']!, '#4338CA')).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps index.html bootstrap storage keys synced with app state & SEO tags present', () => {
    const html = readFileSync(resolve('index.html'), 'utf8');
    expect(html).toContain("cp_theme_v5");
    expect(html).toContain("cp_text_scale");
    expect(html).toContain("cp.v1.lang");
    expect(html).toContain('rel="canonical"');
    expect(html).toContain('property="og:image"');
    expect(html).toContain('name="twitter:card"');
    expect(html).toContain('apple-touch-icon.png');
  });

  it('keeps robots.txt, sitemap.xml, and manifest icons valid', () => {
    const robots = readFileSync(resolve('public/robots.txt'), 'utf8');
    expect(robots).toContain('Disallow: /c/');
    expect(robots).toContain('Disallow: /fix-access');
    expect(robots).toContain('Sitemap:');

    const sitemap = readFileSync(resolve('public/sitemap.xml'), 'utf8');
    expect(sitemap).toContain('<loc>https://classpulse-blond.vercel.app/</loc>');
    expect(sitemap).not.toContain('/c/');

    const manifest = JSON.parse(readFileSync(resolve('public/manifest.webmanifest'), 'utf8')) as {
      icons: Array<{ sizes: string; purpose?: string }>;
    };
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  });

  it('keeps ModalSheet rendered via createPortal to avoid parent transform offset bugs', () => {
    const sheets = readFileSync(resolve('src/components/Sheets.tsx'), 'utf8');
    expect(sheets).toContain('createPortal(');
    expect(sheets).toContain('document.body');
    expect(sheets).toContain('sm:items-center');
    expect(sheets).toContain('items-end justify-center');
  });

  it('enforces destroy_class & leave_class security invariants in SQL migration and UI', () => {
    const sql = readFileSync(resolve('supabase/migrations/20261220110000_destroy_and_leave_class.sql'), 'utf8');
    expect(sql).toContain('security definer');
    expect(sql).toContain('is_showcase_class(p_class_id)');
    expect(sql).toContain('is_class_creator(p_class_id)');
    expect(sql).toContain('revoke all on function public.destroy_class(uuid, text) from public, anon;');
    expect(sql).toContain('revoke all on function public.leave_class(uuid) from public, anon;');

    const settings = readFileSync(resolve('src/components/class/SettingsTab.tsx'), 'utf8');
    expect(settings).toContain('destroyClassRpc');
    expect(settings).toContain('leaveClassRpc');
    expect(settings).toContain('Destroy class permanently');
  });

  it('keeps LandingView quick-join code input and zero hardcoded white ink', () => {
    const landing = readFileSync(resolve('src/views/LandingView.tsx'), 'utf8');
    expect(landing).toContain('Enter class code');
    expect(landing).toContain('onJoinWithCode');
    expect(landing).not.toContain("color: '#fff'");
  });

  it('wires real shared-phone sibling profile switching, 5m undo, self-service data deletion, and honest Teacher view', () => {
    const auth = readFileSync(resolve('src/lib/auth.ts'), 'utf8');
    expect(auth).toContain('switchToLocalProfile');
    expect(auth).toContain('enqueueProfileSwitch');
    expect(auth).toContain('sb.auth.setSession');
    expect(auth).toContain('broadcastProfileSwitched');

    const join = readFileSync(resolve('src/views/JoinView.tsx'), 'utf8');
    expect(join).toContain('onSwitchSavedProfile');

    const settings = readFileSync(resolve('src/components/class/SettingsTab.tsx'), 'utf8');
    expect(settings).toContain('onSwitchSavedProfile');
    expect(settings).toContain('deleteMyAccountDataRpc');
    expect(settings).toContain('Delete my personal data');

    const delSql = readFileSync(resolve('supabase/migrations/20261220120000_delete_my_account_data.sql'), 'utf8');
    expect(delSql).toContain('security definer');
    expect(delSql).toContain('revoke all on function public.delete_my_account_data() from public, anon;');
    expect(delSql).toContain("cm.role = 'creator'");

    const app = readFileSync(resolve('src/App.tsx'), 'utf8');
    expect(app).toContain('Undo (5m)');
    expect(app).toContain('handleSwitchSavedProfile');

    const teacher = readFileSync(resolve('src/views/TeacherPosterViews.tsx'), 'utf8');
    expect(teacher).toContain('Members only');
    expect(teacher).toContain('Protected by class RLS');
  });

  it('ships real Android APK project, signing workflow, and compact App button hidden inside APK', () => {
    const manifest = readFileSync(resolve('android/app/src/main/AndroidManifest.xml'), 'utf8');
    expect(manifest).toContain('android:usesCleartextTraffic="false"');
    expect(manifest).toContain('android:allowBackup="false"');

    const activity = readFileSync(resolve('android/app/src/main/java/app/classpulse/school/MainActivity.java'), 'utf8');
    expect(activity).toContain('ClassPulseAPK/');
    expect(activity).toContain('onShowFileChooser');
    expect(activity).toContain('MIXED_CONTENT_NEVER_ALLOW');

    const landing = readFileSync(resolve('src/views/LandingView.tsx'), 'utf8');
    expect(landing).toContain('>App</span>');
    expect(landing).toContain('aria-label="Download Android app"');
    expect(landing).toContain("includes('ClassPulseAPK')");
    expect(landing).toContain('releases/latest/download/ClassPulse.apk');
    expect(landing).not.toContain('cp-clay-pill cp-glass flex items-center justify-between gap-2 rounded-full');
  });

  it('prevents mobile GPU lag regressions (no background-attachment: fixed, no blur-3xl, no unconditional mobile backdrop-blur)', () => {
    expect(css).not.toContain('background-attachment: fixed');
    expect(css).toContain('touch-action: manipulation');
    expect(css).toContain('content-visibility: auto');

    const landing = readFileSync(resolve('src/views/LandingView.tsx'), 'utf8');
    expect(landing).not.toContain('blur-3xl');
    expect(landing).not.toContain('backdrop-blur-');

    const app = readFileSync(resolve('src/App.tsx'), 'utf8');
    expect(app).not.toContain('backdrop-blur-');

    const sheets = readFileSync(resolve('src/components/Sheets.tsx'), 'utf8');
    expect(sheets).toContain('cp-modal-backdrop');
    expect(sheets).not.toContain('backdropFilter');
  });

  it('implements true native App Mode onboarding (Privacy confirm -> Join/Create -> auto-open last class -> switcher)', () => {
    const activity = readFileSync(resolve('android/app/src/main/java/app/classpulse/school/MainActivity.java'), 'utf8');
    expect(activity).toContain('?app=1');
    expect(activity).toContain('OVER_SCROLL_NEVER');

    const welcome = readFileSync(resolve('src/views/AppWelcomeView.tsx'), 'utf8');
    expect(welcome).toContain('Read full Privacy Policy');
    expect(welcome).toContain('Join a class');
    expect(welcome).toContain('Create a new class');

    const app = readFileSync(resolve('src/App.tsx'), 'utf8');
    expect(app).toContain('cp.v1.appPrivacyAccepted');
    expect(app).toContain('cp.v1.lastActiveClassId');
    expect(app).toContain('AppWelcomeView');
    expect(app).toContain('Switch class & student');
  });

  it('wires native APK Google OAuth deep-link handoff and responsive mobile framing', () => {
    const manifest = readFileSync(resolve('android/app/src/main/AndroidManifest.xml'), 'utf8');
    expect(manifest).toContain('android:launchMode="singleTask"');
    expect(manifest).toContain('android:scheme="classpulse"');
    expect(manifest).toContain('android:host="auth"');

    const activity = readFileSync(resolve('android/app/src/main/java/app/classpulse/school/MainActivity.java'), 'utf8');
    expect(activity).toContain('/auth/v1/authorize');
    expect(activity).toContain('mapAuthCallbackToWebUrl');

    const auth = readFileSync(resolve('src/lib/auth.ts'), 'utf8');
    expect(auth).toContain('classpulse://auth/callback');
    expect(auth).toContain('skipBrowserRedirect: true');

    const css = readFileSync(resolve('src/index.css'), 'utf8');
    expect(css).toContain('.cp-grid-frame');
    expect(css).toContain('.cp-grid-cell');

    const webManifest = readFileSync(resolve('public/manifest.webmanifest'), 'utf8');
    expect(webManifest).toContain('"start_url": "/?app=1"');

    const landing = readFileSync(resolve('src/views/LandingView.tsx'), 'utf8');
    expect(landing).toContain('inline-flex min-h-[32px] gap-1 px-2 text-xs font-bold');
    expect(landing).toContain('sm:rounded-2xl');

    const sheets = readFileSync(resolve('src/components/Sheets.tsx'), 'utf8');
    expect(sheets).toContain('items-end justify-center');
  });

  it('shows sign-in confirmation, AccountModal status, visible 12-char recovery code entry, and wrapping buttons', () => {
    const account = readFileSync(resolve('src/components/AccountModal.tsx'), 'utf8');
    expect(account).toContain('Your Account');
    expect(account).toContain('Signed in');
    expect(account).toContain('Enter 12-char recovery code');

    const fixAccess = readFileSync(resolve('src/views/FixAccessView.tsx'), 'utf8');
    expect(fixAccess).toContain("initialTab = 'code'");

    const app = readFileSync(resolve('src/App.tsx'), 'utf8');
    expect(app).toContain('AccountModal');
    expect(app).toContain('Signed in as ');
    expect(app).toContain('/fix-access?tab=code');

    const landing = readFileSync(resolve('src/views/LandingView.tsx'), 'utf8');
    expect(landing).toContain('Have a 12-char recovery code?');
    expect(landing).toContain('onOpenAccount');

    const settings = readFileSync(resolve('src/components/class/SettingsTab.tsx'), 'utf8');
    expect(settings).toContain('Generate 12-char recovery code');
    expect(settings).toContain('Copy code');

    const css = readFileSync(resolve('src/index.css'), 'utf8');
    expect(css).toContain('white-space: normal;');
  });

  it('prevents ModalSheet focus stealing on every keystroke (depends only on open, uses onCloseRef)', () => {
    const sheets = readFileSync(resolve('src/components/Sheets.tsx'), 'utf8');
    expect(sheets).toContain('onCloseRef');
    expect(sheets).toContain('}, [open]);');
    expect(sheets).not.toContain('}, [open, onClose]);');
  });

  it('supports transient one-time AI image scanning without saving images to storage or DB', () => {
    const brain = readFileSync(resolve('src/components/class/ClassBrainModal.tsx'), 'utf8');
    expect(brain).toContain('prepareImageForAiOnce');
    expect(brain).toContain('clearTransientImage');
    expect(brain).toContain('NOT saved to database');
    expect(brain).toContain('parse_syllabus');
    expect(brain).toContain('parse_notices');
    expect(brain).toContain('applyTimetablePeriodsBatch');
    expect(brain).toContain('save_class_key');
    expect(brain).toContain('get_class_ai_status');
    expect(brain).toContain('Prompt — Tell AI exactly what to read &amp; add');
    expect(brain).toContain('What AI literally read');
    expect(brain).not.toContain('uploadNoteBinary');
    expect(brain).not.toContain('.storage.');

    const migration = readFileSync(resolve('supabase/migrations/20261220130000_class_shared_ai_keys.sql'), 'utf8');
    expect(migration).toContain('revoke all on table public.class_ai_keys from public, anon, authenticated;');
    expect(migration).toContain('default 1000');

    const timetable = readFileSync(resolve('src/components/class/TimetableTab.tsx'), 'utf8');
    const radar = readFileSync(resolve('src/components/class/RadarTab.tsx'), 'utf8');
    const board = readFileSync(resolve('src/components/class/BoardTab.tsx'), 'utf8');
    const notes = readFileSync(resolve('src/components/class/NotesNoticesTab.tsx'), 'utf8');
    expect(timetable).toContain('onOpenAiScan');
    expect(radar).toContain('onOpenAiDatesheet');
    expect(board).toContain('onOpenAiDatesheet');
    expect(notes).toContain('onOpenAiScan');
  });

  it('lets class creators remove unwanted non-creator members with confirmation and RLS guard', () => {
    const rls = readFileSync(resolve('supabase/migrations/20261219162100_rls_and_storage.sql'), 'utf8');
    expect(rls).toContain('create policy class_members_delete on public.class_members');
    expect(rls).toContain("public.is_class_creator(class_id) and role <> 'creator'");

    const api = readFileSync(resolve('src/lib/api.ts'), 'utf8');
    expect(api).toContain('export async function removeMember(');
    expect(api).toContain(".eq('class_id', classId)");

    const settings = readFileSync(resolve('src/components/class/SettingsTab.tsx'), 'utf8');
    expect(settings).toContain('removeMember(');
    expect(settings).toContain('Remove member?');
    expect(settings).toContain('m.role !== \'creator\'');
    expect(settings).toContain('<strong>Rotate</strong>');
  });

  it('wires safe Class Chat, multi-turn AI Chat, ephemeral PDF questionnaire studio, and calm breathing reset', () => {
    const chatSql = readFileSync(resolve('supabase/migrations/20261220140000_class_chat.sql'), 'utf8');
    expect(chatSql).toContain('grant insert (class_id, channel, reply_to_id, body) on table public.class_messages to authenticated;');
    expect(chatSql).toContain('backup_reader_select_class_messages');
    expect(chatSql).toContain('backup_reader_select_class_message_reactions');
    expect(chatSql).toContain('is_school_safe_text(new.body)');

    const chatPanel = readFileSync(resolve('src/components/class/ClassChatPanel.tsx'), 'utf8');
    expect(chatPanel).toContain('Quiet mode');
    expect(chatPanel).toContain('onAskAi');

    const brain = readFileSync(resolve('src/components/class/ClassBrainModal.tsx'), 'utf8');
    expect(brain).toContain("id: 'chat', label: 'AI Chat'");
    expect(brain).toContain('history: historyToSend');

    const pdfModal = readFileSync(resolve('src/components/class/PdfQuestionnaireModal.tsx'), 'utf8');
    expect(pdfModal).toContain('Offline (No API)');
    expect(pdfModal).toContain('With AI API');
    expect(pdfModal).toContain('never uploaded or saved');
    expect(pdfModal).not.toContain('uploadNoteBinary');

    const pdfExtract = readFileSync(resolve('src/lib/pdfExtract.ts'), 'utf8');
    expect(pdfExtract).toContain("import('pdfjs-dist')");
    expect(pdfExtract).toContain('data = null;');

    const focus = readFileSync(resolve('src/components/class/FocusTab.tsx'), 'utf8');
    expect(focus).toContain('1-Minute Calm Breath Reset');
    expect(focus).toContain('Just 10m');

    const doubtsSql = readFileSync(resolve('supabase/migrations/20261219190000_doubts_and_tasks.sql'), 'utf8');
    expect(doubtsSql).not.toContain('is_class_archived');
    expect(doubtsSql).toContain('is_class_writable(class_id)');

    const ci = readFileSync(resolve('.github/workflows/ci.yml'), 'utf8');
    expect(ci).toContain('npx playwright install --with-deps chromium');
    expect(ci).toContain('npm run test:e2e');
  });

  it('waits for authReady before App Mode auto-open or /fix-access redirect (prevents cold-open false bounce)', () => {
    const app = readFileSync(resolve('src/App.tsx'), 'utf8');
    expect(app).toContain('const [authReady, setAuthReady] = useState<boolean>(() => !getSupabase());');
    expect(app).toContain('if (!isAppMode || !privacyAccepted || !authReady || route.name !== \'landing\') return;');
    expect(app).toContain('if (userId || target === SHOWCASE_CLASS_ID)');
    expect(app).toContain('if (!authReady && !activeUserId && classId !== SHOWCASE_CLASS_ID)');
  });
});
