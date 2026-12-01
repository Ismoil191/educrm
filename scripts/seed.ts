/**
 * Демо-данные и демо-аккаунты (SPEC п. 10).
 *
 *   npm run seed
 *
 * ВНИМАНИЕ: скрипт предназначен для ДЕМО-базы. Перед заполнением он ОЧИЩАЕТ все CRM-таблицы
 * (курсы, группы, студентов, лиды, оплаты, посещаемость, документы) и пересоздаёт
 * пользователей *@educrm.demo. Можно запускать повторно.
 *
 * Service role используется здесь — это разрешённое место №1 (SPEC п. 4).
 * Ключи берутся из .env.local, в коде их нет.
 */
import { config } from "dotenv";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { embedMany } from "ai";
import { chunkText } from "../lib/ai/chunk";
import { addDays, monthIndex, monthStart, todayISO, weekdayOf } from "../lib/dates";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Заполните NEXT_PUBLIC_SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в .env.local");
  process.exit(1);
}

const db: SupabaseClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const DEMO_PASSWORD = "Demo12345!"; // демо-пароль из SPEC п. 10 — не секрет
const TODAY = todayISO();

// Детерминированный «случай», чтобы данные были одинаковыми при каждом запуске
let seedState = 42;
function rand() {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as T;
}

async function wipe() {
  console.log("→ Очищаю демо-данные…");
  const steps: [string, string][] = [
    ["parent_telegram_links", "student_id"],
    ["attendance", "lesson_id"],
    ["lessons", "id"],
    ["payments", "id"],
    ["group_students", "group_id"],
    ["schedule_slots", "id"],
    ["document_chunks", "id"],
    ["documents", "id"],
  ];
  for (const [table, col] of steps) must(await db.from(table).delete().not(col, "is", null), `очистка ${table}`);
  must(await db.from("leads").update({ converted_student_id: null }).not("id", "is", null), "лиды");
  must(await db.from("students").update({ lead_id: null }).not("id", "is", null), "студенты");
  for (const table of ["leads", "students", "groups", "rooms", "courses"]) {
    must(await db.from(table).delete().not("id", "is", null), `очистка ${table}`);
  }

  // Удаляем демо-пользователей
  const { data } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  for (const u of data?.users ?? []) {
    if (u.email?.endsWith("@educrm.demo")) await db.auth.admin.deleteUser(u.id);
  }
  const { data: files } = await db.storage.from("documents").list();
  if (files?.length) await db.storage.from("documents").remove(files.map((f) => f.name));
}

async function createUser(email: string, fullName: string, role: string, phone: string) {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: DEMO_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName, phone },
    app_metadata: { role },
  });
  if (error || !data.user) throw new Error(`Пользователь ${email}: ${error?.message}`);
  must(await db.from("profiles").upsert({ id: data.user.id, full_name: fullName, role, phone }), "профиль");
  return data.user.id;
}

/** Даты занятий группы в диапазоне по дням недели. */
function lessonDates(weekdays: number[], from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (weekdays.includes(weekdayOf(d))) out.push(d);
  return out;
}

async function indexKnowledgeBase(adminId: string) {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) {
    console.log("! GOOGLE_GENERATIVE_AI_API_KEY не задан — база знаний не проиндексирована (загрузите документ в /settings/documents)");
    return;
  }
  const file = path.join("docs", "knowledge-base", "kursy-i-ceny.md");
  const text = readFileSync(file, "utf8");
  const storagePath = `seed-kursy-i-ceny.md`;
  await db.storage.from("documents").upload(storagePath, new Blob([text], { type: "text/markdown" }), { upsert: true });
  const doc = must(
    await db.from("documents").insert({ title: "Курсы и цены", file_path: storagePath, uploaded_by: adminId }).select("id").single(),
    "документ",
  ) as { id: string };
  const chunks = chunkText(text, 800, 100);
  const google = createGoogleGenerativeAI({ apiKey });
  const { embeddings } = await embedMany({
    model: google.embedding(process.env.AI_EMBEDDING_MODEL || "gemini-embedding-001"),
    values: chunks,
    providerOptions: {
      google: { outputDimensionality: Number(process.env.AI_EMBEDDING_DIMENSIONS || 768), taskType: "RETRIEVAL_DOCUMENT" },
    },
  });
  must(
    await db.from("document_chunks").insert(
      chunks.map((content, i) => ({ document_id: doc.id, chunk_index: i, content, embedding: JSON.stringify(embeddings[i]) })),
    ),
    "куски документа",
  );
  console.log(`✓ База знаний: «Курсы и цены», ${chunks.length} кусков`);
}

