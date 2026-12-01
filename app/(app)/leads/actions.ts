"use server";

import { revalidatePath } from "next/cache";
import { assertRole, AccessError } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, ok, str, strOrNull, type ActionResult } from "@/lib/actions";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/format";
import { todayISO } from "@/lib/dates";

const STAFF = ["admin", "manager"] as const;

async function staff() {
  try {
    return await assertRole([...STAFF]);
  } catch (e) {
    if (e instanceof AccessError) return null;
    throw e;
  }
}

function leadFromForm(form: FormData) {
  const status = str(form, "status") as LeadStatus;
  return {
    full_name: str(form, "full_name"),
    phone: strOrNull(form, "phone"),
    source: strOrNull(form, "source"),
    course_id: strOrNull(form, "course_id"),
    status: LEAD_STATUSES.includes(status) ? status : "new",
    notes: strOrNull(form, "notes"),
    trial_date: strOrNull(form, "trial_date"),
  };
}

export async function saveLead(form: FormData): Promise<ActionResult> {
  const user = await staff();
  if (!user) return fail("У вас нет доступа к лидам");
  const id = strOrNull(form, "id");
  const row = leadFromForm(form);
  if (!row.full_name) return fail("Укажите имя");
  if (!row.phone) return fail("Укажите телефон");

  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("leads").update(row).eq("id", id);
    if (error) return fail(dbErrorMessage(error));
  } else {
    const { error } = await supabase.from("leads").insert({ ...row, manager_id: user.id });
    if (error) return fail(dbErrorMessage(error));
  }
  revalidatePath("/leads");
  return ok();
}

export async function updateLeadStatus(id: string, status: string): Promise<ActionResult> {
  if (!(await staff())) return fail("У вас нет доступа к лидам");
  if (!LEAD_STATUSES.includes(status as LeadStatus)) return fail("Неизвестный этап");
  const supabase = await createClient();
  const { error } = await supabase.from("leads").update({ status }).eq("id", id);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/leads");
  return ok("Этап изменён");
}

export async function deleteLead(id: string): Promise<ActionResult> {
  if (!(await staff())) return fail("У вас нет доступа к лидам");
  const supabase = await createClient();
  const { error } = await supabase.from("leads").delete().eq("id", id);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/leads");
  return ok("Удалено");
}

/** «Перевести в студенты»: создаёт студента, связывает с лидом, по желанию — добавляет в группу. */
export async function convertLead(form: FormData): Promise<ActionResult> {
  if (!(await staff())) return fail("У вас нет доступа к лидам");
  const leadId = str(form, "lead_id");
  const groupId = strOrNull(form, "group_id");
  const supabase = await createClient();

  const { data: lead } = await supabase.from("leads").select("*").eq("id", leadId).single();
  if (!lead) return fail("Лид не найден");
  if (lead.converted_student_id) return fail("Этот лид уже переведён в студенты");

  const { data: student, error } = await supabase
    .from("students")
    .insert({
      full_name: lead.full_name,
      phone: lead.phone,
      parent_name: strOrNull(form, "parent_name"),
      parent_phone: strOrNull(form, "parent_phone"),
      lead_id: lead.id,
    })
    .select("id")
    .single();
  if (error || !student) return fail(dbErrorMessage(error));

  await supabase.from("leads").update({ status: "paid", converted_student_id: student.id }).eq("id", lead.id);

  if (groupId) {
    const { error: gErr } = await supabase
      .from("group_students")
      .insert({ group_id: groupId, student_id: student.id, joined_at: strOrNull(form, "joined_at") ?? todayISO() });
    if (gErr) return fail("Студент создан, но не добавлен в группу: " + dbErrorMessage(gErr));
  }

  revalidatePath("/leads");
  revalidatePath("/students");
  return ok("Лид переведён в студенты", student.id);
}
