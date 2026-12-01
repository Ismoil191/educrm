#!/usr/bin/env node
// MCP-сервер EduCRM (SPEC п. 7.1): транспорт stdio, только чтение.
// Запускается ТОЛЬКО на компьютере владельца. Ключи — из mcp-server/.env (в .gitignore).
// Важно: stdout занят протоколом MCP — логи пишем только в stderr.

import { fileURLToPath } from "node:url";
import path from "node:path";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";

const here = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.resolve(here, "../.env"), quiet: true });

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("EduCRM MCP: задайте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в mcp-server/.env");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const WEEKDAYS = ["", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const STAGES: Record<string, string> = { new: "Новый", contacted: "Связались", trial: "Пробный урок", paid: "Оплатил", lost: "Отказ" };

const money = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} сум`;
const clean = (s: string) => s.replace(/[%,()]/g, "").trim();
const reply = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });
const monthStart = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};

const server = new McpServer({ name: "educrm", version: "1.0.0" });
const readOnly = { readOnlyHint: true, openWorldHint: false };

server.registerTool(
  "get_debtors",
  {
    title: "Должники",
    description: "Список должников (студент, группа, начислено, оплачено, долг). Можно отфильтровать по названию группы.",
    inputSchema: z.object({ group_name: z.string().optional().describe("Название группы, например AI-1") }),
    annotations: readOnly,
  },
  async ({ group_name }) => {
    let groupIds: string[] | null = null;
    if (group_name) {
      const { data: g } = await db.from("groups").select("id").ilike("name", `%${clean(group_name)}%`);
      groupIds = (g ?? []).map((x) => x.id);
      if (!groupIds.length) return reply({ error: `Группа «${group_name}» не найдена` });
    }
    let q = db.from("student_balances").select("student_id, group_id, charged, paid, debt").gt("debt", 0).order("debt", { ascending: false });
    if (groupIds) q = q.in("group_id", groupIds);
    const { data: balances, error } = await q;
    if (error) return reply({ error: "Не удалось получить данные" });
    const [{ data: students }, { data: groups }] = await Promise.all([
      db.from("students").select("id, full_name, phone"),
      db.from("groups").select("id, name"),
    ]);
    const st = new Map((students ?? []).map((s) => [s.id, s]));
    const gr = new Map((groups ?? []).map((g) => [g.id, g.name]));
    const rows = (balances ?? []).map((b) => ({
      student: st.get(b.student_id)?.full_name,
      phone: st.get(b.student_id)?.phone,
      group: gr.get(b.group_id),
      charged: money(Number(b.charged)),
      paid: money(Number(b.paid)),
      debt: money(Number(b.debt)),
    }));
    const total = (balances ?? []).reduce((s, b) => s + Number(b.debt), 0);
    return reply({ count: rows.length, total_debt: money(total), debtors: rows });
  },
);

server.registerTool(
  "get_group_schedule",
  {
    title: "Расписание группы",
    description: "Расписание группы: дни недели, время, аудитория, преподаватель, даты курса.",
    inputSchema: z.object({ group_name: z.string().describe("Название группы, например AI-1") }),
    annotations: readOnly,
  },
  async ({ group_name }) => {
    const { data } = await db
      .from("groups")
      .select("name, start_date, end_date, status, courses(name), profiles(full_name), schedule_slots(weekday, start_time, end_time, rooms(name))")
      .ilike("name", `%${clean(group_name)}%`);
    if (!data?.length) return reply({ error: `Группа «${group_name}» не найдена` });
    return reply(
      data.map((g) => ({
        group: g.name,
        course: (g.courses as unknown as { name: string } | null)?.name,
        teacher: (g.profiles as unknown as { full_name: string } | null)?.full_name,
        period: `${g.start_date} — ${g.end_date}`,
        status: g.status,
        schedule: (g.schedule_slots as unknown as { weekday: number; start_time: string; end_time: string; rooms: { name: string } | null }[])
          .sort((a, b) => a.weekday - b.weekday)
          .map((s) => `${WEEKDAYS[s.weekday]} ${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}, ${s.rooms?.name ?? ""}`),
      })),
    );
  },
);

server.registerTool(
  "get_student_info",
  {
    title: "Информация о студенте",
    description: "Карточка студента: контакты, группы, баланс по оплатам, посещаемость за 30 дней.",
    inputSchema: z.object({ student_name: z.string().describe("Имя или фамилия студента") }),
    annotations: readOnly,
  },
  async ({ student_name }) => {
    const { data: students } = await db
      .from("students")
      .select("id, full_name, phone, parent_name, parent_phone, group_students(status, joined_at, groups(name))")
      .ilike("full_name", `%${clean(student_name)}%`)
      .limit(5);
    if (!students?.length) return reply({ error: `Студент «${student_name}» не найден` });
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const result = [];
    for (const s of students) {
      const [{ data: bal }, { data: att }] = await Promise.all([
        db.from("student_balances").select("charged, paid, debt").eq("student_id", s.id),
        db.from("attendance").select("status, lessons!inner(lesson_date)").eq("student_id", s.id).gte("lessons.lesson_date", since),
      ]);
      const sum = (k: "charged" | "paid" | "debt") => (bal ?? []).reduce((a, b) => a + Number(b[k]), 0);
      const count = (st: string) => (att ?? []).filter((a) => a.status === st).length;
      result.push({
        student: s.full_name,
        phone: s.phone,
        parent: `${s.parent_name ?? "—"} ${s.parent_phone ?? ""}`.trim(),
        groups: (s.group_students as unknown as { status: string; joined_at: string; groups: { name: string } | null }[]).map(
          (g) => `${g.groups?.name} (${g.status === "active" ? "учится" : "выбыл"} с ${g.joined_at})`,
        ),
        balance: { charged: money(sum("charged")), paid: money(sum("paid")), debt: money(sum("debt")) },
        attendance_30_days: { present: count("present"), absent: count("absent"), late: count("late") },
      });
    }
    return reply(result);
  },
);

server.registerTool(
  "get_leads_funnel",
  {
    title: "Воронка лидов",
    description: "Количество лидов на каждом этапе воронки (за всё время или с даты).",
    inputSchema: z.object({ from: z.string().optional().describe("Дата начала периода YYYY-MM-DD") }),
    annotations: readOnly,
  },
  async ({ from }) => {
    let q = db.from("leads").select("status");
    if (from) q = q.gte("created_at", from);
    const { data } = await q;
    const funnel: Record<string, number> = { Новый: 0, Связались: 0, "Пробный урок": 0, Оплатил: 0, Отказ: 0 };
    for (const l of data ?? []) funnel[STAGES[l.status] ?? l.status]++;
    return reply({ period_from: from ?? "всё время", total: data?.length ?? 0, funnel });
  },
);

server.registerTool(
  "get_dashboard_stats",
  {
    title: "Показатели центра",
    description: "Главные цифры: активные студенты, новые лиды за месяц, оплаты за месяц, общий долг.",
    inputSchema: z.object({}),
    annotations: readOnly,
  },
  async () => {
    const start = monthStart();
    const [active, leads, payments, balances] = await Promise.all([
      db.from("group_students").select("student_id").eq("status", "active"),
      db.from("leads").select("id", { count: "exact", head: true }).gte("created_at", start),
      db.from("payments").select("amount").gte("paid_at", start),
      db.from("student_balances").select("debt"),
    ]);
    return reply({
      active_students: new Set((active.data ?? []).map((r) => r.student_id)).size,
      new_leads_this_month: leads.count ?? 0,
      payments_this_month: money((payments.data ?? []).reduce((s, p) => s + Number(p.amount), 0)),
      total_debt: money((balances.data ?? []).reduce((s, b) => s + Number(b.debt), 0)),
    });
  },
);

await server.connect(new StdioServerTransport());
console.error("EduCRM MCP-сервер запущен (stdio, только чтение)");
