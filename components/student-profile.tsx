import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AttendanceBadge, EmptyState, Money } from "@/components/common";
import { can, type Role } from "@/lib/permissions";
import { formatDate, formatTime, PAYMENT_METHOD_LABELS } from "@/lib/format";
import { WEEKDAYS_SHORT } from "@/lib/schedule";

type Slot = { weekday: number; start_time: string; end_time: string; rooms: { name: string } | null };
type GroupRow = {
  group_id: string;
  joined_at: string;
  status: string;
  groups: {
    id: string;
    name: string;
    start_date: string;
    end_date: string;
    courses: { name: string } | null;
    profiles: { full_name: string } | null;
    schedule_slots: Slot[];
  } | null;
};

export async function loadStudent(studentId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("students")
    .select(
      "*, group_students(group_id, joined_at, status, groups(id, name, start_date, end_date, courses(name), profiles(full_name), schedule_slots(weekday, start_time, end_time, rooms(name))))",
    )
    .eq("id", studentId)
    .maybeSingle();
  return data as (Record<string, unknown> & { id: string; full_name: string; group_students: GroupRow[] }) | null;
}

/**
 * Карточка студента. Используется в /students/[id] (сотрудники) и /me (сам студент).
 * Данные приходят через клиента текущего пользователя → RLS отдаёт только разрешённое.
 */
