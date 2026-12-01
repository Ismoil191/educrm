import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, Money, PageHeader } from "@/components/common";
import { StudentDialog } from "./student-dialog";

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireRole(["admin", "manager"]);
  const { q } = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("students")
    .select("id, full_name, phone, parent_phone, profile_id, group_students(status, groups(name))")
    .order("full_name");
  if (q) {
    const s = q.replace(/[%,()]/g, "");
    query = query.or(`full_name.ilike.%${s}%,phone.ilike.%${s}%`);
  }

  const [{ data: students }, { data: balances }] = await Promise.all([
    query,
    supabase.from("student_balances").select("student_id, debt"),
  ]);

  const debtBy = new Map<string, number>();
  for (const b of balances ?? []) debtBy.set(b.student_id, (debtBy.get(b.student_id) ?? 0) + Number(b.debt));

  return (
    <div>
      <PageHeader title="Студенты" description={`Всего: ${students?.length ?? 0}`} action={<StudentDialog />} />
      <Card>
        <CardContent className="grid gap-4">
          <form action="/students" className="flex gap-2">
            <Input name="q" defaultValue={q} placeholder="Поиск по имени или телефону" className="max-w-xs" />
            <Button type="submit" variant="outline">
              Найти
            </Button>
          </form>
          {!students?.length ? (
            <EmptyState action={<StudentDialog />} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Имя</TableHead>
                  <TableHead>Телефон</TableHead>
                  <TableHead>Группы</TableHead>
                  <TableHead>Телефон родителя</TableHead>
                  <TableHead className="text-right">Долг</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => {
                  const groups = (s.group_students as unknown as { status: string; groups: { name: string } | null }[])
                    .filter((g) => g.status === "active")
                    .map((g) => g.groups?.name)
                    .filter(Boolean);
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">
                        <Link href={`/students/${s.id}`} className="hover:text-indigo-600">
                          {s.full_name}
                        </Link>
                      </TableCell>
                      <TableCell>{s.phone ?? "—"}</TableCell>
                      <TableCell>{groups.length ? groups.join(", ") : "—"}</TableCell>
                      <TableCell>{s.parent_phone ?? "—"}</TableCell>
                      <TableCell className="text-right">
                        <Money value={debtBy.get(s.id) ?? 0} debt />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
