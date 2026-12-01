import { describe, expect, it } from "vitest";
import {
  MONEY_TOOLS,
  canAccessPath,
  canUseTool,
  menuFor,
  toolsForRole,
} from "@/lib/permissions";

describe("AI-tools по ролям (SPEC п. 5)", () => {
  it("admin и manager получают все tools", () => {
    expect(toolsForRole("admin")).toHaveLength(8);
    expect(toolsForRole("manager")).toHaveLength(8);
  });

  it("у преподавателя нет ни одного tool с оплатами и долгами", () => {
    const tools = toolsForRole("teacher");
    for (const t of MONEY_TOOLS) expect(tools).not.toContain(t);
    expect(tools).toEqual(
      expect.arrayContaining(["list_groups", "get_group_students", "get_attendance_stats", "get_schedule"]),
    );
  });

  it("преподаватель не видит воронку лидов", () => {
    expect(canUseTool("teacher", "get_leads_funnel")).toBe(false);
  });

  it("студент видит свой баланс, но не должников группы и не список студентов", () => {
    expect(canUseTool("student", "get_student_balance")).toBe(true);
    expect(canUseTool("student", "get_group_debtors")).toBe(false);
    expect(canUseTool("student", "get_group_students")).toBe(false);
    expect(canUseTool("student", "get_payments_summary")).toBe(false);
  });

  it("неизвестный tool запрещён всем", () => {
    expect(canUseTool("admin", "run_sql")).toBe(false);
  });
});

describe("меню и доступ к разделам (DESIGN п. 4)", () => {
  it("преподаватель видит только Группы и AI-ассистента", () => {
    expect(menuFor("teacher").map((m) => m.key)).toEqual(["groups", "assistant"]);
  });

  it("студент видит Мой кабинет и AI-ассистента", () => {
    expect(menuFor("student").map((m) => m.key)).toEqual(["me", "assistant"]);
  });

  it("преподаватель не может открыть оплаты и дашборд по прямой ссылке", () => {
    expect(canAccessPath("teacher", "/payments")).toBe(false);
    expect(canAccessPath("teacher", "/dashboard")).toBe(false);
    expect(canAccessPath("teacher", "/groups/123")).toBe(true);
  });

  it("менеджер не может открыть настройки", () => {
    expect(canAccessPath("manager", "/settings/users")).toBe(false);
  });
});
