import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, Money, PageHeader } from "@/components/common";
import { ConfirmButton } from "@/components/confirm-button";
import { PaymentDialog, type Enrollment } from "@/components/payment-dialog";
import { formatDate, PAYMENT_METHOD_LABELS } from "@/lib/format";
import { deletePayment } from "./actions";

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ tab?: string; group?: string }> }) {
  const user = await requireRole(["admin", "manager"]);
  const { tab = "debtors", group } = await searchParams;
  const supabase = await createClient();

  const [{ data: enrollRows }, { data: balances }, { data: payments }, { data: groups }, { data: allStudents }] = await Promise.all([
    supabase.from("group_students").select("student_id, group_id, status, students(full_name), groups(name)").eq("status", "active"),
    supabase.from("student_balances").select("*").gt("debt", 0).order("debt", { ascending: false }),
    supabase
      .from("payments")
      .select("id, amount, paid_at, method, comment, student_id, students(full_name), groups(name)")
      .order("paid_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("groups").select("id, name").order("name"),
    supabase.from("students").select("id, full_name"),
  ]);

  const enrollments: Enrollment[] = (enrollRows ?? []).map((r) => ({
    studentId: r.student_id,
    groupId: r.group_id,
    studentName: (r.students as unknown as { full_name: string })?.full_name ?? "",
    groupName: (r.groups as unknown as { name: string })?.name ?? "",
  }));
  const nameOf = new Map((allStudents ?? []).map((s) => [s.id, s.full_name]));
  const groupName = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const debtors = (balances ?? []).filter((b) => !group || b.group_id === group);
  const totalDebt = debtors.reduce((s, b) => s + Number(b.debt), 0);

  const tabLink = (t: string) => buttonVariants({ variant: tab === t ? "secondary" : "ghost", size: "sm" });

  return (
    <div>
      <PageHeader
        title="Оплаты и долги"
        description="Долг считается автоматически: месяцы обучения × цена курса − оплаты"
        action={<PaymentDialog enrollments={enrollments} />}
      />
      <div className="mb-4 flex gap-1">
        <Link href="/payments?tab=debtors" className={tabLink("debtors")}>
          Должники
        </Link>
        <Link href="/payments?tab=history" className={tabLink("history")}>
          История оплат
        </Link>
      </div>

      {tab === "history" ? (
        <Card>
          <CardContent>
            {!payments?.length ? (
              <EmptyState action={<PaymentDialog enrollments={enrollments} />} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Дата</TableHead>
                    <TableHead>Студент</TableHead>
                    <TableHead>Группа</TableHead>
                    <TableHead>Способ</TableHead>
                    <TableHead>Комментарий</TableHead>
                    <TableHead className="text-right">Сумма</TableHead>
                    {user.role === "admin" && <TableHead />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>{formatDate(p.paid_at)}</TableCell>
                      <TableCell>
                        <Link href={`/students/${p.student_id}`} className="font-medium hover:text-indigo-600">
                          {(p.students as unknown as { full_name: string })?.full_name}
                        </Link>
                      </TableCell>
                      <TableCell>{(p.groups as unknown as { name: string })?.name}</TableCell>
                      <TableCell>{PAYMENT_METHOD_LABELS[p.method]}</TableCell>
                      <TableCell className="max-w-48 truncate text-xs text-slate-500">{p.comment}</TableCell>
                      <TableCell className="text-right">
                        <Money value={p.amount} />
                      </TableCell>
                      {user.role === "admin" && (
                        <TableCell className="text-right">
                          <ConfirmButton action={deletePayment.bind(null, p.id)} title="Удалить оплату?" size="xs" />
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg font-medium">
              Должники: {debtors.length} · всего <Money value={totalDebt} debt />
            </CardTitle>
            <div className="flex flex-wrap gap-1">
              <Link href="/payments?tab=debtors" className={buttonVariants({ variant: !group ? "secondary" : "ghost", size: "xs" })}>
                Все группы
              </Link>
              {(groups ?? []).map((g) => (
                <Link
                  key={g.id}
                  href={`/payments?tab=debtors&group=${g.id}`}
                  className={buttonVariants({ variant: group === g.id ? "secondary" : "ghost", size: "xs" })}
                >
                  {g.name}
                </Link>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {!debtors.length ? (
              <EmptyState text="Должников нет 🎉" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Студент</TableHead>
                    <TableHead>Группа</TableHead>
                    <TableHead className="text-right">Месяцев</TableHead>
                    <TableHead className="text-right">Начислено</TableHead>
                    <TableHead className="text-right">Оплачено</TableHead>
                    <TableHead className="text-right">Долг</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {debtors.map((b) => (
                    <TableRow key={`${b.student_id}-${b.group_id}`}>
                      <TableCell>
                        <Link href={`/students/${b.student_id}`} className="font-medium hover:text-indigo-600">
                          {nameOf.get(b.student_id) ?? "Студент"}
                        </Link>
                      </TableCell>
                      <TableCell>{groupName.get(b.group_id)}</TableCell>
                      <TableCell className="text-right">{b.months}</TableCell>
                      <TableCell className="text-right">
                        <Money value={b.charged} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={b.paid} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={b.debt} debt />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
