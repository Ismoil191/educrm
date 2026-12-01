"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { dbErrorMessage, fail, ok, str, strOrNull, type ActionResult } from "@/lib/actions";
import { todayISO } from "@/lib/dates";

async function staffOnly() {
  const user = await getCurrentUser();
  return user && can.manageStudents(user.role) ? user : null;
}

export async function saveStudent(form: FormData): Promise<ActionResult> {
  if (!(await staffOnly())) return fail("У вас нет доступа к этому действию");
  const id = strOrNull(form, "id");
  const row = {
    full_name: str(form, "full_name"),
    phone: strOrNull(form, "phone"),
    birth_date: strOrNull(form, "birth_date"),
    parent_name: strOrNull(form, "parent_name"),
    parent_phone: strOrNull(form, "parent_phone"),
  };
  if (!row.full_name) return fail("Укажите имя");
  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("students").update(row).eq("id", id);
    if (error) return fail(dbErrorMessage(error));
    revalidatePath(`/students/${id}`);
    revalidatePath("/students");
    return ok();
  }
  const { data, error } = await supabase.from("students").insert(row).select("id").single();
  if (error || !data) return fail(dbErrorMessage(error));
  revalidatePath("/students");
  return ok("Студент добавлен", data.id);
}

export async function deleteStudent(id: string): Promise<ActionResult> {
  if (!(await staffOnly())) return fail("У вас нет доступа к этому действию");
  const supabase = await createClient();
  const { error } = await supabase.from("students").delete().eq("id", id);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/students");
  return ok("Удалено");
}

export async function addStudentToGroup(form: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can.manageGroupStudents(user.role)) return fail("У вас нет доступа к этому действию");
  const studentId = str(form, "student_id");
  const groupId = str(form, "group_id");
  if (!studentId || !groupId) return fail("Выберите студента и группу");
  const supabase = await createClient();
  const { error } = await supabase.from("group_students").upsert({
    group_id: groupId,
    student_id: studentId,
    joined_at: strOrNull(form, "joined_at") ?? todayISO(),
    status: "active",
  });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath(`/students/${studentId}`);
  revalidatePath(`/groups/${groupId}`);
  return ok("Студент добавлен в группу");
}

export async function setGroupStudentStatus(groupId: string, studentId: string, status: "active" | "left"): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can.manageGroupStudents(user.role)) return fail("У вас нет доступа к этому действию");
  const supabase = await createClient();
  const { error } = await supabase
    .from("group_students")
    .update({ status })
    .eq("group_id", groupId)
    .eq("student_id", studentId);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath(`/students/${studentId}`);
  revalidatePath(`/groups/${groupId}`);
  return ok(status === "left" ? "Студент отмечен как выбывший" : "Студент снова в группе");
}
