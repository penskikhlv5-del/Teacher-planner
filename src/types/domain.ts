export type LessonStatus = 'scheduled' | 'completed' | 'cancelled' | 'rescheduled';
export type RecurrenceKind = 'single' | 'weekly';
export type CalendarView = 'month' | 'week' | 'list';

export interface Profile {
  id: string;
  display_name: string | null;
  preferred_timezone: string;
  favorite_timezones: string[];
  created_at: string;
  updated_at: string;
}

export interface Student {
  id: string;
  owner_id: string;
  name: string;
  color: string;
  note: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudentGroup {
  id: string;
  owner_id: string;
  name: string;
  color: string;
  note: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  member_ids?: string[];
}

export interface LessonSeries {
  id: string;
  owner_id: string;
  student_id: string | null;
  group_id: string | null;
  subject: string | null;
  recurrence_kind: RecurrenceKind;
  start_date: string;
  local_start_time: string;
  duration_minutes: number;
  source_timezone: string;
  weekdays: number[];
  repeat_until: string | null;
  color: string;
  default_amount: number | null;
  currency: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  student?: Student | null;
  group?: StudentGroup | null;
}

export interface OccurrenceOverride {
  id: string;
  owner_id: string;
  series_id: string;
  occurrence_date: string;
  rescheduled_from_at: string | null;
  actual_start_at: string | null;
  duration_minutes: number | null;
  status: LessonStatus | null;
  homework: string | null;
  note: string | null;
  is_paid: boolean | null;
  paid_at: string | null;
  amount: number | null;
  color: string | null;
  cancellation_reason: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

export interface LessonOccurrence {
  key: string;
  series: LessonSeries;
  occurrenceDate: string;
  startAt: string;
  endAt: string;
  status: LessonStatus;
  homework: string;
  note: string;
  isPaid: boolean;
  paidAt: string | null;
  amount: number | null;
  color: string;
  cancellationReason: string;
  rescheduledFromAt: string | null;
  override?: OccurrenceOverride;
}

export interface PlannerData {
  profile: Profile;
  students: Student[];
  groups: StudentGroup[];
  series: LessonSeries[];
  overrides: OccurrenceOverride[];
}

export interface DateRange {
  start: string;
  end: string;
}

export interface LessonFormPayload {
  studentId: string | null;
  groupId: string | null;
  subject: string;
  date: string;
  time: string;
  durationMinutes: number;
  timezone: string;
  recurrenceKind: RecurrenceKind;
  weekdays: number[];
  repeatUntil: string | null;
  color: string;
  status: LessonStatus;
  homework: string;
  note: string;
  amount: number | null;
  isPaid: boolean;
}

export type LessonEditScope = 'occurrence' | 'series';

export const STATUS_LABELS: Record<LessonStatus, string> = {
  scheduled: 'Запланировано',
  completed: 'Проведено',
  cancelled: 'Отменено',
  rescheduled: 'Перенесено',
};

export const STATUS_SHORT_LABELS: Record<LessonStatus, string> = {
  scheduled: 'План',
  completed: 'Проведён',
  cancelled: 'Отменён',
  rescheduled: 'Перенос',
};
