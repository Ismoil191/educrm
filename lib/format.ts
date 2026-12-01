// Форматирование по DESIGN.md: даты ДД.ММ.ГГГГ, деньги «1 500 000 сум».

export function formatNumber(value: number | string | null | undefined): string {
  const n = Math.round(Number(value ?? 0));
  const sign = n < 0 ? "-" : "";
  return sign + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function formatMoney(value: number | string | null | undefined): string {
  return `${formatNumber(value)} сум`;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  if (value instanceof Date) {
    const d = String(value.getDate()).padStart(2, "0");
    const m = String(value.getMonth() + 1).padStart(2, "0");
    return `${d}.${m}.${value.getFullYear()}`;
  }
  const [y, m, d] = value.slice(0, 10).split("-");
  if (!y || !m || !d) return value;
  return `${d}.${m}.${y}`;
}

export function formatTime(value: string | null | undefined): string {
  return value ? value.slice(0, 5) : "—";
}

export const LEAD_STATUSES = ["new", "contacted", "trial", "paid", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Новый",
  contacted: "Связались",
  trial: "Пробный урок",
  paid: "Оплатил",
  lost: "Отказ",
};

export const LEAD_STATUS_CLASSES: Record<LeadStatus, string> = {
  new: "bg-slate-100 text-slate-700",
  contacted: "bg-blue-100 text-blue-700",
  trial: "bg-amber-100 text-amber-700",
  paid: "bg-green-100 text-green-700",
  lost: "bg-red-50 text-red-500",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Наличные",
  card: "Карта",
  transfer: "Перевод",
};

export const GROUP_STATUS_LABELS: Record<string, string> = {
  planned: "Набор",
  active: "Идёт",
  finished: "Завершена",
};

export const ATTENDANCE_LABELS: Record<string, string> = {
  present: "Был",
  absent: "Не был",
  late: "Опоздал",
};
