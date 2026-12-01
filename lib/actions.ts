// Общий формат ответа server actions и перевод ошибок базы в понятный русский текст.

export type ActionResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };

export const ok = (message = "Сохранено", id?: string): ActionResult => ({ ok: true, message, id });
export const fail = (error: string): ActionResult => ({ ok: false, error });

type PgError = { code?: string; message?: string; hint?: string } | null | undefined;

/** Ошибка Supabase/Postgres → текст для toast (без технических деталей). */
export function dbErrorMessage(error: PgError): string {
  if (!error) return "Что-то пошло не так. Попробуйте ещё раз";
  const msg = error.message ?? "";
  if (error.code === "23P01" || msg.startsWith("Аудитория занята")) return msg;
  if (error.code === "23505") return "Такая запись уже существует";
  if (error.code === "23503") return "Запись связана с другими данными и не может быть изменена или удалена";
  if (error.code === "23514") return "Проверьте значения полей";
  if (error.code === "42501" || /row-level security/i.test(msg)) return "У вас нет прав на это действие";
  if (/[а-яё]/i.test(msg)) return msg; // наши собственные сообщения из функций БД
  return "Не удалось сохранить. Проверьте данные и попробуйте ещё раз";
}

export function str(form: FormData, key: string): string {
  return String(form.get(key) ?? "").trim();
}

export function strOrNull(form: FormData, key: string): string | null {
  const v = str(form, key);
  return v === "" ? null : v;
}

export function num(form: FormData, key: string): number {
  return Number(str(form, key).replace(/\s/g, "").replace(",", "."));
}
