import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, Money, PageHeader } from "@/components/common";
import { ConfirmButton } from "@/components/confirm-button";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { Input } from "@/components/ui/input";
import { can } from "@/lib/permissions";
import { formatDate, formatTime, GROUP_STATUS_LABELS } from "@/lib/format";
import { addDays, todayISO, weekdayOf } from "@/lib/dates";
import { WEEKDAYS } from "@/lib/schedule";
import { GroupDialog } from "../group-dialog";
import { ScheduleSlotDialog } from "./schedule-dialog";
import { AttendanceEditor, type LessonData } from "./attendance";
import { deleteGroup, deleteScheduleSlot } from "../actions";
import { addStudentToGroup } from "../../students/actions";

type SlotRow = { id: string; weekday: number; start_time: string; end_time: string; room_id: string; rooms: { name: string } | null };

/** Последняя дата ≤ сегодня, на которую выпадает занятие группы. */
function defaultLessonDate(weekdays: number[], start: string, end: string): string {
  let d = todayISO();
  if (d > end) d = end;
  if (!weekdays.length) return d;
  for (let i = 0; i < 7; i++) {
    const cand = addDays(d, -i);
    if (cand < start) break;
    if (weekdays.includes(weekdayOf(cand))) return cand;
  }
  return d;
}

