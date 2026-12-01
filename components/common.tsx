import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format";
import { LEAD_STATUS_CLASSES, LEAD_STATUS_LABELS, type LeadStatus } from "@/lib/format";

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}

export function EmptyState({ text = "Пока нет данных", action }: { text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <Inbox className="size-10 text-slate-300" />
      <p className="text-sm text-slate-500">{text}</p>
      {action}
    </div>
  );
}

export function Money({ value, debt = false, className }: { value: number | string | null; debt?: boolean; className?: string }) {
  const n = Number(value ?? 0);
  return (
    <span className={cn("tabular-nums whitespace-nowrap", debt && n > 0 && "font-medium text-red-600", className)}>
      {formatMoney(n)}
    </span>
  );
}

export function LeadStatusBadge({ status }: { status: string }) {
  const s = status as LeadStatus;
  return (
    <Badge className={cn("border-0", LEAD_STATUS_CLASSES[s] ?? "bg-slate-100 text-slate-700")}>
      {LEAD_STATUS_LABELS[s] ?? status}
    </Badge>
  );
}

const ATTENDANCE_CLASSES: Record<string, string> = {
  present: "bg-green-100 text-green-700",
  absent: "bg-red-100 text-red-700",
  late: "bg-amber-100 text-amber-700",
};
const ATTENDANCE_TEXT: Record<string, string> = { present: "✓ Был", absent: "✕ Не был", late: "⏱ Опоздал" };

export function AttendanceBadge({ status }: { status: string }) {
  return <Badge className={cn("border-0", ATTENDANCE_CLASSES[status])}>{ATTENDANCE_TEXT[status] ?? status}</Badge>;
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-red-600">{message}</p>;
}
