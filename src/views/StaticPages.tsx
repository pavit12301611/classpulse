import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { ModalSheet } from '../components/Sheets';
import { submitFeedback } from '../lib/api';
import { useI18n } from '../lib/i18n';

export function PrivacyView({ onBack }: { onBack: () => void }) {
  const { lang, setLang } = useI18n();
  const hi = lang === 'hi';

  return (
    <main id="main-content" className="cp-screen-in mx-auto min-h-dvh w-full max-w-2xl px-4 py-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {hi ? 'वापस' : 'Back'}
        </button>
        <button type="button" onClick={() => setLang(hi ? 'en' : 'hi')} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-sm">
          {hi ? 'English' : 'हिन्दी'}
        </button>
      </div>

      <article className="cp-card space-y-5 p-6 text-sm leading-relaxed">
        <h1 className="text-2xl font-bold tracking-tight">
          {hi ? 'गोपनीयता नीति (DPDP · GDPR · CIPA · CAN-SPAM)' : 'Privacy Policy (DPDP · GDPR · CIPA · CAN-SPAM)'}
        </h1>
        <p>
          {hi
            ? 'ClassPulse कम से कम व्यक्तिगत डेटा लेता है — "ज़ीरो डेटा" का झूठा दावा नहीं। यह सादे शब्दों में पारदर्शिता है (कानूनी सलाह नहीं)।'
            : 'ClassPulse collects minimum personal data by design (we do not falsely claim "zero data"). Plain-language disclosure — not formal legal advice.'}
        </p>

        <section className="space-y-2">
          <h2 className="text-base font-bold">{hi ? 'हम क्या लेते हैं' : 'What we collect'}</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>{hi ? 'ज़रूरी:' : 'Required:'}</strong> {hi ? 'निकनेम + इमोजी अवतार + एक गुमनाम यूज़र आईडी।' : 'Nickname + emoji avatar + an internal anonymous user id.'}</li>
            <li><strong>{hi ? 'वैकल्पिक:' : 'Optional:'}</strong> {hi ? 'ईमेल / Google लॉगिन (सिर्फ तभी जब आप एक्सेस सेव करें)।' : 'Email address or Google sign-in (only if you choose to sync/save access).'}</li>
            <li><strong>{hi ? 'क्लास कंटेंट:' : 'Generated:'}</strong> {hi ? 'अपलोड किए गए नोट्स, नोटिस, सुझाव और न्यूनतम एरर लॉग।' : 'Uploaded notes, notices, feedback messages, minimal error telemetry (PII stripped).'}</li>
            <li><strong>{hi ? 'कभी नहीं लेते:' : 'Never collected:'}</strong> {hi ? 'फ़ोन नंबर, जन्मतिथि/उम्र, विज्ञापन, सेशन-रीप्ले, ट्रैकर, प्रोफ़ाइलिंग या विज्ञापन कुकीज़।' : 'Phone numbers, age/birthdate, photos of people, session replay, ads, profiling analytics, or ad cookies.'}</li>
          </ul>
        </section>

        <section className="space-y-2 rounded-xl border p-4" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}>
          <h2 className="text-base font-bold">{hi ? '1. DPDP Act 2023 (भारत) — उम्र और अभिभावक अनुमति' : '1. DPDP Act 2023 (India) — Age & Parental Consent'}</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>{hi ? '18 वर्ष से कम उम्र के छात्र बिना ईमेल/लॉगिन के सिर्फ़ निकनेम + इमोजी से क्लास कोड द्वारा जुड़ सकते हैं।' : 'Students under 18 can join with a class code using only a nickname and emoji — no email, phone, or birthdate required.'}</li>
            <li>{hi ? 'वैकल्पिक Google/ईमेल अकाउंट केवल 18+ या माता-पिता / अभिभावक की अनुमति से ही बनाएँ।' : 'Optional Google or email accounts are for users aged 18+ or used with verifiable parent/guardian permission.'}</li>
            <li>{hi ? 'बच्चों की कोई ट्रैकिंग, बिहेवियरल मॉनिटरिंग या टारगेटेड विज्ञापन नहीं (DPDP Section 9)।' : 'No tracking, behavioural monitoring, or targeted advertising aimed at children (DPDP Act Section 9).'}</li>
            <li>{hi ? 'सहमति कभी भी वापस लें — Settings → Danger Zone से डेटा हटाएँ या नीचे दिए ईमेल पर लिखें। डेटा क्षेत्र: Supabase ap-south-1 (मुंबई, भारत)।' : 'Withdraw consent or erase data anytime via Settings → Danger Zone or by emailing us. Primary database region: Supabase ap-south-1 (Mumbai, India).'}</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold">{hi ? '2. GDPR (EU/EEA) — फ़ॉन्ट और IP पता' : '2. GDPR (EU/EEA) — Fonts & IP Address'}</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>{hi ? 'कोई बाहरी Google Fonts नहीं:' : 'No external Google Fonts:'}</strong> {hi ? 'हम केवल सिस्टम/सेल्फ़-होस्टेड फ़ॉन्ट उपयोग करते हैं (CSP font-src \'self\') — आपका IP कभी Google Fonts को नहीं भेजा जाता।' : 'We use only local/system fonts locked by CSP (font-src \'self\') — zero requests go to fonts.googleapis.com or fonts.gstatic.com.'}</li>
            <li><strong>{hi ? 'IP पता:' : 'Transient IP handling:'}</strong> {hi ? 'Vercel (होस्टिंग) और Supabase (डेटाबेस) केवल राउटिंग, सुरक्षा और रेट-लिमिटिंग के लिए IP पते को अस्थायी रूप से प्रोसेस करते हैं; इसे बेचा या प्रोफ़ाइल नहीं किया जाता।' : 'Vercel (hosting) and Supabase (database/auth) process IP addresses transiently solely for routing, security, and rate-limiting — never sold or used for profiling.'}</li>
            <li><strong>{hi ? 'आपके अधिकार:' : 'Your rights:'}</strong> {hi ? 'पहुँच, सुधार, एक्सपोर्ट और मिटाने का अधिकार (ऐप के Settings में उपलब्ध)।' : 'Right to access, rectify, export, and erase your personal data directly from Settings or by email.'}</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold">{hi ? '3. CIPA (US) — कोई सेशन-रीप्ले ट्रैकिंग नहीं' : '3. CIPA (US) — Zero Session Replay Tracking'}</h2>
          <p>
            {hi
              ? 'हम कोई भी सेशन-रीप्ले या स्क्रीन-रिकॉर्डिंग स्क्रिप्ट (जैसे Hotjar, Clarity, PostHog, FullStory, LogRocket) या थर्ड-पार्टी विज्ञापन पिक्सेल नहीं चलाते। हमारा Content Security Policy script-src \'self\' पर लॉक है।'
              : 'ClassPulse runs zero session replay, keystroke capture, heatmap, or third-party ad-pixel scripts (no Hotjar, Microsoft Clarity, PostHog, FullStory, LogRocket, or Meta/Google ads). Our CSP strictly enforces script-src \'self\'.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold">{hi ? '4. CAN-SPAM — सिर्फ़ लॉगिन कोड ईमेल (कोई मार्केटिंग नहीं)' : '4. CAN-SPAM — Transactional Emails Only'}</h2>
          <p>
            {hi
              ? 'ClassPulse केवल आपके द्वारा मांगे गए 6-अंकीय लॉगिन / रिकवरी OTP ईमेल भेजता है। कोई न्यूज़लेटर, प्रचार या मार्केटिंग ईमेल नहीं। अपना ईमेल हटाने या ऑप्ट-आउट करने के लिए कभी भी pavitsingh1611@gmail.com पर लिखें।'
              : 'ClassPulse sends only user-requested transactional 6-digit login or recovery OTP emails — zero newsletters, marketing blasts, or promotional drips. To opt out and remove any saved account email, reply or write to pavitsingh1611@gmail.com anytime.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold">{hi ? 'डेटा कब तक रहता है (Retention Table)' : 'Retention Table'}</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--cp-border)' }}>
                  <th className="py-2 pr-3 font-bold">Data</th>
                  <th className="py-2 font-bold">Retention</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--cp-border)' }}>
                <tr><td className="py-2 pr-3">Live class content</td><td className="py-2">Until class is archived</td></tr>
                <tr><td className="py-2 pr-3">Archived classes</td><td className="py-2">Browsable indefinitely (read-only); uploaded media purged 30 days after archiving</td></tr>
                <tr><td className="py-2 pr-3">Personal demo sandboxes</td><td className="py-2">24 hours</td></tr>
                <tr><td className="py-2 pr-3">Encrypted DB backups</td><td className="py-2">30 days (database-only; Storage media is not backed up in v1)</td></tr>
                <tr><td className="py-2 pr-3">Feedback rows</td><td className="py-2">Deleted 90 days after creation</td></tr>
                <tr><td className="py-2 pr-3">Error telemetry</td><td className="py-2">No note text, nicknames, emails, or URL params</td></tr>
                <tr><td className="py-2 pr-3">Optional auth email</td><td className="py-2">Deleted manually on request via contact email</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-1">
          <h2 className="text-base font-bold">{hi ? 'डेटा हटवाना और शिकायत अधिकारी (Grievance)' : 'Self-Service Deletion & Grievance Contact'}</h2>
          <p style={{ color: 'var(--cp-muted)' }}>
            {hi
              ? 'ऐप के Settings → Danger Zone से आप खुद: (1) क्लास छोड़ सकते हैं, (2) अपनी बनाई क्लास हमेशा के लिए destroy कर सकते हैं, या (3) "Delete my data & sign out" दबाकर निजी डेटा हटा सकते हैं। शिकायत या वैकल्पिक ईमेल/auth रिकॉर्ड हटवाने के लिए: Pavit Singh (pavitsingh1611@gmail.com) — लक्ष्य जवाब समय: 7 कार्य दिवस (अधिकतम 30 दिन)।'
              : 'Inside Settings → Danger Zone you can directly: (1) leave a class, (2) permanently destroy a class you created (including uploaded note files), or (3) tap "Delete my data & sign out" to erase your memberships, completions, quiz attempts, recovery codes, AI usage logs, and feedback rows. Grievance & Data Protection contact: Pavit Singh (pavitsingh1611@gmail.com) — target response within 7 business days (outer limit: 30 days).'}
          </p>
        </section>
      </article>
    </main>
  );
}

