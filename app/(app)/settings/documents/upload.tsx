"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field } from "@/components/action-form";

export function UploadDocument() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    try {
      const res = await fetch("/api/documents", { method: "POST", body: new FormData(e.currentTarget) });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Не удалось загрузить документ");
        return;
      }
      toast.success(`Документ загружен и проиндексирован: ${json.chunks} кусков`);
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Не удалось загрузить документ");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Upload /> Загрузить документ
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Загрузить документ</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="Название (показывается как источник)" htmlFor="doc-title">
            <Input id="doc-title" name="title" placeholder="Например: Курсы и цены 2026" />
          </Field>
          <Field label="Файл (PDF, TXT, MD, до 10 МБ)" htmlFor="doc-file">
            <Input id="doc-file" name="file" type="file" accept=".pdf,.txt,.md,text/plain,text/markdown,application/pdf" required />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Отмена
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Индексируем…" : "Загрузить"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
