"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect, type Option } from "@/components/form-select";
import { GROUP_STATUS_LABELS } from "@/lib/format";
import { courseEndDate } from "@/lib/dates";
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

/** Курс в списке: длительность нужна, чтобы посчитать дату окончания. */
export type CourseOption = Option & { months: number };

/**
 * Курс и даты. Дата окончания заполняется сама: начало + длительность курса − 1 день.
 * Пересчитывается при смене курса или даты начала; вручную её можно поправить.
 * Состояние живёт внутри диалога, поэтому при каждом открытии сбрасывается.
 */
function CourseAndDates({ group, courses }: { group?: Group; courses: CourseOption[] }) {
  const [courseId, setCourseId] = useState(group?.course_id ?? "");
  const [start, setStart] = useState(group?.start_date ?? "");
  const [end, setEnd] = useState(group?.end_date ?? "");
  const course = courses.find((c) => c.value === courseId);

  function recalc(nextCourseId: string, nextStart: string) {
    const months = courses.find((c) => c.value === nextCourseId)?.months ?? 0;
    const e = courseEndDate(nextStart, months);
    if (e) setEnd(e);
  }

  return (
    <>
      <Field label="Курс">
        <FormSelect
          name="course_id"
          options={courses}
          value={courseId || null}
          onValueChange={(v) => {
            setCourseId(v);
            recalc(v, start);
          }}
          required
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Дата начала" htmlFor="g-start">
          <Input
            id="g-start"
            name="start_date"
            type="date"
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              recalc(courseId, e.target.value);
            }}
            required
          />
        </Field>
        <Field
          label="Дата окончания"
          htmlFor="g-end"
          hint={course ? `Курс «${course.label}» — ${course.months} мес., считается автоматически` : undefined}
        >
          <Input id="g-end" name="end_date" type="date" value={end} onChange={(e) => setEnd(e.target.value)} required />
        </Field>
      </div>
    </>
  );
}

export function GroupDialog({ group, courses, teachers }: { group?: Group; courses: CourseOption[]; teachers: Option[] }) {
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
      <div className="grid grid-cols-2 gap-4">
        <Field label="Название" htmlFor="g-name" hint="Например: AI-1, PY-2">
          <Input id="g-name" name="name" defaultValue={group?.name} required />
        </Field>
        <Field label="Преподаватель">
          <FormSelect name="teacher_id" options={teachers} defaultValue={group?.teacher_id} placeholder="Не назначен" />
        </Field>
      </div>
      <CourseAndDates group={group} courses={courses} />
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
