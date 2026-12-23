// Unambiguous alphabet (excludes 0, O, 1, I)
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidClassCode(raw: string): boolean {
  const norm = normalizeCode(raw);
  return /^[A-HJ-NP-Z2-9]{6}$/.test(norm);
}

export function isValidRecoveryCode(raw: string): boolean {
  const norm = normalizeCode(raw);
  return /^[A-HJ-NP-Z2-9]{12}$/.test(norm);
}

export function formatRecoveryCode(raw: string): string {
  const norm = normalizeCode(raw).slice(0, 12);
  return norm.match(/.{1,4}/g)?.join('-') ?? norm;
}

/**
 * Generates an unambiguous random code using crypto.getRandomValues when available.
 */
export function generateCode(length = 6): string {
  const out: string[] = [];
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < length; i++) {
    const b = bytes[i] ?? 0;
    out.push(CODE_ALPHABET[b % CODE_ALPHABET.length] ?? 'A');
  }
  return out.join('');
}

/**
 * Strict URL allowlist for user-provided links (rejects javascript:, data:, vbscript:, etc.).
 */
export function sanitizeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function shareOrCopyText(text: string, title = 'ClassPulse'): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'failed';
      }
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      // Fallback below
    }
  }
  return 'failed';
}

export interface DigestInput {
  className: string;
  dateLabel: string;
  periods: { start: string; subject: string; room?: string | null; note?: string | null }[];
  dueTomorrow: { subject: string; title: string }[];
  dueLabel?: string;
  emptyDueText?: string;
  events?: { title: string; kind?: string }[];
  notices: { title: string; pinned?: boolean }[];
  wholeDayOverride?: { kind: 'holiday' | 'exam'; subject: string } | null;
  joinUrl?: string | null;
  joinCode?: string | null;
}

export function buildDigestText(input: DigestInput): string {
  const lines: string[] = [];
  lines.push(`*${input.className} — ${input.dateLabel}*`);
  lines.push('');

  if (input.wholeDayOverride) {
    const tag = input.wholeDayOverride.kind === 'holiday' ? 'HOLIDAY' : 'EXAM DAY';
    lines.push(`[${tag}] ${input.wholeDayOverride.subject || 'Schedule adjusted'}`);
    lines.push('');
  } else if (input.periods.length > 0) {
    lines.push('Schedule:');
    input.periods.slice(0, 8).forEach((p, idx) => {
      const room = p.room ? ` (${p.room})` : '';
      const note = p.note ? ` — ${p.note}` : '';
      lines.push(`${idx + 1}. ${p.start} ${p.subject}${room}${note}`);
    });
    lines.push('');
  }

  const dueHeading = input.dueLabel ?? 'Due soon';
  if (input.dueTomorrow.length > 0) {
    lines.push(`${dueHeading}:`);
    input.dueTomorrow.forEach((a) => {
      lines.push(`• ${a.subject}: ${a.title}`);
    });
    lines.push('');
  } else {
    lines.push(`${dueHeading}: ${input.emptyDueText ?? 'Nothing urgent 🎉'}`);
    lines.push('');
  }

  if (input.events && input.events.length > 0) {
    lines.push('Events today:');
    input.events.slice(0, 4).forEach((ev) => {
      const tag = ev.kind ? `[${ev.kind.toUpperCase()}] ` : '';
      lines.push(`• ${tag}${ev.title}`);
    });
    lines.push('');
  }

  if (input.notices.length > 0) {
    lines.push('Notices:');
    input.notices.slice(0, 3).forEach((n) => {
      lines.push(`${n.pinned ? '📌' : '•'} ${n.title}`);
    });
    lines.push('');
  }

  if (input.joinUrl) {
    lines.push(`Join our class: ${input.joinUrl}`);
  }
  if (input.joinCode) {
    lines.push(`Class code: ${input.joinCode}`);
  }

  return lines.join('\n').trim();
}
