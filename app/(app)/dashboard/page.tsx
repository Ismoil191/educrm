import Link from "next/link";
import { AlertTriangle, Funnel, Users, Wallet } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, Money, PageHeader } from "@/components/common";
import { formatMoney, formatNumber, LEAD_STATUSES, LEAD_STATUS_LABELS } from "@/lib/format";
import { monthIndex, monthStart, todayISO } from "@/lib/dates";
import { FunnelChart, PaymentsChart } from "./charts";

const MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

function StatCard({ title, value, hint, icon: Icon, danger }: { title: string; value: string; hint?: string; icon: React.ComponentType<{ className?: string }>; danger?: boolean }) {
  return (
    <Card>
      <CardContent className="grid gap-1">
        <div className="flex items-center justify-between text-sm text-slate-500">
          {title}
          <Icon className="size-4" />
        </div>
        <p className={`text-3xl font-bold tabular-nums ${danger ? "text-red-600" : "text-slate-900"}`}>{value}</p>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const today = todayISO();
  const thisMonth = monthStart(today);
  const sixMonthsAgo = monthStart(today, -5);

  const [active, newStudents, newLeads, payments, balances, leads, students] = await Promise.all([
    supabase.from("group_students").select("student_id").eq("status", "active"),
    supabase.from("students").select("id", { count: "exact", head: true }).gte("created_at", thisMonth),
    supabase.from("leads").select("id", { count: "exact", head: true }).gte("created_at", thisMonth),
    supabase.from("payments").select("amount, paid_at").gte("paid_at", sixMonthsAgo).lte("paid_at", today),
    supabase.from("student_balances").select("student_id, group_id, debt").gt("debt", 0).order("debt", { ascending: false }),
    supabase.from("leads").select("status"),
    supabase.from("students").select("id, full_name"),
  ]);

  const activeCount = new Set((active.data ?? []).map((r) => r.student_id)).size;
  const paymentsRows = payments.data ?? [];
  const moneyThisMonth = paymentsRows.filter((p) => p.paid_at >= thisMonth).reduce((s, p) => s + Number(p.amount), 0);

  const debtByStudent = new Map<string, number>();
  for (const b of balances.data ?? []) debtByStudent.set(b.student_id, (debtByStudent.get(b.student_id) ?? 0) + Number(b.debt));
  const totalDebt = [...debtByStudent.values()].reduce((a, b) => a + b, 0);
  const names = new Map((students.data ?? []).map((s) => [s.id, s.full_name]));
  const topDebtors = [...debtByStudent.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

  // Оплаты по месяцам: последние 6 месяцев, включая пустые
  const startIdx = monthIndex(sixMonthsAgo);
  const byMonth = Array.from({ length: 6 }, (_, i) => {
    const idx = startIdx + i;
    return { idx, month: `${MONTHS[idx % 12]} ${String(Math.floor(idx / 12)).slice(2)}`, amount: 0 };
  });
  for (const p of paymentsRows) {
    const slot = byMonth.find((m) => m.idx === monthIndex(p.paid_at));
    if (slot) slot.amount += Number(p.amount);
  }

  const funnel = LEAD_STATUSES.map((s) => ({
    stage: LEAD_STATUS_LABELS[s],
    count: (leads.data ?? []).filter((l) => l.status === s).length,
  }));

  return (
    <div className="grid gap-6">
      <PageHeader title="Дашборд" description="Общая картина учебного центра" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Активные студенты" value={formatNumber(activeCount)} hint={`+${newStudents.count ?? 0} за месяц`} icon={Users} />
        <StatCard title="Новые лиды за месяц" value={formatNumber(newLeads.count ?? 0)} hint={`всего лидов: ${leads.data?.length ?? 0}`} icon={Funnel} />
        <StatCard title="Деньги за месяц" value={formatMoney(moneyThisMonth)} hint="сумма оплат с 1-го числа" icon={Wallet} />
        <StatCard title="Общий долг" value={formatMoney(totalDebt)} hint={`должников: ${debtByStudent.size}`} icon={AlertTriangle} danger={totalDebt > 0} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Оплаты по месяцам</CardTitle>
          </CardHeader>
          <CardContent>
            <PaymentsChart data={byMonth.map(({ month, amount }) => ({ month, amount }))} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Воронка лидов</CardTitle>
          </CardHeader>
          <CardContent>
            <FunnelChart data={funnel} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg font-medium">Топ должников</CardTitle>
          <Link href="/payments" className="text-sm text-indigo-600 hover:underline">
            Все должники →
          </Link>
        </CardHeader>
        <CardContent>
          {!topDebtors.length ? (
            <EmptyState text="Должников нет" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Студент</TableHead>
                  <TableHead className="text-right">Долг</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topDebtors.map(([id, debt], i) => (
                  <TableRow key={id}>
                    <TableCell className="text-slate-500">{i + 1}</TableCell>
                    <TableCell>
                      <Link href={`/students/${id}`} className="font-medium hover:text-indigo-600">
                        {names.get(id) ?? "Студент"}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={debt} debt />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
