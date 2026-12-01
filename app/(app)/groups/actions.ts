"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { dbErrorMessage, fail, num, ok, str, strOrNull, type ActionResult } from "@/lib/actions";
import { findRoomConflicts, timeToMinutes, type Slot } from "@/lib/schedule";
import { notifyParentsAboutAbsence } from "@/lib/telegram";

async function adminOnly() {
  const user = await getCurrentUser();
  return user && can.manageGroups(user.role) ? user : null;
}

// ---------------- Группы ----------------

export async function saveGroup(form: FormData): Promise<ActionResult> {
  if (!(await adminOnly())) return fail("Создавать и менять группы может только администратор");
  const id = strOrNull(form, "id");
  const row = {
    name: str(form, "name"),
    course_id: str(form, "course_id"),
    teacher_id: strOrNull(form, "teacher_id"),
    start_date: str(form, "start_date"),
    end_date: str(form, "end_date"),
    status: str(form, "status") || "planned",
  };
  if (!row.name) return fail("Укажите название группы");
  if (!row.course_id) return fail("Выберите курс");
  if (!row.start_date || !row.end_date) return fail("Укажите даты начала и конца");
  if (row.end_date < row.start_date) return fail("Дата конца раньше даты начала");

  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("groups").update(row).eq("id", id);
    if (error) return fail(dbErrorMessage(error));
    revalidatePath(`/groups/${id}`);
    revalidatePath("/groups");
    return ok();
  }
  const { data, error } = await supabase.from("groups").insert(row).select("id").single();
  if (error || !data) return fail(dbErrorMessage(error));
  revalidatePath("/groups");
  return ok("Группа создана", data.id);
}

export async function deleteGroup(id: string): Promise<ActionResult> {
  if (!(await adminOnly())) return fail("Удалять группы может только администратор");
  const supabase = await createClient();
  const { error } = await supabase.from("groups").delete().eq("id", id);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/groups");
  return ok("Удалено");
}

// ---------------- Расписание ----------------

export async function addScheduleSlot(form: FormData): Promise<ActionResult> {
  if (!(await adminOnly())) return fail("Менять расписание может только администратор");
  const groupId = str(form, "group_id");
  const roomId = str(form, "room_id");
  const weekday = num(form, "weekday");
  const startTime = str(form, "start_time");
  const endTime = str(form, "end_time");
  if (!roomId) return fail("Выберите аудиторию");
  if (!(weekday >= 1 && weekday <= 7)) return fail("Выберите день недели");
  if (!startTime || !endTime || timeToMinutes(endTime) <= timeToMinutes(startTime))
    return fail("Время окончания должно быть позже начала");

  const supabase = await createClient();
  const { data: group } = await supabase.from("groups").select("id, name, start_date, end_date").eq("id", groupId).single();
  if (!group) return fail("Группа не найдена");

  // Понятное сообщение заранее (lib/schedule.ts); гарантия — триггер в базе
  const { data: sameRoom } = await supabase
    .from("schedule_slots")
    .select("id, group_id, room_id, weekday, start_time, end_time, groups(name, start_date, end_date)")
    .eq("room_id", roomId)
    .eq("weekday", weekday);
  const existing: Slot[] = (sameRoom ?? []).map((s) => {
    const g = s.groups as unknown as { name: string; start_date: string; end_date: string };
    return {
      id: s.id,
      groupId: s.group_id,
      groupName: g?.name,
      roomId: s.room_id,
      weekday: s.weekday,
      startTime: s.start_time,
      endTime: s.end_time,
      groupStart: g?.start_date,
      groupEnd: g?.end_date,
    };
  });
  const conflicts = findRoomConflicts(
    { groupId, roomId, weekday, startTime, endTime, groupStart: group.start_date, groupEnd: group.end_date },
    existing,
  );
  if (conflicts.length) return fail(`Аудитория занята: конфликт с группой ${conflicts[0].groupName}`);

  const { error } = await supabase
    .from("schedule_slots")
    .insert({ group_id: groupId, room_id: roomId, weekday, start_time: startTime, end_time: endTime });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath(`/groups/${groupId}`);
  return ok("Занятие добавлено в расписание");
}

export async function deleteScheduleSlot(id: string, groupId: string): Promise<ActionResult> {
  if (!(await adminOnly())) return fail("Менять расписание может только администратор");
  const supabase = await createClient();
  const { error } = await supabase.from("schedule_slots").delete().eq("id", id);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath(`/groups/${groupId}`);
  return ok("Удалено");
}

// ---------------- Посещаемость ----------------

export type AttendanceInput = {
  groupId: string;
  lessonDate: string;
  topic?: string;
  marks: { studentId: string; status: "present" | "absent" | "late" }[];
};

export async function saveAttendance(input: AttendanceInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can.markAttendance(user.role)) return fail("Отмечать посещаемость может преподаватель группы или администратор");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.lessonDate)) return fail("Укажите дату занятия");
  const marks = input.marks.filter((m) => ["present", "absent", "late"].includes(m.status));
  if (!marks.length) return fail("Отметьте хотя бы одного студента");

  const supabase = await createClient(); // RLS: преподаватель пишет только в свои группы
  const { data: group } = await supabase.from("groups").select("id, name, teacher_id").eq("id", input.groupId).maybeSingle();
  if (!group) return fail("Группа не найдена");
  if (user.role === "teacher" && group.teacher_id !== user.id) return fail("Это не ваша группа");

  const { data: lesson, error: lErr } = await supabase
    .from("lessons")
    .upsert(
      { group_id: input.groupId, lesson_date: input.lessonDate, topic: input.topic?.trim() || null },
      { onConflict: "group_id,lesson_date" },
    )
    .select("id")
    .single();
  if (lErr || !lesson) return fail(dbErrorMessage(lErr));

  const { data: before } = await supabase.from("attendance").select("student_id, status").eq("lesson_id", lesson.id);
  const wasAbsent = new Set((before ?? []).filter((a) => a.status === "absent").map((a) => a.student_id));

  const { error } = await supabase.from("attendance").upsert(
    marks.map((m) => ({
      lesson_id: lesson.id,
      student_id: m.studentId,
      status: m.status,
      marked_by: user.id,
      marked_at: new Date().toISOString(),
    })),
  );
  if (error) return fail(dbErrorMessage(error));

  // Бонус: уведомление родителям о пропуске (только новые пропуски, без повторов)
  const newlyAbsent = marks.filter((m) => m.status === "absent" && !wasAbsent.has(m.studentId)).map((m) => m.studentId);
  let notified = 0;
  if (newlyAbsent.length) {
    try {
      notified = await notifyParentsAboutAbsence(newlyAbsent, group.name, input.lessonDate);
    } catch {
      // уведомления не должны ломать сохранение посещаемости
    }
  }

  revalidatePath(`/groups/${input.groupId}`);
  return ok(notified ? `Сохранено. Уведомлений родителям: ${notified}` : "Сохранено");
}
