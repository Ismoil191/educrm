"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AttendanceBadge, EmptyState } from "@/components/common";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { saveAttendance } from "../actions";

type Status = "present" | "absent" | "late";
export type LessonData = { date: string; topic: string | null; marks: Record<string, Status> };

const BUTTONS: { status: Status; label: string; on: string }[] = [
  { status: "present", label: "✓ Был", on: "bg-green-600 text-white border-green-600 hover:bg-green-600" },
  { status: "absent", label: "✕ Не был", on: "bg-red-600 text-white border-red-600 hover:bg-red-600" },
  { status: "late", label: "⏱ Опоздал", on: "bg-amber-500 text-white border-amber-500 hover:bg-amber-500" },
];

export function AttendanceEditor({
  groupId,
  students,
  lessons,
  defaultDate,
  canEdit,
}: {
  groupId: string;
  students: { id: string; name: string }[];
  lessons: LessonData[];
  defaultDate: string;
  canEdit: boolean;
}) {
  const byDate = useMemo(() => new Map(lessons.map((l) => [l.date, l])), [lessons]);
  const [date, setDate] = useState(defaultDate);
  const [topic, setTopic] = useState(byDate.get(defaultDate)?.topic ?? "");
  const [marks, setMarks] = useState<Record<string, Status>>(byDate.get(defaultDate)?.marks ?? {});
  const [pending, start] = useTransition();
  const router = useRouter();

  function changeDate(d: string) {
    setDate(d);
    setTopic(byDate.get(d)?.topic ?? "");
    setMarks(byDate.get(d)?.marks ?? {});
  }

  function save() {
    start(async () => {
      const res = await saveAttendance({
        groupId,
        lessonDate: date,
        topic,
        marks: Object.entries(marks).map(([studentId, status]) => ({ studentId, status })),
      });
      if (res.ok) {
        toast.success(res.message ?? "Сохранено");
        router.refresh();
      } else toast.error(res.error);
    });
  }

  const history = lessons.slice(0, 8);

  if (!students.length) return <EmptyState text="В группе пока нет студентов" />;

  return (
    <div className="grid gap-6">
      {canEdit && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1.5">
              <label htmlFor="lesson-date" className="text-sm font-medium">
                Дата занятия
              </label>
              <Input id="lesson-date" type="date" value={date} onChange={(e) => changeDate(e.target.value)} className="w-44" />
            </div>
            <div className="grid flex-1 gap-1.5">
              <label htmlFor="lesson-topic" className="text-sm font-medium">
                Тема (необязательно)
              </label>
              <Input id="lesson-topic" value={topic} onChange={(e) => setTopic(e.target.value)} />
            </div>
            <Button
              variant="outline"
              onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.id, "present" as Status])))}
            >
              Все были
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Студент</TableHead>
                <TableHead className="text-right">Отметка за {formatDate(date)}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {BUTTONS.map((b) => (
                        <Button
                          key={b.status}
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-pressed={marks[s.id] === b.status}
                          className={cn(marks[s.id] === b.status && b.on)}
                          onClick={() => setMarks((m) => ({ ...m, [s.id]: b.status }))}
                        >
                          {b.label}
                        </Button>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex justify-end">
            <Button onClick={save} disabled={pending || Object.keys(marks).length === 0}>
              {pending ? "Сохраняем…" : "Сохранить посещаемость"}
            </Button>
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-2 text-sm font-medium text-slate-700">История (последние занятия)</h3>
        {!history.length ? (
          <p className="text-sm text-slate-500">Отметок пока нет</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Студент</TableHead>
                  {history.map((l) => (
                    <TableHead key={l.date} className="text-center">
                      <button type="button" className="hover:text-indigo-600" onClick={() => canEdit && changeDate(l.date)}>
                        {formatDate(l.date).slice(0, 5)}
                      </button>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.name}</TableCell>
                    {history.map((l) => (
                      <TableCell key={l.date} className="text-center">
                        {l.marks[s.id] ? <AttendanceBadge status={l.marks[s.id]} /> : <span className="text-slate-300">—</span>}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
