"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserRound,
  Users,
  UsersRound,
  Funnel,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { logout } from "@/app/(auth)/login/actions";

type Item = { href: string; label: string; key: string };
type UserInfo = { name: string; roleLabel: string };

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  leads: Funnel,
  students: Users,
  groups: UsersRound,
  payments: CreditCard,
  me: UserRound,
  assistant: Bot,
  settings: Settings,
};

function Nav({ items, onNavigate }: { items: Item[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="grid gap-1">
      {items.map((item) => {
        const Icon = ICONS[item.key] ?? LayoutDashboard;
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            <Icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function UserBlock({ user }: { user: UserInfo }) {
  return (
    <div className="border-t border-slate-200 pt-4">
      <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
      <Badge variant="secondary" className="mt-1">
        {user.roleLabel}
      </Badge>
      <form action={logout} className="mt-3">
        <Button type="submit" variant="ghost" size="sm" className="w-full justify-start text-slate-600">
          <LogOut /> Выйти
        </Button>
      </form>
    </div>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 px-3 text-indigo-600">
      <GraduationCap className="size-6" />
      <span className="text-lg font-semibold">EduCRM</span>
    </Link>
  );
}

export function AppSidebar({ items, user }: { items: Item[]; user: UserInfo }) {
  return (
    <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col justify-between border-r border-slate-200 bg-white p-4 md:flex">
      <div className="grid gap-6">
        <Logo />
        <Nav items={items} />
      </div>
      <UserBlock user={user} />
    </aside>
  );
}

export function MobileHeader({ items, user }: { items: Item[]; user: UserInfo }) {
  return (
    <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
      <Logo />
      <Sheet>
        <SheetTrigger render={<Button variant="outline" size="icon" aria-label="Меню" />}>
          <Menu />
        </SheetTrigger>
        <SheetContent side="left" className="flex w-64 flex-col justify-between p-4">
          <div className="grid gap-6">
            <SheetTitle className="sr-only">Меню</SheetTitle>
            <Logo />
            <Nav items={items} />
          </div>
          <UserBlock user={user} />
        </SheetContent>
      </Sheet>
    </header>
  );
}
