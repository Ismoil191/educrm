// Работа с датами в формате 'YYYY-MM-DD' без часовых поясов.

export type DateLike = string | Date;

/** Приводит дату к строке 'YYYY-MM-DD' (для Date берутся локальные год/месяц/день). */
export function toISODate(d: DateLike): string {
  if (typeof d === "string") return d.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Сегодняшняя дата 'YYYY-MM-DD' (по часовому поясу Ташкента). */
export function todayISO(timeZone = "Asia/Tashkent"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

/** Номер месяца: год × 12 + месяц (0..11). */
export function monthIndex(iso: string): number {
  const [y, m] = iso.split("-").map(Number);
  return y * 12 + (m - 1);
}

/** День недели 1..7 (1 = понедельник) для 'YYYY-MM-DD'. */
export function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = вс
  return js === 0 ? 7 : js;
}

/** Сдвиг даты на n дней. */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/**
 * Дата окончания курса: начало + n месяцев − 1 день (01.09.2026 + 6 мес. → 28.02.2027).
 * Если такого числа в последнем месяце нет (31.01 + 1 мес.), курс заканчивается последним днём этого месяца.
 * Неполные данные (нет даты или длительности) → null.
 */
export function courseEndDate(start: string, months: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isInteger(months) || months <= 0) return null;
  const [y, m, d] = start.split("-").map(Number);
  const idx = y * 12 + (m - 1) + months;
  const ty = Math.floor(idx / 12);
  const tm = (idx % 12) + 1;
  const daysInMonth = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  const mm = String(tm).padStart(2, "0");
  if (d > daysInMonth) return `${ty}-${mm}-${daysInMonth}`;
  return addDays(`${ty}-${mm}-${String(d).padStart(2, "0")}`, -1);
}

/** Первый день месяца со сдвигом на n месяцев. */
export function monthStart(iso: string, shiftMonths = 0): string {
  const idx = monthIndex(iso) + shiftMonths;
  const y = Math.floor(idx / 12);
  const m = (idx % 12) + 1;
  return `${y}-${String(m).padStart(2, "0")}-01`;
}
