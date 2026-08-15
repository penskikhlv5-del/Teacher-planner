import { Check, ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatTimeInZone, getSupportedTimeZones, getTimeZoneCity, getTimeZoneOffsetLabel } from '../../lib/calendar';

interface TimezonePickerProps {
  activeTimeZone: string;
  favoriteTimeZones: string[];
  now: Date;
  onChange: (timeZone: string) => void;
}

export function TimezonePicker({ activeTimeZone, favoriteTimeZones, now, onChange }: TimezonePickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const timeZones = useMemo(() => getSupportedTimeZones(), []);
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('ru-RU');
    if (!query) return timeZones.slice(0, 80);
    return timeZones
      .filter((timeZone) => `${timeZone} ${getTimeZoneCity(timeZone)}`.toLocaleLowerCase('ru-RU').includes(query))
      .slice(0, 80);
  }, [search, timeZones]);
  const favorites = [...new Set(favoriteTimeZones.length ? favoriteTimeZones : [activeTimeZone, 'Europe/Moscow'])];

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  function shift(direction: -1 | 1) {
    const current = Math.max(0, favorites.indexOf(activeTimeZone));
    const next = (current + direction + favorites.length) % favorites.length;
    onChange(favorites[next]);
  }

  return (
    <div className="timezone-control" ref={rootRef}>
      <button type="button" className="clock-arrow" aria-label="Предыдущий часовой пояс" onClick={() => shift(-1)}><ChevronLeft size={17} /></button>
      <button type="button" className="active-clock" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span><small>Моё время · {getTimeZoneCity(activeTimeZone)}</small><strong>{formatTimeInZone(now, activeTimeZone)}</strong></span>
        <ChevronDown size={15} />
      </button>
      <button type="button" className="clock-arrow" aria-label="Следующий часовой пояс" onClick={() => shift(1)}><ChevronRight size={17} /></button>
      <div className="moscow-clock"><small>МСК</small><strong>{formatTimeInZone(now, 'Europe/Moscow')}</strong></div>
      {open && (
        <div className="timezone-popover">
          <div className="timezone-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} autoFocus placeholder="Город или IANA-зона" aria-label="Поиск часового пояса" /></div>
          <p className="popover-label">{search ? 'Результаты' : 'Часовые пояса'}</p>
          <div className="timezone-list" role="listbox">
            {filtered.map((timeZone) => (
              <button key={timeZone} type="button" role="option" aria-selected={timeZone === activeTimeZone} onClick={() => { onChange(timeZone); setOpen(false); setSearch(''); }}>
                <span><strong>{getTimeZoneCity(timeZone)}</strong><small>{timeZone}</small></span>
                <span className="zone-offset">{getTimeZoneOffsetLabel(timeZone, now)}</span>
                {timeZone === activeTimeZone && <Check size={16} />}
              </button>
            ))}
            {!filtered.length && <p className="empty-inline">Ничего не найдено</p>}
          </div>
        </div>
      )}
    </div>
  );
}
