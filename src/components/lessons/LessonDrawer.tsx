import { Ban, CalendarClock, Check, ChevronDown, Clock3, CreditCard, Edit3, FileText, MoreVertical, Repeat2, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { formatDateInZone, formatTimeInZone } from '../../lib/calendar';
import { getTargetName } from '../../lib/utils';
import { STATUS_LABELS, type LessonOccurrence, type LessonStatus } from '../../types/domain';

interface LessonDrawerProps {
  occurrence: LessonOccurrence | null;
  activeTimeZone: string;
  saving: boolean;
  onClose: () => void;
  onEdit: () => void;
  onUpdateDetails: (details: { homework: string; note: string; isPaid: boolean; amount: number | null }) => Promise<void>;
  onSetStatus: (status: LessonStatus) => Promise<void>;
  onDeleteOccurrence: () => Promise<void>;
  onDeleteSeries: () => Promise<void>;
}

export function LessonDrawer({ occurrence, activeTimeZone, saving, onClose, onEdit, onUpdateDetails, onSetStatus, onDeleteOccurrence, onDeleteSeries }: LessonDrawerProps) {
  const [homework, setHomework] = useState(occurrence?.homework ?? '');
  const [note, setNote] = useState(occurrence?.note ?? '');
  const [isPaid, setIsPaid] = useState(occurrence?.isPaid ?? false);
  const [amount, setAmount] = useState(occurrence?.amount?.toString() ?? '');
  const [menuOpen, setMenuOpen] = useState(false);

  if (!occurrence) return null;
  const recurring = occurrence.series.recurrence_kind === 'weekly';
  const weekdays = occurrence.series.weekdays.map((day) => ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'][day - 1]).join(', ');

  return (
    <aside className="lesson-drawer" aria-label="Подробности урока">
      <header className="drawer-header">
        <div className={`status-badge ${occurrence.status}`}><i />{STATUS_LABELS[occurrence.status]}</div>
        <div className="drawer-header-actions">
          <button className="icon-button" onClick={onEdit} aria-label="Редактировать"><Edit3 size={17} /></button>
          <div className="drawer-menu-wrap">
            <button className="icon-button" onClick={() => setMenuOpen((value) => !value)} aria-label="Меню удаления" aria-expanded={menuOpen}><MoreVertical size={18} /></button>
            {menuOpen && <div className="drawer-menu">
              <button onClick={() => { setMenuOpen(false); if (window.confirm('Удалить только этот урок? Остальные уроки серии останутся.')) void onDeleteOccurrence(); }}><Trash2 size={16} />Удалить только этот урок</button>
              {recurring && <button className="danger" onClick={() => { setMenuOpen(false); if (window.confirm('Удалить всю серию? Все её уроки исчезнут из календаря.')) void onDeleteSeries(); }}><Trash2 size={16} />Удалить всю серию</button>}
            </div>}
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Закрыть"><X size={19} /></button>
        </div>
      </header>
      <div className="drawer-content">
        <div className="lesson-heading"><span className="lesson-color-large" style={{ background: occurrence.color }} /><div><p>{occurrence.series.student_id ? 'Индивидуальный урок' : 'Групповое занятие'}</p><h2>{getTargetName(occurrence.series)}</h2><span>{occurrence.series.subject || 'Без предмета'}</span></div></div>
        <div className="lesson-meta">
          <div><CalendarClock size={18} /><span><strong>{formatDateInZone(occurrence.startAt, activeTimeZone, { weekday: 'long', day: 'numeric', month: 'long' })}</strong><small>{formatTimeInZone(occurrence.startAt, activeTimeZone)}–{formatTimeInZone(occurrence.endAt, activeTimeZone)} · {activeTimeZone}</small></span></div>
          <div><Clock3 size={18} /><span><strong>{occurrence.series.duration_minutes} минут</strong><small>Продолжительность занятия</small></span></div>
          {recurring && <div><Repeat2 size={18} /><span><strong>Каждую неделю: {weekdays}</strong><small>{occurrence.series.repeat_until ? `До ${occurrence.series.repeat_until}` : 'Без даты окончания'}</small></span></div>}
          {occurrence.rescheduledFromAt && <div className="reschedule-note"><CalendarClock size={18} /><span><strong>Урок был перенесён</strong><small>С {formatDateInZone(occurrence.rescheduledFromAt, activeTimeZone, { day: 'numeric', month: 'short' })}, {formatTimeInZone(occurrence.rescheduledFromAt, activeTimeZone)}</small></span></div>}
        </div>
        <label className="drawer-field status-select">Статус<div><select value={occurrence.status} disabled={saving} onChange={(event) => void onSetStatus(event.target.value as LessonStatus)}>{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><ChevronDown size={16} /></div></label>
        <label className="drawer-field"><span><FileText size={16} />Домашнее задание</span><textarea rows={4} value={homework} onChange={(event) => setHomework(event.target.value)} placeholder="Задание ещё не добавлено" /></label>
        <label className="drawer-field"><span><Edit3 size={16} />Заметка</span><textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Личная заметка преподавателя" /></label>
        <section className="payment-card">
          <header><span><CreditCard size={17} />Оплата</span><label className="paid-toggle"><input type="checkbox" checked={isPaid} onChange={(event) => setIsPaid(event.target.checked)} /><span>{isPaid ? <Check size={14} /> : null}</span>{isPaid ? 'Оплачено' : 'Не оплачено'}</label></header>
          <label>Стоимость<div><input type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /><span>₽</span></div></label>
        </section>
        <button className="primary-button drawer-save" disabled={saving} onClick={() => void onUpdateDetails({ homework: homework.trim(), note: note.trim(), isPaid, amount: amount ? Number(amount) : null })}>{saving ? 'Сохраняем…' : 'Сохранить детали'}</button>
        <div className="drawer-quick-actions">
          <button className="secondary-button" onClick={onEdit}><CalendarClock size={17} />Перенести или изменить</button>
          {occurrence.status !== 'cancelled' && <button className="danger-button" disabled={saving} onClick={() => void onSetStatus('cancelled')}><Ban size={17} />Отменить урок</button>}
        </div>
      </div>
    </aside>
  );
}
