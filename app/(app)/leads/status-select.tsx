"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormSelect } from "@/components/form-select";
import { LEAD_STATUSES, LEAD_STATUS_LABELS } from "@/lib/format";
import { updateLeadStatus } from "./actions";

export function LeadStatusSelect({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className={pending ? "opacity-60" : undefined} onClick={(e) => e.stopPropagation()}>
      <FormSelect
        value={status}
        className="h-7 text-xs"
        options={LEAD_STATUSES.map((s) => ({ value: s, label: LEAD_STATUS_LABELS[s] }))}
        onValueChange={(v) =>
          start(async () => {
            if (!v || v === status) return;
            const res = await updateLeadStatus(id, v);
            if (res.ok) {
              toast.success(res.message ?? "Сохранено");
              router.refresh();
            } else toast.error(res.error);
          })
        }
      />
    </div>
  );
}
