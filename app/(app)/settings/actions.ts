"use server";

import { revalidatePath } from "next/cache";
import { assertRole, AccessError } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dbErrorMessage, fail, num, ok, str, strOrNull, type ActionResult } from "@/lib/actions";
import { isRole } from "@/lib/permissions";

async function guard<T>(fn: () => Promise<T>): Promise<T | ActionResult> {
  try {
    await assertRole(["admin"]);
    return await fn();
  } catch (e) {
    if (e instanceof AccessError) return fail(e.message);
    throw e;
  }
}

// ---------------- Курсы ----------------

export async function saveCourse(form: FormData): Promise<ActionResult> {
  return guard(async () => {
    const id = strOrNull(form, "id");
    const row = {
      name: str(form, "name"),
      description: strOrNull(form, "description"),
      price_per_month: num(form, "price_per_month"),
      duration_months: num(form, "duration_months"),
      is_active: form.get("is_active") !== "false",
    };
    if (!row.name) return fail("Укажите название курса");
    if (!(row.price_per_month > 0)) return fail("Цена должна быть больше 0");
    if (!(row.duration_months > 0) || !Number.isInteger(row.duration_months))
      return fail("Длительность — целое число месяцев больше 0");

    const supabase = await createClient();
    const { error } = id
      ? await supabase.from("courses").update(row).eq("id", id)
      : await supabase.from("courses").insert(row);
    if (error) return fail(dbErrorMessage(error));
    revalidatePath("/settings/courses");
    return ok();
  }) as Promise<ActionResult>;
}

export async function deleteCourse(id: string): Promise<ActionResult> {
  return guard(async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("courses").delete().eq("id", id);
    if (error) return fail(dbErrorMessage(error));
    revalidatePath("/settings/courses");
    return ok("Удалено");
  }) as Promise<ActionResult>;
}

// ---------------- Аудитории ----------------

export async function saveRoom(form: FormData): Promise<ActionResult> {
  return guard(async () => {
    const id = strOrNull(form, "id");
    const capacity = num(form, "capacity");
    const row = { name: str(form, "name"), capacity: capacity > 0 ? capacity : null };
    if (!row.name) return fail("Укажите название аудитории");
    const supabase = await createClient();
    const { error } = id
      ? await supabase.from("rooms").update(row).eq("id", id)
      : await supabase.from("rooms").insert(row);
    if (error) return fail(dbErrorMessage(error));
    revalidatePath("/settings/rooms");
    return ok();
  }) as Promise<ActionResult>;
}

export async function deleteRoom(id: string): Promise<ActionResult> {
  return guard(async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("rooms").delete().eq("id", id);
    if (error) return fail(dbErrorMessage(error));
    revalidatePath("/settings/rooms");
    return ok("Удалено");
  }) as Promise<ActionResult>;
}

// ---------------- Пользователи (service role — только после проверки admin) ----------------

export async function createUser(form: FormData): Promise<ActionResult> {
  return guard(async () => {
    const email = str(form, "email").toLowerCase();
    const password = str(form, "password");
    const fullName = str(form, "full_name");
    const phone = strOrNull(form, "phone");
    const role = str(form, "role");
    const studentId = strOrNull(form, "student_id");

    if (!email.includes("@")) return fail("Укажите корректный email");
    if (password.length < 8) return fail("Пароль — минимум 8 символов");
    if (!fullName) return fail("Укажите имя");
    if (!isRole(role)) return fail("Выберите роль");

    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, phone },
      app_metadata: { role },
    });
    if (error || !data.user) {
      return fail(/already/i.test(error?.message ?? "") ? "Пользователь с таким email уже есть" : "Не удалось создать пользователя");
    }
    // Профиль создаёт триггер; на всякий случай выравниваем роль и имя
    await admin.from("profiles").upsert({ id: data.user.id, full_name: fullName, phone, role });

    if (role === "student" && studentId) {
      const { error: linkErr } = await admin.from("students").update({ profile_id: data.user.id }).eq("id", studentId);
      if (linkErr) return fail("Пользователь создан, но не удалось привязать студента");
    }
    revalidatePath("/settings/users");
    return ok("Пользователь создан");
  }) as Promise<ActionResult>;
}

export async function changeUserRole(form: FormData): Promise<ActionResult> {
  return guard(async () => {
    const id = str(form, "id");
    const role = str(form, "role");
    if (!isRole(role)) return fail("Выберите роль");
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.id === id && role !== "admin") return fail("Нельзя снять роль администратора с самого себя");

    // через клиент админа-пользователя: RLS разрешает admin менять profiles
    const { error } = await supabase.from("profiles").update({ role, full_name: str(form, "full_name") }).eq("id", id);
    if (error) return fail(dbErrorMessage(error));
    // и синхронизируем app_metadata, чтобы роль была и в токене
    await createAdminClient().auth.admin.updateUserById(id, { app_metadata: { role } });
    revalidatePath("/settings/users");
    return ok();
  }) as Promise<ActionResult>;
}
