import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "./login-form";

export const metadata = { title: "Вход — EduCRM" };

export default function LoginPage() {
  const configured = isSupabaseConfigured();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <div className="flex items-center gap-2 text-indigo-600">
        <GraduationCap className="size-8" />
        <span className="text-2xl font-semibold">EduCRM</span>
      </div>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-lg font-medium">Вход для сотрудников и студентов</CardTitle>
          <CardDescription>Введите email и пароль</CardDescription>
        </CardHeader>
        <CardContent>
          {configured ? (
            <LoginForm showDemo={process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS !== "false"} />
          ) : (
            <p className="text-sm text-red-600">
              Supabase не настроен: заполните переменные из .env.example в .env.local.
            </p>
          )}
        </CardContent>
      </Card>
      <Link href="/ask" className="text-sm text-indigo-600 hover:underline">
        Поступающим: задать вопрос AI-консультанту →
      </Link>
    </main>
  );
}
