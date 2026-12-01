import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/common";
import { ConfirmButton } from "@/components/confirm-button";
import { formatDate } from "@/lib/format";
import { UploadDocument } from "./upload";
import { deleteDocument } from "./actions";

export default async function DocumentsPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data: docs } = await supabase
    .from("documents")
    .select("id, title, file_path, created_at, document_chunks(count)")
    .order("created_at", { ascending: false });

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">Документы базы знаний</h2>
            <p className="text-xs text-slate-500">
              По этим документам отвечает публичный AI-консультант на странице /ask. Форматы: PDF, TXT, MD.
            </p>
          </div>
          <UploadDocument />
        </div>
        {!docs?.length ? (
          <EmptyState text="Документов пока нет — загрузите описание курсов, цены, FAQ" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Название</TableHead>
                <TableHead>Файл</TableHead>
                <TableHead className="text-right">Кусков</TableHead>
                <TableHead>Загружен</TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {docs.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">{d.title}</TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-slate-500">{d.file_path ?? "—"}</TableCell>
                  <TableCell className="text-right">
                    {(d.document_chunks as unknown as { count: number }[])?.[0]?.count ?? 0}
                  </TableCell>
                  <TableCell>{formatDate(d.created_at)}</TableCell>
                  <TableCell className="text-right">
                    <ConfirmButton action={deleteDocument.bind(null, d.id)} title={`Удалить «${d.title}»?`} />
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
