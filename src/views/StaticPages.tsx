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
          {hi ? 'गोपनीयता नीति (DPDP Act 2023)' : 'Privacy Policy (DPDP Act 2023 posture)'}
        </h1>
        <p>
          {hi
            ? 'ClassPulse कम से कम व्यक्तिगत डेटा लेता है — "ज़ीरो डेटा" का झूठा दावा नहीं।'
            : 'ClassPulse collects minimum personal data by design (we do not falsely claim "zero data").'}
        </p>

        <section className="space-y-2">
          <h2 className="text-base font-bold">{hi ? 'हम क्या लेते हैं' : 'What we collect'}</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>{hi ? 'ज़रूरी:' : 'Required:'}</strong> {hi ? 'निकनेम + इमोजी अवतार + एक गुमनाम यूज़र आईडी।' : 'Nickname + emoji avatar + an internal anonymous user id.'}</li>
            <li><strong>{hi ? 'वैकल्पिक:' : 'Optional:'}</strong> {hi ? 'ईमेल (सिर्फ तभी जब आप एक्सेस सेव करें)।' : 'Email address (only if you choose to save your access).'}</li>
            <li><strong>{hi ? 'क्लास कंटेंट:' : 'Generated:'}</strong> {hi ? 'अपलोड किए गए नोट्स, नोटिस, सुझाव और न्यूनतम एरर लॉग।' : 'Uploaded notes, notices, feedback messages, minimal error telemetry (PII stripped).'}</li>
            <li><strong>{hi ? 'कभी नहीं लेते:' : 'Never collected:'}</strong> {hi ? 'फ़ोन नंबर, जन्मतिथि/उम्र, विज्ञापन, ट्रैकर, प्रोफ़ाइलिंग या कुकीज़।' : 'Phone numbers, age/birthdate, photos of people, trackers, ads, profiling analytics, or ad cookies.'}</li>
          </ul>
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
          <h2 className="text-base font-bold">{hi ? 'डेटा हटवाना (Self-Service + संपर्क)' : 'Self-Service Data Deletion & Contact'}</h2>
          <p style={{ color: 'var(--cp-muted)' }}>
            {hi
              ? 'ऐप के Settings → Danger Zone से आप खुद: (1) क्लास छोड़ सकते हैं, (2) अपनी बनाई क्लास को हमेशा के लिए destroy कर सकते हैं, या (3) "Delete my data & sign out" दबाकर अपना निजी डेटा हटा सकते हैं। वैकल्पिक ईमेल/auth रिकॉर्ड हटवाने के लिए pavitsingh1611@gmail.com पर लिखें।'
              : 'Inside Settings → Danger Zone you can directly: (1) leave a class, (2) permanently destroy a class you created (including uploaded note files), or (3) tap "Delete my data & sign out" to erase your memberships, completions, quiz attempts, recovery codes, AI usage logs, and feedback rows. To purge an optional saved auth email account, write to pavitsingh1611@gmail.com.'}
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
        <p>ClassPulse is a free, open-source (MIT) classroom coordination tool built for students.</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Share only schoolwork, timetables, notices, notes, and helpful student/community events.</li>
          <li>Do not upload illegal, abusive, copyrighted textbooks, or private personal photos.</li>
          <li>No SVG files or executable HTML are allowed — server-enforced limits protect everyone.</li>
          <li>Flagged items surface directly to the class creator inside the app.</li>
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
