import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

// Клиент с SERVICE ROLE — обходит RLS. Только сервер.
// Разрешённые места (SPEC п. 4):
//   1) scripts/seed.ts (свой клиент);
//   2) создание пользователей админом — app/(app)/settings/users/actions.ts (после проверки роли admin);
//   3) Telegram-webhook — app/api/telegram/webhook/route.ts и lib/telegram.ts;
//   4) поиск по document_chunks для публичного консультанта — lib/ai/rag.ts.
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Не задана переменная SUPABASE_SERVICE_ROLE_KEY");
  return createClient(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
