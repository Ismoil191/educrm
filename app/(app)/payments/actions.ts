"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { dbErrorMessage, fail, num, ok, str, strOrNull, type ActionResult } from "@/lib/actions";
import { todayISO } from "@/lib/dates";

const METHODS = ["cash", "card", "transfer"];

export async function addPayment(form: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can.managePayments(user.role)) return fail("У вас нет доступа к оплатам");

  const studentId = str(form, "student_id");
  const groupId = str(form, "group_id");
  const amount = num(form, "amount");
  const method = str(form, "method");
  if (!studentId || !groupId) return fail("Выберите студента и группу");
  if (!(amount > 0)) return fail("Сумма должна быть больше 0");
  if (!METHODS.includes(method)) return fail("Выберите способ оплаты");

  const supabase = await createClient();
  // Оплата принимается только за группу, в которой студент числится
  const { data: membership } = await supabase
    .from("group_students")
    .select("student_id")
    .eq("group_id", groupId)
    .eq("student_id", studentId)
    .maybeSingle();
  if (!membership) return fail("Студент не состоит в этой группе");

  const { error } = await supabase.from("payments").insert({
    student_id: studentId,
    group_id: groupId,
    amount,
    method,
    paid_at: strOrNull(form, "paid_at") ?? todayISO(),
    comment: strOrNull(form, "comment"),
    created_by: user.id,
  });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/payments");
  revalidatePath(`/students/${studentId}`);
  return ok("Оплата внесена");
}

export async function deletePayment(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can.managePayments(user.role)) return fail("У вас нет доступа к оплатам");
  const supabase = await createClient();
  const { error } = await supabase.from("payments").delete().eq("id", id);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/payments");
  return ok("Оплата удалена");
}
