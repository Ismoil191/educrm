import { describe, expect, it } from "vitest";
import { courseEndDate } from "@/lib/dates";

describe("дата окончания курса: начало + длительность − 1 день", () => {
  it("совпадает с датами демо-групп", () => {
    expect(courseEndDate("2026-09-01", 6)).toBe("2027-02-28"); // AI-1
    expect(courseEndDate("2026-10-01", 6)).toBe("2027-03-31"); // PY-1
    expect(courseEndDate("2026-09-01", 9)).toBe("2027-05-31"); // EN-1
  });

  it("Python 8 месяцев", () => {
    expect(courseEndDate("2027-01-01", 8)).toBe("2027-08-31");
    expect(courseEndDate("2026-12-15", 8)).toBe("2027-08-14");
  });

  it("переход через год и високосный февраль", () => {
    expect(courseEndDate("2027-09-01", 6)).toBe("2028-02-29");
    expect(courseEndDate("2026-03-01", 12)).toBe("2027-02-28");
  });

  it("если такого числа в месяце нет — последний день месяца", () => {
    expect(courseEndDate("2027-01-31", 1)).toBe("2027-02-28");
    expect(courseEndDate("2027-08-31", 1)).toBe("2027-09-30");
  });

  it("нет даты или длительности — null", () => {
    expect(courseEndDate("", 8)).toBeNull();
    expect(courseEndDate("2027-01-01", 0)).toBeNull();
    expect(courseEndDate("2027-01-01", 1.5)).toBeNull();
  });
});
