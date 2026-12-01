-- 0002_functions_views.sql — вспомогательные функции, триггеры, представление долгов, поиск RAG

-- ---------------------------------------------------------------------------
-- Вспомогательные функции для RLS (SECURITY DEFINER, search_path зафиксирован)
-- ---------------------------------------------------------------------------

create or replace function public.auth_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_teacher_of(gid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.groups where id = gid and teacher_id = auth.uid())
$$;

create or replace function public.my_student_id()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select id from public.students where profile_id = auth.uid() limit 1
$$;

-- Студент учится в этой группе
create or replace function public.is_my_group(gid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_students
    where group_id = gid and student_id = public.my_student_id()
  )
$$;

-- Текущий преподаватель ведёт группу, где учится этот студент
create or replace function public.teaches_student(sid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_students gs
    join public.groups g on g.id = gs.group_id
    where gs.student_id = sid and g.teacher_id = auth.uid()
  )
$$;

create or replace function public.lesson_group(lid uuid)
returns uuid
language sql stable security definer
set search_path = public
as $$
  select group_id from public.lessons where id = lid
$$;

-- Студент состоит в группе этого занятия
create or replace function public.student_in_lesson_group(lid uuid, sid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_students gs
    where gs.group_id = public.lesson_group(lid) and gs.student_id = sid
  )
$$;

revoke execute on function public.auth_role(), public.is_teacher_of(uuid), public.my_student_id(),
  public.is_my_group(uuid), public.teaches_student(uuid), public.lesson_group(uuid),
  public.student_in_lesson_group(uuid, uuid) from anon, public;
grant execute on function public.auth_role(), public.is_teacher_of(uuid), public.my_student_id(),
  public.is_my_group(uuid), public.teaches_student(uuid), public.lesson_group(uuid),
  public.student_in_lesson_group(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Профиль создаётся автоматически при создании пользователя.
-- Роль берётся ТОЛЬКО из app_metadata (её может задать лишь сервер с service role),
-- поэтому при самостоятельной регистрации роль всегда 'student'.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_app_meta_data ->> 'role', 'student'),
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Пользователь может менять свой профиль, но не свою роль
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and current_user not in ('postgres', 'service_role', 'supabase_admin')
     and coalesce(public.auth_role(), '') <> 'admin' then
    raise exception 'Менять роль может только администратор';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

-- updated_at у лидов
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger leads_set_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Конфликт аудиторий (SPEC п. 3.3) — гарантия на уровне базы
-- ---------------------------------------------------------------------------

-- Возвращает название группы, с которой конфликтует слот, или null
create or replace function public.find_room_conflict(
  p_slot_id uuid, p_group_id uuid, p_room_id uuid, p_weekday smallint,
  p_start time, p_end time
)
returns text
language sql stable security definer
set search_path = public
as $$
  select g2.name
  from public.schedule_slots s
  join public.groups g2 on g2.id = s.group_id
  join public.groups g1 on g1.id = p_group_id
  where s.room_id = p_room_id
    and s.weekday = p_weekday
    and s.id is distinct from p_slot_id
    and s.start_time < p_end and p_start < s.end_time
    and g1.start_date <= g2.end_date and g2.start_date <= g1.end_date
  order by g2.name
  limit 1
$$;

create or replace function public.check_room_conflict()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  conflict_name text;
begin
  conflict_name := public.find_room_conflict(
    new.id, new.group_id, new.room_id, new.weekday, new.start_time, new.end_time
  );
  if conflict_name is not null then
    raise exception 'Аудитория занята: конфликт с группой %', conflict_name
      using errcode = '23P01', hint = conflict_name;
  end if;
  return new;
end;
$$;

create trigger schedule_slots_room_conflict
  before insert or update on public.schedule_slots
  for each row execute function public.check_room_conflict();

-- Если у группы сдвинули даты, её слоты тоже не должны конфликтовать
create or replace function public.check_group_dates_conflict()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  s record;
  conflict_name text;
begin
  if new.start_date = old.start_date and new.end_date = old.end_date then
    return new;
  end if;
  for s in select * from public.schedule_slots where group_id = new.id loop
    select g2.name into conflict_name
    from public.schedule_slots s2
    join public.groups g2 on g2.id = s2.group_id
    where s2.room_id = s.room_id and s2.weekday = s.weekday and s2.group_id <> new.id
      and s2.start_time < s.end_time and s.start_time < s2.end_time
      and new.start_date <= g2.end_date and g2.start_date <= new.end_date
    limit 1;
    if conflict_name is not null then
      raise exception 'Аудитория занята: конфликт с группой %', conflict_name
        using errcode = '23P01', hint = conflict_name;
    end if;
  end loop;
  return new;
