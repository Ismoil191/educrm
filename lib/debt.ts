// Расчёт долга студента по группе — SPEC п. 3.2.
// Чистая функция: без обращения к базе. В БД то же считает представление student_balances.

import { monthIndex, toISODate, type DateLike } from "./dates";

export type DebtInput = {
  pricePerMonth: number;
  durationMonths: number;
  groupStart: DateLike;
  groupEnd: DateLike;
  joinedAt: DateLike;
  /** Суммы оплат по этому студенту и этой группе. */
  payments: Array<number | { amount: number | string }>;
  today: DateLike;
};

export type DebtResult = {
  months: number;
  charged: number;
  paid: number;
  debt: number;
  overpaid: number;
};

/** Сколько календарных месяцев начислено (от месяца «начало» до месяца «конец» включительно). */
export function chargedMonths(input: Omit<DebtInput, "payments" | "pricePerMonth">): number {
  const today = toISODate(input.today);
  const groupStart = toISODate(input.groupStart);
  const groupEnd = toISODate(input.groupEnd);
  const joinedAt = toISODate(input.joinedAt);

  const start = joinedAt > groupStart ? joinedAt : groupStart;
  const end = today < groupEnd ? today : groupEnd;

  if (start > today || end < start) return 0;

  const months = monthIndex(end) - monthIndex(start) + 1;
  return Math.max(0, Math.min(months, input.durationMonths));
}

export function calculateDebt(input: DebtInput): DebtResult {
  const months = chargedMonths(input);
  const charged = months * input.pricePerMonth;
  const paid = input.payments.reduce<number>(
    (sum, p) => sum + Number(typeof p === "number" ? p : p.amount),
    0,
  );
  return {
    months,
    charged,
    paid,
    debt: Math.max(charged - paid, 0),
    overpaid: Math.max(paid - charged, 0),
  };
}