export function TermsView({ onBack }: { onBack: () => void }) {
  return (
    <main id="main-content" className="cp-screen-in mx-auto min-h-dvh w-full max-w-2xl px-4 py-6">
      <button type="button" onClick={onBack} className="cp-btn cp-btn-secondary mb-4 min-h-[40px] px-3 text-sm">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
      </button>
      <article className="cp-card space-y-4 p-6 text-sm leading-relaxed">
        <h1 className="text-2xl font-bold tracking-tight">Terms of Use</h1>
        <p>ClassPulse is a free, open-source (MIT) classroom coordination tool built for students. Plain-language terms — not formal legal advice.</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li><strong>Age &amp; guardian permission:</strong> Joining with a class code only needs a nickname and emoji (no email or birthdate). Optional Google or email accounts require age 18+ or verifiable parent/guardian permission (DPDP Act 2023).</li>
          <li>Share only schoolwork, timetables, notices, notes, and helpful student/community events.</li>
          <li>Do not upload illegal, abusive, copyrighted textbooks, or private personal photos.</li>
          <li>No SVG files or executable HTML are allowed — server-enforced limits protect everyone.</li>
          <li>No marketing emails or session replay tracking — only transactional login OTPs when requested.</li>
          <li>Flagged items surface directly to the class creator inside the app. For complaints or removal requests, email <code>pavitsingh1611@gmail.com</code>.</li>
          <li>No paid SLA is promised; the project runs on free tiers with self-hosting documented in <code>SELF-HOSTING.md</code>.</li>
        </ul>
      </article>
    </main>
  );
}

