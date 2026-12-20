import { CalendarPlus, Download, Flag, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { createDayOverride, deleteDayOverride, deleteTimetablePeriod, flagContentRpc, upsertTimetablePeriod } from '../../lib/api';
import { buildTimetableIcs, downloadTextFile } from '../../lib/ics';
import { useI18n } from '../../lib/i18n';
import {
  formatIstDateLabel,
  formatTimeShort,
  getIstDateString,
  getIstWeekday,
  getTrustedNowMs,
  resolveDaySchedule,
  WEEKDAY_FULL,
  WEEKDAY_NAMES,
  type ServerClock,
} from '../../lib/time';
import type { ClassSnapshot, OverrideKind } from '../../types';
import { ModalSheet } from '../Sheets';

export function TimetableTab({
  snapshot,
  clock,
  userId,
  canEdit,
  readOnly,
  onRefresh,
  onToast,
  onOfferUndo,
  onOpenAiScan,
}: {
  snapshot: ClassSnapshot;
  clock: ServerClock;
  userId: string | null;
  canEdit: boolean;
  readOnly: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onOfferUndo?: (label: string, undo: () => Promise<void>) => void;
  onOpenAiScan?: () => void;
}) {
  const { t } = useI18n();
  const nowMs = getTrustedNowMs(clock);
  const todayStr = getIstDateString(nowMs);
  const todayDay = getIstWeekday(nowMs);

  const [selectedDay, setSelectedDay] = useState<number>(todayDay === 0 ? 1 : todayDay);
  const [showAddPeriod, setShowAddPeriod] = useState(false);
  const [showOverride, setShowOverride] = useState(false);
  const [flagTarget, setFlagTarget] = useState<string | null>(null);
  const [flagReason, setFlagReason] = useState('');

  // Period form state
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('08:45');
  const [subject, setSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [room, setRoom] = useState('');

  // Override form state
  const [ovDate, setOvDate] = useState(todayStr);
  const [ovKind, setOvKind] = useState<OverrideKind>('substitution');
  const [ovIdx, setOvIdx] = useState(0);
  const [ovSubject, setOvSubject] = useState('');
  const [ovTeacher, setOvTeacher] = useState('');
  const [ovRoom, setOvRoom] = useState('');
  const [busy, setBusy] = useState(false);

  const isSelectedToday = selectedDay === todayDay;
  const resolvedToday = resolveDaySchedule(todayStr, todayDay, snapshot.periods, snapshot.overrides);
  const dayPeriods = snapshot.periods
    .filter((p) => p.weekday === selectedDay)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const todayOverrides = snapshot.overrides.filter((o) => o.date === todayStr);

  const memberName = (uid: string) => snapshot.members.find((m) => m.user_id === uid)?.display_name ?? 'Member';

  const handleAddPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !subject.trim()) return;
    setBusy(true);
    try {
      await upsertTimetablePeriod({
        classId: snapshot.classRecord.id,
        weekday: selectedDay,
        startTime,
        endTime,
        subject,
        teacher,
        room,
        userId,
      });
      setSubject('');
      setTeacher('');
      setRoom('');
      setShowAddPeriod(false);
      await onRefresh();
      onToast('Period saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save period.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setBusy(true);
    try {
      await createDayOverride({
        classId: snapshot.classRecord.id,
        date: ovDate,
        kind: ovKind,
        periodIndex: ovKind === 'holiday' || ovKind === 'exam' ? null : ovIdx,
        subject: ovSubject || (ovKind === 'free' ? 'Free Period' : ''),
        teacher: ovTeacher,
        room: ovRoom,
        userId,
      });
      setOvSubject('');
      setOvTeacher('');
      setOvRoom('');
      setShowOverride(false);
      await onRefresh();
      onToast('Day override applied.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not apply override.');
    } finally {
      setBusy(false);
    }
  };

  const handleFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flagTarget) return;
    setBusy(true);
    try {
      await flagContentRpc('timetable_periods', flagTarget, flagReason || 'Needs correction');
      setFlagTarget(null);
      setFlagReason('');
      await onRefresh();
      onToast('Flagged for class creator review.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not flag item.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportIcs = () => {
    const ics = buildTimetableIcs(snapshot.classRecord.name, snapshot.periods);
    const slug = snapshot.classRecord.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'class';
    downloadTextFile(`${slug}-timetable.ics`, ics, 'text/calendar;charset=utf-8');
    onToast('Calendar .ics downloaded — import into Google Calendar!');
  };

  return (
    <div className="cp-screen-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">{t('navTimetable')}</h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            {isSelectedToday ? `Today · ${formatIstDateLabel(todayStr)}` : WEEKDAY_FULL[selectedDay]}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {snapshot.periods.length > 0 && (
            <button type="button" onClick={handleExportIcs} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs">
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> .ics
            </button>
          )}
          {canEdit && !readOnly && (
            <>
              {onOpenAiScan && (
                <button type="button" onClick={onOpenAiScan} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> AI Scan
                </button>
              )}
              <button type="button" onClick={() => setShowOverride(true)} className="cp-btn cp-btn-gold min-h-[40px] px-3 text-xs">
                <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" /> {t('adjustToday')}
              </button>
              <button type="button" onClick={() => setShowAddPeriod(true)} className="cp-btn cp-btn-primary min-h-[40px] px-3 text-xs">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Period
              </button>
            </>
          )}
        </div>
      </div>

      {/* Day selector pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Weekday">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const active = selectedDay === d;
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedDay(d)}
              className="min-h-[40px] shrink-0 rounded-full px-3.5 text-sm font-semibold transition"
              style={{
                background: active ? 'var(--cp-copper-strong)' : 'var(--cp-surface)',
                color: active ? 'var(--cp-on-accent)' : 'var(--cp-ink)',
                border: `1px solid ${active ? 'transparent' : 'var(--cp-border)'}`,
              }}
            >
              {WEEKDAY_NAMES[d]}{d === todayDay ? ' •' : ''}
            </button>
          );
        })}
      </div>

      {/* Today's active overrides summary */}
      {isSelectedToday && todayOverrides.length > 0 && (
        <section className="cp-card space-y-2 p-3.5" style={{ background: 'var(--cp-gold-soft)' }}>
          <p className="text-xs font-bold uppercase tracking-wide">Today&apos;s Adjustments</p>
          {todayOverrides.map((ov) => (
            <div key={ov.id} className="flex items-center justify-between gap-2 text-sm">
              <span>
                <strong className="uppercase">{ov.kind}</strong>
                {ov.period_index !== null ? ` · P${ov.period_index + 1}` : ' · Whole day'}
                {ov.subject ? ` — ${ov.subject}` : ''}
                {ov.teacher ? ` (${ov.teacher})` : ''}
              </span>
              {canEdit && !readOnly && (
                <button
                  type="button"
                  onClick={async () => {
                    const backup = { ...ov };
                    await deleteDayOverride(ov.id);
                    await onRefresh();
                    if (onOfferUndo && userId) {
                      onOfferUndo(`Removed ${backup.kind} override`, async () => {
                        await createDayOverride({
                          classId: snapshot.classRecord.id,
                          userId,
                          date: backup.date,
                          kind: backup.kind,
                          periodIndex: backup.period_index,
                          subject: backup.subject ?? '',
                          teacher: backup.teacher ?? '',
                          room: backup.room ?? '',
                        });
                        await onRefresh();
                      });
                    } else {
                      onToast('Override removed.');
                    }
                  }}
                  className="rounded p-1.5"
                  aria-label="Remove override"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Period list */}
      {isSelectedToday && resolvedToday.wholeDayOverride ? (
        <div className="cp-card p-6 text-center">
          <p className="text-xs font-bold uppercase" style={{ color: 'var(--cp-copper-strong)' }}>
            {resolvedToday.wholeDayOverride.kind}
          </p>
          <p className="mt-1 text-2xl font-extrabold">{resolvedToday.wholeDayOverride.subject || 'No regular classes'}</p>
        </div>
      ) : dayPeriods.length === 0 ? (
        <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
          No periods added for {WEEKDAY_FULL[selectedDay]}.
          {canEdit && !readOnly ? ' Tap "+ Period" to build this day.' : ''}
        </div>
      ) : (
        <div className="space-y-2">
          {(isSelectedToday ? resolvedToday.periods : dayPeriods.map((p, i) => ({
            index: i,
            start_time: p.start_time,
            end_time: p.end_time,
            subject: p.subject,
            teacher: p.teacher,
            room: p.room,
            overrideKind: null as null,
            flagged: p.flagged,
            sourceId: p.id,
          }))).map((p) => {
            const base = dayPeriods.find((bp) => bp.id === p.sourceId);
            return (
              <article key={`${p.sourceId}-${p.index}`} className="cp-card flex items-start justify-between gap-3 p-4">
                <div className="flex gap-3">
                  <div className="min-w-[68px] text-xs font-semibold tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                    <div style={{ color: 'var(--cp-ink)' }}>{formatTimeShort(p.start_time)}</div>
                    <div>{formatTimeShort(p.end_time)}</div>
                    <div className="mt-0.5 text-[10px] uppercase">P{p.index + 1}</div>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold">{p.subject}</h3>
                      {p.overrideKind && (
                        <span className="rounded-full px-2 py-0.5 text-[11px] font-bold uppercase" style={{ background: 'var(--cp-gold-soft)' }}>
                          {p.overrideKind}
                        </span>
                      )}
                      {p.flagged && (
                        <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}>
                          Flagged
                        </span>
                      )}
                    </div>
                    <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                      {[p.teacher, p.room].filter(Boolean).join(' · ') || 'Details not added'}
                      {base ? ` · edited by ${memberName(base.edited_by)}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {!readOnly && userId && base && (
                    <button
                      type="button"
                      onClick={() => setFlagTarget(base.id)}
                      className="rounded-lg p-2 hover:opacity-80"
                      style={{ color: 'var(--cp-muted)' }}
                      title="Flag correction"
                      aria-label="Flag correction"
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                  )}
                  {canEdit && !readOnly && base && (
                    <button
                      type="button"
                      onClick={async () => {
                        const backup = { ...base };
                        await deleteTimetablePeriod(base.id);
                        await onRefresh();
                        if (onOfferUndo && userId) {
                          onOfferUndo(`Deleted ${backup.subject} (P${p.index + 1})`, async () => {
                            await upsertTimetablePeriod({
                              classId: snapshot.classRecord.id,
                              userId,
                              weekday: backup.weekday,
                              startTime: backup.start_time,
                              endTime: backup.end_time,
                              subject: backup.subject,
                              teacher: backup.teacher ?? '',
                              room: backup.room ?? '',
                            });
                            await onRefresh();
                          });
                        } else {
                          onToast('Period deleted.');
                        }
                      }}
                      className="rounded-lg p-2 hover:opacity-80"
                      style={{ color: 'var(--cp-danger)' }}
                      aria-label="Delete period"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add Period Sheet */}
      <ModalSheet open={showAddPeriod} title={`Add period · ${WEEKDAY_FULL[selectedDay]}`} onClose={() => setShowAddPeriod(false)}>
        <form onSubmit={handleAddPeriod} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Start</label>
              <input type="time" className="cp-input" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">End</label>
              <input type="time" className="cp-input" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Subject</label>
            <input className="cp-input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Mathematics" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Teacher (optional)</label>
              <input className="cp-input" value={teacher} onChange={(e) => setTeacher(e.target.value)} placeholder="Mrs. Sharma" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Room (optional)</label>
              <input className="cp-input" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="Rm 12" />
            </div>
          </div>
          <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Saving...' : 'Save period'}
          </button>
        </form>
      </ModalSheet>

      {/* Adjust Today / Override Sheet */}
      <ModalSheet open={showOverride} title="Adjust schedule (Override)" onClose={() => setShowOverride(false)}>
        <form onSubmit={handleAddOverride} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Date</label>
              <input type="date" className="cp-input" value={ovDate} onChange={(e) => setOvDate(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Type</label>
              <select className="cp-input" value={ovKind} onChange={(e) => setOvKind(e.target.value as OverrideKind)}>
                <option value="substitution">Substitution</option>
                <option value="free">Free period</option>
                <option value="extra">Extra class</option>
                <option value="holiday">Whole-day holiday</option>
                <option value="exam">Whole-day exam</option>
              </select>
            </div>
          </div>
          {ovKind !== 'holiday' && ovKind !== 'exam' && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Period # (1-based)</label>
              <input
                type="number"
                min={1}
                max={12}
                className="cp-input"
                value={ovIdx + 1}
                onChange={(e) => setOvIdx(Math.max(0, Number(e.target.value) - 1))}
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold">Subject / label</label>
            <input className="cp-input" value={ovSubject} onChange={(e) => setOvSubject(e.target.value)} placeholder="e.g. CS Lab / Founder's Day" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input className="cp-input" value={ovTeacher} onChange={(e) => setOvTeacher(e.target.value)} placeholder="Teacher (optional)" />
            <input className="cp-input" value={ovRoom} onChange={(e) => setOvRoom(e.target.value)} placeholder="Room (optional)" />
          </div>
          <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Applying...' : 'Apply adjustment'}
          </button>
        </form>
      </ModalSheet>

      {/* Member Flag Correction Sheet */}
      <ModalSheet open={Boolean(flagTarget)} title="Flag a timetable correction" onClose={() => setFlagTarget(null)}>
        <form onSubmit={handleFlag} className="space-y-3">
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            Only the class creator and teachers edit the timetable directly. Your note goes straight to the creator&apos;s in-app review queue.
          </p>
          <input
            className="cp-input"
            value={flagReason}
            onChange={(e) => setFlagReason(e.target.value)}
            placeholder="e.g. Period 3 moved to Lab 2"
            maxLength={500}
            required
          />
          <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Sending...' : 'Send flag'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
