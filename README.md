# Teacher Planner

Полноценный облачный календарь для частного преподавателя: разовые и повторяющиеся уроки, исключения из серии, переносы, отмены, домашние задания, оплаты, фильтры и корректное отображение в разных часовых поясах.

## Стек

- React + TypeScript + Vite
- Tailwind CSS
- Supabase Auth + Postgres + Row Level Security
- TanStack Query
- React Hook Form + Zod
- date-fns + `@date-fns/tz`
- Vitest, Testing Library и Playwright
- Vercel

## Требования

- Node.js 24.15 LTS или новее
- npm 11+
- проект Supabase

## Быстрый запуск

```bash
npm install
copy .env.example .env
npm run dev
```

Заполните `.env`:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

Service role key не нужен и не должен попадать в клиентское приложение.

## Настройка Supabase

1. Создайте новый проект Supabase.
2. Установите Supabase CLI и авторизуйтесь или откройте SQL Editor.
3. Примените миграцию из `supabase/migrations/202608150001_initial_schema.sql`.
4. В Authentication → URL Configuration добавьте:
   - `http://localhost:4173/reset-password`;
   - preview URL Vercel с `/reset-password`;
   - production URL с `/reset-password`.
5. Убедитесь, что email/password provider включён.

Через CLI миграцию можно применить стандартным потоком Supabase:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Миграция создаёт таблицы, индексы, ограничения целостности, автоматический профиль, атомарную функцию создания урока и RLS-политики. Все пользовательские строки привязаны к `auth.uid()`.

## Модель календаря

`lesson_series` хранит шаблон разового или еженедельного расписания. Для еженедельной серии сохраняются локальная дата начала, локальное время, ISO-дни недели и IANA-зона.

`lesson_occurrence_overrides` хранит изменения одного экземпляра:

- удаление только этого урока;
- перенос;
- отмену или ручной статус;
- домашнее задание и заметку;
- оплату и индивидуальную стоимость;
- индивидуальные длительность и цвет.

Экземпляр стабильно определяется парой `(series_id, occurrence_date)`, где `occurrence_date` — исходная локальная дата в зоне серии. Бесконечные будущие уроки физически не генерируются.

## Часовые пояса

- Серия рассчитывается в своём IANA-часовом поясе.
- Абсолютные моменты сохраняются как UTC `timestamptz`.
- Календарь отображает события в активной выбранной зоне.
- Москва всегда показывается через `Europe/Moscow` отдельными часами.
- Смена зоны не переписывает базу и может перенести карточку на соседний день.
- DST покрыт unit-тестом на `Europe/Berlin`.

## Команды

```bash
npm run dev
npm run lint
npm run typecheck
npm run test
npm run test:smoke
npm run build
npm run test:e2e
```

Перед первым E2E-запуском установите Chromium для Playwright:

```bash
npx playwright install chromium
```

Полный E2E пользовательского сценария с облачной базой требует отдельного тестового Supabase-проекта и тестового пользователя. Без переменных окружения E2E проверяет безопасный экран настройки в четырёх целевых размерах; production-функции не заменяются моками.

## Деплой в Vercel

1. Загрузите репозиторий в GitHub.
2. Импортируйте его в Vercel как Vite-проект.
3. Добавьте `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` для Production и Preview.
4. Добавьте Vercel URL в Supabase Auth redirect URLs.
5. Выполните production deployment.

`vercel.json` перенаправляет маршруты SPA на `index.html`, поэтому `/login`, `/reset-password` и `/app/calendar` открываются напрямую.

## CI

`.github/workflows/ci.yml` запускает установку зависимостей, lint, typecheck, unit/component-тесты и production build на push и pull request.

## Безопасность

- RLS включён на всех пользовательских таблицах.
- Связи ученика, группы, серии и исключения проверяют совпадение владельца.
- Секретные ключи не используются в браузере.
- `.env` исключён из git.
- Клиентская Zod-валидация дублируется SQL constraints.
