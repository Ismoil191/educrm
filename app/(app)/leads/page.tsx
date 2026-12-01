import Link from "next/link";
import { Columns3, Rows3 } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, LeadStatusBadge, PageHeader } from "@/components/common";
import { formatDate, LEAD_STATUSES, LEAD_STATUS_LABELS, type LeadStatus } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LeadDialog } from "./lead-dialog";
import { LeadStatusSelect } from "./status-select";

type SP = { view?: string; status?: string; q?: string };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole(["admin", "manager"]);
  const { view = "board", status, q } = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("leads")
    .select("id, full_name, phone, source, course_id, status, notes, trial_date, created_at, converted_student_id, courses(name)")
    .order("created_at", { ascending: false });
  if (status && LEAD_STATUSES.includes(status as LeadStatus)) query = query.eq("status", status);
  if (q) query = query.or(`full_name.ilike.%${q.replace(/[%,()]/g, "")}%,phone.ilike.%${q.replace(/[%,()]/g, "")}%`);

  const [{ data: leads }, { data: courses }] = await Promise.all([
    query,
    supabase.from("courses").select("id, name").eq("is_active", true).order("name"),
  ]);
  const courseOptions = (courses ?? []).map((c) => ({ value: c.id, label: c.name }));
  const list = leads ?? [];
  const courseName = (l: (typeof list)[number]) => (l.courses as unknown as { name: string } | null)?.name;

  const params = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    const next = { view, status, q, ...patch };
    Object.entries(next).forEach(([k, v]) => v && p.set(k, v));
    return `/leads?${p.toString()}`;
  };

  return (
    <div>
      <PageHeader
        title="Лиды"
        description="Заявки: Новый → Связались → Пробный урок → Оплатил (+ Отказ)"
        action={<LeadDialog courses={courseOptions} />}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form action="/leads" className="flex gap-2">
          <input type="hidden" name="view" value={view} />
          {status && <input type="hidden" name="status" value={status} />}
          <Input name="q" defaultValue={q} placeholder="Поиск по имени или телефону" className="w-64" />
          <Button type="submit" variant="outline">
            Найти
          </Button>
        </form>
        <div className="flex flex-wrap gap-1">
          <Link href={params({ status: undefined })} className={buttonVariants({ variant: !status ? "secondary" : "ghost", size: "sm" })}>
            Все
          </Link>
          {LEAD_STATUSES.map((s) => (
            <Link key={s} href={params({ status: s })} className={buttonVariants({ variant: status === s ? "secondary" : "ghost", size: "sm" })}>
              {LEAD_STATUS_LABELS[s]}
            </Link>
          ))}
        </div>
        <div className="ml-auto flex gap-1">
          <Link href={params({ view: "board" })} className={buttonVariants({ variant: view === "board" ? "secondary" : "ghost", size: "sm" })}>
            <Columns3 /> Канбан
          </Link>
          <Link href={params({ view: "table" })} className={buttonVariants({ variant: view === "table" ? "secondary" : "ghost", size: "sm" })}>
            <Rows3 /> Таблица
          </Link>
        </div>
      </div>

      {list.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState action={<LeadDialog courses={courseOptions} />} />
          </CardContent>
        </Card>
      ) : view === "table" ? (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Имя</TableHead>
                  <TableHead>Телефон</TableHead>
                  <TableHead>Курс</TableHead>
                  <TableHead>Источник</TableHead>
                  <TableHead>Этап</TableHead>
                  <TableHead>Создан</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((l) => (
                  <TableRow key={l.id} className="cursor-pointer">
                    <TableCell className="font-medium">
                      <Link href={`/leads/${l.id}`} className="hover:text-indigo-600">
                        {l.full_name}
                      </Link>
                    </TableCell>
                    <TableCell>{l.phone}</TableCell>
                    <TableCell>{courseName(l) ?? "—"}</TableCell>
                    <TableCell>{l.source ?? "—"}</TableCell>
                    <TableCell>
                      <LeadStatusBadge status={l.status} />
                    </TableCell>
                    <TableCell>{formatDate(l.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-5">
          {LEAD_STATUSES.filter((s) => !status || s === status).map((s) => {
            const items = list.filter((l) => l.status === s);
            return (
              <div key={s} className="min-w-56 rounded-xl bg-slate-100/70 p-3">
                <div className="mb-3 flex items-center justify-between">
                  <LeadStatusBadge status={s} />
                  <span className="text-xs text-slate-500">{items.length}</span>
                </div>
                <div className="grid gap-2">
                  {items.map((l) => (
                    <div key={l.id} className={cn("rounded-lg border border-slate-200 bg-white p-3 shadow-xs")}>
                      <Link href={`/leads/${l.id}`} className="block text-sm font-medium hover:text-indigo-600">
                        {l.full_name}
                      </Link>
                      <p className="text-xs text-slate-500">{l.phone}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {courseName(l) ?? "Курс не выбран"} · {l.source ?? "—"}
                      </p>
                      {l.trial_date && <p className="text-xs text-amber-600">Пробный: {formatDate(l.trial_date)}</p>}
                      <div className="mt-2">
                        <LeadStatusSelect id={l.id} status={l.status} />
                      </div>
                    </div>
                  ))}
                  {items.length === 0 && <p className="py-4 text-center text-xs text-slate-400">Пусто</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
