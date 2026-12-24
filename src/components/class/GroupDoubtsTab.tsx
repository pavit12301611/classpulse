import { Check, MessageCircle, MessagesSquare, Plus, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { checkTextSafety } from '../../lib/safety';
import { getSupabase } from '../../lib/supabase';
import { getIstDateString, getTrustedNowMs, type ServerClock } from '../../lib/time';
import type { ClassSnapshot } from '../../types';
import { ClassChatPanel } from './ClassChatPanel';
import { WellbeingSupportCard } from './WellbeingSupportCard';

type TaskStatus = 'todo' | 'doing' | 'done';

interface GroupTaskRow {
  id: string;
  class_id: string;
  created_by: string;
  subject: string;
  title: string;
  owner_name: string;
  status: TaskStatus;
  due_on: string | null;
}

interface DoubtRow {
  id: string;
  class_id: string;
  subject: string;
  question: string;
  is_anonymous: boolean;
  flagged: boolean;
  author_display: string;
  me_too_count: number;
  i_pressed_me_too: boolean;
  is_mine: boolean;
  created_at: string;
}

interface AnswerRow {
  id: string;
  doubt_id: string;
  author_label: string;
  is_teacher: boolean;
  body: string;
  created_at: string;
}

const DEMO_TASKS: GroupTaskRow[] = [
  { id: 'dt1', class_id: 'demo', created_by: 'u', subject: 'Physics', title: 'Circuit board model', owner_name: 'Aarav', status: 'done', due_on: '2026-12-20' },
  { id: 'dt2', class_id: 'demo', created_by: 'u', subject: 'Physics', title: 'Ohm’s Law chart', owner_name: 'Priya', status: 'doing', due_on: '2026-12-22' },
  { id: 'dt3', class_id: 'demo', created_by: 'u', subject: 'CS', title: '2-slide viva summary', owner_name: 'Rohan', status: 'todo', due_on: '2026-12-21' },
];

const DEMO_DOUBTS: DoubtRow[] = [
  { id: 'dd1', class_id: 'demo', subject: 'Physics', question: 'Why is parallel resistance smaller?', is_anonymous: true, flagged: false, author_display: 'Anonymous student', me_too_count: 9, i_pressed_me_too: false, is_mine: false, created_at: '2026-12-19T08:00:00Z' },
  { id: 'dd2', class_id: 'demo', subject: 'Maths', question: 'Trick for sin/cos/tan 30°, 45°, 60°?', is_anonymous: true, flagged: false, author_display: 'Anonymous student', me_too_count: 6, i_pressed_me_too: true, is_mine: false, created_at: '2026-12-19T06:00:00Z' },
];

const DEMO_ANSWERS: Record<string, AnswerRow[]> = {
  dd1: [{ id: 'da1', doubt_id: 'dd1', author_label: 'Ms. Verma (Teacher)', is_teacher: true, body: 'Like adding a highway toll lane: more paths = less total opposition.', created_at: '2026-12-19T08:20:00Z' }],
  dd2: [{ id: 'da2', doubt_id: 'dd2', author_label: 'Ananya', is_teacher: false, body: '√0/2, √1/2, √2/2, √3/2, √4/2 for sin; reverse for cos!', created_at: '2026-12-19T06:30:00Z' }],
};

export function GroupDoubtsTab({
  snapshot,
  clock,
  userId,
  canModerate,
  readOnly,
  onAskAi,
  onToast,
}: {
  snapshot: ClassSnapshot;
  clock: ServerClock;
  userId: string | null;
  canModerate: boolean;
  readOnly: boolean;
  onAskAi?: (promptText: string) => void;
  onToast: (msg: string) => void;
}) {
  const [section, setSection] = useState<'chat' | 'tasks' | 'doubts'>('chat');
  const isShowcase = Boolean(snapshot.classRecord.is_showcase);
  const todayStr = getIstDateString(getTrustedNowMs(clock));

  // Tasks state
  const [tasks, setTasks] = useState<GroupTaskRow[]>(isShowcase ? DEMO_TASKS : []);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskOwner, setTaskOwner] = useState(snapshot.classRecord.my_display_name ?? '');
  const [taskDue, setTaskDue] = useState('');

  // Doubts state
  const [doubts, setDoubts] = useState<DoubtRow[]>(isShowcase ? DEMO_DOUBTS : []);
  const [answersByDoubt, setAnswersByDoubt] = useState<Record<string, AnswerRow[]>>(isShowcase ? DEMO_ANSWERS : {});
  const [doubtSubject, setDoubtSubject] = useState('Physics');
  const [doubtText, setDoubtText] = useState('');
  const [stayAnon, setStayAnon] = useState(true);
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    if (isShowcase) return;
    const sb = getSupabase();
    if (!sb) return;
    const [tRes, dRes, aRes] = await Promise.all([
      sb
        .from('group_tasks')
        .select('id,class_id,created_by,subject,title,owner_name,status,due_on')
        .eq('class_id', snapshot.classRecord.id)
        .order('created_at', { ascending: true })
        .limit(200),
      sb.rpc('list_class_doubts', { p_class_id: snapshot.classRecord.id }),
      sb
        .from('doubt_answers')
        .select('id,doubt_id,author_label,is_teacher,body,created_at')
        .eq('class_id', snapshot.classRecord.id)
        .order('created_at', { ascending: true })
        .limit(300),
    ]);
    if (tRes.data) setTasks(tRes.data as GroupTaskRow[]);
    if (dRes.data) setDoubts(dRes.data as DoubtRow[]);
    if (aRes.data) {
      const grouped: Record<string, AnswerRow[]> = {};
      (aRes.data as AnswerRow[]).forEach((row) => {
        (grouped[row.doubt_id] ??= []).push(row);
      });
      setAnswersByDoubt(grouped);
    }
  }, [isShowcase, snapshot.classRecord.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = taskTitle.trim();
    if (!clean) return;
    const safety = checkTextSafety(clean);
    if (!safety.safe) {
      onToast(safety.reason);
      return;
    }
    if (isShowcase || readOnly || !userId) {
      setTasks((prev) => [
        ...prev,
        {
          id: `local-${Date.now()}`,
          class_id: snapshot.classRecord.id,
          created_by: userId ?? 'demo',
          subject: 'Group Project',
          title: clean,
          owner_name: taskOwner.trim() || 'Anyone',
          status: 'todo',
          due_on: taskDue || null,
        },
      ]);
      setTaskTitle('');
      onToast(isShowcase ? 'Added locally in preview (create a class to save).' : 'Task added!');
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.from('group_tasks').insert({
      class_id: snapshot.classRecord.id,
      subject: 'Group Project',
      title: clean,
      owner_name: taskOwner.trim() || 'Unassigned',
      due_on: taskDue || null,
      status: 'todo',
    });
    if (error) {
      onToast(error.message);
      return;
    }
    setTaskTitle('');
    setTaskDue('');
    await loadData();
    onToast('Group task added!');
  };

  const moveTask = async (task: GroupTaskRow, next: TaskStatus) => {
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: next } : t)));
    if (isShowcase || readOnly || task.id.startsWith('local-')) return;
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.from('group_tasks').update({ status: next }).eq('id', task.id);
    if (error) onToast(error.message);
  };

  const deleteTask = async (task: GroupTaskRow) => {
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    if (isShowcase || readOnly || task.id.startsWith('local-')) return;
    const sb = getSupabase();
    if (!sb) return;
    await sb.from('group_tasks').delete().eq('id', task.id);
  };

  const handleAskDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = doubtText.trim();
    if (clean.length < 5) {
      onToast('Write at least 5 characters for your question.');
      return;
    }
    const safety = checkTextSafety(clean);
    if (!safety.safe) {
      onToast(safety.reason);
      return;
    }
    if (isShowcase || readOnly || !userId) {
      setDoubts((prev) => [
        {
          id: `ld-${Date.now()}`,
          class_id: snapshot.classRecord.id,
          subject: doubtSubject.trim() || 'General',
          question: clean,
          is_anonymous: stayAnon,
          flagged: false,
          author_display: stayAnon ? 'Anonymous student' : snapshot.classRecord.my_display_name ?? 'You',
          me_too_count: 1,
          i_pressed_me_too: true,
          is_mine: true,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setDoubtText('');
      onToast(isShowcase ? 'Posted in preview! Anonymous to peers.' : 'Doubt posted!');
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.from('class_doubts').insert({
      class_id: snapshot.classRecord.id,
      subject: doubtSubject.trim() || 'General',
      question: clean,
      is_anonymous: stayAnon,
    });
    if (error) {
      onToast(error.message);
      return;
    }
    setDoubtText('');
    await loadData();
    onToast(stayAnon ? 'Posted anonymously to peers!' : 'Question posted!');
  };

  const toggleMeToo = async (d: DoubtRow) => {
    const nextPressed = !d.i_pressed_me_too;
    setDoubts((prev) =>
      prev.map((row) =>
        row.id === d.id
          ? { ...row, i_pressed_me_too: nextPressed, me_too_count: Math.max(0, Number(row.me_too_count) + (nextPressed ? 1 : -1)) }
          : row,
      ),
    );
    if (isShowcase || readOnly || !userId || d.id.startsWith('ld-')) return;
    const sb = getSupabase();
    if (!sb) return;
    if (nextPressed) {
      await sb.from('doubt_me_too').insert({ doubt_id: d.id, class_id: snapshot.classRecord.id, user_id: userId });
    } else {
      await sb.from('doubt_me_too').delete().eq('doubt_id', d.id).eq('user_id', userId);
    }
  };

  const handleReply = async (doubtId: string) => {
    const body = (replyDraft[doubtId] ?? '').trim();
    if (body.length < 2) return;
    const safety = checkTextSafety(body);
    if (!safety.safe) {
      onToast(safety.reason);
      return;
    }
    const label = canModerate
      ? `${snapshot.classRecord.my_display_name ?? 'Teacher'} (Mod)`
      : snapshot.classRecord.my_display_name ?? 'Classmate';

    if (isShowcase || readOnly || !userId || doubtId.startsWith('ld-')) {
      setAnswersByDoubt((prev) => ({
        ...prev,
        [doubtId]: [
          ...(prev[doubtId] ?? []),
          { id: `la-${Date.now()}`, doubt_id: doubtId, author_label: label, is_teacher: canModerate, body, created_at: new Date().toISOString() },
        ],
      }));
      setReplyDraft((prev) => ({ ...prev, [doubtId]: '' }));
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    // Server derives author_id, class_id, is_teacher & author_label via trigger + column grants.
    const { error } = await sb.from('doubt_answers').insert({
      doubt_id: doubtId,
      class_id: snapshot.classRecord.id,
      body,
    });
    if (error) {
      onToast(error.message);
      return;
    }
    setReplyDraft((prev) => ({ ...prev, [doubtId]: '' }));
    await loadData();
  };

  const handleFlagDoubt = async (d: DoubtRow) => {
    setDoubts((prev) => prev.map((row) => (row.id === d.id ? { ...row, flagged: true } : row)));
    if (!isShowcase && !readOnly && !d.id.startsWith('ld-')) {
      const sb = getSupabase();
      if (sb) await sb.from('class_doubts').update({ flagged: true }).eq('id', d.id);
    }
    onToast('Flagged for teacher/moderator review.');
  };

  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const pct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  return (
    <div className="cp-screen-in space-y-5">
      {/* Sub-tab Switcher */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border p-1" style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-border)' }}>
        <button
          type="button"
          onClick={() => setSection('chat')}
          className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition"
          style={{
            background: section === 'chat' ? 'var(--cp-grad-soft)' : 'transparent',
            color: section === 'chat' ? 'var(--cp-copper-strong)' : 'var(--cp-muted)',
          }}
        >
          <MessagesSquare className="h-4 w-4" aria-hidden="true" /> Class Chat
        </button>
        <button
          type="button"
          onClick={() => setSection('tasks')}
          className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition"
          style={{
            background: section === 'tasks' ? 'var(--cp-grad-soft)' : 'transparent',
            color: section === 'tasks' ? 'var(--cp-copper-strong)' : 'var(--cp-muted)',
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Tasks
        </button>
        <button
          type="button"
          onClick={() => setSection('doubts')}
          className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition"
          style={{
            background: section === 'doubts' ? 'var(--cp-grad-soft)' : 'transparent',
            color: section === 'doubts' ? 'var(--cp-copper-strong)' : 'var(--cp-muted)',
          }}
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" /> Doubts ({doubts.length})
        </button>
      </div>

      {section === 'chat' ? (
        <ClassChatPanel
          snapshot={snapshot}
          userId={userId}
          canModerate={canModerate}
          readOnly={readOnly}
          onAskAi={onAskAi}
          onToast={onToast}
        />
      ) : section === 'tasks' ? (
        <div className="space-y-4">
          {/* Progress header */}
          <div className="cp-card space-y-2 p-4">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Project Progress</span>
              <span className="tabular-nums" style={{ color: 'var(--cp-copper-strong)' }}>
                {doneCount} of {tasks.length} tasks done ({pct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--cp-surface-alt)' }}>
              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: 'var(--cp-grad-brand)' }} />
            </div>
          </div>

          {/* Quick Add Task */}
          <form onSubmit={handleAddTask} className="cp-card grid gap-2 p-3 sm:grid-cols-12">
            <input
              className="cp-input text-xs sm:col-span-5"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="New group task (e.g. Make slides 1–4)..."
              maxLength={140}
              required
            />
            <input
              className="cp-input text-xs sm:col-span-3"
              value={taskOwner}
              onChange={(e) => setTaskOwner(e.target.value)}
              placeholder="Owner name"
              maxLength={40}
            />
            <input
              type="date"
              className="cp-input text-xs sm:col-span-2"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              aria-label="Due date"
            />
            <button type="submit" className="cp-btn cp-btn-primary text-xs sm:col-span-2">
              <Plus className="h-4 w-4" /> Add
            </button>
          </form>

          {/* 3-Column Kanban */}
          <div className="grid gap-3 md:grid-cols-3">
            {([
              { id: 'todo', label: 'To do', color: 'var(--cp-muted)' },
              { id: 'doing', label: 'Doing', color: 'var(--cp-gold)' },
              { id: 'done', label: 'Done', color: 'var(--cp-success)' },
            ] as const).map((col) => {
              const colTasks = tasks.filter((t) => t.status === col.id);
              return (
                <section key={col.id} className="cp-card flex flex-col gap-2.5 p-3">
                  <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--cp-border)' }}>
                    <span className="font-mono text-[11px] font-bold uppercase tracking-widest" style={{ color: col.color }}>
                      {col.label}
                    </span>
                    <span className="rounded-full px-2 py-0.5 font-mono text-[10px] font-bold" style={{ background: 'var(--cp-surface-alt)' }}>
                      {colTasks.length}
                    </span>
                  </div>
                  {colTasks.length === 0 ? (
                    <p className="py-4 text-center text-[11px]" style={{ color: 'var(--cp-muted)' }}>No tasks</p>
                  ) : (
                    colTasks.map((t) => {
                      const overdue = Boolean(t.due_on && t.due_on < todayStr && t.status !== 'done');
                      return (
                        <article
                          key={t.id}
                          className="space-y-2 rounded-xl border p-3"
                          style={{
                            borderColor: overdue ? 'var(--cp-danger)' : 'var(--cp-border)',
                            background: 'var(--cp-surface-alt)',
                          }}
                        >
                          <p className="text-xs font-bold leading-snug">{t.title}</p>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]" style={{ color: overdue ? 'var(--cp-danger)' : 'var(--cp-muted)' }}>
                            <span>@{t.owner_name}</span>
                            {t.due_on && <span className="font-mono">{overdue ? 'OVERDUE · ' : ''}{t.due_on}</span>}
                          </div>
                          <div className="flex items-center justify-between gap-1 pt-1">
                            <div className="flex gap-1">
                              {(['todo', 'doing', 'done'] as TaskStatus[])
                                .filter((s) => s !== t.status)
                                .map((s) => (
                                  <button
                                    key={s}
                                    type="button"
                                    onClick={() => void moveTask(t, s)}
                                    className="rounded border px-2 py-0.5 text-[10px] font-semibold capitalize"
                                    style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-surface)' }}
                                  >
                                    {s === 'done' ? <Check className="inline h-3 w-3" /> : null} {s}
                                  </button>
                                ))}
                            </div>
                            {(t.created_by === userId || canModerate || isShowcase) && (
                              <button type="button" onClick={() => void deleteTask(t)} aria-label="Delete task" style={{ color: 'var(--cp-danger)' }}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Safety & Privacy note */}
          <div className="flex items-start gap-2.5 rounded-xl border p-3 text-xs" style={{ background: 'var(--cp-grad-soft)', borderColor: 'color-mix(in srgb, var(--cp-gold) 30%, transparent)' }}>
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} />
            <span>
              <strong>Anonymous to classmates, safe for school:</strong> peers never see who asked, while teacher/creator moderators can trace flagged items to prevent bullying.
            </span>
          </div>

          {/* Ask Doubt Form */}
          <form onSubmit={handleAskDoubt} className="cp-card space-y-2.5 p-4">
            <div className="grid gap-2 sm:grid-cols-4">
              <input
                className="cp-input text-xs sm:col-span-1"
                value={doubtSubject}
                onChange={(e) => setDoubtSubject(e.target.value)}
                placeholder="Subject"
                maxLength={40}
              />
              <input
                className="cp-input text-xs sm:col-span-3"
                value={doubtText}
                onChange={(e) => setDoubtText(e.target.value)}
                placeholder="Ask the doubt you were shy to raise your hand for..."
                maxLength={400}
                required
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                <input type="checkbox" checked={stayAnon} onChange={(e) => setStayAnon(e.target.checked)} />
                Post anonymously to peers
              </label>
              <button type="submit" className="cp-btn cp-btn-primary min-h-[38px] px-4 text-xs">
                <Send className="h-3.5 w-3.5" /> Post doubt
              </button>
            </div>
          </form>

          {/* Doubt List */}
          <div className="space-y-3">
            {doubts.map((d) => {
              const ans = answersByDoubt[d.id] ?? [];
              return (
                <article key={d.id} className="cp-card space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="cp-pill">{d.subject}</span>
                    <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                      <span>{d.author_display}</span>
                      <button
                        type="button"
                        onClick={() => void handleFlagDoubt(d)}
                        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px]"
                        style={{ borderColor: 'var(--cp-border)', color: d.flagged ? 'var(--cp-danger)' : 'var(--cp-muted)' }}
                        aria-label="Report doubt"
                      >
                        {d.flagged ? '⚠ Flagged' : 'Report'}
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-semibold leading-snug">{d.question}</p>
                  <button
                    type="button"
                    onClick={() => void toggleMeToo(d)}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition"
                    style={{
                      borderColor: d.i_pressed_me_too ? 'var(--cp-gold)' : 'var(--cp-border)',
                      background: d.i_pressed_me_too ? 'var(--cp-gold-soft)' : 'var(--cp-surface-alt)',
                      color: d.i_pressed_me_too ? 'var(--cp-copper-strong)' : 'var(--cp-ink)',
                    }}
                  >
                    ✋ Me too! ({d.me_too_count})
                  </button>

                  {ans.length > 0 && (
                    <div className="space-y-2 border-t pt-2.5" style={{ borderColor: 'var(--cp-border)' }}>
                      {ans.map((a) => (
                        <div
                          key={a.id}
                          className="rounded-lg p-2.5 text-xs"
                          style={{
                            background: a.is_teacher ? 'var(--cp-gold-soft)' : 'var(--cp-surface-alt)',
                          }}
                        >
                          <p className="font-bold" style={{ color: a.is_teacher ? 'var(--cp-copper-strong)' : 'var(--cp-ink)' }}>
                            {a.author_label}
                          </p>
                          <p className="mt-0.5 leading-relaxed">{a.body}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      className="cp-input min-h-[38px] flex-1 text-xs"
                      value={replyDraft[d.id] ?? ''}
                      onChange={(e) => setReplyDraft((prev) => ({ ...prev, [d.id]: e.target.value }))}
                      placeholder="Write a helpful explanation..."
                      maxLength={500}
                    />
                    <button
                      type="button"
                      onClick={() => void handleReply(d.id)}
                      className="cp-btn cp-btn-secondary min-h-[38px] px-3 text-xs"
                    >
                      Reply
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      <WellbeingSupportCard compact />
    </div>
  );
}
