import { safeGetLocal, safeSetLocal } from './storage';
import { getSupabase } from './supabase';

const OTP_RATE_KEY = 'cp.v1.otpTimestamps';
const MAX_OTP_PER_HOUR = 3;

export type OAuthProvider = 'google' | 'apple';

export function getOtpQuotaRemaining(): number {
  const raw = safeGetLocal(OTP_RATE_KEY);
  const now = Date.now();
  const list: number[] = raw ? (JSON.parse(raw) as number[]).filter((t) => now - t < 3600_000) : [];
  return Math.max(0, MAX_OTP_PER_HOUR - list.length);
}

function recordOtpSend(): boolean {
  const raw = safeGetLocal(OTP_RATE_KEY);
  const now = Date.now();
  const list: number[] = raw ? (JSON.parse(raw) as number[]).filter((t) => now - t < 3600_000) : [];
  if (list.length >= MAX_OTP_PER_HOUR) return false;
  list.push(now);
  safeSetLocal(OTP_RATE_KEY, JSON.stringify(list));
  return true;
}

export function friendlyAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes('anonymous') && lower.includes('disabled')) {
    return 'Anonymous sign-ins are turned off in Supabase Dashboard right now (Authentication → Sign In / Providers → Allow anonymous sign-ins).';
  }
  if (lower.includes('unsupported provider') || (lower.includes('provider') && lower.includes('not enabled'))) {
    return 'This provider is not enabled yet in Supabase Dashboard (Authentication → Sign In / Providers). Email OTP is live right now!';
  }
  if (lower.includes('rate limit') || lower.includes('too many') || lower.includes('429')) {
    return 'Too many tries — please wait a bit before trying again.';
  }
  if (lower.includes('manual') && lower.includes('linking')) {
    return 'Manual identity linking needs to be enabled in Supabase Dashboard.';
  }
  if (lower.includes('invalid') && lower.includes('token')) {
    return 'That code did not match or expired. Check the latest email and try again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Could not reach ClassPulse — check your internet connection.';
  }
  return msg || 'Something went wrong — please try again.';
}

/**
 * Ensures an anonymous session exists ONLY when the user explicitly initiates an action
 * (join, create, sandbox clone, or explicit code recovery).
 * NEVER called silently on app boot when a saved session failed to restore (GOLDEN RULE).
 */
export async function ensureExplicitAnonymousSession(): Promise<{ userId: string } | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured in this environment.' };

  try {
    const { data: existing } = await sb.auth.getSession();
    if (existing.session?.user?.id) {
      return { userId: existing.session.user.id };
    }
    const { data, error } = await sb.auth.signInAnonymously();
    if (error || !data.user) {
      return { error: friendlyAuthError(error ?? new Error('Anonymous sign-in failed')) };
    }
    return { userId: data.user.id };
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

/**
 * Direct Email Sign-In / Sign-Up (6-digit OTP via Brevo SMTP).
 * Creates a full account if new, or signs into existing email account.
 */
export async function sendEmailSignInOtp(email: string): Promise<{ ok: true } | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured.' };
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return { error: 'Enter a valid email address.' };
  }
  if (!recordOtpSend()) {
    return { error: 'Too many OTP requests (limit 3/hour). Try again after some time.' };
  }
  const { error } = await sb.auth.signInWithOtp({
    email: clean,
    options: { shouldCreateUser: true },
  });
  if (error) return { error: friendlyAuthError(error) };
  return { ok: true };
}

export async function verifyEmailSignInOtp(email: string, token: string): Promise<{ userId: string; email: string | null } | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { data, error } = await sb.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: 'email',
  });
  if (error || !data.user) return { error: friendlyAuthError(error ?? new Error('Invalid code')) };
  return { userId: data.user.id, email: data.user.email ?? null };
}

/**
 * Direct OAuth Sign-In (Google or Apple).
 * Note: requires provider toggle + OAuth credentials inside Supabase Dashboard.
 */
export async function signInWithOAuthProvider(provider: OAuthProvider): Promise<{ ok: true } | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin },
  });
  if (error) return { error: friendlyAuthError(error) };
  return { ok: true };
}

/**
 * SAVE MY ACCESS (upgrade CURRENT anonymous user to email — RESTORE-ORIGINAL model).
 * Uses auth.updateUser({ email }) -> Supabase EMAIL-CHANGE template -> same user id!
 */
export async function sendUpgradeEmailOtp(email: string): Promise<{ ok: true } | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured.' };
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return { error: 'Enter a valid email address.' };
  }
  if (!recordOtpSend()) {
    return { error: 'Too many OTP requests (limit 3/hour). Try again after some time.' };
  }
  const { error } = await sb.auth.updateUser({ email: clean });
  if (error) return { error: friendlyAuthError(error) };
  return { ok: true };
}

export async function verifyUpgradeEmailOtp(email: string, token: string): Promise<{ userId: string } | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { data, error } = await sb.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: 'email_change',
  });
  if (error || !data.user) return { error: friendlyAuthError(error ?? new Error('Invalid code')) };
  return { userId: data.user.id };
}

/**
 * RECOVER ACCESS via email (fresh device — RESTORE-ORIGINAL model).
 * Uses auth.signInWithOtp({ email, shouldCreateUser: false }) -> restores SAME user id.
 */
export async function sendRecoverEmailOtp(email: string): Promise<{ ok: true } | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured.' };
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return { error: 'Enter a valid email address.' };
  }
  if (!recordOtpSend()) {
    return { error: 'Too many OTP requests (limit 3/hour). Try again after some time.' };
  }
  const { error } = await sb.auth.signInWithOtp({
    email: clean,
    options: { shouldCreateUser: false },
  });
  if (error) return { error: friendlyAuthError(error) };
  return { ok: true };
}

export async function verifyRecoverEmailOtp(email: string, token: string): Promise<{ userId: string } | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { data, error } = await sb.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: 'email',
  });
  if (error || !data.user) return { error: friendlyAuthError(error ?? new Error('Invalid code')) };
  return { userId: data.user.id };
}

/**
 * Link Google or Apple identity to an existing anonymous session (Manual Linking ON).
 */
export async function linkOAuthIdentity(provider: OAuthProvider): Promise<{ ok: true } | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.linkIdentity({
    provider,
    options: { redirectTo: window.location.origin },
  });
  if (error) return { error: friendlyAuthError(error) };
  return { ok: true };
}

export async function linkGoogleIdentity(): Promise<{ ok: true } | { error: string }> {
  return linkOAuthIdentity('google');
}

export async function signOutSession(): Promise<void> {
  const sb = getSupabase();
  if (sb) await sb.auth.signOut();
}
