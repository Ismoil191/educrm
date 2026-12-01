import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Chat } from "@/components/chat";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { PublicLeadForm } from "./lead-form";

export const metadata = { title: "AI-консультант — EduCRM" };
export const dynamic = "force-dynamic";

export default async function AskPage() {
  let courses: { value: string; label: string }[] = [];
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("public_courses");
    courses = ((data ?? []) as { id: string; name: string }[]).map((c) => ({ value: c.id, label: c.name }));
  }

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-indigo-600">
          <GraduationCap className="size-6" />
          <span className="text-lg font-semibold">EduCRM · Учебный центр</span>
        </div>
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          Войти
        </Link>
      </header>
      <main className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col gap-3 p-4">
        <div>
          <h1 className="text-2xl font-semibold">AI-консультант</h1>
          <p className="text-sm text-slate-500">
            Отвечаю на вопросы о курсах по материалам центра и показываю источник.
          </p>
        </div>
        <Chat
          api="/api/consultant"
          showSources
          className="flex-1"
          greeting="Здравствуйте! Я помогу выбрать курс. Спросите о ценах, расписании, длительности или программе."
          suggestions={["Сколько стоит курс Python?", "Какие курсы у вас есть?", "Сколько длится курс AI-разработки?"]}
        />
        <PublicLeadForm courses={courses} />
      </main>
    </div>
  );
}
