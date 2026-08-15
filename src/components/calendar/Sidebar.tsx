import { CalendarDays, Check, LogOut, Search, Settings2, UserRoundPlus, UsersRound, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Profile, Student, StudentGroup } from '../../types/domain';
import { cn } from '../../lib/utils';

interface SidebarProps {
  profile: Profile;
  students: Student[];
  groups: StudentGroup[];
  hiddenTargets: Set<string>;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onToggleTarget: (key: string) => void;
  onShowAll: () => void;
  onManagePeople: () => void;
  onSignOut: () => void;
}

export function Sidebar({ profile, students, groups, hiddenTargets, mobileOpen, onCloseMobile, onToggleTarget, onShowAll, onManagePeople, onSignOut }: SidebarProps) {
  const [search, setSearch] = useState('');
  const normalized = search.trim().toLocaleLowerCase('ru-RU');
  const filteredStudents = useMemo(() => students.filter((item) => !item.is_archived && item.name.toLocaleLowerCase('ru-RU').includes(normalized)), [normalized, students]);
  const filteredGroups = useMemo(() => groups.filter((item) => !item.is_archived && item.name.toLocaleLowerCase('ru-RU').includes(normalized)), [groups, normalized]);
  const initials = (profile.display_name || 'Учитель').trim().slice(0, 1).toUpperCase();

  return (
    <>
      {mobileOpen && <button type="button" className="sidebar-scrim" aria-label="Закрыть фильтры" onClick={onCloseMobile} />}
      <aside className={cn('sidebar', mobileOpen && 'mobile-open')}>
        <div className="sidebar-brand"><div className="brand-mark"><span /></div><strong>Teacher Planner</strong><button className="icon-button sidebar-close" onClick={onCloseMobile} aria-label="Закрыть"><X size={19} /></button></div>
        <nav className="main-nav"><span className="active"><CalendarDays size={18} />Календарь</span></nav>
        <section className="sidebar-section people-filter">
          <div className="section-title"><div><p>Ученики и группы</p><small>{students.filter((item) => !item.is_archived).length + groups.filter((item) => !item.is_archived).length} в расписании</small></div><button className="icon-button small" onClick={onManagePeople} aria-label="Управлять учениками и группами"><UserRoundPlus size={17} /></button></div>
          {(students.length + groups.length) > 6 && <label className="sidebar-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Найти" /></label>}
          <div className="filter-list">
            <button className="filter-item" onClick={onShowAll}><span className={cn('filter-checkbox', hiddenTargets.size === 0 && 'checked')}>{hiddenTargets.size === 0 && <Check size={13} />}</span><UsersRound size={16} /><span>Все</span></button>
            {filteredStudents.map((student) => {
              const key = `student:${student.id}`;
              const checked = !hiddenTargets.has(key);
              return <button key={key} className="filter-item" onClick={() => onToggleTarget(key)}><span className={cn('filter-checkbox', checked && 'checked')}>{checked && <Check size={13} />}</span><span className="person-dot" style={{ background: student.color }} /><span>{student.name}</span></button>;
            })}
            {filteredGroups.map((group) => {
              const key = `group:${group.id}`;
              const checked = !hiddenTargets.has(key);
              return <button key={key} className="filter-item" onClick={() => onToggleTarget(key)}><span className={cn('filter-checkbox', checked && 'checked')}>{checked && <Check size={13} />}</span><span className="person-dot ring" style={{ background: group.color }} /><span>{group.name}</span><small>группа</small></button>;
            })}
          </div>
          {!filteredStudents.length && !filteredGroups.length && normalized && <p className="empty-inline">Никого не найдено</p>}
        </section>
        <section className="sidebar-section status-legend">
          <p>Статусы</p>
          <span><i className="status-line scheduled" />Запланировано</span>
          <span><i className="status-line completed" />Проведено</span>
          <span><i className="status-line cancelled" />Отменено</span>
          <span><i className="status-line rescheduled" />Перенесено</span>
        </section>
        <div className="sidebar-profile">
          <span className="avatar">{initials}</span>
          <div><strong>{profile.display_name || 'Учитель'}</strong><small>{profile.preferred_timezone}</small></div>
          <button className="icon-button small" onClick={onManagePeople} aria-label="Настройки"><Settings2 size={16} /></button>
          <button className="icon-button small" onClick={onSignOut} aria-label="Выйти"><LogOut size={16} /></button>
        </div>
      </aside>
    </>
  );
}
