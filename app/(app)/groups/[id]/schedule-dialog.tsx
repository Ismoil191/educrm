"use client";

import { Input } from "@/components/ui/input";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect, type Option } from "@/components/form-select";
import { WEEKDAYS } from "@/lib/schedule";
import { addScheduleSlot } from "../actions";

export function ScheduleSlotDialog({ groupId, rooms }: { groupId: string; rooms: Option[] }) {
  return (
    <FormDialog
      title="Добавить занятие в расписание"
      description="Система не даст поставить две группы в одну аудиторию на пересекающееся время."
      triggerLabel="Добавить время"
      triggerSize="sm"
      action={addScheduleSlot}
    >
      <input type="hidden" name="group_id" value={groupId} />
      <div className="grid grid-cols-2 gap-4">
        <Field label="День недели">
          <FormSelect
            name="weekday"
            defaultValue="1"
            options={WEEKDAYS.slice(1).map((d, i) => ({ value: String(i + 1), label: d }))}
          />
        </Field>
        <Field label="Аудитория">
          <FormSelect name="room_id" options={rooms} required />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Начало" htmlFor="sl-start">
          <Input id="sl-start" name="start_time" type="time" defaultValue="10:00" required />
        </Field>
        <Field label="Конец" htmlFor="sl-end">
          <Input id="sl-end" name="end_time" type="time" defaultValue="12:00" required />
        </Field>
      </div>
    </FormDialog>
  );
}
