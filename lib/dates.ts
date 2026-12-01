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

/** Первый день месяца со сдвигом на n месяцев. */
export function monthStart(iso: string, shiftMonths = 0): string {
  const idx = monthIndex(iso) + shiftMonths;
  const y = Math.floor(idx / 12);
  const m = (idx % 12) + 1;
  return `${y}-${String(m).padStart(2, "0")}-01`;
}
