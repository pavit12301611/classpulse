import { Check, Pause, Play, RotateCcw, Volume2, VolumeX, Flame, Target, Wind } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { safeGetLocal, safeSetLocal } from '../../lib/storage';
import { getIstDateString } from '../../lib/time';
import type { ClassSnapshot } from '../../types';
import { WellbeingSupportCard } from './WellbeingSupportCard';

const PRESETS = [
  { id: 'gentle10', label: 'Just 10m', minutes: 10 },
  { id: 'focus25', label: 'Focus 25m', minutes: 25 },
  { id: 'deep50', label: 'Deep 50m', minutes: 50 },
  { id: 'sprint15', label: 'Sprint 15m', minutes: 15 },
  { id: 'break5', label: 'Break 5m', minutes: 5 },
] as const;

const BREATH_PHASES = [
  { label: 'Breathe in slowly', secs: 4, scale: 1.18 },
  { label: 'Hold gently', secs: 4, scale: 1.18 },
  { label: 'Breathe out softly', secs: 4, scale: 0.88 },
  { label: 'Rest & release', secs: 4, scale: 0.88 },
] as const;

const CALM_REMINDERS = [
  'You do not have to finish everything tonight — just one small step counts.',
  'Pause your shoulders, unclench your jaw, take one slow breath.',
  'Ten focused minutes beats two hours of anxious scrolling.',
  'Progress matters way more than perfection. You are doing enough.',
];

const STATS_KEY = 'cp.v1.focusStats';

interface FocusStats {
  lastDate: string;
  todayMinutes: number;
  sessionsToday: number;
  streakDays: number;
}

function loadStats(): FocusStats {
  const today = getIstDateString(Date.now());
  try {
    const raw = safeGetLocal(STATS_KEY);
    if (!raw) return { lastDate: today, todayMinutes: 0, sessionsToday: 0, streakDays: 0 };
    const parsed = JSON.parse(raw) as FocusStats;
    if (parsed.lastDate === today) return parsed;
    const yesterday = getIstDateString(Date.now() - 86_400_000);
    return {
      lastDate: today,
      todayMinutes: 0,
      sessionsToday: 0,
      streakDays: parsed.lastDate === yesterday ? parsed.streakDays : 0,
    };
  } catch {
    return { lastDate: today, todayMinutes: 0, sessionsToday: 0, streakDays: 0 };
  }
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + i * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.14 + 1.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.14);
      osc.stop(ctx.currentTime + i * 0.14 + 1.15);
    });
  } catch {
    // Audio unavailable
  }
}

