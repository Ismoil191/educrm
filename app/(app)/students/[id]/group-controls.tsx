"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect, type Option } from "@/components/form-select";
import { todayISO } from "@/lib/dates";
import { addStudentToGroup, setGroupStudentStatus } from "../actions";

export function AddToGroupDialog({ studentId, groups }: { studentId: string; groups: Option[] }) {
  return (
    <FormDialog title="Добавить в группу" triggerLabel="В группу" triggerVariant="outline" action={addStudentToGroup}>
      <input type="hidden" name="student_id" value={studentId} />
      <Field label="Группа">
        <FormSelect name="group_id" options={groups} required />
      </Field>
      <Field label="Дата вступления" htmlFor="g-joined" hint="С этого месяца начинает начисляться оплата">
        <Input id="g-joined" name="joined_at" type="date" defaultValue={todayISO()} />
      </Field>
    </FormDialog>
  );
}

export function GroupMembershipButton({ groupId, studentId, status }: { groupId: string; studentId: string; status: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const next = status === "active" ? "left" : "active";
  return (
    <Button
      variant="ghost"
      size="xs"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await setGroupStudentStatus(groupId, studentId, next);
          if (res.ok) {
            toast.success(res.message ?? "Сохранено");
            router.refresh();
          } else toast.error(res.error);
        })
      }
    >
      {status === "active" ? "Выбыл" : "Вернуть"}
    </Button>
  );
}
