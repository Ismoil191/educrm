import { describe, expect, it } from "vitest";
import {
  contactFullName,
  courseCallbackData,
  leadNotificationText,
  normalizePhone,
  parseChatIds,
  parseCourseCallback,
  parseUnlinkCallback,
  unlinkCallbackData,
} from "@/lib/telegram-leads";

const LEAD = "3f2a9c1e-5b7d-4e8f-9a0b-1c2d3e4f5a6b";
const COURSE = "a44f5e2e-7b1c-4532-94ce-fce3075c5e49";

describe("отписка родителя /stop (SPEC п. 7.2)", () => {
  const STUDENT = "0f062bfa-c92d-4880-b136-531cd05d48e5";

  it("кнопка студента разбирается обратно и укладывается в 64 байта", () => {
    const data = unlinkCallbackData(STUDENT);
    expect(Buffer.byteLength(data)).toBeLessThanOrEqual(64);
    expect(parseUnlinkCallback(data)).toEqual({ studentId: STUDENT });
  });

  it("кнопка «Отмена»", () => {
    expect(parseUnlinkCallback(unlinkCallbackData(null))).toEqual({ cancel: true });
  });

  it("подделанные данные отклоняются", () => {
    expect(parseUnlinkCallback("unlink:'; drop table students")).toBeNull();
    expect(parseUnlinkCallback("unlink:")).toBeNull();
    expect(parseUnlinkCallback(`lead:${STUDENT}:none`)).toBeNull();
  });
});

describe("заявки через Telegram (SPEC п. 7.3)", () => {
  it("chat_id менеджеров: запятые и пробелы, мусор и повторы отбрасываются", () => {
    expect(parseChatIds("123456, -100987654 123456")).toEqual([123456, -100987654]);
    expect(parseChatIds("abc, 12x, ,0")).toEqual([]);
    expect(parseChatIds(undefined)).toEqual([]);
  });

  it("телефон из контакта приводится к виду +998…", () => {
    expect(normalizePhone("998901234567")).toBe("+998901234567");
    expect(normalizePhone("+998 90 123-45-67")).toBe("+998901234567");
    expect(normalizePhone("")).toBe("");
  });

  it("имя из контакта", () => {
    expect(contactFullName(" Алишер ", "Каримов")).toBe("Алишер Каримов");
    expect(contactFullName("Алишер")).toBe("Алишер");
    expect(contactFullName("", undefined)).toBe("Без имени");
  });

  it("кнопка курса: укладывается в 64 байта и читается обратно", () => {
    const data = courseCallbackData(LEAD, COURSE);
    expect(new TextEncoder().encode(data).length).toBeLessThanOrEqual(64);
    expect(parseCourseCallback(data)).toEqual({ leadId: LEAD, coursePrefix: "a44f5e2e" });
    expect(parseCourseCallback(courseCallbackData(LEAD, null))).toEqual({ leadId: LEAD, coursePrefix: null });
  });

  it("подделанная кнопка отклоняется", () => {
    expect(parseCourseCallback("lead:not-a-uuid:a44f5e2e")).toBeNull();
    expect(parseCourseCallback(`lead:${LEAD}:'; drop`)).toBeNull();
    expect(parseCourseCallback(`other:${LEAD}:none`)).toBeNull();
  });

  it("уведомление менеджеру: все поля и экранирование HTML", () => {
    const text = leadNotificationText({
      fullName: "Алишер <b>",
      phone: "+998901234567",
      source: "Telegram-бот",
      courseName: "Python",
      telegramUsername: "alisher_k",
    });
    expect(text).toContain("Новая заявка");
    expect(text).toContain("Алишер &lt;b&gt;");
    expect(text).toContain("+998901234567");
    expect(text).toContain("Курс: Python");
    expect(text).toContain("@alisher_k");
    expect(leadNotificationText({ fullName: "А", phone: "1", source: "сайт" })).toContain("Курс: не выбран");
  });
});
