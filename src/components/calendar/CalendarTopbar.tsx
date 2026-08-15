import { CalendarPlus2, ChevronLeft, ChevronRight, Menu, SlidersHorizontal } from 'lucide-react';
import type { CalendarView } from '../../types/domain';
import { TimezonePicker } from './TimezonePicker';

interface CalendarTopbarProps {
  title: string;
  view: CalendarView;
  isMobile: boolean;
  activeTimeZone: string;
  favoriteTimeZones: string[];
  now: Date;
  onTimeZoneChange: (timeZone: string) => void;
  onToday: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onAdd: () => void;
  onOpenFilters: () => void;
  onViewChange: (view: CalendarView) => void;
}

export function CalendarTopbar(props: CalendarTopbarProps) {
  return (
    <header className="calendar-topbar">
      <div className="topbar-title-row">
        {props.isMobile && <button className="icon-button mobile-menu" onClick={props.onOpenFilters} aria-label="Открыть фильтры"><Menu size={20} /></button>}
        <div><p className="eyebrow">Ваше расписание</p><h1>Календарь занятий</h1></div>
        {props.isMobile && <button className="icon-button" onClick={props.onOpenFilters} aria-label="Фильтры"><SlidersHorizontal size={19} /></button>}
      </div>
      <div className="calendar-toolbar">
        <div className="period-navigation">
          <button type="button" className="today-button" onClick={props.onToday}>Сегодня</button>
          <button type="button" className="icon-button" onClick={props.onPrevious} aria-label="Предыдущий период"><ChevronLeft size={19} /></button>
          <button type="button" className="icon-button" onClick={props.onNext} aria-label="Следующий период"><ChevronRight size={19} /></button>
          <strong className="period-title">{props.title}</strong>
        </div>
        {!props.isMobile && <TimezonePicker activeTimeZone={props.activeTimeZone} favoriteTimeZones={props.favoriteTimeZones} now={props.now} onChange={props.onTimeZoneChange} />}
        <button type="button" className="primary-button add-lesson-button" onClick={props.onAdd}><CalendarPlus2 size={19} /><span>Добавить урок</span></button>
      </div>
      {props.isMobile && (
        <div className="mobile-controls">
          <div className="mobile-view-switch" role="group" aria-label="Вид календаря">
            <button className={props.view === 'week' ? 'active' : ''} onClick={() => props.onViewChange('week')}>Неделя</button>
            <button className={props.view === 'list' ? 'active' : ''} onClick={() => props.onViewChange('list')}>Список</button>
          </div>
          <TimezonePicker activeTimeZone={props.activeTimeZone} favoriteTimeZones={props.favoriteTimeZones} now={props.now} onChange={props.onTimeZoneChange} />
        </div>
      )}
    </header>
  );
}
