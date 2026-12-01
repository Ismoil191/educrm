import { describe, expect, it } from "vitest";
import { calculateDebt } from "@/lib/debt";

// SPEC п. 3.2: цена 500 000 сум/мес, курс 6 мес, группа с 01.09
const base = {
  pricePerMonth: 500_000,
  durationMonths: 6,
  groupStart: "2025-09-01",
  groupEnd: "2026-02-28",
  joinedAt: "2025-09-01",
};

describe("calculateDebt — обязательные кейсы SPEC п. 3.2", () => {
  it("15.09, оплачено 0 → долг 500 000", () => {
    const r = calculateDebt({ ...base, payments: [], today: "2025-09-15" });
    expect(r.debt).toBe(500_000);
  });

  it("15.09, оплачено 500 000 → долг 0", () => {
    const r = calculateDebt({ ...base, payments: [500_000], today: "2025-09-15" });
    expect(r.debt).toBe(0);
    expect(r.overpaid).toBe(0);
  });

  it("10.11, оплачено 1 000 000 → долг 500 000", () => {
    const r = calculateDebt({ ...base, payments: [500_000, 500_000], today: "2025-11-10" });
    expect(r.charged).toBe(1_500_000);
    expect(r.debt).toBe(500_000);
  });

  it("10.11, оплачено 2 000 000 → долг 0, переплата 500 000", () => {
    const r = calculateDebt({ ...base, payments: [2_000_000], today: "2025-11-10" });
    expect(r.debt).toBe(0);
    expect(r.overpaid).toBe(500_000);
  });

  it("15.08 (группа не началась) → долг 0", () => {
    const r = calculateDebt({ ...base, payments: [], today: "2025-08-15" });
    expect(r.months).toBe(0);
    expect(r.debt).toBe(0);
  });

  it("01.06 следующего года (курс закончился) → 3 000 000, не больше 6 мес", () => {
    const r = calculateDebt({ ...base, payments: [], today: "2026-06-01" });
    expect(r.months).toBe(6);
    expect(r.debt).toBe(3_000_000);
  });

  it("студент вступил 20.10, сегодня 10.11 → 1 000 000", () => {
    const r = calculateDebt({ ...base, joinedAt: "2025-10-20", payments: [], today: "2025-11-10" });
    expect(r.months).toBe(2);
    expect(r.debt).toBe(1_000_000);
  });
});

describe("calculateDebt — дополнительные кейсы", () => {
  it("даже если группа длиннее курса, начисляется не больше durationMonths", () => {
    const r = calculateDebt({
      ...base,
      groupEnd: "2026-12-31",
      payments: [],
      today: "2026-12-01",
    });
    expect(r.months).toBe(6);
  });

  it("оплаты можно передавать объектами со строковой суммой (как из базы)", () => {
    const r = calculateDebt({
      ...base,
      payments: [{ amount: "250000.00" }, { amount: 250_000 }],
      today: "2025-09-15",
    });
    expect(r.paid).toBe(500_000);
    expect(r.debt).toBe(0);
  });

  it("принимает объекты Date", () => {
    const r = calculateDebt({
      ...base,
      groupStart: new Date(2025, 8, 1),
      payments: [],
      today: new Date(2025, 8, 15),
    });
    expect(r.debt).toBe(500_000);
  });
});
