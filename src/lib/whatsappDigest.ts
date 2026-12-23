import { safeGetLocal, safeSetLocal } from './storage';
import { getIstDateString, getIstMinutesOfDay, parseTimeToMinutes } from './time';

export const APK_DOWNLOAD_URL =
  'https://github.com/pavit12301611/classpulse/releases/latest/download/ClassPulse.apk';

export interface WhatsAppRecipient {
  id: string;
  label: string;
  kind: 'contact' | 'group';
  phone?: string; // Digits only with country code, e.g. 919876543210
  groupLink?: string; // Optional https://chat.whatsapp.com/... reference
}

export interface DailyDigestConfig {
  enabled: boolean;
  sendTime: string; // HH:MM (24h IST)
  linkedPhone: string; // Creator's WhatsApp number (digits only)
  recipients: WhatsAppRecipient[];
  defaultRecipientId: string | null;
  includePinnedNotices: boolean;
  includeEvents: boolean;
  lastSentDate: string | null; // YYYY-MM-DD (IST)
}

export const DEFAULT_DAILY_DIGEST_CONFIG: DailyDigestConfig = {
  enabled: false,
  sendTime: '07:30',
  linkedPhone: '',
  recipients: [],
  defaultRecipientId: null,
  includePinnedNotices: true,
  includeEvents: true,
  lastSentDate: null,
};

const STORAGE_PREFIX = 'cp.v1.dailyDigest.';

/**
 * Strips non-digits and auto-prefixes India country code (91) for 10-digit numbers.
 */
export function sanitizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits.slice(0, 15);
}

/**
 * Allows only official WhatsApp group invite URLs when storing a group link reference.
 */
export function sanitizeWhatsAppGroupLink(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'chat.whatsapp.com' || parsed.hostname === 'www.chat.whatsapp.com')
    ) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Builds the direct class join URL (never the plain homepage URL).
 */
export function buildClassJoinUrl(
  origin: string,
  classId: string,
  joinCode: string | null | undefined,
  isShowcase = false,
): string {
  const base = origin.replace(/\/+$/, '');
  const cleanCode = joinCode?.trim().toUpperCase();
  if (cleanCode) {
    return `${base}/join?code=${encodeURIComponent(cleanCode)}`;
  }
  if (isShowcase) {
    return `${base}/join?code=10-DEMO`;
  }
  return `${base}/c/${encodeURIComponent(classId)}`;
}

/**
 * Builds an official wa.me link targeting a saved contact directly, or the WhatsApp chat/group picker.
 */
export function buildWhatsAppDirectUrl(
  text: string,
  recipient?: WhatsAppRecipient | null,
): string {
  const encoded = encodeURIComponent(text);
  if (recipient?.kind === 'contact' && recipient.phone) {
    const cleanPhone = sanitizeWhatsAppPhone(recipient.phone);
    if (cleanPhone.length >= 11) {
      return `https://wa.me/${cleanPhone}?text=${encoded}`;
    }
  }
  return `https://wa.me/?text=${encoded}`;
}

export function loadDailyDigestConfig(classId: string): DailyDigestConfig {
  const raw = safeGetLocal(`${STORAGE_PREFIX}${classId}`);
  if (!raw) return { ...DEFAULT_DAILY_DIGEST_CONFIG };
  try {
    const parsed = JSON.parse(raw) as Partial<DailyDigestConfig>;
    return {
      ...DEFAULT_DAILY_DIGEST_CONFIG,
      ...parsed,
      recipients: Array.isArray(parsed.recipients) ? parsed.recipients : [],
    };
  } catch {
    return { ...DEFAULT_DAILY_DIGEST_CONFIG };
  }
}

export function saveDailyDigestConfig(classId: string, cfg: DailyDigestConfig): void {
  safeSetLocal(`${STORAGE_PREFIX}${classId}`, JSON.stringify(cfg));
}

export function markDailyDigestSent(classId: string, istDateStr: string): DailyDigestConfig {
  const current = loadDailyDigestConfig(classId);
  const next: DailyDigestConfig = { ...current, lastSentDate: istDateStr };
  saveDailyDigestConfig(classId, next);
  return next;
}

export function getDefaultRecipient(cfg: DailyDigestConfig): WhatsAppRecipient | null {
  if (cfg.recipients.length === 0) return null;
  if (cfg.defaultRecipientId) {
    const found = cfg.recipients.find((r) => r.id === cfg.defaultRecipientId);
    if (found) return found;
  }
  return cfg.recipients[0] ?? null;
}

/**
 * Returns true when daily digest reminder mode is ON, today's digest hasn't been sent yet,
 * and current IST time has reached the creator's configured sendTime.
 */
export function shouldShowDailyDigestPrompt(cfg: DailyDigestConfig, nowMs: number): boolean {
  if (!cfg.enabled) return false;
  const todayIst = getIstDateString(nowMs);
  if (cfg.lastSentDate === todayIst) return false;
  const targetMins = parseTimeToMinutes(cfg.sendTime || '07:30');
  const currentMins = getIstMinutesOfDay(nowMs);
  return currentMins >= targetMins;
}

/**
 * Filters assignments strictly to a single IST calendar date (never pulls tomorrow/future days).
 */
export function filterItemsForSingleDate<T extends { due_at: string }>(
  items: T[],
  istDateStr: string,
): T[] {
  return items.filter((item) => {
    const ms = Date.parse(item.due_at);
    if (Number.isNaN(ms)) return false;
    return getIstDateString(ms) === istDateStr;
  });
}
