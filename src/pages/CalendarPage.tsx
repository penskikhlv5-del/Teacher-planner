import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from '../components/calendar/Sidebar';
import { CalendarTopbar } from '../components/calendar/CalendarTopbar';
import { MonthGrid } from '../components/calendar/MonthGrid';
import { MobileCalendar } from '../components/calendar/MobileCalendar';
import { LessonDrawer } from '../components/lessons/LessonDrawer';
import { LessonFormModal } from '../components/lessons/LessonFormModal';
import { PeopleDialog } from '../components/students/PeopleDialog';
import { useAuth } from '../features/auth/AuthProvider';
import { useClock } from '../hooks/useClock';
import { useMediaQuery } from '../hooks/useMediaQuery';
import {
  addDaysToKey,
  addMonthsToKey,
  endOfIsoWeekKey,
  endOfMonthKey,
  expandSeries,
  formatMonthTitle,
  getMonthGrid,
  groupOccurrencesByDisplayDate,
  startOfIsoWeekKey,
  startOfMonthKey,
  toDateKey,
  zonedLocalToUtc,
} from '../lib/calendar';
import {
  createLesson,
  fetchPlannerData,
  getErrorMessage,
  softDeleteSeries,
  updateLessonSeries,
  updateProfileTimezone,
  upsertOccurrenceOverride,
} from '../lib/supabase/repository';
import type { CalendarView, DateRange, LessonEditScope, LessonFormPayload, LessonOccurrence, LessonStatus } from '../types/domain';

function getRange(anchor: string, view: CalendarView): DateRange {
  if (view === 'week') return { start: startOfIsoWeekKey(anchor), end: endOfIsoWeekKey(anchor) };
  return { start: startOfMonthKey(anchor), end: endOfMonthKey(anchor) };
}

