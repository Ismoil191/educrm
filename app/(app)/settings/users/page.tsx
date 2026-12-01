import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { FormSelect } from "@/components/form-select";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/permissions";
import { formatDate } from "@/lib/format";
import { changeUserRole, createUser } from "../actions";

const roleOptions = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

export default async function UsersPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const [{ data: users }, { data: freeStudents }] = await Promise.all([
    supabase.from("profiles").select("*").order("role").order("full_name"),
    supabase.from("students").select("id, full_name").is("profile_id", null).order("full_name"),
  ]);

  const studentOptions = (freeStudents ?? []).map((s) => ({ value: s.id, label: s.full_name }));

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium">Пользователи</h2>
            <p className="text-xs text-slate-500">Сотрудники и студенты, у которых есть вход в систему</p>
          </div>
          <FormDialog title="Новый пользователь" triggerLabel="Новый пользователь" action={createUser}>
            <Field label="Имя и фамилия" htmlFor="u-name">
              <Input id="u-name" name="full_name" required />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Email" htmlFor="u-email">
                <Input id="u-email" name="email" type="email" required />
              </Field>
              <Field label="Телефон" htmlFor="u-phone">
                <Input id="u-phone" name="phone" placeholder="+998 90 123 45 67" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Роль">
                <FormSelect name="role" options={roleOptions} defaultValue="teacher" required />
              </Field>
              <Field label="Временный пароль" htmlFor="u-pass" hint="Минимум 8 символов">
                <Input id="u-pass" name="password" type="text" minLength={8} required />
              </Field>
            </div>
            <Field label="Связать со студентом (для роли «Студент»)">
              <FormSelect name="student_id" options={studentOptions} placeholder="Не связывать" />
            </Field>
          </FormDialog>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Имя</TableHead>
              <TableHead>Телефон</TableHead>
              <TableHead>Роль</TableHead>
              <TableHead>Создан</TableHead>
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {(users ?? []).map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.full_name || "—"}</TableCell>
                <TableCell>{u.phone ?? "—"}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{ROLE_LABELS[u.role as Role]}</Badge>
                </TableCell>
                <TableCell>{formatDate(u.created_at)}</TableCell>
                <TableCell className="text-right">
                  <FormDialog title="Изменить пользователя" triggerLabel="Изменить" triggerVariant="outline" triggerSize="sm" action={changeUserRole}>
                    <input type="hidden" name="id" value={u.id} />
                    <Field label="Имя и фамилия" htmlFor={`n-${u.id}`}>
                      <Input id={`n-${u.id}`} name="full_name" defaultValue={u.full_name} />
                    </Field>
                    <Field label="Роль">
                      <FormSelect name="role" options={roleOptions} defaultValue={u.role} />
                    </Field>
                  </FormDialog>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
