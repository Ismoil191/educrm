# SPEC — EduCRM: техническая спецификация

> Как строим то, что описано в PRD.md. Написан **до начала разработки**.
> Версия 1.0

---

## 1. Стек

| Слой | Технология | Почему |
|---|---|---|
| Фреймворк | **Next.js (App Router) + TypeScript** | Фронт и бэкенд в одном проекте, бесплатный деплой на Vercel |
| UI | **Tailwind CSS + shadcn/ui**, графики — **Recharts** | Готовые компоненты, быстрый единый стиль |
| База данных | **Supabase (PostgreSQL)** | Бесплатно, есть авторизация, Row Level Security, pgvector, Storage |
| Авторизация | **Supabase Auth** (email + пароль) | Встроено, роль хранится в таблице `profiles` |
| Права | **Row Level Security (RLS)** в Postgres | Защита на уровне базы: чужие данные не отдаются даже при подмене ID |
| AI | **Vercel AI SDK** (`ai`) + провайдер (по умолчанию Google Gemini) | Единый интерфейс для чата, вызова функций (tools) и эмбеддингов; провайдер меняется через переменные окружения |
| Векторный поиск | **pgvector** в Supabase | RAG без отдельной векторной базы |
| Тесты | **Vitest** | Быстрые unit-тесты на TypeScript |
| Telegram-бот | **grammY** через webhook в Next.js API route | Работает на Vercel без отдельного сервера |
| MCP-сервер | **@modelcontextprotocol/sdk** (TypeScript, stdio) | Подключается к Claude Desktop |
| Деплой | **Vercel** + Supabase Cloud | Публичная ссылка, ключи в переменных окружения Vercel |

## 2. Структура проекта

```
/
├── app/
│   ├── (auth)/login/                 # страница входа
│   ├── (app)/                        # всё за авторизацией, общий layout с боковым меню
│   │   ├── dashboard/                # админ
│   │   ├── leads/                    # админ, менеджер
│   │   ├── students/ [id]/           # админ, менеджер (преподаватель — только свои)
│   │   ├── groups/ [id]/             # группы, расписание, посещаемость
│   │   ├── payments/                 # оплаты и должники
│   │   ├── settings/                 # курсы, аудитории, пользователи, документы БЗ (админ)
│   │   ├── me/                       # кабинет студента
│   │   └── assistant/                # AI-ассистент
│   ├── ask/                          # публичный AI-консультант (без входа)
│   └── api/
│       ├── assistant/route.ts        # чат AI-ассистента (tools)
│       ├── consultant/route.ts       # RAG-консультант
│       ├── documents/route.ts        # загрузка и индексация документов
│       └── telegram/webhook/route.ts # Telegram-бот
├── lib/
│   ├── supabase/ (client.ts, server.ts, admin.ts)
│   ├── debt.ts                       # расчёт долга (чистая функция)
│   ├── schedule.ts                   # проверка конфликтов расписания (чистая функция)
│   ├── permissions.ts                # что может каждая роль
│   ├── ai/ (tools.ts, provider.ts, rag.ts)
│   └── telegram.ts
├── supabase/migrations/              # SQL-миграции: таблицы, RLS, функции
├── scripts/seed.ts                   # демо-данные и демо-аккаунты
├── mcp-server/                       # бонус: MCP-сервер
├── tests/                            # Vitest
├── PRD.md  SPEC.md  DESIGN.md  CLAUDE.md  PROMPTS.md  README.md
└── .env.example                      # только названия переменных, без значений
```

## 3. База данных

### 3.1 Таблицы

