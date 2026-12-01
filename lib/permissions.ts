// Что может каждая роль: пункты меню, страницы, AI-tools.
// Это первый уровень защиты; второй — RLS в базе (supabase/migrations/0003_rls_policies.sql).

export const ROLES = ["admin", "manager", "teacher", "student"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Админ",
  manager: "Менеджер",
  teacher: "Преподаватель",
  student: "Студент",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export type MenuKey =
  | "dashboard"
  | "leads"
  | "students"
  | "groups"
  | "payments"
  | "me"
  | "assistant"
  | "settings";

export const MENU: { key: MenuKey; href: string; label: string; roles: Role[] }[] = [
  { key: "dashboard", href: "/dashboard", label: "Дашборд", roles: ["admin"] },
  { key: "leads", href: "/leads", label: "Лиды", roles: ["admin", "manager"] },
  { key: "students", href: "/students", label: "Студенты", roles: ["admin", "manager"] },
  { key: "groups", href: "/groups", label: "Группы", roles: ["admin", "manager", "teacher"] },
  { key: "payments", href: "/payments", label: "Оплаты", roles: ["admin", "manager"] },
  { key: "me", href: "/me", label: "Мой кабинет", roles: ["student"] },
  { key: "assistant", href: "/assistant", label: "AI-ассистент", roles: ["admin", "manager", "teacher", "student"] },
  { key: "settings", href: "/settings", label: "Настройки", roles: ["admin"] },
];

export function menuFor(role: Role) {
  return MENU.filter((m) => m.roles.includes(role));
}

/** Может ли роль открыть раздел (по первому сегменту пути). */
export function canAccessPath(role: Role, pathname: string): boolean {
  const section = "/" + (pathname.split("/")[1] ?? "");
  const item = MENU.find((m) => m.href === section);
  if (!item) return true; // разделы вне меню проверяются отдельно
  return item.roles.includes(role);
}

/** Главная страница роли после входа. */
export function homeFor(role: Role): string {
  switch (role) {
    case "admin":
      return "/dashboard";
    case "manager":
      return "/leads";
    case "teacher":
      return "/groups";
    case "student":
      return "/me";
  }
}

// ---------- AI-ассистент: какие tools доступны роли (SPEC п. 5) ----------

export const ASSISTANT_TOOLS = [
  "list_groups",
  "get_group_students",
  "get_group_debtors",
  "get_student_balance",
  "get_attendance_stats",
  "get_leads_funnel",
  "get_payments_summary",
  "get_schedule",
] as const;
export type AssistantToolName = (typeof ASSISTANT_TOOLS)[number];

const TOOL_ROLES: Record<AssistantToolName, Role[]> = {
  list_groups: ["admin", "manager", "teacher", "student"],
  get_group_students: ["admin", "manager", "teacher"],
  get_group_debtors: ["admin", "manager"],
  get_student_balance: ["admin", "manager", "student"],
  get_attendance_stats: ["admin", "manager", "teacher", "student"],
  get_leads_funnel: ["admin", "manager"],
  get_payments_summary: ["admin", "manager"],
  get_schedule: ["admin", "manager", "teacher", "student"],
};

/** Tools, связанные с деньгами: у преподавателя их быть не должно. */
export const MONEY_TOOLS: AssistantToolName[] = [
  "get_group_debtors",
  "get_student_balance",
  "get_payments_summary",
];

export function toolsForRole(role: Role): AssistantToolName[] {
  return ASSISTANT_TOOLS.filter((t) => TOOL_ROLES[t].includes(role));
}

export function canUseTool(role: Role, tool: string): boolean {
  return (ASSISTANT_TOOLS as readonly string[]).includes(tool) &&
    TOOL_ROLES[tool as AssistantToolName].includes(role);
}

// ---------- Действия на страницах (серверные проверки в server actions) ----------

export const can = {
  manageDirectories: (r: Role) => r === "admin", // курсы, аудитории, пользователи, документы
  manageGroups: (r: Role) => r === "admin", // создание групп и расписания
  manageGroupStudents: (r: Role) => r === "admin" || r === "manager",
  manageLeads: (r: Role) => r === "admin" || r === "manager",
  manageStudents: (r: Role) => r === "admin" || r === "manager",
  managePayments: (r: Role) => r === "admin" || r === "manager",
  markAttendance: (r: Role) => r === "admin" || r === "teacher",
  viewMoney: (r: Role) => r === "admin" || r === "manager",
};
