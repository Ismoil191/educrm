"use client";

import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { saveStudent } from "./actions";

type Student = {
  id: string;
  full_name: string;
  phone: string | null;
  birth_date: string | null;
  parent_name: string | null;
  parent_phone: string | null;
};

export function StudentDialog({ student }: { student?: Student }) {
  const router = useRouter();
  return (
    <FormDialog
      title={student ? "Изменить студента" : "Новый студент"}
      triggerLabel={student ? "Изменить" : "Новый студент"}
      triggerVariant={student ? "outline" : "default"}
      action={saveStudent}
      onSuccess={(res) => !student && res.ok && res.id && router.push(`/students/${res.id}`)}
    >
      {student && <input type="hidden" name="id" value={student.id} />}
      <div className="grid grid-cols-2 gap-4">
        <Field label="Имя и фамилия" htmlFor="s-name">
          <Input id="s-name" name="full_name" defaultValue={student?.full_name} required />
        </Field>
        <Field label="Телефон" htmlFor="s-phone">
          <Input id="s-phone" name="phone" defaultValue={student?.phone ?? ""} />
        </Field>
      </div>
      <Field label="Дата рождения" htmlFor="s-bd">
        <Input id="s-bd" name="birth_date" type="date" defaultValue={student?.birth_date ?? ""} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Имя родителя" htmlFor="s-pn">
          <Input id="s-pn" name="parent_name" defaultValue={student?.parent_name ?? ""} />
        </Field>
        <Field label="Телефон родителя" htmlFor="s-pp">
          <Input id="s-pp" name="parent_phone" defaultValue={student?.parent_phone ?? ""} />
        </Field>
      </div>
    </FormDialog>
  );
}
