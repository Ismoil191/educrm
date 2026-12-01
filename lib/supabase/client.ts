"use client";

import { createBrowserClient } from "@supabase/ssr";

// Клиент для браузера: только публичный anon-ключ. Все права режет RLS.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
