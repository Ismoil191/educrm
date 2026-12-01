import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { LeadStatusBadge, PageHeader } from "@/components/common";
import { ConfirmButton } from "@/components/confirm-button";
import { formatDate } from "@/lib/format";
import { LeadDialog } from "../lead-dialog";
import { LeadStatusSelect } from "../status-select";
import { ConvertLeadDialog } from "./convert-dialog";
import { deleteLead } from "../actions";

export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  await requireRole(["admin", "manager"]);
  const { id } = await params;
  const supabase = await createClient();
  const { data: lead } = await supabase
    .from("leads")
    .select("*, courses(name), profiles(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!lead) notFound();

  const [{ data: courses }, { data: groups }] = await Promise.all([
    supabase.from("courses").select("id, name").eq("is_active", true).order("name"),
    supabase.from("groups").select("id, name, course_id, status").neq("status", "finished").order("name"),
  ]);
  const courseOptions = (courses ?? []).map((c) => ({ value: c.id, label: c.name }));
  const groupOptions = (groups ?? [])
    .sort((a, b) => Number(b.course_id === lead.course_id) - Number(a.course_id === lead.course_id))
    .map((g) => ({ value: g.id, label: g.name }));

  const rows: [string, React.ReactNode][] = [
    ["Телефон", lead.phone ?? "—"],
    ["Источник", lead.source ?? "—"],
    ["Желаемый курс", (lead.courses as { name: string } | null)?.name ?? "—"],
    ["Пробный урок", formatDate(lead.trial_date)],
    ["Менеджер", (lead.profiles as { full_name: string } | null)?.full_name ?? "—"],
    ["Создан", formatDate(lead.created_at)],
    ["Комментарий", lead.notes ?? "—"],
  ];

  return (
    <div>
      <Link href="/leads" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="size-4" /> Все лиды
      </Link>
      <PageHeader
        title={lead.full_name}
        description={<LeadStatusBadge status={lead.status} />}
        action={
          lead.converted_student_id ? (
            <Link href={`/students/${lead.converted_student_id}`} className={buttonVariants()}>
              Открыть карточку студента
            </Link>
          ) : (
            <ConvertLeadDialog leadId={lead.id} groups={groupOptions} />
          )
        }
      />
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg font-medium">Карточка лида</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="col-span-2 whitespace-pre-wrap">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Действия</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="grid gap-1.5">
              <span className="text-xs text-slate-500">Этап</span>
              <LeadStatusSelect id={lead.id} status={lead.status} />
            </div>
            <LeadDialog lead={lead} courses={courseOptions} />
            <ConfirmButton action={deleteLead.bind(null, lead.id)} redirectTo="/leads" title="Удалить лид?" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
