"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/settings/courses", label: "Курсы" },
  { href: "/settings/rooms", label: "Аудитории" },
  { href: "/settings/users", label: "Пользователи" },
  { href: "/settings/documents", label: "Документы базы знаний" },
];

export function SettingsTabs() {
  const pathname = usePathname();
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium",
            pathname.startsWith(t.href) ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900",
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
