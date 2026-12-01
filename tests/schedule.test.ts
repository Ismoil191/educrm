import { describe, expect, it } from "vitest";
import { findRoomConflicts, slotsConflict, type Slot } from "@/lib/schedule";

const existing: Slot = {
  id: "slot-1",
  groupId: "g1",
  groupName: "AI-1",
  roomId: "room-1",
  weekday: 1,
  startTime: "10:00:00",
  endTime: "12:00:00",
  groupStart: "2025-09-01",
  groupEnd: "2026-02-28",
};

const candidate = (patch: Partial<Slot>): Slot => ({
  groupId: "g2",
  groupName: "PY-1",
  roomId: "room-1",
  weekday: 1,
  startTime: "10:00",
  endTime: "12:00",
  groupStart: "2025-10-01",
  groupEnd: "2026-03-31",
  ...patch,
});

describe("findRoomConflicts — кейсы SPEC п. 3.3", () => {
  it("полное совпадение → конфликт", () => {
    const res = findRoomConflicts(candidate({}), [existing]);
    expect(res).toHaveLength(1);
    expect(res[0].groupName).toBe("AI-1");
  });

  it("частичное пересечение → конфликт", () => {
    expect(slotsConflict(candidate({ startTime: "11:00", endTime: "13:00" }), existing)).toBe(true);
    expect(slotsConflict(candidate({ startTime: "09:00", endTime: "10:30" }), existing)).toBe(true);
    expect(slotsConflict(candidate({ startTime: "10:30", endTime: "11:30" }), existing)).toBe(true);
  });

  it("стык 10:00–12:00 и 12:00–14:00 → не конфликт", () => {
    expect(slotsConflict(candidate({ startTime: "12:00", endTime: "14:00" }), existing)).toBe(false);
    expect(slotsConflict(candidate({ startTime: "08:00", endTime: "10:00" }), existing)).toBe(false);
  });

  it("разные дни → не конфликт", () => {
    expect(slotsConflict(candidate({ weekday: 3 }), existing)).toBe(false);
  });

  it("разные аудитории → не конфликт", () => {
    expect(slotsConflict(candidate({ roomId: "room-2" }), existing)).toBe(false);
  });

  it("непересекающиеся периоды групп → не конфликт", () => {
    expect(
      slotsConflict(candidate({ groupStart: "2026-03-01", groupEnd: "2026-08-31" }), existing),
    ).toBe(false);
  });

  it("периоды касаются в один день → конфликт", () => {
    expect(
      slotsConflict(candidate({ groupStart: "2026-02-28", groupEnd: "2026-08-31" }), existing),
    ).toBe(true);
  });

  it("редактирование слота самого себя → не конфликт", () => {
    const edited = { ...existing, startTime: "10:30", endTime: "12:30" };
    expect(findRoomConflicts(edited, [existing])).toHaveLength(0);
  });

  it("возвращает только конфликтующие слоты", () => {
    const other: Slot = { ...existing, id: "slot-2", groupName: "EN-1", weekday: 2 };
    const res = findRoomConflicts(candidate({}), [existing, other]);
    expect(res.map((s) => s.id)).toEqual(["slot-1"]);
  });
});
