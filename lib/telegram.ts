import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { WEEKDAYS } from "@/lib/schedule";
import { escapeHtml, leadNotificationText, parseChatIds, type LeadNotice } from "@/lib/telegram-leads";

// Telegram-бот: родители (SPEC п. 7.2) и приём заявок (SPEC п. 7.3).
// Service role — разрешённое место №3 (SPEC п. 4).
// Родителю бот отдаёт данные ТОЛЬКО того студента, к которому привязан chat_id.

export function isTelegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN);
}

export async function sendTelegramMessage(chatId: number | string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
  });
  return res.ok;
}

// ---------- Заявки через бота и уведомления менеджерам (SPEC п. 7.3) ----------

/** Разослать сообщение в чаты менеджеров из TELEGRAM_MANAGER_CHAT_IDS. Ошибки не пробрасывает. */
export async function notifyManagers(text: string): Promise<number> {
  const chatIds = parseChatIds(process.env.TELEGRAM_MANAGER_CHAT_IDS);
  if (!isTelegramConfigured() || chatIds.length === 0) return 0;
  let sent = 0;
  for (const id of chatIds) {
    try {
      if (await sendTelegramMessage(id, text)) sent++;
    } catch {
      // сбой Telegram не должен ломать создание заявки
    }
  }
  return sent;
}

/** Уведомление менеджерам о новой заявке. */
export function notifyManagersAboutLead(lead: LeadNotice): Promise<number> {
  return notifyManagers(leadNotificationText(lead));
}

export async function activeCourses(): Promise<{ id: string; name: string }[]> {
  const admin = createAdminClient();
  const { data } = await admin.from("courses").select("id, name").eq("is_active", true).order("name");
  return data ?? [];
}

/**
 * Лид из контакта Telegram (источник «telegram», этап «Новый»).
 * Повторная заявка с того же номера за сутки, пока лид в этапе «Новый», новую запись не создаёт.
 */
export async function createTelegramLead(input: {
  fullName: string;
  phone: string;
  username?: string | null;
}): Promise<{ id: string; isNew: boolean } | null> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: existing } = await admin
    .from("leads")
    .select("id")
    .eq("phone", input.phone)
    .eq("status", "new")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing) return { id: existing.id, isNew: false };

  const { data, error } = await admin
    .from("leads")
    .insert({
      full_name: input.fullName,
      phone: input.phone,
      source: "telegram",
      status: "new",
      notes: input.username ? `Заявка из Telegram-бота, @${input.username}` : "Заявка из Telegram-бота",
    })
    .select("id")
    .single();
  if (error || !data) return null;
  return { id: data.id, isNew: true };
}

/**
 * Курс для заявки из бота. Меняем только лид из Telegram в этапе «Новый» без курса —
 * подделанная кнопка не изменит лид, с которым уже работает менеджер.
 */
export async function setTelegramLeadCourse(
  leadId: string,
  coursePrefix: string | null,
): Promise<{ fullName: string; courseName: string | null } | null> {
  const admin = createAdminClient();
  const { data: lead } = await admin
    .from("leads")
    .select("id, full_name, source, status, course_id")
    .eq("id", leadId)
    .maybeSingle();
  if (!lead || lead.source !== "telegram" || lead.status !== "new" || lead.course_id) return null;
  if (!coursePrefix) return { fullName: lead.full_name, courseName: null };

  const course = (await activeCourses()).find((c) => c.id.startsWith(coursePrefix));
  if (!course) return null;
  const { error } = await admin.from("leads").update({ course_id: course.id }).eq("id", lead.id);
  if (error) return null;
  return { fullName: lead.full_name, courseName: course.name };
}

/** Уведомить всех привязанных родителей о пропуске. Возвращает число отправленных сообщений. */
export async function notifyParentsAboutAbsence(studentIds: string[], groupName: string, lessonDate: string) {
  if (!isTelegramConfigured() || studentIds.length === 0) return 0;
  const admin = createAdminClient();
  const { data: links } = await admin
    .from("parent_telegram_links")
    .select("chat_id, students(full_name)")
    .in("student_id", studentIds);
  let sent = 0;
  for (const link of links ?? []) {
    const name = (link.students as unknown as { full_name: string } | null)?.full_name ?? "Ваш ребёнок";
    const ok = await sendTelegramMessage(
      link.chat_id,
      `⚠️ <b>${escapeHtml(name)}</b> пропустил(а) занятие группы <b>${escapeHtml(groupName)}</b> ${formatDate(lessonDate)}.`,
    );
    if (ok) sent++;
  }
  return sent;
}

