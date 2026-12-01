import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/common";
import { Chat } from "@/components/chat";
import type { Role } from "@/lib/permissions";

const SUGGESTIONS: Record<Role, string[]> = {
  admin: ["Кто в группе AI-1 не заплатил?", "Сколько лидов на этапе пробного урока?", "Сколько оплат пришло в этом месяце?"],
  manager: ["Кто в группе AI-1 не заплатил?", "Покажи воронку лидов за месяц", "Какой долг у Алишера?"],
  teacher: ["Кто в моих группах?", "Сколько пропусков у студентов группы AI-1 за месяц?", "Кто не заплатил в группе AI-1?"],
  student: ["Какое у меня расписание?", "Какой у меня долг?", "Сколько занятий я пропустил?"],
};

export default async function AssistantPage() {
  const user = await requireUser();
  return (
    <div className="flex h-[calc(100vh-7rem)] flex-col md:h-[calc(100vh-3rem)]">
      <PageHeader
        title="AI-ассистент"
        description="Отвечает по данным CRM в пределах прав вашей роли. Данные берутся из базы через готовые функции — ассистент не выдумывает."
      />
      <Chat
        api="/api/assistant"
        suggestions={SUGGESTIONS[user.role]}
        greeting="Здравствуйте! Спросите меня о группах, студентах, посещаемости, оплатах или лидах."
        placeholder="Например: кто в группе AI-1 не заплатил?"
        className="flex-1"
      />
    </div>
  );
}