```
profiles            — пользователь системы (1:1 с auth.users)
  id uuid PK → auth.users.id
  full_name text
  role text CHECK (role IN ('admin','manager','teacher','student'))
  phone text
  created_at timestamptz

courses
  id uuid PK, name text, description text,
  price_per_month numeric(12,2) CHECK (> 0),
  duration_months int CHECK (> 0),
  is_active bool default true

rooms
  id uuid PK, name text UNIQUE, capacity int

groups
  id uuid PK, name text UNIQUE            -- например "AI-1"
  course_id → courses, teacher_id → profiles
  start_date date, end_date date CHECK (end_date >= start_date)
  status text CHECK (status IN ('planned','active','finished')) default 'planned'

schedule_slots      — регулярное расписание группы
  id uuid PK, group_id → groups ON DELETE CASCADE, room_id → rooms
  weekday smallint CHECK (1..7)           -- 1 = понедельник
  start_time time, end_time time CHECK (end_time > start_time)

students
  id uuid PK
  profile_id uuid NULL → profiles         -- если у студента есть вход
  full_name text, phone text, birth_date date NULL
  parent_name text, parent_phone text
  parent_link_code text UNIQUE            -- 6 символов, для привязки Telegram родителя
  lead_id uuid NULL → leads
  created_at timestamptz

group_students      — студент в группе
  group_id → groups, student_id → students, PK (group_id, student_id)
  joined_at date default current_date
  status text CHECK (status IN ('active','left')) default 'active'

leads
  id uuid PK, full_name text, phone text
  source text                             -- instagram, telegram, сайт, рекомендация…
  course_id uuid NULL → courses
  status text CHECK (status IN ('new','contacted','trial','paid','lost')) default 'new'
  manager_id uuid NULL → profiles
  notes text, trial_date date NULL
  converted_student_id uuid NULL → students
  created_at, updated_at timestamptz

lessons             — конкретное занятие (создаётся при отметке посещаемости)
  id uuid PK, group_id → groups, lesson_date date, topic text NULL
  UNIQUE (group_id, lesson_date)

attendance
  lesson_id → lessons ON DELETE CASCADE, student_id → students, PK (lesson_id, student_id)
  status text CHECK (status IN ('present','absent','late'))
  marked_by → profiles, marked_at timestamptz

payments
  id uuid PK, student_id → students, group_id → groups
  amount numeric(12,2) CHECK (amount > 0)
  paid_at date, method text CHECK (method IN ('cash','card','transfer'))
  comment text, created_by → profiles, created_at timestamptz

documents           — база знаний для консультанта
  id uuid PK, title text, file_path text, uploaded_by → profiles, created_at

document_chunks
  id uuid PK, document_id → documents ON DELETE CASCADE
  chunk_index int, content text
  embedding vector(N)                     -- N = размерность выбранной модели эмбеддингов

parent_telegram_links  — бонус
  student_id → students, chat_id bigint, linked_at timestamptz
  PK (student_id, chat_id)
```

### 3.2 Расчёт долга (lib/debt.ts + SQL-представление)

Для каждой записи «студент в группе»:

```
начало      = max(joined_at, group.start_date)
конец       = min(сегодня, group.end_date)
месяцев     = количество календарных месяцев от месяца «начало» до месяца «конец» включительно,
              не больше course.duration_months, не меньше 0
              (если начало ещё не наступило → 0)
начислено   = месяцев × course.price_per_month
оплачено    = сумма payments по этому студенту и этой группе
долг        = max(начислено − оплачено, 0)
переплата   = max(оплачено − начислено, 0)
```

Функция `calculateDebt({ pricePerMonth, durationMonths, groupStart, groupEnd, joinedAt, payments, today })` — **чистая**, без обращения к базе, чтобы её можно было покрыть тестами. В базе то же самое считает представление `student_balances` (student_id, group_id, charged, paid, debt, overpaid), им пользуются страницы и AI.

**Обязательные тест-кейсы** (цена 500 000 сум/мес, курс 6 мес, группа с 01.09):

| Сегодня | Оплачено | Ожидаемый долг |
|---|---|---|
| 15.09 | 0 | 500 000 |
| 15.09 | 500 000 | 0 |
| 10.11 | 1 000 000 | 500 000 |
| 10.11 | 2 000 000 | 0 (переплата 500 000) |
| 15.08 (группа не началась) | 0 | 0 |
| 01.06 следующего года (курс закончился) | 0 | 3 000 000 (не больше 6 мес) |
| Студент вступил 20.10, сегодня 10.11 | 0 | 1 000 000 |

> Расчёт специально вынесен в одну функцию: если на защите попросят «добавить скидку студенту», изменение затронет одно поле в `group_students` (например, `discount_percent`) и одну строку формулы.

### 3.3 Конфликт аудиторий (lib/schedule.ts + триггер в БД)

Два слота конфликтуют, если **одновременно**:
- одна и та же `room_id`;
- один и тот же `weekday`;
- время пересекается: `a.start_time < b.end_time AND b.start_time < a.end_time` (стык 10:00–12:00 и 12:00–14:00 — **не** конфликт);
- периоды групп пересекаются: `ga.start_date <= gb.end_date AND gb.start_date <= ga.end_date`.

