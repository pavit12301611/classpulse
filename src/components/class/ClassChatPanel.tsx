import {
  BellOff,
  BellRing,
  Copy,
  Pin,
  Reply,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkTextSafety } from '../../lib/safety';
import { getSupabase } from '../../lib/supabase';
import type { ClassSnapshot } from '../../types';

export type ChatChannel = 'general' | 'study' | 'doubts' | 'exam_prep';

interface ChatMessageRow {
  id: string;
  class_id: string;
  author_id: string;
  author_name: string;
  author_emoji: string;
  author_is_mod: boolean;
  channel: ChatChannel;
  reply_to_id: string | null;
  body: string;
  pinned: boolean;
  created_at: string;
}

interface ChatReactionRow {
  message_id: string;
  class_id: string;
  user_id: string;
  emoji: string;
}

const CHANNELS: Array<{ id: 'all' | ChatChannel; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'general', label: 'General' },
  { id: 'study', label: 'Study Help' },
  { id: 'doubts', label: 'Doubts' },
  { id: 'exam_prep', label: 'Exam Prep' },
];

const REACTION_EMOJIS = ['👍', '❤️', '🙏', '💡', '✅', '🎉'] as const;

const QUICK_STARTERS = [
  'Anyone has today’s class notes?',
  'Can someone explain this gently?',
  'Taking a calm break — you’ve got this!',
  'Let’s do a quick revision check tonight.',
];

const DEMO_MESSAGES: ChatMessageRow[] = [
  {
    id: 'dm1',
    class_id: 'demo',
    author_id: 'demo-teacher',
    author_name: 'Ms. Verma',
    author_emoji: '👩‍🏫',
    author_is_mod: true,
    channel: 'exam_prep',
    reply_to_id: null,
    body: 'Reminder: Tomorrow’s Physics quiz only covers Ohm’s Law & Series/Parallel circuits. No need to panic — practice the 5 MCQs in Quiz Studio!',
    pinned: true,
    created_at: '2026-12-19T06:00:00Z',
  },
  {
    id: 'dm2',
    class_id: 'demo',
    author_id: 'demo-aarav',
    author_name: 'Aarav',
    author_emoji: '🚀',
    author_is_mod: false,
    channel: 'study',
    reply_to_id: null,
    body: 'Does anyone have a clean trick for remembering commercial unit 1 kWh in Joules?',
    pinned: false,
    created_at: '2026-12-19T08:12:00Z',
  },
  {
    id: 'dm3',
    class_id: 'demo',
    author_id: 'demo-ananya',
    author_name: 'Ananya',
    author_emoji: '✨',
    author_is_mod: false,
    channel: 'study',
    reply_to_id: 'dm2',
    body: 'Yes! 1000 W × 3600 s = 3,600,000 J = 3.6 × 10⁶ J. Super easy once you multiply once!',
    pinned: false,
    created_at: '2026-12-19T08:15:00Z',
  },
];

const DEMO_REACTIONS: ChatReactionRow[] = [
  { message_id: 'dm1', class_id: 'demo', user_id: 'u1', emoji: '🙏' },
  { message_id: 'dm3', class_id: 'demo', user_id: 'u2', emoji: '💡' },
  { message_id: 'dm3', class_id: 'demo', user_id: 'u3', emoji: '👍' },
];

