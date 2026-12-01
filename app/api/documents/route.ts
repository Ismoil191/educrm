import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { extractFileText, indexDocument } from "@/lib/ai/rag";

export const maxDuration = 60;

const MAX_SIZE = 10 * 1024 * 1024; // 10 МБ

// Загрузка и индексация документа базы знаний. Только admin.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Загружать документы может только администратор" }, { status: 403 });
  }

  const form = await req.formData();
  const file = form.get("file");
  const title = String(form.get("title") ?? "").trim();
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Выберите файл" }, { status: 400 });
  }
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "Файл больше 10 МБ" }, { status: 400 });
  }

  let text: string;
  try {
    text = await extractFileText(file);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  const supabase = await createClient(); // клиент админа → RLS
  const safeName = file.name.replace(/[^\w.\-]+/g, "_");
  const path = `${crypto.randomUUID()}-${safeName}`;

  const { error: upErr } = await supabase.storage.from("documents").upload(path, file, {
    contentType: file.type || "application/octet-stream",
  });
  if (upErr) return NextResponse.json({ error: "Не удалось сохранить файл" }, { status: 500 });

  const { data: doc, error: docErr } = await supabase
    .from("documents")
    .insert({ title: title || file.name.replace(/\.[^.]+$/, ""), file_path: path, uploaded_by: user.id })
    .select("id")
    .single();
  if (docErr || !doc) return NextResponse.json({ error: "Не удалось сохранить документ" }, { status: 500 });

  try {
    const chunks = await indexDocument(supabase, doc.id, text);
    return NextResponse.json({ ok: true, chunks });
  } catch (e) {
    await supabase.from("documents").delete().eq("id", doc.id);
    await supabase.storage.from("documents").remove([path]);
    const message = (e as Error).message;
    return NextResponse.json(
      { error: /[а-яё]/i.test(message) ? message : "Не удалось проиндексировать документ (проверьте ключ AI)" },
      { status: 500 },
    );
  }
}
