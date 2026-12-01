"use client";

import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect, type Option } from "@/components/form-select";
import { todayISO } from "@/lib/dates";
import { convertLead } from "../actions";

export function ConvertLeadDialog({ leadId, groups }: { leadId: string; groups: Option[] }) {
  const router = useRouter();
  return (
    <FormDialog
      title="Перевести в студенты"
      description="Будет создан студент, лид перейдёт на этап «Оплатил»."
      triggerLabel="Перевести в студенты"
      triggerIcon={false}
      submitLabel="Перевести"
      action={convertLead}
      onSuccess={(res) => res.ok && res.id && router.push(`/students/${res.id}`)}
    >
      <input type="hidden" name="lead_id" value={leadId} />
      <Field label="Добавить в группу">
        <FormSelect name="group_id" options={groups} placeholder="Позже" />
      </Field>
      <Field label="Дата вступления в группу" htmlFor="c-joined">
        <Input id="c-joined" name="joined_at" type="date" defaultValue={todayISO()} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Имя родителя" htmlFor="c-pn">
          <Input id="c-pn" name="parent_name" />
        </Field>
        <Field label="Телефон родителя" htmlFor="c-pp">
          <Input id="c-pp" name="parent_phone" />
        </Field>
      </div>
    </FormDialog>
  );
}
