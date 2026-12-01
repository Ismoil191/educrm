import Link from "next/link";
import { ShieldX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <ShieldX className="size-12 text-slate-300" />
      <h1 className="text-2xl font-semibold">У вас нет доступа к этому разделу</h1>
      <Link href="/" className={buttonVariants()}>
        На главную
      </Link>
    </main>
  );
}
