create extension if not exists pgcrypto;

create type public.lesson_recurrence_kind as enum ('single', 'weekly');
create type public.lesson_status as enum ('scheduled', 'completed', 'cancelled', 'rescheduled');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  preferred_timezone text not null default 'UTC',
  favorite_timezones text[] not null default array['UTC', 'Europe/Moscow']::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  color text not null default '#d89a28' check (color ~ '^#[0-9a-fA-F]{6}$'),
  note text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  color text not null default '#7c6fb2' check (color ~ '^#[0-9a-fA-F]{6}$'),
  note text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, student_id)
);

create table public.lesson_series (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid references public.students(id) on delete restrict,
  group_id uuid references public.groups(id) on delete restrict,
  subject text check (subject is null or char_length(subject) <= 160),
  recurrence_kind public.lesson_recurrence_kind not null default 'single',
  start_date date not null,
  local_start_time time not null,
  duration_minutes integer not null check (duration_minutes between 5 and 720),
  source_timezone text not null check (char_length(source_timezone) between 1 and 100),
  weekdays smallint[] not null default '{}'::smallint[],
  repeat_until date,
  color text not null default '#d89a28' check (color ~ '^#[0-9a-fA-F]{6}$'),
  default_amount numeric(12, 2) check (default_amount is null or default_amount >= 0),
  currency text not null default 'RUB' check (char_length(currency) = 3),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lesson_target_xor check ((student_id is not null) <> (group_id is not null)),
  constraint repeat_until_after_start check (repeat_until is null or repeat_until >= start_date),
  constraint valid_weekdays check (
    (recurrence_kind = 'single' and cardinality(weekdays) = 0)
    or
    (recurrence_kind = 'weekly' and cardinality(weekdays) > 0 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[])
  )
);

create table public.lesson_occurrence_overrides (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  series_id uuid not null references public.lesson_series(id) on delete cascade,
  occurrence_date date not null,
  rescheduled_from_at timestamptz,
  actual_start_at timestamptz,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 5 and 720),
  status public.lesson_status,
  homework text,
  note text,
  is_paid boolean,
  paid_at timestamptz,
  amount numeric(12, 2) check (amount is null or amount >= 0),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  cancellation_reason text,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (series_id, occurrence_date)
);

create index students_owner_idx on public.students(owner_id) where not is_archived;
create index groups_owner_idx on public.groups(owner_id) where not is_archived;
create index group_members_owner_idx on public.group_members(owner_id);
create index lesson_series_owner_range_idx on public.lesson_series(owner_id, start_date, repeat_until) where deleted_at is null;
create index lesson_series_student_idx on public.lesson_series(student_id);
create index lesson_series_group_idx on public.lesson_series(group_id);
create index lesson_overrides_series_date_idx on public.lesson_occurrence_overrides(series_id, occurrence_date);
create index lesson_overrides_actual_start_idx on public.lesson_occurrence_overrides(owner_id, actual_start_at) where actual_start_at is not null;

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger students_updated_at before update on public.students for each row execute function public.set_updated_at();
create trigger groups_updated_at before update on public.groups for each row execute function public.set_updated_at();
create trigger lesson_series_updated_at before update on public.lesson_series for each row execute function public.set_updated_at();
create trigger lesson_overrides_updated_at before update on public.lesson_occurrence_overrides for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  requested_timezone text;
begin
  requested_timezone := coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC');
  insert into public.profiles (id, display_name, preferred_timezone, favorite_timezones)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'display_name', ''),
    requested_timezone,
    array[requested_timezone, 'Europe/Moscow']::text[]
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.validate_owned_relations()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.owner_id <> auth.uid() then
    raise exception 'Owner mismatch';
  end if;

  if tg_table_name = 'group_members' then
    if not exists (select 1 from public.groups where id = new.group_id and owner_id = new.owner_id)
       or not exists (select 1 from public.students where id = new.student_id and owner_id = new.owner_id) then
      raise exception 'Related record does not belong to current user';
    end if;
  elsif tg_table_name = 'lesson_series' then
    if new.student_id is not null and not exists (
      select 1 from public.students where id = new.student_id and owner_id = new.owner_id
    ) then
      raise exception 'Student does not belong to current user';
    end if;
    if new.group_id is not null and not exists (
      select 1 from public.groups where id = new.group_id and owner_id = new.owner_id
    ) then
      raise exception 'Group does not belong to current user';
    end if;
  elsif tg_table_name = 'lesson_occurrence_overrides' then
    if not exists (
      select 1 from public.lesson_series where id = new.series_id and owner_id = new.owner_id
    ) then
      raise exception 'Series does not belong to current user';
    end if;
  end if;
  return new;
end;
$$;

create trigger group_members_validate_owner before insert or update on public.group_members
for each row execute function public.validate_owned_relations();
create trigger lesson_series_validate_owner before insert or update on public.lesson_series
for each row execute function public.validate_owned_relations();
create trigger lesson_overrides_validate_owner before insert or update on public.lesson_occurrence_overrides
for each row execute function public.validate_owned_relations();

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.lesson_series enable row level security;
alter table public.lesson_occurrence_overrides enable row level security;

