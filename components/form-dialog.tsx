"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ActionForm } from "@/components/action-form";
import type { ActionResult } from "@/lib/actions";

/** Короткая форма в диалоге (DESIGN п. 5): «Отмена» (outline) и «Сохранить» (основная). */
export function FormDialog({
  title,
  description,
  triggerLabel,
  triggerVariant = "default",
  triggerSize = "default",
  triggerIcon = true,
  action,
  children,
  submitLabel = "Сохранить",
  onSuccess,
}: {
  title: string;
  description?: string;
  triggerLabel: ReactNode;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  triggerSize?: "default" | "sm" | "xs";
  triggerIcon?: boolean;
  action: (form: FormData) => Promise<ActionResult>;
  children: ReactNode;
  submitLabel?: string;
  onSuccess?: (res: ActionResult) => void;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant={triggerVariant} size={triggerSize} />}>
        {triggerIcon && triggerVariant === "default" && <Plus />}
        {triggerLabel}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <ActionForm
          action={action}
          className="grid gap-4"
          onSuccess={(res) => {
            setOpen(false);
            router.refresh();
            onSuccess?.(res);
          }}
        >
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Отмена
            </Button>
            <Button type="submit">{submitLabel}</Button>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
