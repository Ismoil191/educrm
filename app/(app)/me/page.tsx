import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/common";
import { loadStudent, StudentProfile } from "@/components/student-profile";

// Кабинет студента: только свои данные (RLS: students.profile_id = auth.uid()).
export default async function MePage() {
  const user = await requireRole(["student"]);
  const supabase = await createClient();
  const { data: me } = await supabase.from("students").select("id").eq("profile_id", user.id).maybeSingle();
  const student = me ? await loadStudent(me.id) : null;

  return (
    <div>
      <PageHeader title="Мой кабинет" description={`Здравствуйте, ${user.fullName}!`} />
      {student ? (
        <StudentProfile student={student} viewerRole="student" isSelf />
      ) : (
        <Card>
          <CardContent>
            <EmptyState text="Ваш аккаунт ещё не связан с карточкой студента. Обратитесь к администратору." />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