async function main() {
  await wipe();

  console.log("→ Пользователи…");
  const adminId = await createUser("admin@educrm.demo", "Нодира Юсупова", "admin", "+998 90 100 00 01");
  const managerId = await createUser("manager@educrm.demo", "Жасур Тошматов", "manager", "+998 90 100 00 02");
  const teacherId = await createUser("teacher@educrm.demo", "Азиз Рашидов", "teacher", "+998 90 100 00 03");
  const teacher2Id = await createUser("teacher2@educrm.demo", "Малика Хасанова", "teacher", "+998 90 100 00 04");
  const teacher3Id = await createUser("teacher3@educrm.demo", "Emily Carter", "teacher", "+998 90 100 00 05");
  const studentUserId = await createUser("student@educrm.demo", "Дилноза Рахимова", "student", "+998 90 200 00 01");

  console.log("→ Курсы и аудитории…");
  const courses = must(
    await db
      .from("courses")
      .insert([
        { name: "Python", description: "Программирование на Python с нуля", price_per_month: 500000, duration_months: 6 },
        { name: "AI-разработка", description: "Создание AI-приложений с помощью агентов", price_per_month: 700000, duration_months: 6 },
        { name: "Английский язык", description: "General English, Beginner — Intermediate", price_per_month: 400000, duration_months: 9 },
      ])
      .select("id, name, price_per_month, duration_months"),
    "курсы",
  ) as { id: string; name: string; price_per_month: number; duration_months: number }[];
  const course = (name: string) => courses.find((c) => c.name === name)!;

  const rooms = must(
    await db
      .from("rooms")
      .insert([
        { name: "Аудитория 1", capacity: 14 },
        { name: "Аудитория 2", capacity: 12 },
        { name: "Компьютерный класс", capacity: 20 },
      ])
      .select("id, name"),
    "аудитории",
  ) as { id: string; name: string }[];
  const room = (name: string) => rooms.find((r) => r.name === name)!.id;

  console.log("→ Группы и расписание…");
  const groupDefs = [
    { name: "AI-1", course: "AI-разработка", teacher: teacherId, start: monthStart(TODAY, -3), months: 6, status: "active",
      slots: [{ weekday: 1, s: "10:00", e: "12:00", room: "Компьютерный класс" }, { weekday: 3, s: "10:00", e: "12:00", room: "Компьютерный класс" }] },
    { name: "PY-1", course: "Python", teacher: teacher2Id, start: monthStart(TODAY, -2), months: 6, status: "active",
      slots: [{ weekday: 2, s: "14:00", e: "16:00", room: "Аудитория 1" }, { weekday: 4, s: "14:00", e: "16:00", room: "Аудитория 1" }] },
    { name: "EN-1", course: "Английский язык", teacher: teacher3Id, start: monthStart(TODAY, -3), months: 9, status: "active",
      slots: [{ weekday: 1, s: "18:00", e: "19:30", room: "Аудитория 2" }, { weekday: 3, s: "18:00", e: "19:30", room: "Аудитория 2" }, { weekday: 5, s: "18:00", e: "19:30", room: "Аудитория 2" }] },
    { name: "PY-2", course: "Python", teacher: teacherId, start: monthStart(TODAY, 1), months: 6, status: "planned",
      slots: [{ weekday: 6, s: "10:00", e: "13:00", room: "Компьютерный класс" }] },
  ];
  const groups: { id: string; name: string; start: string; end: string; price: number; weekdays: number[] }[] = [];
  for (const g of groupDefs) {
    const end = addDays(monthStart(g.start, g.months), -1);
    const row = must(
      await db
        .from("groups")
        .insert({ name: g.name, course_id: course(g.course).id, teacher_id: g.teacher, start_date: g.start, end_date: end, status: g.status })
        .select("id")
        .single(),
      `группа ${g.name}`,
    ) as { id: string };
    must(
      await db.from("schedule_slots").insert(
        g.slots.map((s) => ({ group_id: row.id, room_id: room(s.room), weekday: s.weekday, start_time: s.s, end_time: s.e })),
      ),
      `расписание ${g.name}`,
    );
    groups.push({ id: row.id, name: g.name, start: g.start, end, price: course(g.course).price_per_month, weekdays: g.slots.map((s) => s.weekday) });
  }
  const group = (name: string) => groups.find((g) => g.name === name)!;

  console.log("→ Студенты…");
  type St = { name: string; phone: string; parent: string; parentPhone: string; group: string; pay: "full" | "partial" | "behind" | "none"; joinShift?: number; profile?: string };
  const studentDefs: St[] = [
    { name: "Дилноза Рахимова", phone: "+998 90 200 00 01", parent: "Рахимов Бахтиёр", parentPhone: "+998 91 300 00 01", group: "AI-1", pay: "behind", profile: studentUserId },
    { name: "Тимур Абдуллаев", phone: "+998 90 200 00 02", parent: "Абдуллаева Гулнора", parentPhone: "+998 91 300 00 02", group: "AI-1", pay: "full" },
    { name: "Камола Исмоилова", phone: "+998 90 200 00 03", parent: "Исмоилов Шерзод", parentPhone: "+998 91 300 00 03", group: "AI-1", pay: "full" },
    { name: "Санжар Норматов", phone: "+998 90 200 00 04", parent: "Норматова Феруза", parentPhone: "+998 91 300 00 04", group: "AI-1", pay: "partial" },
    { name: "Мадина Каримова", phone: "+998 90 200 00 05", parent: "Каримов Улугбек", parentPhone: "+998 91 300 00 05", group: "AI-1", pay: "full" },
    { name: "Ойбек Турсунов", phone: "+998 90 200 00 06", parent: "Турсунова Нилуфар", parentPhone: "+998 91 300 00 06", group: "AI-1", pay: "none", joinShift: 2 },
    { name: "Шахзода Мирзаева", phone: "+998 90 200 00 07", parent: "Мирзаев Анвар", parentPhone: "+998 91 300 00 07", group: "AI-1", pay: "full" },
    { name: "Алишер Усманов", phone: "+998 90 200 00 08", parent: "Усманова Дилфуза", parentPhone: "+998 91 300 00 08", group: "PY-1", pay: "behind" },
    { name: "Зарина Хамидова", phone: "+998 90 200 00 09", parent: "Хамидов Рустам", parentPhone: "+998 91 300 00 09", group: "PY-1", pay: "full" },
    { name: "Бекзод Эргашев", phone: "+998 90 200 00 10", parent: "Эргашева Лола", parentPhone: "+998 91 300 00 10", group: "PY-1", pay: "full" },
    { name: "Нигора Саидова", phone: "+998 90 200 00 11", parent: "Саидов Икром", parentPhone: "+998 91 300 00 11", group: "PY-1", pay: "partial" },
    { name: "Жахонгир Юлдашев", phone: "+998 90 200 00 12", parent: "Юлдашева Мохира", parentPhone: "+998 91 300 00 12", group: "PY-1", pay: "full" },
    { name: "Севара Назарова", phone: "+998 90 200 00 13", parent: "Назаров Фаррух", parentPhone: "+998 91 300 00 13", group: "PY-1", pay: "full" },
    { name: "Достон Хакимов", phone: "+998 90 200 00 14", parent: "Хакимова Зулфия", parentPhone: "+998 91 300 00 14", group: "PY-1", pay: "none", joinShift: 1 },
    { name: "Лайло Кодирова", phone: "+998 90 200 00 15", parent: "Кодиров Нодир", parentPhone: "+998 91 300 00 15", group: "EN-1", pay: "full" },
    { name: "Фарход Олимов", phone: "+998 90 200 00 16", parent: "Олимова Сайёра", parentPhone: "+998 91 300 00 16", group: "EN-1", pay: "behind" },
    { name: "Гульноза Шарипова", phone: "+998 90 200 00 17", parent: "Шарипов Акмал", parentPhone: "+998 91 300 00 17", group: "EN-1", pay: "full" },
    { name: "Абдулла Рустамов", phone: "+998 90 200 00 18", parent: "Рустамова Мунира", parentPhone: "+998 91 300 00 18", group: "EN-1", pay: "full" },
    { name: "Мохинур Азизова", phone: "+998 90 200 00 19", parent: "Азизов Дилшод", parentPhone: "+998 91 300 00 19", group: "EN-1", pay: "partial" },
    { name: "Шерзод Каюмов", phone: "+998 90 200 00 20", parent: "Каюмова Барно", parentPhone: "+998 91 300 00 20", group: "EN-1", pay: "full" },
    { name: "Феруза Алимова", phone: "+998 90 200 00 21", parent: "Алимов Жамшид", parentPhone: "+998 91 300 00 21", group: "EN-1", pay: "full" },
    { name: "Улугбек Собиров", phone: "+998 90 200 00 22", parent: "Собирова Нодира", parentPhone: "+998 91 300 00 22", group: "EN-1", pay: "full" },
    { name: "Робия Махмудова", phone: "+998 90 200 00 23", parent: "Махмудов Ботир", parentPhone: "+998 91 300 00 23", group: "PY-2", pay: "full" },
    { name: "Акбар Холматов", phone: "+998 90 200 00 24", parent: "Холматова Зарина", parentPhone: "+998 91 300 00 24", group: "PY-2", pay: "full" },
    { name: "Нилуфар Бахромова", phone: "+998 90 200 00 25", parent: "Бахромов Сардор", parentPhone: "+998 91 300 00 25", group: "PY-2", pay: "full" },
  ];

  const students = must(
    await db
      .from("students")
      .insert(
        studentDefs.map((s) => ({
          full_name: s.name,
          phone: s.phone,
          parent_name: s.parent,
          parent_phone: s.parentPhone,
          profile_id: s.profile ?? null,
        })),
      )
      .select("id, full_name"),
    "студенты",
  ) as { id: string; full_name: string }[];
  const sid = (name: string) => students.find((s) => s.full_name === name)!.id;

  // Студент в группе
  const enrollments = studentDefs.map((s) => {
    const g = group(s.group);
    const joined = s.joinShift ? monthStart(g.start, s.joinShift) : g.start;
    return { def: s, studentId: sid(s.name), group: g, joined };
  });
  must(
    await db.from("group_students").insert(
      enrollments.map((e) => ({ group_id: e.group.id, student_id: e.studentId, joined_at: e.joined, status: "active" })),
    ),
    "студенты в группах",
  );

  console.log("→ Оплаты…");
  const payments: Record<string, unknown>[] = [];
  const methods = ["cash", "card", "transfer"];
  for (const e of enrollments) {
    if (e.group.start > TODAY) {
      // будущая группа: часть внесли предоплату
      if (rand() < 0.5) payments.push({ student_id: e.studentId, group_id: e.group.id, amount: e.group.price, paid_at: addDays(TODAY, -3), method: "card", created_by: managerId });
      continue;
    }
    const months = monthIndex(TODAY) - monthIndex(e.joined) + 1; // начислено месяцев
    let paidMonths = months;
    if (e.def.pay === "behind") paidMonths = months - 1; // не оплачен текущий месяц
    if (e.def.pay === "none") paidMonths = 0;
    for (let i = 0; i < paidMonths; i++) {
      const paidAt = addDays(monthStart(e.joined, i), 2 + Math.floor(rand() * 5));
      payments.push({
        student_id: e.studentId,
        group_id: e.group.id,
        amount: e.group.price,
        paid_at: paidAt > TODAY ? TODAY : paidAt,
        method: methods[Math.floor(rand() * 3)],
        created_by: managerId,
      });
    }
    if (e.def.pay === "partial") {
      // за текущий месяц внесена половина
      const last = payments.pop() as { amount: number };
      payments.push({ ...last, amount: e.group.price / 2, comment: "Частичная оплата" });
    }
  }
  must(await db.from("payments").insert(payments), "оплаты");

  console.log("→ Посещаемость за последние 4 недели…");
  for (const g of groups) {
    if (g.start > TODAY) continue;
    const from = addDays(TODAY, -28) > g.start ? addDays(TODAY, -28) : g.start;
    const dates = lessonDates(g.weekdays, from, addDays(TODAY, -1));
    const members = enrollments.filter((e) => e.group.id === g.id);
    const teacher = groupDefs.find((d) => d.name === g.name)!.teacher;
    for (const d of dates) {
      const lesson = must(
        await db.from("lessons").insert({ group_id: g.id, lesson_date: d }).select("id").single(),
        "занятие",
      ) as { id: string };
      const marks = members
        .filter((m) => m.joined <= d)
        .map((m) => {
          const r = rand();
          // Дилноза и Фарход пропускают чаще — есть что спросить у ассистента
          const skipper = ["Дилноза Рахимова", "Фарход Олимов", "Алишер Усманов"].includes(m.def.name);
          const status = r < (skipper ? 0.3 : 0.08) ? "absent" : r < (skipper ? 0.4 : 0.15) ? "late" : "present";
          return { lesson_id: lesson.id, student_id: m.studentId, status, marked_by: teacher, marked_at: `${d}T12:00:00Z` };
        });
      if (marks.length) must(await db.from("attendance").insert(marks), "посещаемость");
    }
  }

  console.log("→ Лиды…");
  const leadDefs: { name: string; status: string; course: string; source: string; daysAgo: number; notes?: string; trial?: number }[] = [
    { name: "Сардор Ибрагимов", status: "new", course: "Python", source: "instagram", daysAgo: 1 },
    { name: "Муниса Ахмедова", status: "new", course: "AI-разработка", source: "telegram", daysAgo: 2 },
    { name: "Бобур Юсупов", status: "new", course: "Английский язык", source: "сайт", daysAgo: 3 },
    { name: "Камила Расулова", status: "new", course: "Python", source: "рекомендация", daysAgo: 5 },
    { name: "Отабек Мансуров", status: "contacted", course: "AI-разработка", source: "instagram", daysAgo: 6, notes: "Перезвонить вечером, интересует расписание" },
    { name: "Зилола Турсунова", status: "contacted", course: "Английский язык", source: "telegram", daysAgo: 8 },
    { name: "Хуршид Ниязов", status: "contacted", course: "Python", source: "сайт", daysAgo: 10 },
    { name: "Диёра Каримова", status: "contacted", course: "AI-разработка", source: "instagram", daysAgo: 12 },
    { name: "Ислом Валиев", status: "trial", course: "Python", source: "рекомендация", daysAgo: 9, trial: 2 },
    { name: "Мафтуна Холикова", status: "trial", course: "AI-разработка", source: "instagram", daysAgo: 11, trial: 1 },
    { name: "Азамат Сулейманов", status: "trial", course: "Английский язык", source: "telegram", daysAgo: 14, trial: -1 },
    { name: "Робия Махмудова", status: "paid", course: "Python", source: "instagram", daysAgo: 20 },
    { name: "Акбар Холматов", status: "paid", course: "Python", source: "сайт", daysAgo: 22 },
    { name: "Нилуфар Бахромова", status: "paid", course: "Python", source: "рекомендация", daysAgo: 25 },
    { name: "Достон Хакимов", status: "paid", course: "Python", source: "telegram", daysAgo: 40 },
    { name: "Ойбек Турсунов", status: "paid", course: "AI-разработка", source: "instagram", daysAgo: 70 },
    { name: "Эльдор Пулатов", status: "lost", course: "AI-разработка", source: "instagram", daysAgo: 30, notes: "Дорого" },
    { name: "Гузаль Абдураимова", status: "lost", course: "Английский язык", source: "сайт", daysAgo: 35, notes: "Неудобное время" },
    { name: "Рустам Файзиев", status: "lost", course: "Python", source: "звонок", daysAgo: 45 },
    { name: "Лола Каримжонова", status: "new", course: "Английский язык", source: "сайт (AI-консультант)", daysAgo: 0 },
  ];
  for (const l of leadDefs) {
    const createdAt = `${addDays(TODAY, -l.daysAgo)}T09:00:00Z`;
    const converted = l.status === "paid" ? students.find((s) => s.full_name === l.name)?.id ?? null : null;
    const lead = must(
      await db
        .from("leads")
        .insert({
          full_name: l.name,
          phone: `+998 93 ${String(400 + leadDefs.indexOf(l)).padStart(3, "0")} 00 00`,
          source: l.source,
          course_id: course(l.course).id,
          status: l.status,
          manager_id: managerId,
          notes: l.notes ?? null,
          trial_date: l.trial !== undefined ? addDays(TODAY, l.trial) : null,
          converted_student_id: converted,
          created_at: createdAt,
          updated_at: createdAt,
        })
        .select("id")
        .single(),
      "лид",
    ) as { id: string };
    if (converted) must(await db.from("students").update({ lead_id: lead.id }).eq("id", converted), "связь лида");
  }

  await indexKnowledgeBase(adminId);

  console.log("\n✓ Готово. Демо-аккаунты (пароль Demo12345!):");
  console.log("  admin@educrm.demo · manager@educrm.demo · teacher@educrm.demo (группа AI-1) · student@educrm.demo (Дилноза Рахимова, AI-1, есть долг)");
}

main().catch((e) => {
  console.error("✗ Ошибка seed:", e.message ?? e);
  process.exit(1);
});
