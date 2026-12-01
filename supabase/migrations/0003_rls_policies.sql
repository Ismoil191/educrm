-- 0003_rls_policies.sql — Row Level Security по матрице SPEC п. 4.
-- RLS включён на ВСЕХ таблицах. Нет политики → нет доступа.

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.rooms enable row level security;
alter table public.groups enable row level security;
alter table public.schedule_slots enable row level security;
alter table public.students enable row level security;
alter table public.group_students enable row level security;
alter table public.leads enable row level security;
alter table public.lessons enable row level security;
alter table public.attendance enable row level security;
alter table public.payments enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.parent_telegram_links enable row level security;

-- Anon (без входа) не получает ничего напрямую из таблиц
revoke all on all tables in schema public from anon;

-- ---------- profiles: все вошедшие читают, себя меняют, admin — всё ----------
create policy profiles_select on public.profiles
  for select to authenticated
  using (public.auth_role() is not null);

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy profiles_admin_all on public.profiles
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

-- ---------- courses, rooms: все читают, admin — всё ----------
create policy courses_select on public.courses
  for select to authenticated
  using (public.auth_role() is not null);

create policy courses_admin_all on public.courses
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

create policy rooms_select on public.rooms
  for select to authenticated
  using (public.auth_role() is not null);

create policy rooms_admin_all on public.rooms
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

-- ---------- groups, schedule_slots ----------
create policy groups_select on public.groups
  for select to authenticated
  using (
    public.auth_role() in ('admin', 'manager')
    or (public.auth_role() = 'teacher' and teacher_id = auth.uid())
    or (public.auth_role() = 'student' and public.is_my_group(id))
  );

create policy groups_admin_all on public.groups
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

create policy schedule_slots_select on public.schedule_slots
  for select to authenticated
  using (
    public.auth_role() in ('admin', 'manager')
    or (public.auth_role() = 'teacher' and public.is_teacher_of(group_id))
    or (public.auth_role() = 'student' and public.is_my_group(group_id))
  );

create policy schedule_slots_admin_all on public.schedule_slots
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

-- ---------- students ----------
create policy students_staff_all on public.students
  for all to authenticated
  using (public.auth_role() in ('admin', 'manager'))
  with check (public.auth_role() in ('admin', 'manager'));

create policy students_teacher_select on public.students
  for select to authenticated
  using (public.auth_role() = 'teacher' and public.teaches_student(id));

create policy students_self_select on public.students
  for select to authenticated
  using (public.auth_role() = 'student' and profile_id = auth.uid());

-- ---------- group_students ----------
create policy group_students_staff_all on public.group_students
  for all to authenticated
  using (public.auth_role() in ('admin', 'manager'))
  with check (public.auth_role() in ('admin', 'manager'));

create policy group_students_teacher_select on public.group_students
  for select to authenticated
  using (public.auth_role() = 'teacher' and public.is_teacher_of(group_id));

create policy group_students_self_select on public.group_students
  for select to authenticated
  using (public.auth_role() = 'student' and student_id = public.my_student_id());

-- ---------- leads: только admin и manager ----------
create policy leads_staff_all on public.leads
  for all to authenticated
  using (public.auth_role() in ('admin', 'manager'))
  with check (public.auth_role() in ('admin', 'manager'));

-- ---------- lessons ----------
create policy lessons_admin_all on public.lessons
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

create policy lessons_manager_select on public.lessons
  for select to authenticated
  using (public.auth_role() = 'manager');

create policy lessons_teacher_all on public.lessons
  for all to authenticated
  using (public.auth_role() = 'teacher' and public.is_teacher_of(group_id))
  with check (public.auth_role() = 'teacher' and public.is_teacher_of(group_id));

create policy lessons_student_select on public.lessons
  for select to authenticated
  using (public.auth_role() = 'student' and public.is_my_group(group_id));

-- ---------- attendance ----------
create policy attendance_admin_all on public.attendance
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

create policy attendance_manager_select on public.attendance
  for select to authenticated
  using (public.auth_role() = 'manager');

-- Преподаватель: только занятия своих групп и только студенты этой группы
create policy attendance_teacher_all on public.attendance
  for all to authenticated
  using (public.auth_role() = 'teacher' and public.is_teacher_of(public.lesson_group(lesson_id)))
  with check (
    public.auth_role() = 'teacher'
    and public.is_teacher_of(public.lesson_group(lesson_id))
    and public.student_in_lesson_group(lesson_id, student_id)
  );

create policy attendance_student_select on public.attendance
  for select to authenticated
  using (public.auth_role() = 'student' and student_id = public.my_student_id());

-- ---------- payments: admin, manager; студент — свои; преподаватель — НЕТ ----------
create policy payments_staff_all on public.payments
  for all to authenticated
  using (public.auth_role() in ('admin', 'manager'))
  with check (public.auth_role() in ('admin', 'manager'));

create policy payments_student_select on public.payments
  for select to authenticated
  using (public.auth_role() = 'student' and student_id = public.my_student_id());

-- ---------- документы базы знаний и Telegram: только admin ----------
create policy documents_admin_all on public.documents
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

create policy document_chunks_admin_all on public.document_chunks
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

create policy parent_telegram_links_admin_all on public.parent_telegram_links
  for all to authenticated
  using (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');
