"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string };

/** Select из shadcn/ui, который отправляет значение в форму через name. */
export function FormSelect({
  name,
  options,
  defaultValue,
  value,
  onValueChange,
  placeholder = "Выберите…",
  required,
  className,
  id,
}: {
  name?: string;
  options: Option[];
  defaultValue?: string | null;
  value?: string | null;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  id?: string;
}) {
  const items = options.map((o) => ({ value: o.value, label: o.label }));
  return (
    <Select
      name={name}
      items={items}
      defaultValue={value === undefined ? (defaultValue ?? null) : undefined}
      value={value === undefined ? undefined : value}
      onValueChange={(v) => onValueChange?.((v as string | null) ?? "")}
      required={required}
    >
      <SelectTrigger id={id} className={cn("w-full", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
