import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/common";
import { SettingsTabs } from "./tabs";

export default async function SettingsLayout({ children }: LayoutProps<"/settings">) {
  await requireRole(["admin"]);
  return (
    <div>
      <PageHeader title="Настройки" description="Справочники, пользователи и база знаний консультанта" />
      <SettingsTabs />
      <div className="mt-6">{children}</div>
    </div>
  );
}