Защита на двух уровнях:
1. **Триггер** `check_room_conflict` BEFORE INSERT OR UPDATE на `schedule_slots` — выбрасывает ошибку с названием конфликтующей группы. Это гарантия на уровне базы.
2. Функция `findRoomConflicts(newSlot, existingSlots)` в `lib/schedule.ts` — для понятного сообщения в форме и для тестов.

Тест-кейсы: полное совпадение, частичное пересечение, стык, разные дни, разные аудитории, непересекающиеся периоды групп, редактирование слота самого себя (не конфликт).

### 3.4 Дата окончания группы (lib/dates.ts)

В форме группы дата окончания заполняется сама при выборе курса или смене даты начала:

```
окончание = начало + course.duration_months месяцев − 1 день   (01.09.2026 + 6 мес. → 28.02.2027)
```

Если такого числа в последнем месяце нет (31.01 + 1 мес.), берётся последний день месяца. Функция `courseEndDate(start, months)` — чистая; администратор может поправить дату вручную, на сервере она проверяется как раньше.

## 4. Права доступа (RLS)

RLS включён на **всех** таблицах. Вспомогательные функции (SECURITY DEFINER, `search_path` зафиксирован):

- `auth_role()` → роль текущего пользователя из `profiles`;
- `is_teacher_of(group_id)` → текущий пользователь — преподаватель этой группы;
- `my_student_id()` → `students.id`, где `profile_id = auth.uid()`.

| Таблица | admin | manager | teacher | student |
|---|---|---|---|---|
| profiles | всё | читать | читать всех (нужно имя преподавателя), изменять себя | читать всех, изменять себя |
| courses, rooms | всё | читать | читать | читать |
| groups, schedule_slots | всё | читать | читать свои | читать свои (где учится) |
| students | всё | всё | читать студентов своих групп | читать себя |
| group_students | всё | всё | читать свои группы | читать себя |
| leads | всё | всё | — | — |
| lessons, attendance | всё | читать | читать/писать **только свои группы** | читать себя |
| payments | всё | всё | **— (нет доступа)** | читать свои |
| student_balances (view, `security_invoker = true`) | всё | всё | **—** | свои |
| documents | всё | — | — | — |
| document_chunks | всё | — | — | — (консультант читает через серверную функцию) |
| parent_telegram_links | всё | — | — | — |

Ключ `SUPABASE_SERVICE_ROLE_KEY` (обходит RLS) используется **только** на сервере и только в четырёх местах: `scripts/seed.ts`; создание пользователей админом (server action, внутри сначала проверка, что текущий пользователь — admin); Telegram-webhook; поиск по `document_chunks` для публичного консультанта. Отдельно — локальный MCP-сервер (`mcp-server/`, запускается только на компьютере владельца, ключ в `mcp-server/.env`). Никогда — в коде, который попадает в браузер.

## 5. AI-ассистент (A1)

- Эндпоинт `POST /api/assistant`, только для вошедших пользователей.
- Модель **не пишет SQL**. Она вызывает заранее написанные функции (tools).
- **Двойная защита прав:**
  1. Набор доступных tools зависит от роли (`lib/permissions.ts`): у преподавателя нет tools с оплатами.
  2. Каждый tool выполняет запрос **Supabase-клиентом текущего пользователя** (не service role), поэтому RLS дополнительно режет данные.
- Системный промпт: отвечай только на основе результатов tools; если данных нет — скажи, что данных нет; не придумывай имена и суммы; отвечай по-русски.

| Tool | Что возвращает | Роли |
|---|---|---|
| `list_groups` | группы (свои — для преподавателя/студента) | все |
| `get_group_students(group_name)` | студенты группы | admin, manager, teacher (свои) |
| `get_group_debtors(group_name)` | должники группы с суммами | admin, manager |
| `get_student_balance(student_name)` | начислено / оплачено / долг | admin, manager; student — только себя |
| `get_attendance_stats(group_name \| student_name, period?)` | посещения и пропуски | admin, manager, teacher (свои), student (себя) |
| `get_leads_funnel(period?)` | количество лидов по этапам | admin, manager |
| `get_payments_summary(period)` | сумма оплат за период | admin, manager |
| `get_schedule(group_name?)` | расписание | все (в пределах своих прав) |