export function FeedbackSheet({
  open,
  onClose,
  classId,
  userId,
}: {
  open: boolean;
  onClose: () => void;
  classId: string | null;
  userId: string | null;
}) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msg.trim()) return;
    if (!userId) {
      setStatus('Open a class or try the sandbox first so we can send feedback with your session.');
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      await submitFeedback(classId, userId, msg);
      setMsg('');
      setStatus('Thanks! Your feedback was saved (auto-deleted after 90 days).');
    } catch {
      setStatus('Could not send right now — check your connection and retry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalSheet open={open} title="Send feedback" onClose={onClose}>
      <form onSubmit={send} className="space-y-3">
        <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
          Found a bug or want something improved? Messages stay private to the maintainer/creator and auto-delete after 90 days.
        </p>
        <textarea
          className="cp-input min-h-[110px]"
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="Write your idea or bug report..."
          maxLength={2000}
          required
        />
        {status && <p className="text-sm font-medium">{status}</p>}
        <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
          {busy ? 'Sending...' : 'Submit feedback'}
        </button>
      </form>
    </ModalSheet>
  );
}

export function ChangelogSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ModalSheet open={open} title="What's new" onClose={onClose}>
      <ul className="space-y-3 text-sm">
        <li className="border-b pb-3" style={{ borderColor: 'var(--cp-border)' }}>
          <strong className="block">ClassPulse 5.2 — Soft Pillowy Clay UI + Poster Refresh Fix</strong>
          <span style={{ color: 'var(--cp-muted)' }}>
            Poster route now loads class data directly on refresh/direct link (no ClassPulse fallback flash).
            Replaced cartoon clouds with clean, comfortable cloud-soft pastel bento boxes.
            Zero empty chunk warnings when building without env vars.
            WAI-ARIA modal focus trap, 404 route, Vitest 5.1.2 (0 audit vulns), and hardened Supabase RPC grants are live.
          </span>
        </li>
        <li className="border-b pb-3" style={{ borderColor: 'var(--cp-border)' }}>
          <strong className="block">Live class tools</strong>
          <span style={{ color: 'var(--cp-muted)' }}>
            Live timetable + overrides, Bag Packer, I Was Absent catch-up, 7-day crunch meter,
            Group Task Board, Class Doubt Box (anonymous to peers; teacher-moderated, report flag &amp; client filter),
            notes/notices, flashcards + bus audio, solo Focus Timer, WhatsApp digest &amp; .ics export.
          </span>
        </li>
        <li>
          <strong className="block">Still gated / pending sign-off</strong>
          <span style={{ color: 'var(--cp-muted)' }}>
            Offline write queue (G3), live encrypted backup restore drill (G4), ClassBrain AI bot (G6),
            multi-user Focus Together rooms (G7), and formal multi-user abuse-spam testing for the Doubt Box (G8).
            Playwright browser E2E checks remain pending in CI.
          </span>
        </li>
      </ul>
    </ModalSheet>
  );
}
