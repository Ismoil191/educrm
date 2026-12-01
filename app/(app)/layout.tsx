import { requireUser } from "@/lib/auth";
import { menuFor, ROLE_LABELS } from "@/lib/permissions";
import { AppSidebar, MobileHeader } from "@/components/app-sidebar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const items = menuFor(user.role).map(({ href, label, key }) => ({ href, label, key }));
  const info = { name: user.fullName, roleLabel: ROLE_LABELS[user.role] };

  return (
    <div className="min-h-screen md:pl-60">
      <AppSidebar items={items} user={info} />
      <MobileHeader items={items} user={info} />
      <main className="mx-auto max-w-7xl p-4 md:p-6">{children}</main>
    </div>
  );
}
