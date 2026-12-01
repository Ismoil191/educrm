"use server";

import { revalidatePath } from "next/cache";
import { assertRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";

export async function deleteDocument(id: string): Promise<ActionResult> {
  try {
    await assertRole(["admin"]);
  } catch {
    return fail("У вас нет доступа к этому действию");
  }
  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("file_path").eq("id", id).single();
  const { error } = await supabase.from("documents").delete().eq("id", id); // куски удаляются каскадно
  if (error) return fail(dbErrorMessage(error));
  if (doc?.file_path) await supabase.storage.from("documents").remove([doc.file_path]);
  revalidatePath("/settings/documents");
  return ok("Удалено");
}
