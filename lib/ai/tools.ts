import "server-only";
import { tool, type JSONValue, type ToolSet } from "ai";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canUseTool, toolsForRole, type AssistantToolName, type Role } from "@/lib/permissions";
import { addDays, todayISO } from "@/lib/dates";
import { formatTime, LEAD_STATUS_LABELS, PAYMENT_METHOD_LABELS, type LeadStatus } from "@/lib/format";
import { WEEKDAYS } from "@/lib/schedule";

// Tools AI-ассистента (SPEC п. 5).
// 1) Набор tools зависит от роли (lib/permissions.ts).
// 2) Каждый tool выполняет запрос клиентом ТЕКУЩЕГО пользователя → RLS дополнительно режет данные.
// Модель не пишет SQL — только вызывает эти функции.

type Ctx = { supabase: SupabaseClient; role: Role; userId: string };

const NO_ACCESS = { error: "У вашей роли нет доступа к этим данным" };
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Дата в формате YYYY-MM-DD");

function clean(s: string) {
  return s.replace(/[%,()]/g, "").trim();
}

async function findGroups(ctx: Ctx, name: string) {
  const { data } = await ctx.supabase
    .from("groups")
    .select("id, name, start_date, end_date, status, courses(name, price_per_month)")
    .ilike("name", `%${clean(name)}%`)
    .limit(5);
  return data ?? [];
}

async function myStudentId(ctx: Ctx) {
  const { data } = await ctx.supabase.from("students").select("id, full_name").eq("profile_id", ctx.userId).maybeSingle();
  return data;
}

async function findStudents(ctx: Ctx, name: string) {
  if (ctx.role === "student") {
    const me = await myStudentId(ctx);
    return me ? [me] : [];
  }
  const { data } = await ctx.supabase
    .from("students")
    .select("id, full_name")
    .ilike("full_name", `%${clean(name)}%`)
    .limit(10);
  return data ?? [];
}

/** Повторная проверка роли + приведение результата к чистому JSON для модели. */
async function guard(ctx: Ctx, name: AssistantToolName, fn: () => Promise<unknown>): Promise<JSONValue> {
  if (!canUseTool(ctx.role, name)) return NO_ACCESS;
  return JSON.parse(JSON.stringify(await fn())) as JSONValue;
}

