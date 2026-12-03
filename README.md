# EduCRM — CRM учебного центра с AI

Лиды → студенты → группы и расписание → посещаемость → оплаты и долги → дашборд.
Поверх данных: **AI-ассистент** для сотрудников (с учётом прав роли) и публичный **AI-консультант (RAG)** по документам центра.
Бонусы: **MCP-сервер** для Claude Desktop и **Telegram-бот** для родителей и приёма заявок.

- Требования — [`PRD.md`](PRD.md) · Техническая спецификация — [`SPEC.md`](SPEC.md) · Дизайн — [`DESIGN.md`](DESIGN.md) · Правила для агента — [`CLAUDE.md`](CLAUDE.md) · Журнал промптов — [`PROMPTS.md`](PROMPTS.md)

**Видео-презентация (4:18):** https://drive.google.com/file/d/1iWjfQe81FQzkLTQSk1e7LDM6lPlKPINz/view?usp=sharing

**Демо:** https://educrm-puce.vercel.app · Демо-аккаунты (пароль `Demo12345!`):

| Роль | Email | Что увидит |
|---|---|---|
| Админ | `admin@educrm.demo` | всё: дашборд, лиды, студенты, группы, оплаты, настройки |
| Менеджер | `manager@educrm.demo` | лиды, студенты, группы, оплаты |
| Преподаватель | `teacher@educrm.demo` | только свои группы (AI-1, PY-2), посещаемость; **оплат не видит** |
| Студент | `student@educrm.demo` | только себя: группы, расписание, посещаемость, оплаты, долг |

Публичный консультант: `/ask` (без входа).

## Стек

Next.js 16 (App Router) + TypeScript · Tailwind CSS 4 + shadcn/ui + Recharts · Supabase (Postgres, Auth, RLS, pgvector, Storage) · Vercel AI SDK + Google Gemini · Vitest · grammY · MCP TypeScript SDK v2 · Vercel.

## Запуск локально

