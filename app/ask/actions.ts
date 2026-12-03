"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, str, strOrNull, type ActionResult } from "@/lib/actions";
import { rateLimit } from "@/lib/rate-limit";
import { notifyManagersAboutLead } from "@/lib/telegram";

// Заявка с публичной страницы: лид со статусом new и источником «сайт (AI-консультант)».
// Через узкую SQL-функцию create_public_lead — anon не имеет прямого доступа к таблице leads.
export async function submitPublicLead(form: FormData): Promise<ActionResult> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`lead:${ip}`, 3, 10 * 60_000)) return fail("Слишком много заявок. Попробуйте позже.");

  const name = str(form, "full_name");
  const phone = str(form, "phone");
  if (name.length < 2) return fail("Укажите имя");
  if (phone.replace(/\D/g, "").length < 7) return fail("Укажите телефон");

  const supabase = await createClient();
  const courseId = strOrNull(form, "course_id");
  const { error } = await supabase.rpc("create_public_lead", {
    p_full_name: name.slice(0, 100),
    p_phone: phone.slice(0, 30),
    p_course_id: courseId,
  });
  if (error) return fail("Не удалось отправить заявку. Попробуйте ещё раз.");

  // Уведомление менеджерам в Telegram (SPEC п. 7.3). Название курса — через ту же публичную функцию, без service role.
  try {
    const { data: courses } = courseId ? await supabase.rpc("public_courses") : { data: null };
    const course = (courses as { id: string; name: string }[] | null)?.find((c) => c.id === courseId);
    await notifyManagersAboutLead({
      fullName: name.slice(0, 100),
      phone: phone.slice(0, 30),
      source: "сайт (AI-консультант)",
      courseName: course?.name ?? null,
    });
  } catch {
    // заявка уже сохранена — сбой уведомления не показываем гостю
  }
  return ok("Заявка отправлена! Менеджер свяжется с вами.");
}
