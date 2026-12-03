import Link from "next/link";
import { CalendarDays, Users } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/common";
import { formatDate, formatTime, GROUP_STATUS_LABELS } from "@/lib/format";
import { WEEKDAYS_SHORT } from "@/lib/schedule";
import { GroupDialog } from "./group-dialog";

export default async function GroupsPage() {
  const user = await requireRole(["admin", "manager", "teacher"]);
  const supabase = await createClient();

  // RLS: преподаватель получит только свои группы
  const { data: groups } = await supabase
    .from("groups")
    .select("id, name, start_date, end_date, status, courses(name), profiles(full_name), schedule_slots(weekday, start_time, end_time, rooms(name)), group_students(status)")
    .order("status")
    .order("name");

  let dialog: React.ReactNode = null;
  if (user.role === "admin") {
    const [{ data: courses }, { data: teachers }] = await Promise.all([
      supabase.from("courses").select("id, name, duration_months").eq("is_active", true).order("name"),
      supabase.from("profiles").select("id, full_name").eq("role", "teacher").order("full_name"),
    ]);
    dialog = (
      <GroupDialog
        courses={(courses ?? []).map((c) => ({ value: c.id, label: c.name, months: c.duration_months }))}
        teachers={(teachers ?? []).map((t) => ({ value: t.id, label: t.full_name }))}
      />
    );
  }

  return (
    <div>
      <PageHeader title={user.role === "teacher" ? "Мои группы" : "Группы"} action={dialog} />
      {!groups?.length ? (
        <Card>
          <CardContent>
            <EmptyState text={user.role === "teacher" ? "У вас пока нет групп" : "Пока нет данных"} action={dialog} />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => {
            const slots = (g.schedule_slots as unknown as { weekday: number; start_time: string; end_time: string; rooms: { name: string } | null }[]) ?? [];
            const active = (g.group_students as unknown as { status: string }[]).filter((s) => s.status === "active").length;
            return (
              <Link key={g.id} href={`/groups/${g.id}`}>
                <Card className="h-full transition-shadow hover:shadow-md">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg font-medium">{g.name}</CardTitle>
                      <Badge variant={g.status === "active" ? "default" : "secondary"}>{GROUP_STATUS_LABELS[g.status]}</Badge>
                    </div>
                    <p className="text-sm text-slate-500">{(g.courses as unknown as { name: string })?.name}</p>
                  </CardHeader>
                  <CardContent className="grid gap-2 text-sm">
                    <p className="text-slate-600">
                      Преподаватель: {(g.profiles as unknown as { full_name: string } | null)?.full_name ?? "не назначен"}
                    </p>
                    <p className="flex items-center gap-1 text-slate-600">
                      <Users className="size-4" /> {active} студентов
                    </p>
                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <CalendarDays className="size-4" /> {formatDate(g.start_date)} — {formatDate(g.end_date)}
                    </p>
                    <div className="text-xs text-slate-500">
                      {slots
                        .sort((a, b) => a.weekday - b.weekday)
                        .map((s, i) => (
                          <span key={i} className="mr-2 inline-block">
                            {WEEKDAYS_SHORT[s.weekday]} {formatTime(s.start_time)}–{formatTime(s.end_time)} ({s.rooms?.name})
                          </span>
                        ))}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
