import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isRole, type Role } from "@/lib/permissions";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
};

/** Текущий пользователь с ролью из таблицы profiles (или null). Кэшируется на запрос. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();
  if (!profile || !isRole(profile.role)) return null;
  return {
    id: user.id,
    email: user.email ?? "",
    fullName: profile.full_name || user.email || "",
    role: profile.role,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Для страниц: при чужой роли — страница «Нет доступа». */
export async function requireRole(roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/forbidden");
  return user;
}

export class AccessError extends Error {
  constructor(message = "У вас нет доступа к этому действию") {
    super(message);
  }
}

/** Для server actions и API: бросает ошибку, а не редиректит. */
export async function assertRole(roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user || !roles.includes(user.role)) throw new AccessError();
  return user;
}
