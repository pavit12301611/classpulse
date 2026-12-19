import type { Assignment } from '../types';

export type UrgencyLevel = 'overdue' | 'due_soon' | 'upcoming' | 'calm' | 'done';

export interface RankedAssignment {
  assignment: Assignment;
  urgency: UrgencyLevel;
  hoursRemaining: number;
  ringFraction: number; // 0..1 for conic-gradient urgency ring
  label: string;
}

/**
 * Classifies and ranks assignments strictly from trusted server time (never device clock alone).
 * Buckets:
 *   overdue   -> past due (< 0h)
 *   due_soon  -> due within 24h
 *   upcoming  -> due within 72h
 *   calm      -> due > 72h away
 *   done      -> completed by current user
 */
export function rankAssignments(
  assignments: Assignment[],
  doneIds: ReadonlySet<string>,
  nowMs: number,
): RankedAssignment[] {
  const ranked: RankedAssignment[] = assignments.map((assignment) => {
    const dueMs = Date.parse(assignment.due_at);
    const hoursRemaining = (dueMs - nowMs) / (60 * 60 * 1000);

    if (doneIds.has(assignment.id)) {
      return {
        assignment,
        urgency: 'done',
        hoursRemaining,
        ringFraction: 1,
        label: 'Done',
      };
    }

    if (hoursRemaining < 0) {
      const hrs = Math.max(1, Math.round(Math.abs(hoursRemaining)));
      const label = hrs >= 24 ? `${Math.round(hrs / 24)}d overdue` : `${hrs}h overdue`;
      return {
        assignment,
        urgency: 'overdue',
        hoursRemaining,
        ringFraction: 1,
        label,
      };
    }

    if (hoursRemaining <= 24) {
      const hrs = Math.max(1, Math.ceil(hoursRemaining));
      return {
        assignment,
        urgency: 'due_soon',
        hoursRemaining,
        ringFraction: Math.max(0.18, 1 - hoursRemaining / 24),
        label: `Due in ${hrs}h`,
      };
    }

    if (hoursRemaining <= 72) {
      const days = Math.ceil(hoursRemaining / 24);
      return {
        assignment,
        urgency: 'upcoming',
        hoursRemaining,
        ringFraction: 0.45,
        label: `Due in ${days}d`,
      };
    }

    const days = Math.ceil(hoursRemaining / 24);
    return {
      assignment,
      urgency: 'calm',
      hoursRemaining,
      ringFraction: 0.18,
      label: `In ${days}d`,
    };
  });

  const order: Record<UrgencyLevel, number> = {
    overdue: 0,
    due_soon: 1,
    upcoming: 2,
    calm: 3,
    done: 4,
  };

  return ranked.sort((a, b) => {
    const bucketDiff = order[a.urgency] - order[b.urgency];
    if (bucketDiff !== 0) return bucketDiff;
    return a.hoursRemaining - b.hoursRemaining;
  });
}

/**
 * Duplicate-homework hint detector (prevents noisy duplicate posts in a class).
 */
export function findPossibleDuplicate(
  subject: string,
  title: string,
  existing: Assignment[],
): Assignment | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const sNorm = norm(subject);
  const tTokens = new Set(norm(title).split(/\s+/).filter((w) => w.length >= 3));
  if (tTokens.size === 0) return null;

  for (const a of existing) {
    if (norm(a.subject) !== sNorm) continue;
    const aTokens = norm(a.title).split(/\s+/).filter((w) => w.length >= 3);
    if (aTokens.length === 0) continue;
    const overlap = aTokens.filter((w) => tTokens.has(w)).length;
    if (overlap / Math.max(tTokens.size, aTokens.length) >= 0.6) {
      return a;
    }
  }
  return null;
}
