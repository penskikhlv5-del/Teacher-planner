import { TZDate } from '@date-fns/tz';
import { addDays, addMonths, differenceInCalendarDays, endOfMonth, startOfMonth } from 'date-fns';

const DATE_KEY_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();

function getDateKeyFormatter(timeZone: string) {
  const cached = DATE_KEY_FORMATTER_CACHE.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  DATE_KEY_FORMATTER_CACHE.set(timeZone, formatter);
  return formatter;
}

export function toDateKey(date: Date, timeZone = 'UTC'): string {
  const parts = getDateKeyFormatter(timeZone).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (!year || !month || !day) throw new Error('Не удалось определить дату');
  return `${year}-${month}-${day}`;
}

export function dateKeyToUtcDate(dateKey: string): Date {
  return new Date(`${dateKey}T12:00:00.000Z`);
}

export function addDaysToKey(dateKey: string, amount: number): string {
  return toDateKey(addDays(dateKeyToUtcDate(dateKey), amount), 'UTC');
}

export function addMonthsToKey(dateKey: string, amount: number): string {
  return toDateKey(addMonths(dateKeyToUtcDate(dateKey), amount), 'UTC');
}

export function startOfMonthKey(dateKey: string): string {
  return toDateKey(startOfMonth(dateKeyToUtcDate(dateKey)), 'UTC');
}

export function endOfMonthKey(dateKey: string): string {
  return toDateKey(endOfMonth(dateKeyToUtcDate(dateKey)), 'UTC');
}

export function isoWeekday(dateKey: string): number {
  const weekday = dateKeyToUtcDate(dateKey).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

export function startOfIsoWeekKey(dateKey: string): string {
  return addDaysToKey(dateKey, 1 - isoWeekday(dateKey));
}

export function endOfIsoWeekKey(dateKey: string): string {
  return addDaysToKey(startOfIsoWeekKey(dateKey), 6);
}

export function getMonthGrid(dateKey: string): { days: string[]; rows: number; start: string; end: string } {
  const monthStart = startOfMonthKey(dateKey);
  const monthEnd = endOfMonthKey(dateKey);
  const start = startOfIsoWeekKey(monthStart);
  const naturalEnd = endOfIsoWeekKey(monthEnd);
  const naturalRows = Math.ceil((differenceInCalendarDays(dateKeyToUtcDate(naturalEnd), dateKeyToUtcDate(start)) + 1) / 7);
  const rows = Math.max(5, naturalRows);
  const end = addDaysToKey(start, rows * 7 - 1);
  return {
    start,
    end,
    rows,
    days: Array.from({ length: rows * 7 }, (_, index) => addDaysToKey(start, index)),
  };
}

export function zonedLocalToUtc(dateKey: string, localTime: string, timeZone: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hours, minutes] = localTime.split(':').map(Number);
  const zonedDate = new TZDate(year, month - 1, day, hours, minutes, 0, timeZone);
  return new Date(zonedDate.getTime());
}

export function formatTimeInZone(iso: string | Date, timeZone: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(typeof iso === 'string' ? new Date(iso) : iso);
}

export function formatDateInZone(iso: string | Date, timeZone: string, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...options,
  }).format(typeof iso === 'string' ? new Date(iso) : iso);
}

export function formatMonthTitle(dateKey: string): string {
  const title = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    dateKeyToUtcDate(dateKey),
  );
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function formatDayHeading(dateKey: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(dateKeyToUtcDate(dateKey));
}

export function getTimeZoneOffsetLabel(timeZone: string, at = new Date()): string {
  const part = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'longOffset',
  })
    .formatToParts(at)
    .find((item) => item.type === 'timeZoneName')?.value;
  return part?.replace('GMT', 'UTC') ?? 'UTC';
}

export function getTimeZoneCity(timeZone: string): string {
  const city = timeZone.split('/').at(-1)?.replaceAll('_', ' ') ?? timeZone;
  return city;
}

export function getSupportedTimeZones(): string[] {
  if ('supportedValuesOf' in Intl) {
    return Intl.supportedValuesOf('timeZone');
  }
  return [
    'Europe/London',
    'Europe/Berlin',
    'Europe/Moscow',
    'Asia/Yekaterinburg',
    'Asia/Almaty',
    'Asia/Tashkent',
    'Asia/Dubai',
    'Asia/Bangkok',
    'Asia/Shanghai',
    'Asia/Tokyo',
    'America/New_York',
    'America/Los_Angeles',
  ];
}