export function buildAssistantTools(ctx: Ctx): ToolSet {
  const all = {
    list_groups: tool({
      description: "Список групп (для преподавателя — только его группы, для студента — где он учится).",
      inputSchema: z.object({}),
      execute: () =>
        guard(ctx, "list_groups", async () => {
          const { data } = await ctx.supabase
            .from("groups")
            .select("name, status, start_date, end_date, courses(name), profiles(full_name), group_students(status)")
            .order("name");
          return (data ?? []).map((g) => ({
            group: g.name,
            status: g.status,
            course: (g.courses as unknown as { name: string } | null)?.name,
            teacher: (g.profiles as unknown as { full_name: string } | null)?.full_name ?? null,
            start: g.start_date,
            end: g.end_date,
            active_students:
              ctx.role === "student" ? undefined : (g.group_students as { status: string }[]).filter((s) => s.status === "active").length,
          }));
        }),
    }),

    get_group_students: tool({
      description: "Студенты группы по названию группы (например «AI-1»).",
      inputSchema: z.object({ group_name: z.string().describe("Название группы") }),
      execute: ({ group_name }) =>
        guard(ctx, "get_group_students", async () => {
          const groups = await findGroups(ctx, group_name);
          if (!groups.length) return { error: `Группа «${group_name}» не найдена или недоступна` };
          const result = [];
          for (const g of groups) {
            const { data } = await ctx.supabase
              .from("group_students")
              .select("status, joined_at, students(full_name, phone)")
              .eq("group_id", g.id);
            result.push({
              group: g.name,
              students: (data ?? []).map((r) => ({
                name: (r.students as unknown as { full_name: string } | null)?.full_name,
                status: r.status === "active" ? "учится" : "выбыл",
                joined_at: r.joined_at,
              })),
            });
          }
          return result;
        }),
    }),

    get_group_debtors: tool({
      description: "Должники группы: кто не заплатил и сколько должен.",
      inputSchema: z.object({ group_name: z.string().describe("Название группы") }),
      execute: ({ group_name }) =>
        guard(ctx, "get_group_debtors", async () => {
          const groups = await findGroups(ctx, group_name);
          if (!groups.length) return { error: `Группа «${group_name}» не найдена` };
          const result = [];
          for (const g of groups) {
            const { data: balances } = await ctx.supabase
              .from("student_balances")
              .select("student_id, charged, paid, debt")
              .eq("group_id", g.id)
              .gt("debt", 0)
              .order("debt", { ascending: false });
            const ids = (balances ?? []).map((b) => b.student_id);
            const { data: names } = ids.length
              ? await ctx.supabase.from("students").select("id, full_name").in("id", ids)
              : { data: [] };
            const nameOf = new Map((names ?? []).map((s) => [s.id, s.full_name]));
            result.push({
              group: g.name,
              debtors: (balances ?? []).map((b) => ({
                name: nameOf.get(b.student_id),
                charged_sum: Number(b.charged),
                paid_sum: Number(b.paid),
                debt_sum: Number(b.debt),
              })),
              currency: "сум",
            });
          }
          return result;
        }),
    }),

    get_student_balance: tool({
      description: "Начислено / оплачено / долг студента по каждой его группе. Студент получает только свои данные.",
      inputSchema: z.object({ student_name: z.string().describe("Имя или фамилия студента (для студента игнорируется)") }),
      execute: ({ student_name }) =>
        guard(ctx, "get_student_balance", async () => {
          const students = await findStudents(ctx, student_name);
          if (!students.length) return { error: "Студент не найден или нет доступа" };
          const result = [];
          for (const s of students) {
            const { data } = await ctx.supabase
              .from("student_balances")
              .select("group_id, months, charged, paid, debt, overpaid")
              .eq("student_id", s.id);
            const gids = (data ?? []).map((b) => b.group_id);
            const { data: gs } = gids.length ? await ctx.supabase.from("groups").select("id, name").in("id", gids) : { data: [] };
            const gname = new Map((gs ?? []).map((g) => [g.id, g.name]));
            result.push({
              student: s.full_name,
              groups: (data ?? []).map((b) => ({
                group: gname.get(b.group_id),
                months_charged: b.months,
                charged_sum: Number(b.charged),
                paid_sum: Number(b.paid),
                debt_sum: Number(b.debt),
                overpaid_sum: Number(b.overpaid),
              })),
              currency: "сум",
            });
          }
          return result;
        }),
    }),

    get_attendance_stats: tool({
      description: "Посещаемость: сколько был / не был / опоздал. По группе или по студенту, за период (по умолчанию 30 дней).",
      inputSchema: z.object({
        group_name: z.string().optional().describe("Название группы"),
        student_name: z.string().optional().describe("Имя студента"),
        from: dateSchema.optional(),
        to: dateSchema.optional(),
      }),
      execute: ({ group_name, student_name, from, to }) =>
        guard(ctx, "get_attendance_stats", async () => {
          const since = from ?? addDays(todayISO(), -30);
          const until = to ?? todayISO();
          let studentIds: string[] | null = null;
          let names = new Map<string, string>();
          if (ctx.role === "student" || student_name) {
            const students = await findStudents(ctx, student_name ?? "");
            if (!students.length) return { error: "Студент не найден или нет доступа" };
            studentIds = students.map((s) => s.id);
            names = new Map(students.map((s) => [s.id, s.full_name]));
          }
          let groupIds: string[] | null = null;
          if (group_name) {
            const groups = await findGroups(ctx, group_name);
            if (!groups.length) return { error: `Группа «${group_name}» не найдена или недоступна` };
            groupIds = groups.map((g) => g.id);
          }
          let q = ctx.supabase
            .from("attendance")
            .select("student_id, status, lessons!inner(lesson_date, group_id, groups(name)), students(full_name)")
            .gte("lessons.lesson_date", since)
            .lte("lessons.lesson_date", until);
          if (studentIds) q = q.in("student_id", studentIds);
          if (groupIds) q = q.in("lessons.group_id", groupIds);
          const { data } = await q;
          const stats = new Map<string, { student: string; present: number; absent: number; late: number; absent_dates: string[] }>();
          for (const a of data ?? []) {
            const name = (a.students as unknown as { full_name: string } | null)?.full_name ?? names.get(a.student_id) ?? "";
            const st = stats.get(a.student_id) ?? { student: name, present: 0, absent: 0, late: 0, absent_dates: [] };
            st[a.status as "present" | "absent" | "late"]++;
            if (a.status === "absent") st.absent_dates.push((a.lessons as unknown as { lesson_date: string }).lesson_date);
            stats.set(a.student_id, st);
          }
          return { period: { from: since, to: until }, by_student: [...stats.values()] };
        }),
    }),

    get_leads_funnel: tool({
      description: "Воронка лидов: количество лидов на каждом этапе. Можно ограничить периодом создания лида.",
      inputSchema: z.object({ from: dateSchema.optional(), to: dateSchema.optional() }),
      execute: ({ from, to }) =>
        guard(ctx, "get_leads_funnel", async () => {
          let q = ctx.supabase.from("leads").select("status, source");
          if (from) q = q.gte("created_at", from);
          if (to) q = q.lte("created_at", `${to}T23:59:59`);
          const { data } = await q;
          const counts: Record<string, number> = {};
          for (const l of data ?? []) {
            const label = LEAD_STATUS_LABELS[l.status as LeadStatus] ?? l.status;
            counts[label] = (counts[label] ?? 0) + 1;
          }
          return { period: { from: from ?? "всё время", to: to ?? todayISO() }, total: data?.length ?? 0, by_stage: counts };
        }),
    }),

    get_payments_summary: tool({
      description: "Сумма оплат за период: итого, количество, по способам оплаты, по группам.",
      inputSchema: z.object({ from: dateSchema, to: dateSchema }),
      execute: ({ from, to }) =>
        guard(ctx, "get_payments_summary", async () => {
          const { data } = await ctx.supabase
            .from("payments")
            .select("amount, method, groups(name)")
            .gte("paid_at", from)
            .lte("paid_at", to);
          const byMethod: Record<string, number> = {};
          const byGroup: Record<string, number> = {};
          let total = 0;
          for (const p of data ?? []) {
            const a = Number(p.amount);
            total += a;
            const m = PAYMENT_METHOD_LABELS[p.method] ?? p.method;
            byMethod[m] = (byMethod[m] ?? 0) + a;
            const g = (p.groups as unknown as { name: string } | null)?.name ?? "—";
            byGroup[g] = (byGroup[g] ?? 0) + a;
          }
          return { period: { from, to }, total_sum: total, count: data?.length ?? 0, by_method: byMethod, by_group: byGroup, currency: "сум" };
        }),
    }),

    get_schedule: tool({
      description: "Расписание занятий: день недели, время, аудитория. Можно указать группу.",
      inputSchema: z.object({ group_name: z.string().optional().describe("Название группы") }),
      execute: ({ group_name }) =>
        guard(ctx, "get_schedule", async () => {
          let q = ctx.supabase
            .from("schedule_slots")
            .select("weekday, start_time, end_time, rooms(name), groups!inner(name)")
            .order("weekday")
            .order("start_time");
          if (group_name) q = q.ilike("groups.name", `%${clean(group_name)}%`);
          const { data } = await q;
          return (data ?? []).map((s) => ({
            group: (s.groups as unknown as { name: string }).name,
            day: WEEKDAYS[s.weekday],
            time: `${formatTime(s.start_time)}–${formatTime(s.end_time)}`,
            room: (s.rooms as unknown as { name: string } | null)?.name,
          }));
        }),
    }),
  } satisfies Record<AssistantToolName, unknown>;

  // Модель видит ТОЛЬКО tools своей роли
  const allowed = new Set(toolsForRole(ctx.role));
  return Object.fromEntries(Object.entries(all).filter(([name]) => allowed.has(name as AssistantToolName))) as ToolSet;
}