Проверка (записать в PROMPTS.md): преподаватель спрашивает «Кто не заплатил в группе AI-1?» → вежливый отказ «У вашей роли нет доступа к оплатам».

## 6. AI-консультант / RAG (A2)

1. **Загрузка** (админ, `/settings/documents`): файл PDF/TXT/MD → Supabase Storage → извлечение текста → разбиение на куски ~800 символов с перекрытием ~100 → эмбеддинги → `document_chunks`.
2. **Поиск:** SQL-функция `match_document_chunks(query_embedding, match_count = 5, min_similarity)` (косинусное сходство).
3. **Ответ** (`POST /api/consultant`, публичный):
   - эмбеддинг вопроса → поиск кусков;
   - если ничего не найдено выше порога → ответ «В материалах центра нет ответа на этот вопрос. Оставьте заявку — менеджер свяжется с вами» (без вызова модели или с жёстким промптом);
   - иначе модель получает найденные куски и инструкцию: отвечать **только** по ним;
   - источники (названия документов) выводит **сервер** по найденным кускам — под ответом, после того как модель закончила, и только если ответ не «нет ответа» (`lib/ai/answer.ts`). Модель источники сама не перечисляет, чтобы они не дублировались;
   - если модель или поиск недоступны, гость видит сообщение об ошибке, а не бесконечное «ищу данные…».
4. **Защита публичного эндпоинта:** ограничение длины вопроса (500 символов), простое ограничение частоты запросов по IP.
5. На странице `/ask` — форма «Оставить заявку», которая создаёт лид со статусом `new` и источником `сайт (AI-консультант)`.

## 7. Бонусы

### 7.1 MCP-сервер (B1)
- Папка `mcp-server/`, отдельный `package.json`, транспорт **stdio**.
- Tools только на чтение: `get_debtors`, `get_group_schedule`, `get_student_info`, `get_leads_funnel`, `get_dashboard_stats`.
- Ключи берёт из локального `mcp-server/.env` (в `.gitignore`).
- В README — пример конфигурации для Claude Desktop (`claude_desktop_config.json`).

### 7.2 Telegram-бот для родителей (B2)
- Webhook `POST /api/telegram/webhook`, проверка заголовка `X-Telegram-Bot-Api-Secret-Token` = `TELEGRAM_WEBHOOK_SECRET`.
- `/start КОД` → привязка по `students.parent_link_code` → запись в `parent_telegram_links`.
- `/schedule` — расписание групп ребёнка; `/debt` — долг ребёнка.
- Один чат можно привязать к нескольким детям (по коду на каждого) — `/schedule` и `/debt` показывают всех.
- `/stop` — кнопки с привязанными студентами и «Отмена»; нажатие удаляет только пару (этот `chat_id`, студент). Кнопка `unlink:<student_id>` (≤ 64 байт), подделанные данные отклоняются; чужую привязку удалить нельзя — удаление всегда с фильтром по `chat_id` отправителя.
- **Уведомление о пропуске:** когда преподаватель сохраняет посещаемость со статусом `absent`, сервер отправляет сообщение всем привязанным родителям этого студента.
- Бот отдаёт данные только того студента, к которому привязан `chat_id`.

### 7.3 Приём заявок через Telegram-бота и уведомления менеджерам
Тот же бот и тот же webhook, что в п. 7.2.
- **Заявка от клиента:** `/start` без кода или `/apply` → кнопка «Оставить заявку (отправить номер)» (`request_contact`). Принимается только **свой** контакт (`contact.user_id` = отправитель). Создаётся лид: `status = 'new'`, `source = 'telegram'`, имя и телефон из контакта, в `notes` — @username. Повторная заявка с того же номера за 24 ч, пока лид в этапе «Новый», новую запись не создаёт. Ограничение: 3 заявки за 10 минут с одного чата.
- **Выбор курса:** после заявки бот показывает активные курсы инлайн-кнопками (`callback_data = lead:<id лида>:<8 символов id курса>` или `…:none`, ≤ 64 байт). Курс записывается только в лид из Telegram в этапе «Новый» без курса — подделанная кнопка не изменит лид, с которым уже работает менеджер.
- **Уведомления менеджерам:** о каждой новой заявке из бота и с `/ask` сервер отправляет сообщение (имя, телефон, курс, источник) во все чаты из `TELEGRAM_MANAGER_CHAT_IDS` (через запятую). Свой `chat_id` сотрудник узнаёт командой `/id`. Список чатов задаёт админ в переменных окружения — подписаться самому нельзя, поэтому личные данные клиентов не уходят посторонним. Лиды, которые менеджер создаёт вручную, уведомлений не дают.
- Сбой Telegram не мешает сохранению заявки.
- Чистые функции (разбор `chat_id`, телефон, `callback_data`, текст уведомления) — `lib/telegram-leads.ts`, тесты — `tests/telegram-leads.test.ts`.