export async function StudentProfile({
  student,
  viewerRole,
  isSelf = false,
  groupActions,
}: {
  student: NonNullable<Awaited<ReturnType<typeof loadStudent>>>;
  viewerRole: Role;
  isSelf?: boolean;
  groupActions?: (groupId: string, status: string) => React.ReactNode;
}) {
  const supabase = await createClient();
  const showMoney = can.viewMoney(viewerRole) || isSelf;

  const [{ data: balances }, { data: payments }, { data: attendance }] = await Promise.all([
    showMoney
      ? supabase.from("student_balances").select("*").eq("student_id", student.id)
      : Promise.resolve({ data: [] as Record<string, number | string>[] }),
    showMoney
      ? supabase.from("payments").select("id, amount, paid_at, method, comment, groups(name)").eq("student_id", student.id).order("paid_at", { ascending: false })
      : Promise.resolve({ data: [] as never[] }),
    supabase
      .from("attendance")
      .select("status, lessons(lesson_date, group_id, groups(name))")
      .eq("student_id", student.id)
      .order("marked_at", { ascending: false })
      .limit(30),
  ]);

  const groups = student.group_students ?? [];
  const balanceBy = new Map((balances ?? []).map((b) => [String(b.group_id), b]));
  const totalDebt = (balances ?? []).reduce((s, b) => s + Number(b.debt), 0);
  const att = (attendance ?? []) as unknown as { status: string; lessons: { lesson_date: string; groups: { name: string } | null } | null }[];
  const counts = { present: 0, absent: 0, late: 0 } as Record<string, number>;
  att.forEach((a) => (counts[a.status] = (counts[a.status] ?? 0) + 1));

  const info: [string, React.ReactNode][] = [
    ["Телефон", (student.phone as string) ?? "—"],
    ["Дата рождения", formatDate(student.birth_date as string | null)],
    ["Родитель", (student.parent_name as string) ?? "—"],
    ["Телефон родителя", (student.parent_phone as string) ?? "—"],
  ];
  if (viewerRole === "admin" || viewerRole === "manager" || isSelf) {
    info.push([
      "Код для Telegram-бота родителя",
      <span key="code" className="font-mono">{(student.parent_link_code as string) ?? "—"}</span>,
    ]);
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg font-medium">Данные</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              {info.map(([k, v]) => (
                <div key={k} className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="col-span-2">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Итого</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {showMoney && (
              <div>
                <p className="text-xs text-slate-500">Долг</p>
                <p className="text-3xl font-bold">
                  <Money value={totalDebt} debt className={totalDebt > 0 ? "" : "text-green-600"} />
                </p>
              </div>
            )}
            <div className="flex gap-2">
              <AttendanceBadge status="present" /> {counts.present}
              <AttendanceBadge status="absent" /> {counts.absent}
              <AttendanceBadge status="late" /> {counts.late}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-medium">Группы и расписание</CardTitle>
        </CardHeader>
        <CardContent>
          {groups.length === 0 ? (
            <EmptyState text="Студент пока не в группе" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Группа</TableHead>
                  <TableHead>Преподаватель</TableHead>
                  <TableHead>Расписание</TableHead>
                  <TableHead>В группе с</TableHead>
                  {showMoney && <TableHead className="text-right">Начислено</TableHead>}
                  {showMoney && <TableHead className="text-right">Оплачено</TableHead>}
                  {showMoney && <TableHead className="text-right">Долг</TableHead>}
                  {groupActions && <TableHead />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map((gs) => {
                  const g = gs.groups;
                  const b = balanceBy.get(gs.group_id);
                  return (
                    <TableRow key={gs.group_id}>
                      <TableCell>
                        {viewerRole === "student" ? (
                          <span className="font-medium">{g?.name}</span>
                        ) : (
                          <Link href={`/groups/${gs.group_id}`} className="font-medium hover:text-indigo-600">
                            {g?.name}
                          </Link>
                        )}
                        <div className="text-xs text-slate-500">{g?.courses?.name}</div>
                        {gs.status === "left" && <Badge variant="secondary">Выбыл</Badge>}
                      </TableCell>
                      <TableCell>{g?.profiles?.full_name ?? "—"}</TableCell>
                      <TableCell className="text-xs">
                        {(g?.schedule_slots ?? [])
                          .sort((a, b) => a.weekday - b.weekday)
                          .map((s, i) => (
                            <div key={i}>
                              {WEEKDAYS_SHORT[s.weekday]} {formatTime(s.start_time)}–{formatTime(s.end_time)} · {s.rooms?.name}
                            </div>
                          ))}
                      </TableCell>
                      <TableCell>{formatDate(gs.joined_at)}</TableCell>
                      {showMoney && (
                        <TableCell className="text-right">
                          <Money value={b?.charged ?? 0} />
                        </TableCell>
                      )}
                      {showMoney && (
                        <TableCell className="text-right">
                          <Money value={b?.paid ?? 0} />
                        </TableCell>
                      )}
                      {showMoney && (
                        <TableCell className="text-right">
                          <Money value={b?.debt ?? 0} debt />
                          {Number(b?.overpaid ?? 0) > 0 && (
                            <div className="text-xs text-green-600">переплата <Money value={b?.overpaid ?? 0} /></div>
                          )}
                        </TableCell>
                      )}
                      {groupActions && <TableCell className="text-right">{groupActions(gs.group_id, gs.status)}</TableCell>}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        {showMoney && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-medium">Оплаты</CardTitle>
            </CardHeader>
            <CardContent>
              {!payments?.length ? (
                <EmptyState text="Оплат пока нет" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Дата</TableHead>
                      <TableHead>Группа</TableHead>
                      <TableHead>Способ</TableHead>
                      <TableHead className="text-right">Сумма</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(payments as unknown as { id: string; amount: number; paid_at: string; method: string; groups: { name: string } | null }[]).map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{formatDate(p.paid_at)}</TableCell>
                        <TableCell>{p.groups?.name}</TableCell>
                        <TableCell>{PAYMENT_METHOD_LABELS[p.method]}</TableCell>
                        <TableCell className="text-right">
                          <Money value={p.amount} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Посещаемость (последние 30)</CardTitle>
          </CardHeader>
          <CardContent>
            {!att.length ? (
              <EmptyState text="Отметок пока нет" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Дата</TableHead>
                    <TableHead>Группа</TableHead>
                    <TableHead>Статус</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {att
                    .sort((a, b) => (b.lessons?.lesson_date ?? "").localeCompare(a.lessons?.lesson_date ?? ""))
                    .map((a, i) => (
                      <TableRow key={i}>
                        <TableCell>{formatDate(a.lessons?.lesson_date)}</TableCell>
                        <TableCell>{a.lessons?.groups?.name}</TableCell>
                        <TableCell>
                          <AttendanceBadge status={a.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
