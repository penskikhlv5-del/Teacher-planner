import { addDaysToKey, isoWeekday, zonedLocalToUtc } from '../calendar';
import type {
  DateRange,
  LessonFormPayload,
  LessonSeries,
  OccurrenceOverride,
  PlannerData,
  Profile,
  Student,
  StudentGroup,
} from '../../types/domain';
import { requireSupabase } from './client';

async function getOwnerId(): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw error ?? new Error('Сессия не найдена');
  return data.user.id;
}

function firstOccurrenceDate(payload: LessonFormPayload): string {
  if (payload.recurrenceKind === 'single') return payload.date;
  let candidate = payload.date;
  for (let index = 0; index < 7; index += 1) {
    if (payload.weekdays.includes(isoWeekday(candidate))) return candidate;
    candidate = addDaysToKey(candidate, 1);
  }
  return payload.date;
}

export async function fetchPlannerData(range: DateRange, timeZone: string): Promise<PlannerData> {
  const client = requireSupabase();
  const ownerId = await getOwnerId();
  const startUtc = zonedLocalToUtc(addDaysToKey(range.start, -2), '00:00', timeZone).toISOString();
  const endUtc = zonedLocalToUtc(addDaysToKey(range.end, 3), '00:00', timeZone).toISOString();

  const [profileResult, studentsResult, groupsResult, singleSeriesResult, weeklySeriesResult, movedResult] = await Promise.all([
    client.from('profiles').select('*').eq('id', ownerId).maybeSingle(),
    client.from('students').select('*').order('name'),
    client.from('groups').select('*, group_members(student_id)').order('name'),
    client
      .from('lesson_series')
      .select('*, student:students(*), group:groups(*)')
      .is('deleted_at', null)
      .eq('recurrence_kind', 'single')
      .gte('start_date', addDaysToKey(range.start, -2))
      .lte('start_date', addDaysToKey(range.end, 2)),
    client
      .from('lesson_series')
      .select('*, student:students(*), group:groups(*)')
      .is('deleted_at', null)
      .eq('recurrence_kind', 'weekly')
      .lte('start_date', addDaysToKey(range.end, 2))
      .or(`repeat_until.is.null,repeat_until.gte.${addDaysToKey(range.start, -2)}`),
    client
      .from('lesson_occurrence_overrides')
      .select('*')
      .not('actual_start_at', 'is', null)
      .gte('actual_start_at', startUtc)
      .lt('actual_start_at', endUtc),
  ]);

  const firstError = [profileResult.error, studentsResult.error, groupsResult.error, singleSeriesResult.error, weeklySeriesResult.error, movedResult.error].find(
    Boolean,
  );
  if (firstError) throw firstError;

  let profile = profileResult.data as unknown as Profile | null;
  if (!profile) {
    const now = new Date().toISOString();
    const fallback: Profile = {
      id: ownerId,
      display_name: null,
      preferred_timezone: timeZone,
      favorite_timezones: [timeZone, 'Europe/Moscow'],
      created_at: now,
      updated_at: now,
    };
    const { data, error } = await client.from('profiles').upsert(fallback).select('*').single();
    if (error) throw error;
    profile = data as unknown as Profile;
  }

  let series = [
    ...((singleSeriesResult.data ?? []) as unknown as LessonSeries[]),
    ...((weeklySeriesResult.data ?? []) as unknown as LessonSeries[]),
  ];
  const movedOverrides = (movedResult.data ?? []) as unknown as OccurrenceOverride[];
  const missingSeriesIds = [...new Set(movedOverrides.map((item) => item.series_id).filter((id) => !series.some((item) => item.id === id)))];
  if (missingSeriesIds.length) {
    const { data, error } = await client
      .from('lesson_series')
      .select('*, student:students(*), group:groups(*)')
      .in('id', missingSeriesIds)
      .is('deleted_at', null);
    if (error) throw error;
    series = [...series, ...((data ?? []) as unknown as LessonSeries[])];
  }

  const seriesIds = series.map((item) => item.id);
  let overrides: OccurrenceOverride[] = [];
  if (seriesIds.length) {
    const { data, error } = await client.from('lesson_occurrence_overrides').select('*').in('series_id', seriesIds);
    if (error) throw error;
    overrides = (data ?? []) as unknown as OccurrenceOverride[];
  }

  const groups = ((groupsResult.data ?? []) as unknown as Array<StudentGroup & { group_members?: Array<{ student_id: string }> }>).map(
    ({ group_members, ...group }) => ({ ...group, member_ids: group_members?.map((member) => member.student_id) ?? [] }),
  );

  return {
    profile,
    students: (studentsResult.data ?? []) as unknown as Student[],
    groups,
    series,
    overrides,
  };
}

