"use client";

import { useRef, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";

/**
 * Форма, вызывающая server action. После ответа — toast «Сохранено» или понятная ошибка.
 */
export function ActionForm({
  action,
  children,
  onSuccess,
  className,
  resetOnSuccess = false,
}: {
  action: (form: FormData) => Promise<ActionResult>;
  children: ReactNode;
  onSuccess?: (result: ActionResult) => void;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(async () => {
          try {
            const res = await action(data);
            if (res.ok) {
              toast.success(res.message ?? "Сохранено");
              if (resetOnSuccess) ref.current?.reset();
              onSuccess?.(res);
            } else {
              toast.error(res.error);
            }
          } catch {
            toast.error("Не удалось выполнить действие. Попробуйте ещё раз");
          }
        });
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
    </form>
  );
}

export function SubmitButton({ children = "Сохранить", className }: { children?: ReactNode; className?: string }) {
  return (
    <Button type="submit" className={className}>
      {children}
    </Button>
  );
}

export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: ReactNode; hint?: string }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
