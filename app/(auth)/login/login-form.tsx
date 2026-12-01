"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login, type LoginState } from "./actions";

const DEMO = ["admin", "manager", "teacher", "student"] as const;

export function LoginForm({ showDemo }: { showDemo: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});

  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@educrm.demo" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="password">Пароль</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
        {state.error && <p className="text-xs text-red-600">{state.error}</p>}
      </div>
      <Button type="submit" disabled={pending} className="h-9">
        {pending ? "Входим…" : "Войти"}
      </Button>

      {showDemo && (
        <div className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500">
          <p className="mb-2 font-medium text-slate-700">Демо-доступ (пароль Demo12345!)</p>
          <div className="flex flex-wrap gap-2">
            {DEMO.map((r) => (
              <button
                key={r}
                type="button"
                className="rounded-md bg-slate-100 px-2 py-1 hover:bg-indigo-50 hover:text-indigo-700"
                onClick={(e) => {
                  const form = (e.currentTarget as HTMLButtonElement).form!;
                  (form.elements.namedItem("email") as HTMLInputElement).value = `${r}@educrm.demo`;
                  (form.elements.namedItem("password") as HTMLInputElement).value = "Demo12345!";
                }}
              >
                {r}@educrm.demo
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
