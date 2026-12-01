import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { chunkText } from "./chunk";
import { embedDocuments, embedQuery } from "./provider";

// RAG-консультант (SPEC п. 6).

export const MIN_SIMILARITY = Number(process.env.RAG_MIN_SIMILARITY || 0.55);
export const NO_ANSWER =
  "В материалах центра нет ответа на этот вопрос. Оставьте заявку — менеджер свяжется с вами.";

/** Извлечение текста из PDF / TXT / MD. */
export async function extractFileText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const { extractText } = await import("unpdf");
    const { text } = await extractText(bytes, { mergePages: true });
    return text;
  }
  if (name.endsWith(".txt") || name.endsWith(".md") || file.type.startsWith("text/")) {
    return new TextDecoder("utf-8").decode(bytes);
  }
  throw new Error("Поддерживаются только файлы PDF, TXT и MD");
}

/**
 * Индексация: текст → куски → эмбеддинги → document_chunks.
 * Выполняется клиентом админа (RLS разрешает admin запись в document_chunks).
 */
export async function indexDocument(supabase: SupabaseClient, documentId: string, text: string): Promise<number> {
  const chunks = chunkText(text, 800, 100);
  if (chunks.length === 0) throw new Error("В файле не найден текст");
  const vectors = await embedDocuments(chunks);
  const rows = chunks.map((content, i) => ({
    document_id: documentId,
    chunk_index: i,
    content,
    embedding: JSON.stringify(vectors[i]),
  }));
  const { error } = await supabase.from("document_chunks").insert(rows);
  if (error) throw new Error("Не удалось сохранить куски документа");
  return chunks.length;
}

export type FoundChunk = { id: string; document_id: string; title: string; content: string; similarity: number };

/**
 * Поиск похожих кусков для публичного консультанта.
 * Гость не имеет доступа к document_chunks, поэтому — service role (разрешённое место №4, SPEC п. 4).
 */
export async function searchChunks(question: string, matchCount = 5): Promise<FoundChunk[]> {
  const embedding = await embedQuery(question);
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("match_document_chunks", {
    query_embedding: JSON.stringify(embedding),
    match_count: matchCount,
    min_similarity: MIN_SIMILARITY,
  });
  if (error) throw new Error("Ошибка поиска по базе знаний");
  return (data ?? []) as FoundChunk[];
}

export function uniqueSources(chunks: FoundChunk[]): string[] {
  return [...new Set(chunks.map((c) => c.title))];
}
