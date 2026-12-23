import { getSupabase } from './supabase';

export const ADMIN_OWNER_EMAIL = 'pavitsingh1611@gmail.com';

const rawEnvPath = (import.meta.env.VITE_ADMIN_PATH as string | undefined)?.trim();
export const ADMIN_SECRET_PATH =
  rawEnvPath && rawEnvPath.startsWith('/') && rawEnvPath.length >= 6
    ? rawEnvPath.replace(/\/+$/, '')
    : '/ops-cp-7v9k4q2m';

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_OWNER_EMAIL;
}

export function isAdminSecretRoute(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === ADMIN_SECRET_PATH;
}

export interface AdminOverview {
  server_time: string;
  classes_total: number;
  classes_active: number;
  classes_archived: number;
  classes_demo: number;
  memberships_total: number;
  memberships_24h: number;
  memberships_7d: number;
  users_total: number;
  users_verified: number;
  users_anonymous: number;
  users_active_24h: number;
  assignments_total: number;
  notices_total: number;
  notes_total: number;
  quizzes_total: number;
  quiz_attempts_total: number;
  doubts_total: number;
  messages_total: number;
  feedback_open: number;
  feedback_total: number;
  flags_open: number;
  flags_total: number;
  orphans_total: number;
  ai_calls_today: number;
  ai_calls_7d: number;
}

export interface AdminClassRow {
  id: string;
  code: string;
  name: string;
  join_approval: boolean;
  archived_at: string | null;
  is_showcase: boolean;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  member_count: number;
  assignment_count: number;
  notice_count: number;
  note_count: number;
  doubt_count: number;
  message_count: number;
  last_activity_at: string | null;
}

export interface AdminFeedbackRow {
  id: string;
  class_id: string | null;
  class_name: string | null;
  class_code: string | null;
  user_id: string | null;
  message: string;
  status: 'open' | 'reviewed' | 'resolved';
  created_at: string;
}

export interface AdminFlagRow {
  id: string;
  class_id: string;
  class_name: string | null;
  class_code: string | null;
  target_table: string;
  target_id: string;
  reported_by: string | null;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
}

export interface AdminUserRow {
  id: string;
  email: string | null;
  provider: string;
  is_anonymous: boolean;
  email_confirmed_at: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  class_count: number;
}

export interface AdminActivityRow {
  id: string;
  class_id: string;
  class_name: string | null;
  class_code: string | null;
  table_name: string;
  row_id: string | null;
  changed_by: string | null;
  created_at: string;
}

export interface AdminConfigRow {
  key: string;
  value: unknown;
  updated_at: string;
}

export async function checkIsPlatformAdminRpc(): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const { data, error } = await sb.rpc('admin_is_owner');
    if (error) return false;
    return data === true;
  } catch {
    return false;
  }
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { data, error } = await sb.rpc('admin_get_overview');
  if (error) throw new Error(error.message);
  return data as AdminOverview;
}

export async function fetchAdminClasses(search = '', limit = 150): Promise<AdminClassRow[]> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { data, error } = await sb.rpc('admin_list_classes', {
    p_search: search,
    p_limit: limit,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminClassRow[];
}

export async function setAdminClassArchived(classId: string, archived: boolean): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { error } = await sb.rpc('admin_set_class_archived', {
    p_class_id: classId,
    p_archived: archived,
  });
  if (error) throw new Error(error.message);
}

export async function deleteAdminClass(classId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { error } = await sb.rpc('admin_delete_class', { p_class_id: classId });
  if (error) throw new Error(error.message);
}

export async function fetchAdminFeedback(status: string | null = null): Promise<AdminFeedbackRow[]> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { data, error } = await sb.rpc('admin_list_feedback', { p_status: status });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminFeedbackRow[];
}

export async function updateAdminFeedbackStatus(
  id: string,
  status: 'open' | 'reviewed' | 'resolved',
): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { error } = await sb.rpc('admin_update_feedback_status', { p_id: id, p_status: status });
  if (error) throw new Error(error.message);
}

export async function fetchAdminFlags(status: string | null = null): Promise<AdminFlagRow[]> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { data, error } = await sb.rpc('admin_list_content_flags', { p_status: status });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminFlagRow[];
}

export async function updateAdminFlagStatus(
  id: string,
  status: 'open' | 'resolved' | 'dismissed',
): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { error } = await sb.rpc('admin_update_flag_status', { p_id: id, p_status: status });
  if (error) throw new Error(error.message);
}

export async function fetchAdminUsers(limit = 150): Promise<AdminUserRow[]> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { data, error } = await sb.rpc('admin_list_users', { p_limit: limit });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminUserRow[];
}

export async function fetchAdminActivity(limit = 50): Promise<AdminActivityRow[]> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { data, error } = await sb.rpc('admin_list_recent_activity', { p_limit: limit });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminActivityRow[];
}

export async function fetchAdminConfig(): Promise<AdminConfigRow[]> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { data, error } = await sb.rpc('admin_get_app_config');
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminConfigRow[];
}

export async function saveAdminConfig(key: string, value: unknown): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { error } = await sb.rpc('admin_set_app_config', { p_key: key, p_value: value });
  if (error) throw new Error(error.message);
}