create policy profiles_select_own on public.profiles for select using (id = auth.uid());
create policy profiles_insert_own on public.profiles for insert with check (id = auth.uid());
create policy profiles_update_own on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy students_select_own on public.students for select using (owner_id = auth.uid());
create policy students_insert_own on public.students for insert with check (owner_id = auth.uid());
create policy students_update_own on public.students for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy students_delete_own on public.students for delete using (owner_id = auth.uid());

create policy groups_select_own on public.groups for select using (owner_id = auth.uid());
create policy groups_insert_own on public.groups for insert with check (owner_id = auth.uid());
create policy groups_update_own on public.groups for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy groups_delete_own on public.groups for delete using (owner_id = auth.uid());

create policy group_members_select_own on public.group_members for select using (owner_id = auth.uid());
create policy group_members_insert_own on public.group_members for insert with check (owner_id = auth.uid());
create policy group_members_update_own on public.group_members for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy group_members_delete_own on public.group_members for delete using (owner_id = auth.uid());

create policy lesson_series_select_own on public.lesson_series for select using (owner_id = auth.uid());
create policy lesson_series_insert_own on public.lesson_series for insert with check (owner_id = auth.uid());
create policy lesson_series_update_own on public.lesson_series for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy lesson_series_delete_own on public.lesson_series for delete using (owner_id = auth.uid());

create policy lesson_overrides_select_own on public.lesson_occurrence_overrides for select using (owner_id = auth.uid());
create policy lesson_overrides_insert_own on public.lesson_occurrence_overrides for insert with check (owner_id = auth.uid());
create policy lesson_overrides_update_own on public.lesson_occurrence_overrides for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy lesson_overrides_delete_own on public.lesson_occurrence_overrides for delete using (owner_id = auth.uid());

create or replace function public.create_lesson_with_override(payload jsonb)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  new_series_id uuid;
  current_owner uuid := auth.uid();
  initial_status public.lesson_status;
begin
  if current_owner is null then
    raise exception 'Authentication required';
  end if;

  insert into public.lesson_series (
    owner_id, student_id, group_id, subject, recurrence_kind, start_date,
    local_start_time, duration_minutes, source_timezone, weekdays,
    repeat_until, color, default_amount, currency
  ) values (
    current_owner,
    nullif(payload ->> 'student_id', '')::uuid,
    nullif(payload ->> 'group_id', '')::uuid,
    nullif(payload ->> 'subject', ''),
    (payload ->> 'recurrence_kind')::public.lesson_recurrence_kind,
    (payload ->> 'start_date')::date,
    (payload ->> 'local_start_time')::time,
    (payload ->> 'duration_minutes')::integer,
    payload ->> 'source_timezone',
    coalesce(array(select jsonb_array_elements_text(payload -> 'weekdays'))::smallint[], '{}'::smallint[]),
    nullif(payload ->> 'repeat_until', '')::date,
    payload ->> 'color',
    nullif(payload ->> 'amount', '')::numeric,
    coalesce(nullif(payload ->> 'currency', ''), 'RUB')
  ) returning id into new_series_id;

  initial_status := coalesce(nullif(payload ->> 'status', '')::public.lesson_status, 'scheduled');
  if initial_status <> 'scheduled'
     or coalesce(payload ->> 'homework', '') <> ''
     or coalesce(payload ->> 'note', '') <> ''
     or coalesce((payload ->> 'is_paid')::boolean, false) then
    insert into public.lesson_occurrence_overrides (
      owner_id, series_id, occurrence_date, status, homework, note, is_paid, paid_at, amount
    ) values (
      current_owner,
      new_series_id,
      (payload ->> 'first_occurrence_date')::date,
      initial_status,
      nullif(payload ->> 'homework', ''),
      nullif(payload ->> 'note', ''),
      coalesce((payload ->> 'is_paid')::boolean, false),
      case when coalesce((payload ->> 'is_paid')::boolean, false) then now() else null end,
      nullif(payload ->> 'amount', '')::numeric
    );
  end if;

  return new_series_id;
end;
$$;

grant execute on function public.create_lesson_with_override(jsonb) to authenticated;

create or replace function public.save_group_with_members(payload jsonb)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  current_owner uuid := auth.uid();
  saved_group_id uuid;
begin
  if current_owner is null then
    raise exception 'Authentication required';
  end if;

  saved_group_id := nullif(payload ->> 'id', '')::uuid;
  if saved_group_id is null then
    insert into public.groups (owner_id, name, color, note)
    values (
      current_owner,
      trim(payload ->> 'name'),
      payload ->> 'color',
      nullif(payload ->> 'note', '')
    )
    returning id into saved_group_id;
  else
    update public.groups
    set name = trim(payload ->> 'name'),
        color = payload ->> 'color',
        note = nullif(payload ->> 'note', '')
    where id = saved_group_id and owner_id = current_owner;
    if not found then
      raise exception 'Group not found';
    end if;
    delete from public.group_members where group_id = saved_group_id and owner_id = current_owner;
  end if;

  insert into public.group_members (group_id, student_id, owner_id)
  select saved_group_id, member_id::uuid, current_owner
  from jsonb_array_elements_text(coalesce(payload -> 'member_ids', '[]'::jsonb)) as member_id;

  return saved_group_id;
end;
$$;

grant execute on function public.save_group_with_members(jsonb) to authenticated;