export async function updateProfileTimezone(profile: Profile, timeZone: string): Promise<void> {
  const client = requireSupabase();
  const favorites = [timeZone, ...profile.favorite_timezones.filter((item) => item !== timeZone)].slice(0, 8);
  const { error } = await client
    .from('profiles')
    .update({ preferred_timezone: timeZone, favorite_timezones: favorites })
    .eq('id', profile.id);
  if (error) throw error;
}

export async function createStudent(input: { name: string; color: string; note?: string }): Promise<void> {
  const client = requireSupabase();
  const ownerId = await getOwnerId();
  const { error } = await client.from('students').insert({ owner_id: ownerId, ...input });
  if (error) throw error;
}

export async function updateStudent(id: string, input: { name: string; color: string; note?: string }): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('students').update(input).eq('id', id);
  if (error) throw error;
}

export async function createGroup(input: {
  name: string;
  color: string;
  note?: string;
  memberIds: string[];
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('save_group_with_members', {
    payload: { id: null, name: input.name, color: input.color, note: input.note ?? '', member_ids: input.memberIds },
  });
  if (error) throw error;
}

export async function updateGroup(
  id: string,
  input: { name: string; color: string; note?: string; memberIds: string[] },
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('save_group_with_members', {
    payload: { id, name: input.name, color: input.color, note: input.note ?? '', member_ids: input.memberIds },
  });
  if (error) throw error;
}

export async function setPersonArchived(table: 'students' | 'groups', id: string, archived: boolean): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from(table).update({ is_archived: archived }).eq('id', id);
  if (error) throw error;
}

export async function createLesson(payload: LessonFormPayload): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('create_lesson_with_override', {
    payload: {
      student_id: payload.studentId,
      group_id: payload.groupId,
      subject: payload.subject,
      recurrence_kind: payload.recurrenceKind,
      start_date: payload.date,
      first_occurrence_date: firstOccurrenceDate(payload),
      local_start_time: payload.time,
      duration_minutes: payload.durationMinutes,
      source_timezone: payload.timezone,
      weekdays: payload.recurrenceKind === 'weekly' ? payload.weekdays : [],
      repeat_until: payload.repeatUntil,
      color: payload.color,
      amount: payload.amount,
      currency: 'RUB',
      status: payload.status,
      homework: payload.homework,
      note: payload.note,
      is_paid: payload.isPaid,
    },
  });
  if (error) throw error;
  return data as string;
}

export async function updateLessonSeries(seriesId: string, payload: LessonFormPayload): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('lesson_series')
    .update({
      student_id: payload.studentId,
      group_id: payload.groupId,
      subject: payload.subject || null,
      recurrence_kind: payload.recurrenceKind,
      start_date: payload.date,
      local_start_time: payload.time,
      duration_minutes: payload.durationMinutes,
      source_timezone: payload.timezone,
      weekdays: payload.recurrenceKind === 'weekly' ? payload.weekdays : [],
      repeat_until: payload.repeatUntil,
      color: payload.color,
      default_amount: payload.amount,
    })
    .eq('id', seriesId);
  if (error) throw error;
}

export async function upsertOccurrenceOverride(
  series: LessonSeries,
  occurrenceDate: string,
  patch: Partial<{
    actual_start_at: string | null;
    rescheduled_from_at: string | null;
    duration_minutes: number | null;
    status: string | null;
    homework: string | null;
    note: string | null;
    is_paid: boolean | null;
    paid_at: string | null;
    amount: number | null;
    color: string | null;
    cancellation_reason: string | null;
    is_deleted: boolean;
  }>,
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('lesson_occurrence_overrides').upsert(
    {
      owner_id: series.owner_id,
      series_id: series.id,
      occurrence_date: occurrenceDate,
      ...patch,
    },
    { onConflict: 'series_id,occurrence_date' },
  );
  if (error) throw error;
}

export async function softDeleteSeries(seriesId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('lesson_series').update({ deleted_at: new Date().toISOString() }).eq('id', seriesId);
  if (error) throw error;
}

export function getErrorMessage(error: unknown): string {
  const raw = error instanceof Error
    ? error.message
    : typeof error === 'object' && error && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';
  const normalized = raw.toLocaleLowerCase('en-US');
  if (normalized.includes('invalid login credentials')) return 'Неверный email или пароль.';
  if (normalized.includes('email not confirmed')) return 'Подтвердите email по ссылке из письма.';
  if (normalized.includes('user already registered')) return 'Аккаунт с таким email уже существует.';
  if (normalized.includes('failed to fetch') || normalized.includes('network')) return 'Нет связи с сервером. Проверьте интернет и повторите.';
  if (raw) return raw;
  return 'Не удалось выполнить операцию. Попробуйте ещё раз.';
}