export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[id]">) {
  const user = await requireRole(["admin", "manager", "teacher"]);
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: group } = await supabase
    .from("groups")
    .select("*, courses(name, price_per_month, duration_months), profiles(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!group) notFound(); // чужая группа для преподавателя — RLS вернёт пусто

  const defaultTab = user.role === "teacher" ? "attendance" : "students";
  const tab = typeof sp.tab === "string" ? sp.tab : defaultTab;
  const isAdmin = user.role === "admin";
  const showMoney = can.viewMoney(user.role);

  const [{ data: slots }, { data: members }, { data: lessons }, balancesRes] = await Promise.all([
    supabase.from("schedule_slots").select("id, weekday, start_time, end_time, room_id, rooms(name)").eq("group_id", id).order("weekday"),
    supabase.from("group_students").select("student_id, joined_at, status, students(full_name, phone)").eq("group_id", id),
    supabase
      .from("lessons")
      .select("lesson_date, topic, attendance(student_id, status)")
      .eq("group_id", id)
      .order("lesson_date", { ascending: false })
      .limit(40),
    showMoney ? supabase.from("student_balances").select("student_id, debt, paid, charged").eq("group_id", id) : Promise.resolve({ data: [] }),
  ]);

  const slotRows = (slots ?? []) as unknown as SlotRow[];
  const memberRows = ((members ?? []) as unknown as { student_id: string; joined_at: string; status: string; students: { full_name: string; phone: string | null } | null }[])
    .sort((a, b) => (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? "", "ru"));
  const activeStudents = memberRows.filter((m) => m.status === "active").map((m) => ({ id: m.student_id, name: m.students?.full_name ?? "" }));
  const balanceBy = new Map(((balancesRes.data ?? []) as { student_id: string; debt: number; paid: number; charged: number }[]).map((b) => [b.student_id, b]));

  const lessonData: LessonData[] = ((lessons ?? []) as unknown as { lesson_date: string; topic: string | null; attendance: { student_id: string; status: LessonData["marks"][string] }[] }[]).map((l) => ({
    date: l.lesson_date,
    topic: l.topic,
    marks: Object.fromEntries(l.attendance.map((a) => [a.student_id, a.status])),
  }));

  // Данные для форм админа / менеджера
  let groupDialog: React.ReactNode = null;
  let roomOptions: { value: string; label: string }[] = [];
  let studentOptions: { value: string; label: string }[] = [];
  if (isAdmin) {
    const [{ data: courses }, { data: teachers }, { data: rooms }] = await Promise.all([
      supabase.from("courses").select("id, name, duration_months").order("name"),
      supabase.from("profiles").select("id, full_name").eq("role", "teacher").order("full_name"),
      supabase.from("rooms").select("id, name").order("name"),
    ]);
    roomOptions = (rooms ?? []).map((r) => ({ value: r.id, label: r.name }));
    groupDialog = (
      <GroupDialog
        group={group}
        courses={(courses ?? []).map((c) => ({ value: c.id, label: c.name, months: c.duration_months }))}
        teachers={(teachers ?? []).map((t) => ({ value: t.id, label: t.full_name }))}
      />
    );
  }
  if (can.manageGroupStudents(user.role)) {
    const inGroup = new Set(memberRows.map((m) => m.student_id));
    const { data: all } = await supabase.from("students").select("id, full_name").order("full_name");
    studentOptions = (all ?? []).filter((s) => !inGroup.has(s.id)).map((s) => ({ value: s.id, label: s.full_name }));
  }

  const course = group.courses as { name: string; price_per_month: number; duration_months: number } | null;
  const tabs = [
    { key: "students", label: `Студенты (${activeStudents.length})` },
    { key: "schedule", label: "Расписание" },
    { key: "attendance", label: "Посещаемость" },
  ];

  return (
    <div>
      {user.role !== "student" && (
        <Link href="/groups" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeft className="size-4" /> Все группы
        </Link>
      )}
      <PageHeader
        title={`Группа ${group.name}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant={group.status === "active" ? "default" : "secondary"}>{GROUP_STATUS_LABELS[group.status]}</Badge>
            {course?.name} · {(group.profiles as { full_name: string } | null)?.full_name ?? "преподаватель не назначен"} ·{" "}
            {formatDate(group.start_date)} — {formatDate(group.end_date)}
            {showMoney && course && (
              <>
                {" "}· <Money value={course.price_per_month} />/мес × {course.duration_months} мес.
              </>
            )}
          </span>
        }
        action={groupDialog}
      />

      <div className="mb-4 flex gap-1">
        {tabs.map((t) => (
          <Link key={t.key} href={`/groups/${id}?tab=${t.key}`} className={buttonVariants({ variant: tab === t.key ? "secondary" : "ghost", size: "sm" })}>
            {t.label}
          </Link>
        ))}
      </div>

      {tab === "schedule" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg font-medium">Расписание</CardTitle>
            {isAdmin && <ScheduleSlotDialog groupId={id} rooms={roomOptions} />}
          </CardHeader>
          <CardContent>
            {!slotRows.length ? (
              <EmptyState text="Расписание ещё не задано" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>День</TableHead>
                    <TableHead>Время</TableHead>
                    <TableHead>Аудитория</TableHead>
                    {isAdmin && <TableHead />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {slotRows.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>{WEEKDAYS[s.weekday]}</TableCell>
                      <TableCell>
                        {formatTime(s.start_time)}–{formatTime(s.end_time)}
                      </TableCell>
                      <TableCell>{s.rooms?.name}</TableCell>
                      {isAdmin && (
                        <TableCell className="text-right">
                          <ConfirmButton action={deleteScheduleSlot.bind(null, s.id, id)} title="Удалить время из расписания?" size="xs" />
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "students" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg font-medium">Студенты группы</CardTitle>
            {can.manageGroupStudents(user.role) && (
              <FormDialog title="Добавить студента в группу" triggerLabel="Добавить студента" triggerSize="sm" action={addStudentToGroup}>
                <input type="hidden" name="group_id" value={id} />
                <Field label="Студент">
                  <FormSelect name="student_id" options={studentOptions} required />
                </Field>
                <Field label="Дата вступления" htmlFor="gs-joined">
                  <Input id="gs-joined" name="joined_at" type="date" defaultValue={todayISO()} />
                </Field>
              </FormDialog>
            )}
          </CardHeader>
          <CardContent>
            {!memberRows.length ? (
              <EmptyState text="В группе пока нет студентов" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Студент</TableHead>
                    <TableHead>Телефон</TableHead>
                    <TableHead>В группе с</TableHead>
                    <TableHead>Статус</TableHead>
                    {showMoney && <TableHead className="text-right">Оплачено</TableHead>}
                    {showMoney && <TableHead className="text-right">Долг</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {memberRows.map((m) => (
                    <TableRow key={m.student_id}>
                      <TableCell>
                        <Link href={`/students/${m.student_id}`} className="font-medium hover:text-indigo-600">
                          {m.students?.full_name}
                        </Link>
                      </TableCell>
                      <TableCell>{m.students?.phone ?? "—"}</TableCell>
                      <TableCell>{formatDate(m.joined_at)}</TableCell>
                      <TableCell>{m.status === "active" ? "Учится" : <Badge variant="secondary">Выбыл</Badge>}</TableCell>
                      {showMoney && (
                        <TableCell className="text-right">
                          <Money value={balanceBy.get(m.student_id)?.paid ?? 0} />
                        </TableCell>
                      )}
                      {showMoney && (
                        <TableCell className="text-right">
                          <Money value={balanceBy.get(m.student_id)?.debt ?? 0} debt />
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "attendance" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Посещаемость</CardTitle>
          </CardHeader>
          <CardContent>
            <AttendanceEditor
              groupId={id}
              students={activeStudents}
              lessons={lessonData}
              defaultDate={defaultLessonDate(slotRows.map((s) => s.weekday), group.start_date, group.end_date)}
              canEdit={can.markAttendance(user.role)}
            />
          </CardContent>
        </Card>
      )}

      {isAdmin && (
        <div className="mt-6">
          <ConfirmButton
            action={deleteGroup.bind(null, id)}
            redirectTo="/groups"
            title={`Удалить группу ${group.name}?`}
            description="Будут удалены расписание, посещаемость и оплаты группы. Это действие нельзя отменить."
          >
            Удалить группу
          </ConfirmButton>
        </div>
      )}
    </div>
  );
}
