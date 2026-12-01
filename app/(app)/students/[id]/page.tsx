import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/common";
import { ConfirmButton } from "@/components/confirm-button";
import { PaymentDialog } from "@/components/payment-dialog";
import { loadStudent, StudentProfile } from "@/components/student-profile";
import { can } from "@/lib/permissions";
import { StudentDialog } from "../student-dialog";
import { AddToGroupDialog, GroupMembershipButton } from "./group-controls";
import { deleteStudent } from "../actions";

export default async function StudentPage({ params }: PageProps<"/students/[id]">) {
  // Преподаватель может открыть карточку только своего студента — остальное режет RLS (вернётся 404)
  const user = await requireRole(["admin", "manager", "teacher"]);
  const { id } = await params;
  const student = await loadStudent(id);
  if (!student) notFound();

  const isStaff = can.manageStudents(user.role);
  let groupOptions: { value: string; label: string }[] = [];
  if (isStaff) {
    const supabase = await createClient();
    const { data: groups } = await supabase.from("groups").select("id, name").neq("status", "finished").order("name");
    groupOptions = (groups ?? []).map((g) => ({ value: g.id, label: g.name }));
  }
  const enrollments = student.group_students
    .filter((gs) => gs.groups)
    .map((gs) => ({ studentId: student.id, studentName: student.full_name, groupId: gs.group_id, groupName: gs.groups!.name }));

  return (
    <div>
      {isStaff && (
        <Link href="/students" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeft className="size-4" /> Все студенты
        </Link>
      )}
      <PageHeader
        title={student.full_name}
        action={
          isStaff && (
            <>
              <StudentDialog student={student as never} />
              <AddToGroupDialog studentId={student.id} groups={groupOptions} />
              {enrollments.length > 0 && <PaymentDialog enrollments={enrollments} defaultStudentId={student.id} />}
            </>
          )
        }
      />
      <StudentProfile
        student={student}
        viewerRole={user.role}
        groupActions={
          isStaff
            ? (groupId, status) => <GroupMembershipButton groupId={groupId} studentId={student.id} status={status} />
            : undefined
        }
      />
      {isStaff && (
        <div className="mt-6">
          <ConfirmButton
            action={deleteStudent.bind(null, student.id)}
            redirectTo="/students"
            title="Удалить студента?"
            description="Будут удалены его оплаты и посещаемость. Это действие нельзя отменить."
          >
            Удалить студента
          </ConfirmButton>
        </div>
      )}
    </div>
  );
}