end;
$$;

create trigger groups_dates_room_conflict
  before update of start_date, end_date on public.groups
  for each row execute function public.check_group_dates_conflict();

-- ---------------------------------------------------------------------------
-- Долги (SPEC п. 3.2). Та же формула, что в lib/debt.ts.
-- security_invoker = true → работают RLS-политики таблиц текущего пользователя.
-- Дополнительно: представление отдаёт строки только admin/manager, самому студенту
-- и серверу (service role). Преподаватель получает 0 строк.
-- ---------------------------------------------------------------------------

create or replace view public.student_balances
with (security_invoker = true)
as
with base as (
  select
    gs.student_id,
    gs.group_id,
    c.price_per_month,
    c.duration_months,
    greatest(gs.joined_at, g.start_date) as period_start,
    least(current_date, g.end_date) as period_end
  from public.group_students gs
  join public.groups g on g.id = gs.group_id
  join public.courses c on c.id = g.course_id
  where public.auth_role() in ('admin', 'manager')
     or gs.student_id = public.my_student_id()
     or current_user in ('postgres', 'service_role')
),
months as (
  select
    b.*,
    case
      when b.period_start > current_date or b.period_end < b.period_start then 0
      else least(
        b.duration_months,
        (extract(year from b.period_end)::int * 12 + extract(month from b.period_end)::int)
          - (extract(year from b.period_start)::int * 12 + extract(month from b.period_start)::int)
          + 1
      )
    end as months
  from base b
),
paid as (
  select student_id, group_id, sum(amount) as paid
  from public.payments
  group by student_id, group_id
)
select
  m.student_id,
  m.group_id,
  m.months,
  (m.months * m.price_per_month)::numeric(12, 2) as charged,
  coalesce(p.paid, 0)::numeric(12, 2) as paid,
  greatest(m.months * m.price_per_month - coalesce(p.paid, 0), 0)::numeric(12, 2) as debt,
  greatest(coalesce(p.paid, 0) - m.months * m.price_per_month, 0)::numeric(12, 2) as overpaid
from months m
left join paid p on p.student_id = m.student_id and p.group_id = m.group_id;

grant select on public.student_balances to authenticated, service_role;
revoke all on public.student_balances from anon;

-- ---------------------------------------------------------------------------
-- RAG: поиск похожих кусков (косинусное сходство). Только для сервера.
-- ---------------------------------------------------------------------------

create or replace function public.match_document_chunks(
  query_embedding extensions.vector(768),
  match_count int default 5,
  min_similarity float default 0.5
)
returns table (id uuid, document_id uuid, title text, content text, similarity float)
language sql stable
set search_path = public, extensions
as $$
  select c.id, c.document_id, d.title, c.content,
         1 - (c.embedding <=> query_embedding) as similarity
  from public.document_chunks c
  join public.documents d on d.id = c.document_id
  where 1 - (c.embedding <=> query_embedding) >= min_similarity
  order by c.embedding <=> query_embedding
  limit match_count
$$;

revoke execute on function public.match_document_chunks(extensions.vector, int, float) from public, anon, authenticated;
grant execute on function public.match_document_chunks(extensions.vector, int, float) to service_role;

-- ---------------------------------------------------------------------------
-- Публичная страница /ask: список курсов и заявка без входа.
-- Узкие функции вместо открытия таблиц для anon.
-- ---------------------------------------------------------------------------

create or replace function public.public_courses()
returns table (id uuid, name text)
language sql stable security definer
set search_path = public
as $$
  select id, name from public.courses where is_active order by name
$$;

create or replace function public.create_public_lead(p_full_name text, p_phone text, p_course_id uuid)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if coalesce(length(trim(p_full_name)), 0) < 2 or length(p_full_name) > 100 then
    raise exception 'Укажите имя';
  end if;
  if coalesce(length(trim(p_phone)), 0) < 5 or length(p_phone) > 30 then
    raise exception 'Укажите телефон';
  end if;
  insert into public.leads (full_name, phone, source, course_id, status)
  values (
    trim(p_full_name), trim(p_phone), 'сайт (AI-консультант)',
    (select id from public.courses where id = p_course_id and is_active),
    'new'
  )
  returning id into new_id;
  return new_id;
end;
$$;

revoke execute on function public.public_courses(), public.create_public_lead(text, text, uuid) from public;
grant execute on function public.public_courses(), public.create_public_lead(text, text, uuid)
  to anon, authenticated, service_role;
