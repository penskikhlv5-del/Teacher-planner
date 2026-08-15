import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, Check } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Modal } from '../ui/Modal';
import type { LessonEditScope, LessonFormPayload, LessonOccurrence, LessonStatus, Student, StudentGroup } from '../../types/domain';
import { STATUS_LABELS } from '../../types/domain';
import { formatTimeInZone, getSupportedTimeZones, getTimeZoneCity, isoWeekday, toDateKey } from '../../lib/calendar';
import { cn } from '../../lib/utils';

const lessonSchema = z.object({
  targetType: z.enum(['student', 'group']),
  targetId: z.string().min(1, 'Выберите ученика или группу'),
  subject: z.string().trim().max(160),
  date: z.iso.date('Выберите дату'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Укажите время'),
  durationMinutes: z.number().int().min(5, 'Минимум 5 минут').max(720, 'Максимум 12 часов'),
  timezone: z.string().min(1),
  recurrenceKind: z.enum(['single', 'weekly']),
  weekdays: z.array(z.number().int().min(1).max(7)),
  repeatUntil: z.string(),
  status: z.enum(['scheduled', 'completed', 'cancelled', 'rescheduled']),
  homework: z.string(),
  note: z.string(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  amount: z.number().min(0).nullable(),
  isPaid: z.boolean(),
  scope: z.enum(['occurrence', 'series']),
}).superRefine((values, context) => {
  if (values.recurrenceKind === 'weekly' && !values.weekdays.length) context.addIssue({ code: 'custom', path: ['weekdays'], message: 'Выберите хотя бы один день' });
  if (values.repeatUntil && values.repeatUntil < values.date) context.addIssue({ code: 'custom', path: ['repeatUntil'], message: 'Дата окончания раньше начала' });
});

type FormValues = z.infer<typeof lessonSchema>;

const WEEKDAYS = [{ value: 1, label: 'Пн' }, { value: 2, label: 'Вт' }, { value: 3, label: 'Ср' }, { value: 4, label: 'Чт' }, { value: 5, label: 'Пт' }, { value: 6, label: 'Сб' }, { value: 7, label: 'Вс' }];
const COLORS = ['#d89a28', '#d97757', '#4f93b5', '#78a85b', '#7c6fb2', '#c65d67'];

interface LessonFormModalProps {
  open: boolean;
  initialDate: string;
  activeTimeZone: string;
  students: Student[];
  groups: StudentGroup[];
  occurrence: LessonOccurrence | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: LessonFormPayload, scope: LessonEditScope) => Promise<void>;
}

function getDefaults(initialDate: string, activeTimeZone: string, occurrence: LessonOccurrence | null): FormValues {
  if (occurrence) {
    const targetType = occurrence.series.student_id ? 'student' : 'group';
    return {
      targetType,
      targetId: occurrence.series.student_id ?? occurrence.series.group_id ?? '',
      subject: occurrence.series.subject ?? '',
      date: toDateKey(new Date(occurrence.startAt), activeTimeZone),
      time: formatTimeInZone(occurrence.startAt, activeTimeZone),
      durationMinutes: Math.round((new Date(occurrence.endAt).getTime() - new Date(occurrence.startAt).getTime()) / 60_000),
      timezone: activeTimeZone,
      recurrenceKind: occurrence.series.recurrence_kind,
      weekdays: occurrence.series.weekdays,
      repeatUntil: occurrence.series.repeat_until ?? '',
      status: occurrence.status,
      homework: occurrence.homework,
      note: occurrence.note,
      color: occurrence.color,
      amount: occurrence.amount,
      isPaid: occurrence.isPaid,
      scope: 'occurrence',
    };
  }
  const suggested = new Date();
  suggested.setMinutes(Math.ceil(suggested.getMinutes() / 15) * 15, 0, 0);
  return {
    targetType: 'student', targetId: '', subject: '', date: initialDate,
    time: formatTimeInZone(suggested, activeTimeZone), durationMinutes: 60, timezone: activeTimeZone,
    recurrenceKind: 'single', weekdays: [isoWeekday(initialDate)], repeatUntil: '', status: 'scheduled',
    homework: '', note: '', color: COLORS[0], amount: null, isPaid: false, scope: 'occurrence',
  };
}

export function LessonFormModal({ open, initialDate, activeTimeZone, students, groups, occurrence, submitting, onClose, onSubmit }: LessonFormModalProps) {
  const timeZones = useMemo(() => getSupportedTimeZones(), []);
  const { register, control, watch, setValue, reset, handleSubmit, formState: { errors, isDirty } } = useForm<FormValues>({ resolver: zodResolver(lessonSchema), defaultValues: getDefaults(initialDate, activeTimeZone, occurrence) });
  const targetType = watch('targetType');
  const recurrenceKind = watch('recurrenceKind');
  const color = watch('color');
  const isRecurringEdit = Boolean(occurrence && occurrence.series.recurrence_kind === 'weekly');

  useEffect(() => {
    if (open) reset(getDefaults(initialDate, activeTimeZone, occurrence));
  }, [activeTimeZone, initialDate, occurrence, open, reset]);

  const submit = handleSubmit(async (values) => {
    const payload: LessonFormPayload = {
      studentId: values.targetType === 'student' ? values.targetId : null,
      groupId: values.targetType === 'group' ? values.targetId : null,
      subject: values.subject.trim(), date: values.date, time: values.time, durationMinutes: values.durationMinutes,
      timezone: values.timezone, recurrenceKind: values.recurrenceKind, weekdays: values.recurrenceKind === 'weekly' ? values.weekdays : [],
      repeatUntil: values.recurrenceKind === 'weekly' && values.repeatUntil ? values.repeatUntil : null,
      color: values.color, status: values.status as LessonStatus, homework: values.homework.trim(), note: values.note.trim(), amount: values.amount, isPaid: values.isPaid,
    };
    await onSubmit(payload, values.scope);
  });

  function requestClose() {
    if (isDirty && !submitting && !window.confirm('Закрыть форму? Несохранённые изменения будут потеряны.')) return;
    onClose();
  }

  return (
    <Modal open={open} onClose={requestClose} title={occurrence ? 'Изменить урок' : 'Новый урок'} description={occurrence ? 'Выберите, что именно нужно изменить.' : 'Добавьте разовое занятие или серию.'} className="lesson-form-modal">
      <form className="lesson-form" onSubmit={submit}>
        {isRecurringEdit && <Controller control={control} name="scope" render={({ field }) => <div className="scope-switch"><button type="button" className={field.value === 'occurrence' ? 'active' : ''} onClick={() => field.onChange('occurrence')}>Только этот урок</button><button type="button" className={field.value === 'series' ? 'active' : ''} onClick={() => field.onChange('series')}>Вся серия</button></div>} />}
        <div className="lesson-form-grid">
          <section className="form-block">
            <h3><span><CalendarClock size={17} /></span>Кому и когда</h3>
            <div className="target-type-switch"><label><input type="radio" value="student" {...register('targetType', { onChange: () => setValue('targetId', '') })} /><span>Индивидуально</span></label><label><input type="radio" value="group" {...register('targetType', { onChange: () => setValue('targetId', '') })} /><span>Группа</span></label></div>
            <label className="field-label">{targetType === 'student' ? 'Ученик' : 'Группа'}<select {...register('targetId')}><option value="">Выберите</option>{(targetType === 'student' ? students : groups).filter((item) => !item.is_archived).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{errors.targetId && <span className="field-error">{errors.targetId.message}</span>}</label>
            <label className="field-label">Предмет или название<input {...register('subject')} placeholder="Например, английский" /></label>
            <div className="field-row three"><label className="field-label">Дата<input type="date" {...register('date')} /></label><label className="field-label">Начало<input type="time" {...register('time')} /></label><label className="field-label">Минут<input type="number" min="5" max="720" step="5" {...register('durationMinutes', { valueAsNumber: true })} /></label></div>
            <label className="field-label">Часовой пояс<select {...register('timezone')}>{timeZones.map((zone) => <option key={zone} value={zone}>{getTimeZoneCity(zone)} · {zone}</option>)}</select></label>
          </section>
          <section className="form-block">
            <h3>Повторение и детали</h3>
            <label className="field-label">Повторение<select {...register('recurrenceKind')}><option value="single">Не повторяется</option><option value="weekly">По выбранным дням</option></select></label>
            {recurrenceKind === 'weekly' && <Controller control={control} name="weekdays" render={({ field }) => <div className="weekday-selector">{WEEKDAYS.map((day) => <button type="button" key={day.value} className={field.value.includes(day.value) ? 'active' : ''} onClick={() => field.onChange(field.value.includes(day.value) ? field.value.filter((value) => value !== day.value) : [...field.value, day.value])}>{day.label}</button>)}</div>} />}
            {errors.weekdays && <span className="field-error block">{errors.weekdays.message}</span>}
            {recurrenceKind === 'weekly' && <label className="field-label">Окончание серии<input type="date" {...register('repeatUntil')} /><small>Оставьте пустым, если серия без даты окончания.</small>{errors.repeatUntil && <span className="field-error">{errors.repeatUntil.message}</span>}</label>}
            <label className="field-label">Статус<select {...register('status')}>{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <fieldset className="color-field"><legend>Цвет</legend><div>{COLORS.map((item) => <button type="button" key={item} className={cn(color === item && 'selected')} style={{ background: item }} onClick={() => setValue('color', item)} aria-label={`Цвет ${item}`}>{color === item && <Check size={14} />}</button>)}</div><input type="hidden" {...register('color')} /></fieldset>
          </section>
          <section className="form-block full-width notes-block">
            <div><label className="field-label">Домашнее задание<textarea {...register('homework')} rows={3} placeholder="Что выполнить к следующему уроку" /></label><label className="field-label">Заметка преподавателя<textarea {...register('note')} rows={3} placeholder="Видна только вам" /></label></div>
            <div><label className="field-label">Стоимость, ₽<input type="number" min="0" step="0.01" {...register('amount', { setValueAs: (value: string) => value === '' ? null : Number(value) })} placeholder="Необязательно" /></label><label className="paid-checkbox"><input type="checkbox" {...register('isPaid')} /><span><Check size={15} /></span>Оплачено</label></div>
          </section>
        </div>
        <div className="modal-actions lesson-actions"><button type="button" className="secondary-button" onClick={requestClose}>Отмена</button><button className="primary-button" disabled={submitting}>{submitting ? 'Сохраняем…' : occurrence ? 'Сохранить изменения' : 'Добавить в расписание'}</button></div>
      </form>
    </Modal>
  );
}
