"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect, type Option } from "@/components/form-select";
import { submitPublicLead } from "./actions";

export function PublicLeadForm({ courses }: { courses: Option[] }) {
  const [sent, setSent] = useState(false);
  if (sent) {
    return (
      <p className="flex items-center justify-center gap-2 text-sm text-green-600">
        <CheckCircle2 className="size-4" /> Заявка отправлена — менеджер свяжется с вами.
      </p>
    );
  }
  return (
    <div className="flex justify-center">
      <FormDialog
        title="Оставить заявку"
        description="Менеджер перезвонит и ответит на все вопросы."
        triggerLabel="Оставить заявку"
        triggerIcon={false}
        submitLabel="Отправить"
        action={submitPublicLead}
        onSuccess={() => setSent(true)}
      >
        <Field label="Имя" htmlFor="pl-name">
          <Input id="pl-name" name="full_name" required maxLength={100} />
        </Field>
        <Field label="Телефон" htmlFor="pl-phone">
          <Input id="pl-phone" name="phone" type="tel" required maxLength={30} placeholder="+998 90 123 45 67" />
        </Field>
        <Field label="Интересующий курс">
          <FormSelect name="course_id" options={courses} placeholder="Пока не знаю" />
        </Field>
      </FormDialog>
    </div>
  );
}
