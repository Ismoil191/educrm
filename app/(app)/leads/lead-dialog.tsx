"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect, type Option } from "@/components/form-select";
import { LEAD_STATUSES, LEAD_STATUS_LABELS } from "@/lib/format";
import { saveLead } from "./actions";

export type Lead = {
  id: string;
  full_name: string;
  phone: string | null;
  source: string | null;
  course_id: string | null;
  status: string;
  notes: string | null;
  trial_date: string | null;
};

export const SOURCES = ["instagram", "telegram", "сайт", "рекомендация", "звонок", "другое"];

export function LeadDialog({ lead, courses }: { lead?: Lead; courses: Option[] }) {
  const sources = [...new Set([...SOURCES, ...(lead?.source ? [lead.source] : [])])].map((s) => ({ value: s, label: s }));
  return (
    <FormDialog
      title={lead ? "Изменить лид" : "Новый лид"}
      triggerLabel={lead ? "Изменить" : "Новый лид"}
      triggerVariant={lead ? "outline" : "default"}
      triggerSize={lead ? "sm" : "default"}
      action={saveLead}
    >
      {lead && <input type="hidden" name="id" value={lead.id} />}
      <div className="grid grid-cols-2 gap-4">
        <Field label="Имя и фамилия" htmlFor="l-name">
          <Input id="l-name" name="full_name" defaultValue={lead?.full_name} required />
        </Field>
        <Field label="Телефон" htmlFor="l-phone">
          <Input id="l-phone" name="phone" defaultValue={lead?.phone ?? ""} placeholder="+998 90 123 45 67" required />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Источник">
          <FormSelect name="source" options={sources} defaultValue={lead?.source ?? "instagram"} />
        </Field>
        <Field label="Желаемый курс">
          <FormSelect name="course_id" options={courses} defaultValue={lead?.course_id} placeholder="Не выбран" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Этап">
          <FormSelect
            name="status"
            options={LEAD_STATUSES.map((s) => ({ value: s, label: LEAD_STATUS_LABELS[s] }))}
            defaultValue={lead?.status ?? "new"}
          />
        </Field>
        <Field label="Дата пробного урока" htmlFor="l-trial">
          <Input id="l-trial" name="trial_date" type="date" defaultValue={lead?.trial_date ?? ""} />
        </Field>
      </div>
      <Field label="Комментарий" htmlFor="l-notes">
        <Textarea id="l-notes" name="notes" defaultValue={lead?.notes ?? ""} />
      </Field>
    </FormDialog>
  );
}