1. **Supabase.** Создайте проект на [supabase.com](https://supabase.com). В *SQL Editor* выполните по порядку файлы из `supabase/migrations/`:
   `0001_tables.sql` → `0002_functions_views.sql` → `0003_rls_policies.sql` → `0004_storage.sql` → `0005_table_grants.sql`
   (или `supabase link` + `supabase db push`, если установлен Supabase CLI).
   В *Authentication → Sign In / Providers* **выключите «Allow new users to sign up»** — пользователей создаёт админ.
2. **Переменные окружения.** Скопируйте `.env.example` в `.env.local` и заполните (Supabase → *Project Settings → API*; ключ Gemini — [aistudio.google.com/apikey](https://aistudio.google.com/apikey)).
3. **Установка и демо-данные:**
   ```bash
   npm install
   npm run seed      # ОЧИЩАЕТ CRM-таблицы и создаёт демо-данные + 4 демо-аккаунта
   npm run dev       # http://localhost:3000
   ```
   Если задан `GOOGLE_GENERATIVE_AI_API_KEY`, seed сразу индексирует базу знаний `docs/knowledge-base/kursy-i-ceny.md`. Иначе загрузите документ вручную: *Настройки → Документы базы знаний*.

## Команды

```bash
npm test          # Vitest: долг, конфликты расписания, права ролей, форматирование, RAG-чанкинг
                  # + RLS-тесты против реальной Supabase (запускаются, если заполнен .env.local и выполнен seed)
npm run build     # production-сборка
npm run lint      # ESLint
npm run seed      # демо-данные
```

## Деплой на Vercel

1. Импортируйте репозиторий в Vercel (Framework: Next.js).
2. В *Settings → Environment Variables* добавьте все переменные из `.env.example` (значения — как в `.env.local`; `NEXT_PUBLIC_APP_URL` — адрес деплоя).
3. Deploy. Проверьте вход под 4 демо-аккаунтами.

## Безопасность (как устроены права)

- **RLS включён на всех таблицах** (`0003_rls_policies.sql`), матрица прав — SPEC п. 4. Чужие данные не отдаются даже при подмене ID в ссылке (страница вернёт 404).
- Роль хранится в `profiles.role`; при регистрации берётся **только** из `app_metadata` (его задаёт сервер), поэтому самостоятельная регистрация всегда даёт роль `student`. Сменить себе роль нельзя — триггер `protect_profile_role`.
- Представление долгов `student_balances` (`security_invoker`) отдаёт строки только admin/manager и самому студенту; преподаватель получает 0 строк.
- Проверка ролей дублируется на сервере: `requireRole` на страницах, `assertRole` / `can.*` в server actions, `proxy.ts` не пускает гостей.
- `SUPABASE_SERVICE_ROLE_KEY` используется только на сервере в 4 местах: `scripts/seed.ts`, создание пользователей админом (`app/(app)/settings/actions.ts`, после проверки admin), Telegram (`lib/telegram.ts`), поиск по базе знаний для гостя (`lib/ai/rag.ts`). Плюс локальный `mcp-server/`.
- Публичные эндпоинты: ограничение длины вопроса (500 символов) и частоты запросов по IP; заявка с `/ask` создаётся через узкую SQL-функцию `create_public_lead`, у гостя нет доступа к таблицам.
- Ключи — только в переменных окружения. В репозитории только `.env.example` без значений.

## AI-ассистент (`/assistant`)

Модель **не пишет SQL**: она вызывает 8 заранее написанных функций (`lib/ai/tools.ts`). Двойная защита:
1. набор tools зависит от роли (`lib/permissions.ts`): у преподавателя нет tools с оплатами;
2. каждый tool выполняет запрос **Supabase-клиентом текущего пользователя** → RLS дополнительно режет данные.

Проверка: войти как `teacher@educrm.demo` и спросить «Кто не заплатил в группе AI-1?» → «У вашей роли нет доступа к оплатам».

## AI-консультант (`/ask`, RAG)

Админ загружает PDF/TXT/MD → Storage → текст → куски ~800 символов (перекрытие 100) → эмбеддинги Gemini (768) → `document_chunks` (pgvector).
Вопрос → эмбеддинг → `match_document_chunks` (косинусное сходство). Нет кусков выше порога → «В материалах центра нет ответа… Оставьте заявку». Иначе модель отвечает только по найденным кускам, под ответом — «Источники».

## Бонус: MCP-сервер (Claude Desktop)

Папка `mcp-server/`, транспорт stdio, только чтение. Tools: `get_debtors`, `get_group_schedule`, `get_student_info`, `get_leads_funnel`, `get_dashboard_stats`.

```bash
cd mcp-server
npm install
cp .env.example .env      # SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY (файл в .gitignore)
npm run build
```

`claude_desktop_config.json` (Claude Desktop → Settings → Developer → Edit Config):

```json
{
  "mcpServers": {
    "educrm": {
      "command": "node",
      "args": ["C:/путь/к/educrm/mcp-server/dist/index.js"]
    }
  }
}
```

Перезапустите Claude Desktop и спросите: «Покажи должников», «Расписание группы AI-1».

## Бонус: Telegram-бот (родители и заявки)

1. Создайте бота у [@BotFather](https://t.me/BotFather), заполните `TELEGRAM_BOT_TOKEN` и `TELEGRAM_WEBHOOK_SECRET` (любая длинная строка) в Vercel.
2. Зарегистрируйте webhook (один раз, после деплоя) — подставьте свои значения:
   ```bash
   curl "https://api.telegram.org/bot<ТОКЕН>/setWebhook" \
     -d "url=https://<ваш-домен>/api/telegram/webhook" \
     -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
   ```
3. Родитель отправляет боту `/start КОД` (код — в карточке студента, поле «Код для Telegram-бота родителя»).
   Команды: `/schedule`, `/debt`, `/stop` (отписаться от одного из детей). При отметке «Не был» родителю приходит уведомление о пропуске.
4. **Заявки.** Клиент пишет боту `/start` (без кода) или `/apply` → «Оставить заявку (отправить номер)» → выбирает курс. В разделе «Лиды» появляется лид с источником `telegram`.
5. **Уведомления менеджерам.** Сотрудник отправляет боту `/id` и получает свой `chat_id`. Админ добавляет эти id через запятую в `TELEGRAM_MANAGER_CHAT_IDS` на Vercel и делает Redeploy. После этого о каждой новой заявке из бота и с `/ask` приходит сообщение: имя, телефон, курс, источник.

## Структура

```
app/(auth)/login        вход
app/(app)/...           разделы за авторизацией: dashboard, leads, students, groups, payments, me, assistant, settings
app/ask                 публичный AI-консультант
app/api/                assistant, consultant, documents, telegram/webhook
lib/debt.ts             расчёт долга (чистая функция, тесты)
lib/schedule.ts         конфликты аудиторий (чистая функция, тесты)
lib/permissions.ts      права ролей: меню, страницы, AI-tools
lib/ai/                 provider, tools, rag, chunk
supabase/migrations/    таблицы, функции/триггеры/представления, RLS, storage
scripts/seed.ts         демо-данные
mcp-server/             MCP-сервер
tests/                  Vitest
```
