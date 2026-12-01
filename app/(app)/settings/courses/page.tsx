import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Money } from "@/components/common";
import { ConfirmButton } from "@/components/confirm-button";
import { CourseDialog } from "./course-dialog";
import { deleteCourse } from "../actions";

export default async function CoursesPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data: courses } = await supabase.from("courses").select("*").order("name");

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Курсы</h2>
          <CourseDialog />
        </div>
        {!courses?.length ? (
          <EmptyState action={<CourseDialog />} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Название</TableHead>
                <TableHead className="text-right">Цена в месяц</TableHead>
                <TableHead className="text-right">Длительность</TableHead>
                <TableHead>Статус</TableHead>
                <TableHead className="w-40" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {courses.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <div className="font-medium">{c.name}</div>
                    {c.description && <div className="max-w-md truncate text-xs text-slate-500">{c.description}</div>}
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={c.price_per_month} />
                  </TableCell>
                  <TableCell className="text-right">{c.duration_months} мес.</TableCell>
                  <TableCell>
                    {c.is_active ? <Badge className="border-0 bg-green-100 text-green-700">Активен</Badge> : <Badge variant="secondary">Архив</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <CourseDialog course={c} />
                      <ConfirmButton action={deleteCourse.bind(null, c.id)} title={`Удалить курс «${c.name}»?`} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
