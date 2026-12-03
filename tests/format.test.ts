import { describe, expect, it } from "vitest";
import { formatDate, formatMoney } from "@/lib/format";
import { chunkText } from "@/lib/ai/chunk";
import { weekdayOf } from "@/lib/dates";
import { isNoAnswer, NO_ANSWER } from "@/lib/ai/answer";

describe("ответ консультанта «нет ответа» (SPEC п. 6)", () => {
  it("узнаёт ответ «нет ответа» в любом оформлении", () => {
    expect(isNoAnswer(NO_ANSWER)).toBe(true);
    expect(isNoAnswer(`«${NO_ANSWER}»`)).toBe(true);
    expect(isNoAnswer("  в материалах центра НЕТ ответа на этот вопрос.")).toBe(true);
  });

  it("обычный ответ — не «нет ответа»", () => {
    expect(isNoAnswer("Курс Python стоит 500 000 сум в месяц.")).toBe(false);
    expect(isNoAnswer("")).toBe(false);
  });
});

describe("форматирование (DESIGN п. 1)", () => {
  it("деньги: пробел между тысячами", () => {
    expect(formatMoney(1500000)).toBe("1 500 000 сум");
    expect(formatMoney("500000.00")).toBe("500 000 сум");
    expect(formatMoney(0)).toBe("0 сум");
  });

  it("даты: ДД.ММ.ГГГГ", () => {
    expect(formatDate("2025-09-01")).toBe("01.09.2025");
    expect(formatDate(null)).toBe("—");
  });

  it("день недели: 1 = понедельник", () => {
    expect(weekdayOf("2025-09-01")).toBe(1);
    expect(weekdayOf("2025-09-07")).toBe(7);
  });
});

describe("chunkText (RAG, SPEC п. 6)", () => {
  it("короткий текст — один кусок", () => {
    expect(chunkText("Курс Python стоит 500 000 сум.")).toEqual(["Курс Python стоит 500 000 сум."]);
  });

  it("пустой текст — нет кусков", () => {
    expect(chunkText("   \n  ")).toEqual([]);
  });

  it("длинный текст режется на куски ≤ 800 символов с перекрытием", () => {
    const sentence = "Это предложение о курсе программирования на Python. ";
    const text = sentence.repeat(60); // ~3100 символов
    const chunks = chunkText(text, 800, 100);
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(800);
    // перекрытие: начало второго куска встречается в конце первого
    const head = chunks[1].slice(0, 30);
    expect(chunks[0]).toContain(head);
  });
});
