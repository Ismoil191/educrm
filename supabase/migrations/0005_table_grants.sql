-- 0005_table_grants.sql — права ролей Data API на таблицы
--
-- Раньше Supabase сам выдавал anon / authenticated / service_role права на новые
-- таблицы в public. В новых проектах (Data access → без автоматического доступа к
-- новым таблицам) этого нет, и без явных GRANT любой запрос получает
-- «permission denied for table …», даже с service_role.
--
-- Права ниже — только «пропуск к таблице». Какие строки видны, по-прежнему решает
-- RLS (0003_rls_policies.sql). anon прав на таблицы не получает (см. 0003):
-- гость работает только через функции public_courses / create_public_lead.

-- Вошедшие пользователи: чтение и изменение, дальше режет RLS. Без TRUNCATE —
-- он обходит RLS.
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Сервер (seed, создание пользователей админом, Telegram, RAG для гостя).
grant all on all tables in schema public to service_role;

-- Представление долгов только для чтения (как в 0002).
revoke insert, update, delete on public.student_balances from authenticated;

-- Таблицы, которые появятся в следующих миграциях, получают те же права.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant all on tables to service_role;