export function assistantSystemPrompt(role: Role, fullName: string) {
  const roleRu = { admin: "администратор", manager: "менеджер", teacher: "преподаватель", student: "студент" }[role];
  const money =
    role === "teacher"
      ? "У роли «преподаватель» НЕТ доступа к оплатам, долгам и деньгам. На такие вопросы вежливо отвечай: «У вашей роли нет доступа к оплатам» — и не пытайся получить эти данные."
      : role === "student"
        ? "Пользователь — студент: он может видеть только свои данные. Про других студентов отвечай, что нет доступа."
        : "";
  return [
    "Ты — AI-ассистент CRM учебного центра EduCRM. Отвечай по-русски, кратко и по делу.",
    `Пользователь: ${fullName}, роль: ${roleRu}. Сегодня ${todayISO()}.`,
    "Отвечай ТОЛЬКО на основе результатов вызванных инструментов (tools). Не придумывай имена, суммы, даты.",
    "Если инструмент вернул пусто или ошибку — так и скажи: «Данных нет» или «Нет доступа».",
    "Если для вопроса нет подходящего инструмента — скажи, что не можешь ответить на этот вопрос.",
    "Суммы пиши с пробелами между тысячами и словом «сум» (например, 1 500 000 сум). Даты — ДД.ММ.ГГГГ.",
    "Списки людей оформляй маркированным списком.",
    money,
  ]
    .filter(Boolean)
    .join("\n");
}
