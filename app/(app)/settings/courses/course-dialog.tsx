"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { saveCourse } from "../actions";

type Course = {
  id: string;
  name: string;
  description: string | null;
  price_per_month: number;
  duration_months: number;
  is_active: boolean;
};

export function CourseDialog({ course }: { course?: Course }) {
  return (
    <FormDialog
      title={course ? "Изменить курс" : "Новый курс"}
      triggerLabel={course ? "Изменить" : "Новый курс"}
      triggerVariant={course ? "outline" : "default"}
      triggerSize={course ? "sm" : "default"}
      action={saveCourse}
    >
      {course && <input type="hidden" name="id" value={course.id} />}
      <Field label="Название" htmlFor="name">
        <Input id="name" name="name" defaultValue={course?.name} required />
      </Field>
      <Field label="Описание" htmlFor="description">
        <Textarea id="description" name="description" defaultValue={course?.description ?? ""} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Цена в месяц, сум" htmlFor="price">
          <Input id="price" name="price_per_month" type="number" min={1} step="1000" defaultValue={course?.price_per_month} required />
        </Field>
        <Field label="Длительность, мес." htmlFor="duration">
          <Input id="duration" name="duration_months" type="number" min={1} step={1} defaultValue={course?.duration_months} required />
        </Field>
      </div>
      <Field label="Статус">
        <FormSelect
          name="is_active"
          defaultValue={course?.is_active === false ? "false" : "true"}
          options={[
            { value: "true", label: "Активен" },
            { value: "false", label: "Архив" },
          ]}
        />
      </Field>
    </FormDialog>
  );
}
