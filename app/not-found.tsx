import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <SearchX className="size-12 text-slate-300" />
      <h1 className="text-2xl font-semibold">Страница не найдена или у вас нет к ней доступа</h1>
      <Link href="/" className={buttonVariants()}>
        На главную
      </Link>
    </main>
  );
}
