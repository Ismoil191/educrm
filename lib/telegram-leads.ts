// Чистые функции для приёма заявок через Telegram-бота (SPEC п. 7.3).
// Без обращений к сети и базе — покрыты тестами в tests/telegram-leads.test.ts.

export function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** TELEGRAM_MANAGER_CHAT_IDS: chat_id через запятую или пробел → список чисел. Мусор отбрасывается. */
export function parseChatIds(value: string | undefined | null): number[] {
  if (!value) return [];
  const ids = value
    .split(/[\s,;]+/)
    .filter((part) => /^-?\d{1,20}$/.test(part))
    .map(Number)
    .filter((n) => Number.isSafeInteger(n) && n !== 0);
  return [...new Set(ids)];
}

/** Telegram отдаёт номер то с «+», то без — приводим к виду +998901234567. */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits ? `+${digits}` : "";
}

/** Имя лида из контакта Telegram. */
export function contactFullName(firstName?: string, lastName?: string): string {
  const name = [firstName, lastName].map((p) => (p ?? "").trim()).filter(Boolean).join(" ");
  return (name || "Без имени").slice(0, 100);
}

// callback_data у кнопок выбора курса. Лимит Telegram — 64 байта,
// поэтому от id курса берём первые 8 символов (курсов единицы, совпадений нет).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const NO_COURSE = "none";

export function courseCallbackData(leadId: string, courseId: string | null): string {
  return `lead:${leadId}:${courseId ? courseId.slice(0, 8) : NO_COURSE}`;
}

export function parseCourseCallback(data: string): { leadId: string; coursePrefix: string | null } | null {
  const m = /^lead:([0-9a-f-]{36}):([0-9a-f]{8}|none)$/.exec(data);
  if (!m || !UUID.test(m[1])) return null;
  return { leadId: m[1], coursePrefix: m[2] === NO_COURSE ? null : m[2] };
}

export type LeadNotice = {
  fullName: string;
  phone: string;
  source: string;
  courseName?: string | null;
  telegramUsername?: string | null;
};

/** Текст уведомления менеджеру о новой заявке (HTML-разметка Telegram). */
export function leadNotificationText(lead: LeadNotice): string {
  const lines = [
    "🆕 <b>Новая заявка</b>",
    `👤 ${escapeHtml(lead.fullName)}`,
    `📞 ${escapeHtml(lead.phone)}`,
    `📚 Курс: ${lead.courseName ? escapeHtml(lead.courseName) : "не выбран"}`,
    `📍 Источник: ${escapeHtml(lead.source)}`,
  ];
  if (lead.telegramUsername) lines.push(`💬 Telegram: @${escapeHtml(lead.telegramUsername)}`);
  return lines.join("\n");
}

// Отписка родителя от уведомлений о ребёнке (SPEC п. 7.2): кнопки команды /stop.
// «unlink:» + uuid = 43 байта — укладывается в лимит Telegram 64 байта.
export const UNLINK_CANCEL = "cancel";

export function unlinkCallbackData(studentId: string | null): string {
  return `unlink:${studentId ?? UNLINK_CANCEL}`;
}

/** Разбор кнопки /stop: id студента, «отмена» или null для подделанных данных. */
export function parseUnlinkCallback(data: string): { studentId: string } | { cancel: true } | null {
  const m = /^unlink:(.+)$/.exec(data);
  if (!m) return null;
  if (m[1] === UNLINK_CANCEL) return { cancel: true };
  return UUID.test(m[1]) ? { studentId: m[1] } : null;
}
