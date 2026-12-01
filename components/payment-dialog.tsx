"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { todayISO } from "@/lib/dates";
import { addPayment } from "@/app/(app)/payments/actions";

/** Пары «студент — группа», за которые можно принять оплату. */
export type Enrollment = { studentId: string; studentName: string; groupId: string; groupName: string };

export function PaymentDialog({
  enrollments,
  defaultStudentId,
  triggerVariant = "default",
}: {
  enrollments: Enrollment[];
  defaultStudentId?: string;
  triggerVariant?: "default" | "outline";
}) {
  const [studentId, setStudentId] = useState(defaultStudentId ?? "");
  const students = useMemo(() => {
    const m = new Map<string, string>();
    enrollments.forEach((e) => m.set(e.studentId, e.studentName));
    return [...m].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "ru"));
  }, [enrollments]);
  const groups = enrollments
    .filter((e) => e.studentId === studentId)
    .map((e) => ({ value: e.groupId, label: e.groupName }));

  return (
    <FormDialog title="Внести оплату" triggerLabel="Внести оплату" triggerVariant={triggerVariant} action={addPayment}>
      <Field label="Студент">
        {defaultStudentId ? (
          <>
            <input type="hidden" name="student_id" value={defaultStudentId} />
            <Input value={students.find((s) => s.value === defaultStudentId)?.label ?? ""} disabled />
          </>
        ) : (
          <FormSelect name="student_id" options={students} value={studentId} onValueChange={setStudentId} required />
        )}
      </Field>
      <Field label="Группа">
        <FormSelect
          key={studentId}
          name="group_id"
          options={groups}
          defaultValue={groups.length === 1 ? groups[0].value : undefined}
          placeholder={studentId ? "Выберите группу" : "Сначала выберите студента"}
          required
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Сумма, сум" htmlFor="p-amount">
          <Input id="p-amount" name="amount" type="number" min={1} step="1000" required />
        </Field>
        <Field label="Дата" htmlFor="p-date">
          <Input id="p-date" name="paid_at" type="date" defaultValue={todayISO()} required />
        </Field>
      </div>
      <Field label="Способ">
        <FormSelect
          name="method"
          defaultValue="cash"
          options={[
            { value: "cash", label: "Наличные" },
            { value: "card", label: "Карта" },
            { value: "transfer", label: "Перевод" },
          ]}
        />
      </Field>
      <Field label="Комментарий" htmlFor="p-comment">
        <Textarea id="p-comment" name="comment" />
      </Field>
    </FormDialog>
  );
}
