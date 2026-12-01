-- 0001_tables.sql — все таблицы из SPEC п. 3.1

create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- Пользователь системы (1:1 с auth.users)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'student' check (role in ('admin', 'manager', 'teacher', 'student')),
  phone text,
  created_at timestamptz not null default now()
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price_per_month numeric(12, 2) not null check (price_per_month > 0),
  duration_months int not null check (duration_months > 0),
  is_active boolean not null default true
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  capacity int check (capacity > 0)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  course_id uuid not null references public.courses (id),
  teacher_id uuid references public.profiles (id) on delete set null,
  start_date date not null,
  end_date date not null,
  status text not null default 'planned' check (status in ('planned', 'active', 'finished')),
  check (end_date >= start_date)
);

create table public.schedule_slots (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  room_id uuid not null references public.rooms (id),
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  source text,
  course_id uuid references public.courses (id) on delete set null,
  status text not null default 'new' check (status in ('new', 'contacted', 'trial', 'paid', 'lost')),
  manager_id uuid references public.profiles (id) on delete set null,
  notes text,
  trial_date date,
  converted_student_id uuid, -- FK добавляется ниже (циклическая ссылка со students)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null,
  phone text,
  birth_date date,
  parent_name text,
  parent_phone text,
  parent_link_code text unique
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  lead_id uuid references public.leads (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.leads
  add constraint leads_converted_student_id_fkey
  foreign key (converted_student_id) references public.students (id) on delete set null;

create table public.group_students (
  group_id uuid not null references public.groups (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  joined_at date not null default current_date,
  status text not null default 'active' check (status in ('active', 'left')),
  primary key (group_id, student_id)
);

-- Конкретное занятие (создаётся при отметке посещаемости)
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  lesson_date date not null,
  topic text,
  unique (group_id, lesson_date)
);

create table public.attendance (
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  status text not null check (status in ('present', 'absent', 'late')),
  marked_by uuid references public.profiles (id) on delete set null,
  marked_at timestamptz not null default now(),
  primary key (lesson_id, student_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  paid_at date not null default current_date,
  method text not null check (method in ('cash', 'card', 'transfer')),
  comment text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- База знаний для консультанта
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  file_path text,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Размерность = AI_EMBEDDING_DIMENSIONS (768)
create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  chunk_index int not null,
  content text not null,
  embedding extensions.vector(768) not null
);

-- Бонус: Telegram родителей
create table public.parent_telegram_links (
  student_id uuid not null references public.students (id) on delete cascade,
  chat_id bigint not null,
  linked_at timestamptz not null default now(),
  primary key (student_id, chat_id)
);

-- Индексы
create index on public.groups (teacher_id);
create index on public.groups (course_id);
create index on public.schedule_slots (group_id);
create index on public.schedule_slots (room_id, weekday);
create index on public.group_students (student_id);
create index on public.students (profile_id);
create index on public.leads (status);
create index on public.leads (created_at);
create index on public.lessons (group_id, lesson_date);
create index on public.attendance (student_id);
create index on public.payments (student_id, group_id);
create index on public.payments (paid_at);
create index on public.document_chunks (document_id);
create index on public.document_chunks using hnsw (embedding extensions.vector_cosine_ops);
create index on public.parent_telegram_links (chat_id);
