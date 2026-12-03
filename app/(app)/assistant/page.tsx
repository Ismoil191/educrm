import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/common";
import { Chat } from "@/components/chat";
import type { Role } from "@/lib/permissions";

// Подсказки, приветствие и пример — только о том, что роли доступно (SPEC п. 5):
// преподавателю не предлагаем вопросы об оплатах и лидах.
const SUGGESTIONS: Record<Role, string[]> = {
  admin: ["Кто в группе AI-1 не заплатил?", "Сколько лидов на этапе пробного урока?", "Сколько оплат пришло в этом месяце?"],
  manager: ["Кто в группе AI-1 не заплатил?", "Покажи воронку лидов за месяц", "Какой долг у Алишера?"],
  teacher: ["Кто в моих группах?", "Сколько пропусков у студентов группы AI-1 за месяц?", "Какое расписание у группы AI-1?"],
  student: ["Какое у меня расписание?", "Какой у меня долг?", "Сколько занятий я пропустил?"],
};

const GREETING: Record<Role, string> = {
  admin: "Здравствуйте! Спросите меня о группах, студентах, посещаемости, оплатах или лидах.",
  manager: "Здравствуйте! Спросите меня о группах, студентах, посещаемости, оплатах или лидах.",
  teacher: "Здравствуйте! Спросите меня о ваших группах, студентах, расписании или посещаемости.",
  student: "Здравствуйте! Спросите меня о вашем расписании, посещаемости или оплатах.",
};

const PLACEHOLDER: Record<Role, string> = {
  admin: "Например: кто в группе AI-1 не заплатил?",
  manager: "Например: кто в группе AI-1 не заплатил?",
  teacher: "Например: кто пропускал занятия в группе AI-1?",
  student: "Например: какой у меня долг?",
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
        greeting={GREETING[user.role]}
        placeholder={PLACEHOLDER[user.role]}
        className="flex-1"
      />
    </div>
  );
}