export function FocusTab({
  snapshot,
  onToast,
}: {
  snapshot: ClassSnapshot;
  onToast: (msg: string) => void;
}) {
  const [presetId, setPresetId] = useState<(typeof PRESETS)[number]['id']>('focus25');
  const totalSeconds = (PRESETS.find((p) => p.id === presetId)?.minutes ?? 25) * 60;
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);
  const [running, setRunning] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [ambientOn, setAmbientOn] = useState(false);
  const [stats, setStats] = useState<FocusStats>(() => loadStats());
  const [breathOn, setBreathOn] = useState(false);
  const [breathTick, setBreathTick] = useState(0);
  const [reminderIdx, setReminderIdx] = useState(0);

  const noiseRef = useRef<{ ctx: AudioContext; source: AudioBufferSourceNode } | null>(null);

  // Guided 4-4-4-4 Box Breathing reset timer
  useEffect(() => {
    if (!breathOn) {
      setBreathTick(0);
      return;
    }
    const id = window.setInterval(() => setBreathTick((t) => (t + 1) % 16), 1000);
    return () => window.clearInterval(id);
  }, [breathOn]);

  const breathPhase = BREATH_PHASES[Math.floor(breathTick / 4)] ?? BREATH_PHASES[0]!;
  const breathCount = 4 - (breathTick % 4);

  // Stop ambient noise on unmount
  useEffect(() => {
    return () => {
      if (noiseRef.current) {
        try {
          noiseRef.current.source.stop();
          void noiseRef.current.ctx.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const toggleAmbient = () => {
    if (ambientOn) {
      if (noiseRef.current) {
        try {
          noiseRef.current.source.stop();
          void noiseRef.current.ctx.close();
        } catch {
          // ignore
        }
        noiseRef.current = null;
      }
      setAmbientOn(false);
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        onToast('Ambient sound unavailable in this browser.');
        return;
      }
      const ctx = new AudioCtx();
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Soft warm brown noise for calm studying
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i]!;
        data[i] = data[i]! * 2.8;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const gain = ctx.createGain();
      gain.gain.value = 0.08;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      noiseRef.current = { ctx, source };
      setAmbientOn(true);
    } catch {
      onToast('Could not start study sound — tap again.');
    }
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playGentleChime();
          const mins = PRESETS.find((p) => p.id === presetId)?.minutes ?? 25;
          if (presetId !== 'break5') {
            setStats((cur) => {
              const next: FocusStats = {
                lastDate: getIstDateString(Date.now()),
                todayMinutes: cur.todayMinutes + mins,
                sessionsToday: cur.sessionsToday + 1,
                streakDays: Math.max(1, cur.sessionsToday === 0 ? cur.streakDays + 1 : cur.streakDays),
              };
              safeSetLocal(STATS_KEY, JSON.stringify(next));
              return next;
            });
            onToast(`Session complete! +${mins} focused minutes.`);
          } else {
            onToast('Break over — ready for the next round?');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, presetId, onToast]);

  const selectPreset = (id: (typeof PRESETS)[number]['id']) => {
    setRunning(false);
    setPresetId(id);
    const m = PRESETS.find((p) => p.id === id)?.minutes ?? 25;
    setSecondsLeft(m * 60);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const progress = Math.max(0, Math.min(1, 1 - secondsLeft / Math.max(1, totalSeconds)));
  const deg = Math.round(progress * 360);

  const pendingAssignments = snapshot.assignments.filter((a) => !snapshot.doneIds.includes(a.id));
  const activeTask = pendingAssignments.find((a) => a.id === selectedTaskId);

  return (
    <div className="cp-screen-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Focus Studio</h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            Distraction-free Pomodoro timer + calm study sound · private to your device
          </p>
        </div>
        <button
          type="button"
          onClick={toggleAmbient}
          className={`cp-btn min-h-[40px] px-3 text-xs ${ambientOn ? 'cp-btn-gold' : 'cp-btn-secondary'}`}
        >
          {ambientOn ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
          {ambientOn ? 'Rain noise ON' : 'Study sound'}
        </button>
      </div>

      {/* Stats Bento Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="cp-card p-3.5 text-center">
          <div className="flex items-center justify-center gap-1 text-lg font-extrabold tabular-nums">
            <Flame className="h-4 w-4" style={{ color: 'var(--cp-ember)' }} aria-hidden="true" />
            {stats.streakDays}
          </div>
          <div className="text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>Day streak</div>
        </div>
        <div className="cp-card p-3.5 text-center">
          <div className="text-lg font-extrabold tabular-nums">{stats.todayMinutes}m</div>
          <div className="text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>Focused today</div>
        </div>
        <div className="cp-card p-3.5 text-center">
          <div className="text-lg font-extrabold tabular-nums">{stats.sessionsToday}</div>
          <div className="text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>Sessions</div>
        </div>
      </div>

      {/* Timer Hero Card */}
      <section className="cp-card-elevated flex flex-col items-center gap-5 p-6 sm:p-8">
        <div className="flex flex-wrap justify-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => selectPreset(p.id)}
              className="min-h-[38px] rounded-full border px-3.5 text-xs font-semibold transition"
              style={{
                background: presetId === p.id ? 'var(--cp-copper-strong)' : 'var(--cp-surface)',
                color: presetId === p.id ? 'var(--cp-on-accent)' : 'var(--cp-ink)',
                borderColor: presetId === p.id ? 'transparent' : 'var(--cp-border)',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Conic-gradient progress ring */}
        <div
          className="relative flex h-56 w-56 items-center justify-center rounded-full sm:h-64 sm:w-64"
          style={{
            background: `conic-gradient(${presetId === 'break5' ? 'var(--cp-success)' : 'var(--cp-copper)'} ${deg}deg, var(--cp-surface-alt) ${deg}deg)`,
            padding: '10px',
            boxShadow: running ? 'var(--cp-shadow-glow)' : 'var(--cp-shadow-1)',
          }}
        >
          <div
            className="flex h-full w-full flex-col items-center justify-center rounded-full"
            style={{ background: 'var(--cp-surface)' }}
          >
            <span className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--cp-muted)' }}>
              {presetId === 'break5' ? 'Recharge' : running ? 'Focusing' : 'Ready'}
            </span>
            <span className="mt-1 font-mono text-5xl font-extrabold tracking-tight tabular-nums sm:text-6xl">
              {mm}:{ss}
            </span>
            {activeTask && (
              <span className="mt-2 max-w-[155px] truncate rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ background: 'var(--cp-gold-soft)' }}>
                {activeTask.subject}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (secondsLeft === 0) setSecondsLeft(totalSeconds);
              setRunning((r) => !r);
            }}
            className="cp-btn cp-btn-primary min-w-[140px]"
          >
            {running ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {running ? 'Pause' : secondsLeft === 0 ? 'Restart' : 'Start Focus'}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(totalSeconds);
            }}
            className="cp-btn cp-btn-secondary px-3.5"
            aria-label="Reset timer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Link a task from Deadline Radar */}
      <section className="cp-card space-y-2.5 p-4">
        <label htmlFor="focus-task" className="flex items-center gap-1.5 text-sm font-bold">
          <Target className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          Focus on a class deadline
        </label>
        {pendingAssignments.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            All homework checked off — use this session for exam revision!
          </p>
        ) : (
          <select
            id="focus-task"
            className="cp-input text-sm"
            value={selectedTaskId}
            onChange={(e) => setSelectedTaskId(e.target.value)}
          >
            <option value="">General study / revision</option>
            {pendingAssignments.map((a) => (
              <option key={a.id} value={a.id}>
                [{a.subject}] {a.title}
              </option>
            ))}
          </select>
        )}
        {activeTask && (
          <p className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--cp-success)' }}>
            <Check className="h-3.5 w-3.5" /> Focusing on: <strong>{activeTask.title}</strong>
          </p>
        )}
      </section>

      {/* Guided 4-4-4-4 Box Breathing Reset (Exam Stress Relief) */}
      <section className="cp-card space-y-3 p-4 sm:p-5" style={{ background: 'var(--cp-grad-soft)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-bold">
              <Wind className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
              1-Minute Calm Breath Reset
            </p>
            <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
              Feeling overwhelmed before exams? Try 4-4-4-4 box breathing to settle your mind.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBreathOn((b) => !b)}
            className={`cp-btn min-h-[38px] px-3.5 text-xs ${breathOn ? 'cp-btn-gold' : 'cp-btn-primary'}`}
          >
            {breathOn ? 'Stop breathing' : 'Start reset'}
          </button>
        </div>

        {breathOn && (
          <div className="flex flex-col items-center gap-2 py-3">
            <div
              className="flex h-28 w-28 items-center justify-center rounded-full border-4 transition-transform duration-1000 ease-in-out"
              style={{
                borderColor: 'var(--cp-copper)',
                background: 'var(--cp-surface)',
                boxShadow: 'var(--cp-shadow-glow)',
                transform: `scale(${breathPhase.scale})`,
              }}
            >
              <span className="font-mono text-2xl font-extrabold tabular-nums">{breathCount}</span>
            </div>
            <p className="text-sm font-bold" style={{ color: 'var(--cp-copper-strong)' }}>{breathPhase.label}</p>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs" style={{ background: 'var(--cp-surface)' }}>
          <span className="italic" style={{ color: 'var(--cp-muted)' }}>&ldquo;{CALM_REMINDERS[reminderIdx]}&rdquo;</span>
          <button
            type="button"
            onClick={() => setReminderIdx((i) => (i + 1) % CALM_REMINDERS.length)}
            className="shrink-0 font-bold underline"
            style={{ color: 'var(--cp-copper-strong)' }}
          >
            Next
          </button>
        </div>
      </section>

      <WellbeingSupportCard />
    </div>
  );
}
