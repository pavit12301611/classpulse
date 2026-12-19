export type Role = 'creator' | 'teacher' | 'member';
export type OverrideKind = 'substitution' | 'free' | 'extra' | 'holiday' | 'exam';
export type EventKind = 'exam' | 'opportunity' | 'community';
export type NoteKind = 'image' | 'pdf' | 'text' | 'other';
export type ThemeMode = 'system' | 'light' | 'dark';
export type Lang = 'en' | 'hi';

export interface ClassRecord {
  id: string;
  name: string;
  join_approval: boolean;
  archived_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  is_demo?: boolean;
  is_showcase?: boolean;
  my_role?: Role;
  my_display_name?: string;
  my_avatar_emoji?: string;
}

export interface ClassMember {
  id: string;
  class_id: string;
  user_id: string;
  display_name: string;
  avatar_emoji: string;
  role: Role;
  joined_at: string;
}

export interface JoinRequest {
  id: string;
  class_id: string;
  user_id: string;
  display_name: string;
  avatar_emoji: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface TimetablePeriod {
  id: string;
  class_id: string;
  weekday: number; // 0 = Sun .. 6 = Sat
  start_time: string; // HH:MM:SS or HH:MM
  end_time: string;
  subject: string;
  teacher: string | null;
  room: string | null;
  flagged: boolean;
  edited_by: string;
  updated_at: string;
}

export interface DayOverride {
  id: string;
  class_id: string;
  date: string; // YYYY-MM-DD (IST)
  kind: OverrideKind;
  period_index: number | null;
  subject: string;
  teacher: string | null;
  room: string | null;
  edited_by: string;
  updated_at: string;
}

export interface Assignment {
  id: string;
  class_id: string;
  created_by: string;
  subject: string;
  title: string;
  details: string | null;
  due_at: string; // UTC ISO
  created_at: string;
  updated_at: string;
}

export interface Notice {
  id: string;
  class_id: string;
  created_by: string;
  title: string;
  body: string;
  pinned: boolean;
  link_url: string | null;
  flagged: boolean;
  created_at: string;
  updated_at: string;
}

export interface NoteFile {
  id: string;
  class_id: string;
  uploaded_by: string;
  storage_path: string;
  title: string;
  kind: NoteKind;
  body_text: string | null;
  size_bytes: number;
  flagged: boolean;
  created_at: string;
}

export interface BoardEvent {
  id: string;
  class_id: string;
  created_by: string;
  kind: EventKind;
  title: string;
  details: string | null;
  occurs_on: string; // YYYY-MM-DD
  remind_on: string | null;
  link_url: string | null;
  updated_at: string;
}

export interface Quiz {
  id: string;
  class_id: string;
  created_by: string;
  title: string;
  source_excerpt: string;
  model: string | null;
  generated_by_ai: boolean;
  created_at: string;
  updated_at: string;
}

export interface QuizQuestion {
  id: string;
  quiz_id: string;
  idx: number;
  prompt: string;
  options: string[];
  correct_idx: number;
}

export interface QuizAttempt {
  id: string;
  quiz_id: string;
  user_id: string;
  score: number;
  total: number;
  public_score: boolean;
  created_at: string;
}

export interface ContentFlag {
  id: string;
  class_id: string;
  target_table: string;
  target_id: string;
  reported_by: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
}

export interface ClassSnapshot {
  classRecord: ClassRecord;
  members: ClassMember[];
  periods: TimetablePeriod[];
  overrides: DayOverride[];
  assignments: Assignment[];
  doneIds: string[];
  notices: Notice[];
  notes: NoteFile[];
  events: BoardEvent[];
  quizzes: Quiz[];
  questionsByQuiz: Record<string, QuizQuestion[]>;
  attemptsByQuiz: Record<string, QuizAttempt[]>;
  joinRequests: JoinRequest[];
  contentFlags: ContentFlag[];
  fetchedAtMs: number;
  serverTimeIso: string | null;
}

export type RealtimeStatus = 'connecting' | 'live' | 'error' | 'offline' | 'readonly';

export interface SavedProfile {
  id: string; // local profile key
  userId: string;
  displayName: string;
  avatarEmoji: string;
  lastClassId: string | null;
  lastClassName: string | null;
  accessToken: string;
  refreshToken: string;
  updatedAt: number;
}
