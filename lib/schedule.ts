// Проверка конфликтов аудиторий — SPEC п. 3.3.
// Чистая функция для понятного сообщения в форме и для тестов.
// Гарантия на уровне базы — триггер check_room_conflict.

export type Slot = {
  id?: string;
  groupId: string;
  groupName?: string;
  roomId: string;
  /** 1 = понедельник … 7 = воскресенье */
  weekday: number;
  /** 'HH:MM' или 'HH:MM:SS' */
  startTime: string;
  endTime: string;
  /** Период группы, 'YYYY-MM-DD' */
  groupStart: string;
  groupEnd: string;
};

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function slotsConflict(a: Slot, b: Slot): boolean {
  if (a.id && b.id && a.id === b.id) return false; // редактирование самого себя
  if (a.roomId !== b.roomId) return false;
  if (a.weekday !== b.weekday) return false;

  const timeOverlap =
    timeToMinutes(a.startTime) < timeToMinutes(b.endTime) &&
    timeToMinutes(b.startTime) < timeToMinutes(a.endTime);
  if (!timeOverlap) return false;

  const periodOverlap = a.groupStart <= b.groupEnd && b.groupStart <= a.groupEnd;
  return periodOverlap;
}

export function findRoomConflicts(newSlot: Slot, existingSlots: Slot[]): Slot[] {
  return existingSlots.filter((s) => slotsConflict(newSlot, s));
}

export const WEEKDAYS = [
  "",
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье",
] as const;

export const WEEKDAYS_SHORT = ["", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"] as const;