function getWeekTitle(anchor: string): string {
  const start = startOfIsoWeekKey(anchor);
  const end = endOfIsoWeekKey(anchor);
  const startDay = Number(start.slice(-2));
  const endDay = Number(end.slice(-2));
  const endTitle = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${end}T12:00:00Z`));
  return start.slice(0, 7) === end.slice(0, 7) ? `${startDay}–${endDay} ${endTitle}` : `${startDay} ${formatMonthTitle(start)} — ${endDay} ${endTitle}`;
}

export function CalendarPage() {
  const now = useClock();
  const isMobile = useMediaQuery('(max-width: 820px)');
  const queryClient = useQueryClient();
  const { user, signOut } = useAuth();
  const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const [activeTimeZone, setActiveTimeZone] = useState(browserTimeZone);
  const [view, setView] = useState<CalendarView>(() => window.matchMedia('(max-width: 820px)').matches ? 'week' : 'month');
  const [anchorDate, setAnchorDate] = useState(() => toDateKey(new Date(), browserTimeZone));
  const [hiddenTargets, setHiddenTargets] = useState<Set<string>>(new Set());
  const [selectedOccurrence, setSelectedOccurrence] = useState<LessonOccurrence | null>(null);
  const [formOccurrence, setFormOccurrence] = useState<LessonOccurrence | null>(null);
  const [formDate, setFormDate] = useState(anchorDate);
  const [formOpen, setFormOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'error' } | null>(null);
  const timeZoneInitialized = useRef(false);
  const effectiveView: CalendarView = isMobile ? (view === 'month' ? 'week' : view) : 'month';
  const range = useMemo(() => getRange(anchorDate, effectiveView), [anchorDate, effectiveView]);
  const queryRange = useMemo(() => effectiveView === 'month' ? { start: getMonthGrid(anchorDate).start, end: getMonthGrid(anchorDate).end } : range, [anchorDate, effectiveView, range]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const plannerQuery = useQuery({
    queryKey: ['planner', queryRange.start, queryRange.end, activeTimeZone, user?.id],
    queryFn: () => fetchPlannerData(queryRange, activeTimeZone),
    enabled: Boolean(user),
  });

  useEffect(() => {
    const preferred = plannerQuery.data?.profile.preferred_timezone;
    if (!preferred || timeZoneInitialized.current) return;
    timeZoneInitialized.current = true;
    setActiveTimeZone(preferred);
    setAnchorDate(toDateKey(new Date(), preferred));
  }, [plannerQuery.data?.profile.preferred_timezone]);

  const occurrences = useMemo(() => {
    if (!plannerQuery.data) return [];
    return expandSeries(plannerQuery.data.series, plannerQuery.data.overrides, queryRange, activeTimeZone).filter((occurrence) => {
      const targetKey = occurrence.series.student_id ? `student:${occurrence.series.student_id}` : `group:${occurrence.series.group_id}`;
      return !hiddenTargets.has(targetKey);
    });
  }, [activeTimeZone, hiddenTargets, plannerQuery.data, queryRange]);
  const occurrencesByDate = useMemo(() => groupOccurrencesByDisplayDate(occurrences, activeTimeZone), [activeTimeZone, occurrences]);
  const currentOccurrence = useMemo(
    () => selectedOccurrence ? occurrences.find((item) => item.key === selectedOccurrence.key) ?? selectedOccurrence : null,
    [occurrences, selectedOccurrence],
  );

  async function refreshPlanner() {
    await queryClient.invalidateQueries({ queryKey: ['planner'] });
  }

  function showError(error: unknown) {
    setToast({ message: getErrorMessage(error), kind: 'error' });
  }

  const lessonMutation = useMutation({
    mutationFn: async ({ payload, scope }: { payload: LessonFormPayload; scope: LessonEditScope }) => {
      if (!formOccurrence) return createLesson(payload);
      if (scope === 'series') {
        await updateLessonSeries(formOccurrence.series.id, payload);
        await upsertOccurrenceOverride(formOccurrence.series, formOccurrence.occurrenceDate, {
          status: payload.status,
          homework: payload.homework || null,
          note: payload.note || null,
          is_paid: payload.isPaid,
          paid_at: payload.isPaid ? formOccurrence.paidAt ?? new Date().toISOString() : null,
          amount: payload.amount,
          color: payload.color,
          is_deleted: false,
        });
        return formOccurrence.series.id;
      }
      const baseStart = zonedLocalToUtc(
        formOccurrence.occurrenceDate,
        formOccurrence.series.local_start_time,
        formOccurrence.series.source_timezone,
      );
      const requestedStart = zonedLocalToUtc(payload.date, payload.time, payload.timezone);
      const moved = requestedStart.toISOString() !== baseStart.toISOString();
      await upsertOccurrenceOverride(formOccurrence.series, formOccurrence.occurrenceDate, {
        actual_start_at: moved ? requestedStart.toISOString() : null,
        rescheduled_from_at: moved ? formOccurrence.rescheduledFromAt ?? baseStart.toISOString() : null,
        duration_minutes: payload.durationMinutes,
        status: moved && payload.status === 'scheduled' ? 'rescheduled' : payload.status,
        homework: payload.homework || null,
        note: payload.note || null,
        is_paid: payload.isPaid,
        paid_at: payload.isPaid ? formOccurrence.paidAt ?? new Date().toISOString() : null,
        amount: payload.amount,
        color: payload.color,
        is_deleted: false,
      });
      return formOccurrence.series.id;
    },
    onSuccess: async () => {
      setFormOpen(false);
      setFormOccurrence(null);
      setToast({ message: 'Урок сохранён', kind: 'success' });
      await refreshPlanner();
    },
    onError: showError,
  });

  const detailMutation = useMutation({
    mutationFn: async ({ homework, note, isPaid, amount }: { homework: string; note: string; isPaid: boolean; amount: number | null }) => {
      if (!currentOccurrence) return;
      await upsertOccurrenceOverride(currentOccurrence.series, currentOccurrence.occurrenceDate, {
        homework: homework || null,
        note: note || null,
        is_paid: isPaid,
        paid_at: isPaid ? currentOccurrence.paidAt ?? new Date().toISOString() : null,
        amount,
        is_deleted: false,
      });
    },
    onSuccess: async () => { setToast({ message: 'Детали урока сохранены', kind: 'success' }); await refreshPlanner(); },
    onError: showError,
  });

  const actionMutation = useMutation({
    mutationFn: async (action: { kind: 'status'; status: LessonStatus } | { kind: 'delete-occurrence' } | { kind: 'delete-series' }) => {
      if (!currentOccurrence) return;
      if (action.kind === 'delete-series') await softDeleteSeries(currentOccurrence.series.id);
      else if (action.kind === 'delete-occurrence') await upsertOccurrenceOverride(currentOccurrence.series, currentOccurrence.occurrenceDate, { is_deleted: true });
      else await upsertOccurrenceOverride(currentOccurrence.series, currentOccurrence.occurrenceDate, { status: action.status, is_deleted: false });
    },
    onSuccess: async (_data, action) => {
      if (action.kind !== 'status') setSelectedOccurrence(null);
      setToast({ message: action.kind === 'status' ? 'Статус обновлён' : action.kind === 'delete-series' ? 'Серия удалена' : 'Урок удалён из расписания', kind: 'success' });
      await refreshPlanner();
    },
    onError: showError,
  });

  async function changeTimeZone(nextTimeZone: string) {
    if (!plannerQuery.data || nextTimeZone === activeTimeZone) return;
    const previous = activeTimeZone;
    setActiveTimeZone(nextTimeZone);
    setAnchorDate(toDateKey(new Date(), nextTimeZone));
    try {
      await updateProfileTimezone(plannerQuery.data.profile, nextTimeZone);
      await refreshPlanner();
    } catch (error) {
      setActiveTimeZone(previous);
      showError(error);
    }
  }

  function openCreate(date = toDateKey(now, activeTimeZone)) {
    setFormOccurrence(null); setFormDate(date); setFormOpen(true);
  }

  function openEdit() {
    if (!currentOccurrence) return;
    setFormOccurrence(currentOccurrence); setFormDate(currentOccurrence.occurrenceDate); setFormOpen(true);
  }

  function navigatePeriod(direction: -1 | 1) {
    setAnchorDate((current) => effectiveView === 'week' ? addDaysToKey(current, direction * 7) : addMonthsToKey(current, direction));
  }

  if (plannerQuery.isPending || !plannerQuery.data) {
    if (plannerQuery.isError) {
      return <main className="query-error"><AlertCircle size={28} /><h1>Не удалось загрузить расписание</h1><p>{getErrorMessage(plannerQuery.error)}</p><button className="primary-button" onClick={() => void plannerQuery.refetch()}><RefreshCw size={17} />Повторить</button></main>;
    }
    return <main className="planner-loading"><div className="sidebar-skeleton" /><div className="calendar-skeleton"><span /><span /><div /></div></main>;
  }

  const data = plannerQuery.data;
  const monthGrid = getMonthGrid(anchorDate);
  const todayKey = toDateKey(now, activeTimeZone);
  const title = effectiveView === 'week' ? getWeekTitle(anchorDate) : formatMonthTitle(anchorDate);

  return (
    <div className={`planner-shell ${selectedOccurrence ? 'drawer-open' : ''}`}>
      <Sidebar
        profile={data.profile}
        students={data.students}
        groups={data.groups}
        hiddenTargets={hiddenTargets}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onToggleTarget={(key) => setHiddenTargets((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; })}
        onShowAll={() => setHiddenTargets(new Set())}
        onManagePeople={() => { setPeopleOpen(true); setMobileSidebarOpen(false); }}
        onSignOut={() => void signOut().catch(showError)}
      />
      <main className="calendar-main">
        <CalendarTopbar
          title={title}
          view={effectiveView}
          isMobile={isMobile}
          activeTimeZone={activeTimeZone}
          favoriteTimeZones={data.profile.favorite_timezones}
          now={now}
          onTimeZoneChange={(zone) => void changeTimeZone(zone)}
          onToday={() => setAnchorDate(todayKey)}
          onPrevious={() => navigatePeriod(-1)}
          onNext={() => navigatePeriod(1)}
          onAdd={() => openCreate()}
          onOpenFilters={() => setMobileSidebarOpen(true)}
          onViewChange={setView}
        />
        {isMobile ? (
          <MobileCalendar view={effectiveView} anchorDate={anchorDate} todayKey={todayKey} occurrencesByDate={occurrencesByDate} timeZone={activeTimeZone} onDayClick={openCreate} onOccurrenceClick={setSelectedOccurrence} />
        ) : (
          <MonthGrid days={monthGrid.days} rows={monthGrid.rows} monthKey={anchorDate} todayKey={todayKey} occurrencesByDate={occurrencesByDate} timeZone={activeTimeZone} onDayClick={openCreate} onOccurrenceClick={setSelectedOccurrence} />
        )}
      </main>
      <LessonDrawer
        key={`${currentOccurrence?.key ?? 'empty'}:${currentOccurrence?.override?.updated_at ?? ''}`}
        occurrence={currentOccurrence}
        activeTimeZone={activeTimeZone}
        saving={detailMutation.isPending || actionMutation.isPending}
        onClose={() => setSelectedOccurrence(null)}
        onEdit={openEdit}
        onUpdateDetails={async (details) => { await detailMutation.mutateAsync(details); }}
        onSetStatus={async (status) => { await actionMutation.mutateAsync({ kind: 'status', status }); }}
        onDeleteOccurrence={async () => { await actionMutation.mutateAsync({ kind: 'delete-occurrence' }); }}
        onDeleteSeries={async () => { await actionMutation.mutateAsync({ kind: 'delete-series' }); }}
      />
      <LessonFormModal
        open={formOpen}
        initialDate={formDate}
        activeTimeZone={activeTimeZone}
        students={data.students}
        groups={data.groups}
        occurrence={formOccurrence}
        submitting={lessonMutation.isPending}
        onClose={() => { setFormOpen(false); setFormOccurrence(null); }}
        onSubmit={async (payload, scope) => { await lessonMutation.mutateAsync({ payload, scope }); }}
      />
      <PeopleDialog open={peopleOpen} students={data.students} groups={data.groups} onClose={() => setPeopleOpen(false)} onChanged={refreshPlanner} onError={(message) => setToast({ message, kind: 'error' })} />
      {toast && <div className={`toast ${toast.kind}`} role="status"><span>{toast.kind === 'success' ? '✓' : '!'}</span>{toast.message}<button onClick={() => setToast(null)} aria-label="Закрыть">×</button></div>}
    </div>
  );
}
