import { Archive, Pencil, Plus, RotateCcw, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Modal } from '../ui/Modal';
import type { Student, StudentGroup } from '../../types/domain';
import { createGroup, createStudent, setPersonArchived, updateGroup, updateStudent } from '../../lib/supabase/repository';

const DEFAULT_COLORS = ['#d89a28', '#d97757', '#4f93b5', '#78a85b', '#7c6fb2', '#c65d67'];

interface PeopleDialogProps {
  open: boolean;
  students: Student[];
  groups: StudentGroup[];
  onClose: () => void;
  onChanged: () => Promise<void>;
  onError: (message: string) => void;
}

export function PeopleDialog({ open, students, groups, onClose, onChanged, onError }: PeopleDialogProps) {
  const [kind, setKind] = useState<'student' | 'group'>('student');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [color, setColor] = useState(DEFAULT_COLORS[0]);
  const [memberIds, setMemberIds] = useState<string[]>([]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error('Введите имя или название группы.');
      if (kind === 'student') {
        if (editingId) await updateStudent(editingId, { name: name.trim(), color, note: note.trim() });
        else await createStudent({ name: name.trim(), color, note: note.trim() });
      } else if (editingId) {
        await updateGroup(editingId, { name: name.trim(), color, note: note.trim(), memberIds });
      } else {
        await createGroup({ name: name.trim(), color, note: note.trim(), memberIds });
      }
    },
    onSuccess: async () => { resetForm(); await onChanged(); },
    onError: (error) => onError(error instanceof Error ? error.message : 'Не удалось сохранить.'),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ table, id, archived }: { table: 'students' | 'groups'; id: string; archived: boolean }) => setPersonArchived(table, id, archived),
    onSuccess: onChanged,
    onError: (error) => onError(error instanceof Error ? error.message : 'Не удалось изменить запись.'),
  });

  function resetForm(nextKind = kind) {
    setKind(nextKind);
    setEditingId(null);
    setName('');
    setNote('');
    setColor(nextKind === 'student' ? DEFAULT_COLORS[0] : DEFAULT_COLORS[4]);
    setMemberIds([]);
  }

  function editStudent(student: Student) {
    setKind('student'); setEditingId(student.id); setName(student.name); setNote(student.note ?? ''); setColor(student.color); setMemberIds([]);
  }

  function editGroup(group: StudentGroup) {
    setKind('group'); setEditingId(group.id); setName(group.name); setNote(group.note ?? ''); setColor(group.color); setMemberIds(group.member_ids ?? []);
  }

  return (
    <Modal open={open} onClose={onClose} title="Ученики и группы" description="Добавляйте участников, чтобы быстро создавать занятия." className="people-modal">
      <div className="people-layout">
        <div className="people-list-panel">
          <div className="people-kind-tabs">
            <button className={kind === 'student' ? 'active' : ''} onClick={() => resetForm('student')}>Ученики <span>{students.filter((item) => !item.is_archived).length}</span></button>
            <button className={kind === 'group' ? 'active' : ''} onClick={() => resetForm('group')}>Группы <span>{groups.filter((item) => !item.is_archived).length}</span></button>
          </div>
          <div className="people-list">
            {(kind === 'student' ? students : groups).map((person) => (
              <div className={`person-row ${person.is_archived ? 'archived' : ''}`} key={person.id}>
                <i style={{ background: person.color }} /><div><strong>{person.name}</strong><small>{person.is_archived ? 'В архиве' : person.note || (kind === 'group' ? 'Группа' : 'Ученик')}</small></div>
                <button className="icon-button small" onClick={() => kind === 'student' ? editStudent(person as Student) : editGroup(person as StudentGroup)} aria-label="Редактировать"><Pencil size={15} /></button>
                <button className="icon-button small" onClick={() => archiveMutation.mutate({ table: kind === 'student' ? 'students' : 'groups', id: person.id, archived: !person.is_archived })} aria-label={person.is_archived ? 'Вернуть из архива' : 'Архивировать'}>{person.is_archived ? <RotateCcw size={15} /> : <Archive size={15} />}</button>
              </div>
            ))}
            {!(kind === 'student' ? students : groups).length && <div className="empty-people"><UsersRound size={24} /><p>Здесь пока пусто</p></div>}
          </div>
        </div>
        <form className="person-form" onSubmit={(event) => { event.preventDefault(); saveMutation.mutate(); }}>
          <div className="form-section-heading"><span className="round-icon"><Plus size={18} /></span><div><strong>{editingId ? 'Изменить' : 'Добавить'} {kind === 'student' ? 'ученика' : 'группу'}</strong><small>Цвет появится в календаре</small></div></div>
          <label className="field-label">{kind === 'student' ? 'Имя' : 'Название'}<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder={kind === 'student' ? 'Например, Анна' : 'Например, Группа B1'} /></label>
          <fieldset className="color-field"><legend>Цвет</legend><div>{DEFAULT_COLORS.map((item) => <button type="button" key={item} className={color === item ? 'selected' : ''} style={{ background: item }} onClick={() => setColor(item)} aria-label={`Выбрать цвет ${item}`} />)}</div></fieldset>
          {kind === 'group' && (
            <fieldset className="member-field"><legend>Участники</legend><div>{students.filter((item) => !item.is_archived).map((student) => <label key={student.id}><input type="checkbox" checked={memberIds.includes(student.id)} onChange={() => setMemberIds((current) => current.includes(student.id) ? current.filter((id) => id !== student.id) : [...current, student.id])} /><span style={{ background: student.color }} />{student.name}</label>)}</div><small>Состав группы можно оставить пустым.</small></fieldset>
          )}
          <label className="field-label">Заметка<textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="Необязательно" /></label>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => resetForm()}>Очистить</button><button className="primary-button" disabled={saveMutation.isPending}>{saveMutation.isPending ? 'Сохраняем…' : editingId ? 'Сохранить' : 'Добавить'}</button></div>
        </form>
      </div>
    </Modal>
  );
}