/** /start КОД — привязка chat_id к студенту по parent_link_code. */
export async function linkParent(chatId: number, code: string): Promise<string> {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(clean)) {
    return "Отправьте команду в формате: /start КОД\nКод из 6 символов выдаёт администратор центра.";
  }
  const admin = createAdminClient();
  const { data: student } = await admin.from("students").select("id, full_name").eq("parent_link_code", clean).maybeSingle();
  if (!student) return "Код не найден. Проверьте код или обратитесь к администратору центра.";
  const { error } = await admin
    .from("parent_telegram_links")
    .upsert({ student_id: student.id, chat_id: chatId }, { onConflict: "student_id,chat_id" });
  if (error) return "Не удалось привязать. Попробуйте позже.";
  return `✅ Вы подписаны на уведомления о студенте: <b>${escapeHtml(student.full_name)}</b>.\n\nКоманды:\n/schedule — расписание\n/debt — долг по оплате\n/stop — отписаться от студента`;
}

/**
 * /stop — отписка этого чата от одного студента. Удаляется только пара (этот chat_id, студент):
 * подделанная кнопка с чужим id ничего не удалит. Возвращает имя студента или null, если привязки не было.
 */
export async function unlinkParent(chatId: number, studentId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("parent_telegram_links")
    .delete()
    .eq("chat_id", chatId)
    .eq("student_id", studentId)
    .select("students(full_name)");
  if (!data?.length) return null;
  return (data[0].students as unknown as { full_name: string } | null)?.full_name ?? "";
}

/** Студенты, к которым привязан этот чат. */
export async function linkedStudents(chatId: number) {
  const admin = createAdminClient();
  const { data } = await admin.from("parent_telegram_links").select("student_id, students(full_name)").eq("chat_id", chatId);
  return (data ?? []).map((l) => ({
    id: l.student_id as string,
    name: (l.students as unknown as { full_name: string } | null)?.full_name ?? "",
  }));
}

const NOT_LINKED = "Бот ещё не привязан к студенту. Отправьте /start КОД (код выдаёт администратор).";

export async function scheduleText(chatId: number): Promise<string> {
  const students = await linkedStudents(chatId);
  if (!students.length) return NOT_LINKED;
  const admin = createAdminClient();
  const parts: string[] = [];
  for (const s of students) {
    const { data } = await admin
      .from("group_students")
      .select("groups(name, schedule_slots(weekday, start_time, end_time, rooms(name)))")
      .eq("student_id", s.id)
      .eq("status", "active");
    const lines = [`📅 <b>${escapeHtml(s.name)}</b>`];
    for (const row of data ?? []) {
      const g = row.groups as unknown as {
        name: string;
        schedule_slots: { weekday: number; start_time: string; end_time: string; rooms: { name: string } | null }[];
      } | null;
      if (!g) continue;
      lines.push(`Группа ${escapeHtml(g.name)}:`);
      g.schedule_slots
        .sort((a, b) => a.weekday - b.weekday)
        .forEach((sl) =>
          lines.push(`  • ${WEEKDAYS[sl.weekday]} ${formatTime(sl.start_time)}–${formatTime(sl.end_time)}, ${escapeHtml(sl.rooms?.name ?? "")}`),
        );
    }
    if (lines.length === 1) lines.push("Нет активных групп.");
    parts.push(lines.join("\n"));
  }
  return parts.join("\n\n");
}

export async function debtText(chatId: number): Promise<string> {
  const students = await linkedStudents(chatId);
  if (!students.length) return NOT_LINKED;
  const admin = createAdminClient();
  const parts: string[] = [];
  for (const s of students) {
    const { data } = await admin.from("student_balances").select("group_id, charged, paid, debt").eq("student_id", s.id);
    const { data: groups } = await admin.from("groups").select("id, name").in("id", (data ?? []).map((b) => b.group_id));
    const name = new Map((groups ?? []).map((g) => [g.id, g.name]));
    const total = (data ?? []).reduce((sum, b) => sum + Number(b.debt), 0);
    const lines = [`💳 <b>${escapeHtml(s.name)}</b> — долг: <b>${formatMoney(total)}</b>`];
    for (const b of data ?? []) {
      lines.push(`  • ${escapeHtml(name.get(b.group_id) ?? "")}: начислено ${formatMoney(b.charged)}, оплачено ${formatMoney(b.paid)}`);
    }
    parts.push(lines.join("\n"));
  }
  return parts.join("\n\n");
}