## 8. Переменные окружения

См. `.env.example`. В репозиторий попадает только `.env.example` без значений. Реальные значения — в `.env.local` (локально) и в настройках проекта Vercel.

## 9. Тесты

| Файл | Что проверяет |
|---|---|
| `tests/debt.test.ts` | все кейсы из п. 3.2 |
| `tests/schedule.test.ts` | все кейсы из п. 3.3 |
| `tests/dates.test.ts` | дата окончания группы из п. 3.4: даты демо-групп, переход через год, високосный февраль, конец месяца |
| `tests/permissions.test.ts` | набор AI-tools для каждой роли (у teacher нет оплат) |
| `tests/telegram-leads.test.ts` | приём заявок в Telegram: разбор `chat_id`, телефон, кнопки курсов (≤ 64 байт, подделка отклоняется), текст уведомления; кнопки отписки `/stop` |
| `tests/rls.test.ts` | под демо-аккаунтом teacher запрос к `payments` возвращает 0 строк; student не видит чужого студента (запускается против реальной Supabase, если заданы переменные) |

Команда: `npm test`. Перед каждым коммитом агент запускает тесты.

## 10. Демо-данные (scripts/seed.ts)

- 4 демо-аккаунта (пароли — только демо, не секреты):
  - `admin@educrm.demo`, `manager@educrm.demo`, `teacher@educrm.demo`, `student@educrm.demo` / `Demo12345!`
- 3 курса (Python, AI-разработка, Английский), 3 аудитории, 4 группы (одна из них — AI-1 у teacher@educrm.demo), ~25 студентов, ~20 лидов на разных этапах, оплаты за 3 месяца (часть студентов — должники), посещаемость за последние недели.
- `student@educrm.demo` связан со студентом в группе AI-1 с долгом.
- Скрипт можно запускать повторно: сначала очищает демо-данные.

## 11. Порядок задач для агента

| # | Задача | Проверка |
|---|---|---|
| 1 | Каркас Next.js + Tailwind + shadcn/ui, подключение Supabase, `.env.example`, `.gitignore` | `npm run dev` открывается |
| 2 | Деплой на Vercel | открывается по ссылке |
| 3 | Миграция: все таблицы из п. 3.1 | таблицы видны в Supabase |
| 4 | Миграция: RLS и функции из п. 4 | политики видны в Supabase |
| 5 | Вход, layout с меню по роли, защита страниц | каждая роль видит своё меню |
| 6 | Seed-скрипт с демо-данными | 4 аккаунта входят |
| 7 | Справочники: курсы, аудитории, пользователи | CRUD работает |
| 8 | Лиды: канбан/таблица, этапы, перевод в студенты | лид → студент |
| 9 | Группы и расписание + `lib/schedule.ts` + триггер + тесты | конфликт не сохраняется |
| 10 | Посещаемость | преподаватель отмечает только свои группы |
| 11 | Оплаты + `lib/debt.ts` + view + тесты + должники | долг совпадает с тестами |
| 12 | Кабинет студента | видит только себя |
| 13 | Дашборд | цифры совпадают с данными |
| 14 | AI-ассистент + tools + тесты прав | преподаватель не видит оплаты |
| 15 | RAG: загрузка документов + консультант `/ask` | ответ с источником; «не знаю» вне темы |
| 16 | Проверка безопасности: прямые ссылки, RLS-тест, поиск ключей в git | всё закрыто |
| 17 | MCP-сервер | вопрос из Claude Desktop работает |
| 18 | Telegram-бот | /start, /debt, уведомление о пропуске |
| 19 | README, финальный деплой, проверка демо-аккаунтов | всё работает по ссылке |
| 20 | Заявки через Telegram-бота + уведомления менеджерам (п. 7.3) | заявка из бота видна в «Лидах», менеджеру пришло сообщение |