export function ClassChatPanel({
  snapshot,
  userId,
  canModerate,
  readOnly,
  onAskAi,
  onToast,
}: {
  snapshot: ClassSnapshot;
  userId: string | null;
  canModerate: boolean;
  readOnly: boolean;
  onAskAi?: (promptText: string) => void;
  onToast: (msg: string) => void;
}) {
  const isShowcase = Boolean(snapshot.classRecord.is_showcase);
  const [messages, setMessages] = useState<ChatMessageRow[]>(isShowcase ? DEMO_MESSAGES : []);
  const [reactions, setReactions] = useState<ChatReactionRow[]>(isShowcase ? DEMO_REACTIONS : []);
  const [activeChannel, setActiveChannel] = useState<'all' | ChatChannel>('all');
  const [composeChannel, setComposeChannel] = useState<ChatChannel>('general');
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessageRow | null>(null);
  const [quietMode, setQuietMode] = useState(false);
  const [sending, setSending] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadChat = useCallback(async () => {
    if (isShowcase) return;
    const sb = getSupabase();
    if (!sb) return;
    const [mRes, rRes] = await Promise.all([
      sb
        .from('class_messages')
        .select('id,class_id,author_id,author_name,author_emoji,author_is_mod,channel,reply_to_id,body,pinned,created_at')
        .eq('class_id', snapshot.classRecord.id)
        .order('created_at', { ascending: true })
        .limit(120),
      sb
        .from('class_message_reactions')
        .select('message_id,class_id,user_id,emoji')
        .eq('class_id', snapshot.classRecord.id)
        .limit(500),
    ]);
    if (mRes.data) setMessages(mRes.data as ChatMessageRow[]);
    if (rRes.data) setReactions(rRes.data as ChatReactionRow[]);
  }, [isShowcase, snapshot.classRecord.id]);

  useEffect(() => {
    void loadChat();
  }, [loadChat]);

  // Refresh chat gently when the class realtime event fires via snapshot.fetchedAtMs
  useEffect(() => {
    if (!isShowcase) void loadChat();
  }, [snapshot.fetchedAtMs, isShowcase, loadChat]);

  const byId = useMemo(() => {
    const map = new Map<string, ChatMessageRow>();
    messages.forEach((m) => map.set(m.id, m));
    return map;
  }, [messages]);

  const reactionsByMsg = useMemo(() => {
    const map = new Map<string, Map<string, { count: number; mine: boolean }>>();
    for (const r of reactions) {
      let inner = map.get(r.message_id);
      if (!inner) {
        inner = new Map();
        map.set(r.message_id, inner);
      }
      const prev = inner.get(r.emoji) ?? { count: 0, mine: false };
      inner.set(r.emoji, { count: prev.count + 1, mine: prev.mine || r.user_id === userId });
    }
    return map;
  }, [reactions, userId]);

  const pinnedMessages = useMemo(() => messages.filter((m) => m.pinned), [messages]);
  const visibleMessages = useMemo(() => {
    if (quietMode) return pinnedMessages;
    if (activeChannel === 'all') return messages;
    return messages.filter((m) => m.channel === activeChannel);
  }, [messages, pinnedMessages, activeChannel, quietMode]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    const safety = checkTextSafety(clean);
    if (!safety.safe) {
      onToast(safety.reason);
      return;
    }

    if (isShowcase || readOnly || !userId) {
      const localMsg: ChatMessageRow = {
        id: `lm-${Date.now()}`,
        class_id: snapshot.classRecord.id,
        author_id: userId ?? 'demo',
        author_name: snapshot.classRecord.my_display_name ?? 'You',
        author_emoji: snapshot.classRecord.my_avatar_emoji ?? '🎓',
        author_is_mod: canModerate,
        channel: composeChannel,
        reply_to_id: replyTo?.id ?? null,
        body: clean,
        pinned: false,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, localMsg]);
      setDraft('');
      setReplyTo(null);
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      if (isShowcase) onToast('Sent locally in preview (create a class to chat live).');
      return;
    }

    const sb = getSupabase();
    if (!sb) return;
    setSending(true);
    try {
      const { error } = await sb.from('class_messages').insert({
        class_id: snapshot.classRecord.id,
        channel: composeChannel,
        reply_to_id: replyTo?.id ?? null,
        body: clean,
      });
      if (error) {
        onToast(error.message);
        return;
      }
      setDraft('');
      setReplyTo(null);
      await loadChat();
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    } finally {
      setSending(false);
    }
  };

  const toggleReaction = async (msg: ChatMessageRow, emoji: string) => {
    setPickerFor(null);
    const mine = reactions.some((r) => r.message_id === msg.id && r.emoji === emoji && r.user_id === (userId ?? 'demo'));
    setReactions((prev) =>
      mine
        ? prev.filter((r) => !(r.message_id === msg.id && r.emoji === emoji && r.user_id === (userId ?? 'demo')))
        : [...prev, { message_id: msg.id, class_id: msg.class_id, user_id: userId ?? 'demo', emoji }],
    );

    if (isShowcase || readOnly || !userId || msg.id.startsWith('lm-')) return;
    const sb = getSupabase();
    if (!sb) return;
    if (mine) {
      await sb.from('class_message_reactions').delete().eq('message_id', msg.id).eq('user_id', userId).eq('emoji', emoji);
    } else {
      const { error } = await sb.from('class_message_reactions').insert({
        message_id: msg.id,
        class_id: snapshot.classRecord.id,
        user_id: userId,
        emoji,
      });
      if (error) onToast(error.message);
    }
  };

  const togglePin = async (msg: ChatMessageRow) => {
    const nextPinned = !msg.pinned;
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, pinned: nextPinned } : m)));
    if (isShowcase || readOnly || msg.id.startsWith('lm-')) return;
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.from('class_messages').update({ pinned: nextPinned }).eq('id', msg.id);
    if (error) {
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, pinned: !nextPinned } : m)));
      onToast(error.message);
    } else {
      onToast(nextPinned ? 'Message pinned to top!' : 'Message unpinned.');
    }
  };

  const deleteMessage = async (msg: ChatMessageRow) => {
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    if (isShowcase || readOnly || msg.id.startsWith('lm-')) return;
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.from('class_messages').delete().eq('id', msg.id);
    if (error) {
      onToast(error.message);
      await loadChat();
    }
  };

  const copyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast('Message copied!');
    } catch {
      onToast('Could not copy automatically.');
    }
  };

  return (
    <div className="space-y-3">
      {/* Top Calm Header & Quiet Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--cp-muted)' }}>
          <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} />
          <span>Safe class chat — channels keep things calm &amp; organized</span>
        </div>
        <div className="flex items-center gap-1.5">
          {onAskAi && (
            <button
              type="button"
              onClick={() => onAskAi('')}
              className="cp-btn cp-btn-gold min-h-[34px] px-2.5 text-[11px]"
            >
              <Sparkles className="h-3.5 w-3.5" /> Chat with AI
            </button>
          )}
          <button
            type="button"
            onClick={() => setQuietMode((q) => !q)}
            className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-[11px]"
            title="Hide casual chatter and show only pinned updates while studying"
          >
            {quietMode ? <BellRing className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
            {quietMode ? 'Show all' : 'Quiet mode'}
          </button>
        </div>
      </div>

      {/* Channel Filter Chips */}
      {!quietMode && (
        <div className="flex flex-wrap gap-1.5">
          {CHANNELS.map((ch) => {
            const active = activeChannel === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setActiveChannel(ch.id);
                  if (ch.id !== 'all') setComposeChannel(ch.id);
                }}
                className="rounded-full border px-3 py-1 text-xs font-semibold transition"
                style={{
                  background: active ? 'var(--cp-copper-strong)' : 'var(--cp-surface)',
                  color: active ? 'var(--cp-on-accent)' : 'var(--cp-muted)',
                  borderColor: active ? 'transparent' : 'var(--cp-border)',
                }}
              >
                {ch.id === 'all' ? ch.label : `# ${ch.label}`}
              </button>
            );
          })}
        </div>
      )}

      {/* Pinned Strip */}
      {pinnedMessages.length > 0 && !quietMode && (
        <div
          className="space-y-1 rounded-2xl border p-3 text-xs"
          style={{
            background: 'var(--cp-gold-soft)',
            borderColor: 'color-mix(in srgb, var(--cp-gold) 40%, var(--cp-border))',
          }}
        >
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
            <Pin className="h-3 w-3" /> Pinned by class mod
          </p>
          <p className="font-semibold leading-snug">{pinnedMessages[pinnedMessages.length - 1]!.body}</p>
        </div>
      )}

      {/* Messages Feed */}
      <div className="cp-card max-h-[420px] space-y-2.5 overflow-y-auto p-3.5">
        {visibleMessages.length === 0 ? (
          <div className="py-8 text-center text-xs" style={{ color: 'var(--cp-muted)' }}>
            {quietMode
              ? 'Quiet mode is ON — no pinned announcements right now. Enjoy peaceful focus!'
              : 'No messages in this channel yet. Say hi or share a helpful study tip!'}
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMine = msg.author_id === userId || (isShowcase && msg.id.startsWith('lm-'));
            const parent = msg.reply_to_id ? byId.get(msg.reply_to_id) : null;
            const reactMap = reactionsByMsg.get(msg.id);
            const canDel = !readOnly && (isMine || canModerate || isShowcase);

            return (
              <article
                key={msg.id}
                className="space-y-1.5 rounded-2xl border p-3"
                style={{
                  background: isMine ? 'var(--cp-grad-soft)' : 'var(--cp-surface-alt)',
                  borderColor: msg.pinned ? 'var(--cp-gold)' : 'var(--cp-border)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span>{msg.author_emoji}</span>
                    <span className="font-bold">{msg.author_name}</span>
                    {msg.author_is_mod && (
                      <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase" style={{ background: 'var(--cp-gold-soft)', color: 'var(--cp-copper-strong)' }}>
                        Mod
                      </span>
                    )}
                    <span className="rounded-full px-1.5 py-0.5 text-[10px]" style={{ background: 'var(--cp-surface)', color: 'var(--cp-muted)' }}>
                      #{msg.channel.replace('_', ' ')}
                    </span>
                    {msg.pinned && <Pin className="h-3 w-3" style={{ color: 'var(--cp-gold)' }} aria-label="Pinned" />}
                  </div>
                  <span className="tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                    {new Date(msg.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                {parent && (
                  <p className="truncate rounded-lg border-l-2 px-2 py-1 text-[11px]" style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-copper)', color: 'var(--cp-muted)' }}>
                    Replying to <strong>{parent.author_name}:</strong> {parent.body}
                  </p>
                )}

                <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.body}</p>

                {/* Reactions + Message Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {reactMap &&
                      Array.from(reactMap.entries()).map(([emoji, info]) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => void toggleReaction(msg, emoji)}
                          className="rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            borderColor: info.mine ? 'var(--cp-copper)' : 'var(--cp-border)',
                            background: info.mine ? 'var(--cp-grad-soft)' : 'var(--cp-surface)',
                          }}
                        >
                          {emoji} {info.count}
                        </button>
                      ))}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setPickerFor((cur) => (cur === msg.id ? null : msg.id))}
                        className="rounded-full border px-2 py-0.5 text-[11px]"
                        style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)', color: 'var(--cp-muted)' }}
                        aria-label="React with emoji"
                      >
                        + 😊
                      </button>
                      {pickerFor === msg.id && (
                        <div
                          className="absolute bottom-full left-0 z-10 mb-1 flex gap-1 rounded-full border p-1 shadow-lg"
                          style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-border)' }}
                        >
                          {REACTION_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => void toggleReaction(msg, em)}
                              className="flex h-7 w-7 items-center justify-center rounded-full text-sm transition hover:scale-110"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                    <button type="button" onClick={() => setReplyTo(msg)} className="inline-flex items-center gap-0.5 hover:opacity-80" title="Reply">
                      <Reply className="h-3.5 w-3.5" /> Reply
                    </button>
                    {onAskAi && (
                      <button
                        type="button"
                        onClick={() => onAskAi(`Help me understand this message from class:\n"${msg.body}"`)}
                        className="inline-flex items-center gap-0.5 font-semibold"
                        style={{ color: 'var(--cp-copper-strong)' }}
                        title="Ask ClassBrain AI about this message"
                      >
                        <Sparkles className="h-3 w-3" /> AI
                      </button>
                    )}
                    <button type="button" onClick={() => void copyMessage(msg.body)} aria-label="Copy message" title="Copy">
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {canModerate && !readOnly && (
                      <button type="button" onClick={() => void togglePin(msg)} aria-label={msg.pinned ? 'Unpin message' : 'Pin message'} title={msg.pinned ? 'Unpin' : 'Pin'}>
                        <Pin className="h-3.5 w-3.5" style={{ color: msg.pinned ? 'var(--cp-gold)' : 'inherit' }} />
                      </button>
                    )}
                    {canDel && (
                      <button type="button" onClick={() => void deleteMessage(msg)} aria-label="Delete message" title="Delete" style={{ color: 'var(--cp-danger)' }}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Helpful Starters */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_STARTERS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setDraft(s)}
            className="rounded-full border px-2.5 py-1 text-[11px] transition hover:opacity-85"
            style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)', color: 'var(--cp-muted)' }}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form onSubmit={handleSend} className="cp-card space-y-2 p-3">
        {replyTo && (
          <div className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px]" style={{ background: 'var(--cp-grad-soft)' }}>
            <span className="truncate">
              Replying to <strong>{replyTo.author_name}:</strong> {replyTo.body}
            </span>
            <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <select
            className="cp-input w-auto min-w-[116px] text-xs"
            value={composeChannel}
            onChange={(e) => setComposeChannel(e.target.value as ChatChannel)}
            aria-label="Chat channel"
          >
            <option value="general"># General</option>
            <option value="study"># Study Help</option>
            <option value="doubts"># Doubts</option>
            <option value="exam_prep"># Exam Prep</option>
          </select>
          <input
            className="cp-input flex-1 text-sm"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a kind message to your class…"
            maxLength={1000}
            disabled={sending}
          />
          <button type="submit" disabled={sending || !draft.trim()} className="cp-btn cp-btn-primary min-h-[42px] px-4 text-xs">
            <Send className="h-4 w-4" /> Send
          </button>
        </div>
      </form>
    </div>
  );
}
