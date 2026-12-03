// Тексты и проверки ответа консультанта (SPEC п. 6). Без server-only — используется и в тестах.

export const NO_ANSWER =
  "В материалах центра нет ответа на этот вопрос. Оставьте заявку — менеджер свяжется с вами.";

/** Модель ответила «нет ответа» (возможно, с кавычками, точкой или лишними пробелами). */
export function isNoAnswer(text: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[«»"'.,!—–-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  return norm(text).startsWith(norm("В материалах центра нет ответа"));
}
