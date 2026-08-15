import { CalendarDays, Cloud, LockKeyhole, Settings2 } from 'lucide-react';

export function SetupRequiredPage() {
  return (
    <main className="setup-page">
      <section className="setup-card">
        <div className="setup-illustration" aria-hidden="true">
          <div className="brand-mark large"><span /></div>
          <Cloud size={24} />
        </div>
        <p className="eyebrow">Teacher Planner</p>
        <h1>Подключите облачное хранилище</h1>
        <p className="setup-lead">
          Приложение готово работать с Supabase. Добавьте адрес проекта и публичный ключ, чтобы включить вход и сохранение расписания.
        </p>
        <ol className="setup-steps">
          <li><span>1</span><div><strong>Примените миграцию</strong><small>Файл находится в папке supabase/migrations.</small></div></li>
          <li><span>2</span><div><strong>Создайте файл .env</strong><small>Скопируйте значения из .env.example.</small></div></li>
          <li><span>3</span><div><strong>Перезапустите приложение</strong><small>Форма входа откроется автоматически.</small></div></li>
        </ol>
        <div className="setup-features" aria-label="Возможности приложения">
          <span><CalendarDays size={16} /> Полный месяц</span>
          <span><Settings2 size={16} /> Часовые пояса</span>
          <span><LockKeyhole size={16} /> Защита RLS</span>
        </div>
      </section>
    </main>
  );
}
