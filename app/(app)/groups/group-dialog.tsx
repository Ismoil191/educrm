"use client";

import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect, type Option } from "@/components/form-select";
import { GROUP_STATUS_LABELS } from "@/lib/format";
import { saveGroup } from "./actions";

type Group = {
  id: string;
  name: string;
  course_id: string;
  teacher_id: string | null;
  start_date: string;
  end_date: string;
  status: string;
};

export function GroupDialog({ group, courses, teachers }: { group?: Group; courses: Option[]; teachers: Option[] }) {
  const router = useRouter();
  return (
    <FormDialog
      title={group ? "Изменить группу" : "Новая группа"}
      triggerLabel={group ? "Изменить" : "Новая группа"}
      triggerVariant={group ? "outline" : "default"}
      action={saveGroup}
      onSuccess={(res) => !group && res.ok && res.id && router.push(`/groups/${res.id}`)}
    >
      {group && <input type="hidden" name="id" value={group.id} />}
      <Field label="Название" htmlFor="g-name" hint="Например: AI-1, PY-2">
        <Input id="g-name" name="name" defaultValue={group?.name} required />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Курс">
          <FormSelect name="course_id" options={courses} defaultValue={group?.course_id} required />
        </Field>
        <Field label="Преподаватель">
          <FormSelect name="teacher_id" options={teachers} defaultValue={group?.teacher_id} placeholder="Не назначен" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Дата начала" htmlFor="g-start">
          <Input id="g-start" name="start_date" type="date" defaultValue={group?.start_date} required />
        </Field>
        <Field label="Дата окончания" htmlFor="g-end">
          <Input id="g-end" name="end_date" type="date" defaultValue={group?.end_date} required />
        </Field>
      </div>
      <Field label="Статус">
        <FormSelect
          name="status"
          defaultValue={group?.status ?? "planned"}
          options={Object.entries(GROUP_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
        />
      </Field>
    </FormDialog>
  );
}
