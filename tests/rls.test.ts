// Проверка RLS против реальной Supabase (SPEC п. 9).
// Запускается, только если заданы NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_ANON_KEY
// (берутся из .env.local) и выполнен `npm run seed`. Иначе тесты пропускаются.
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const DEMO_PASSWORD = "Demo12345!"; // демо-пароль из SPEC п. 10, не секрет
const enabled = Boolean(url && anonKey);

async function signedIn(email: string) {
  const client = createClient(url!, anonKey!, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
  if (error) throw new Error(`Не удалось войти как ${email}: ${error.message}`);
  return client;
}

describe.skipIf(!enabled)("RLS на реальной базе", () => {
  it("teacher: запрос к payments возвращает 0 строк", async () => {
    const teacher = await signedIn("teacher@educrm.demo");
    const { data, error } = await teacher.from("payments").select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });

  it("teacher: представление student_balances пустое", async () => {
    const teacher = await signedIn("teacher@educrm.demo");
    const { data } = await teacher.from("student_balances").select("student_id");
    expect(data ?? []).toHaveLength(0);
  });

  it("teacher: видит только свои группы", async () => {
    const teacher = await signedIn("teacher@educrm.demo");
    const { data: { user } } = await teacher.auth.getUser();
    const { data } = await teacher.from("groups").select("id, teacher_id");
    expect(data!.length).toBeGreaterThan(0);
    for (const g of data!) expect(g.teacher_id).toBe(user!.id);
  });

  it("teacher: не видит лиды", async () => {
    const teacher = await signedIn("teacher@educrm.demo");
    const { data } = await teacher.from("leads").select("id");
    expect(data ?? []).toHaveLength(0);
  });

  it("student: видит только себя в students", async () => {
    const student = await signedIn("student@educrm.demo");
    const { data } = await student.from("students").select("id");
    expect(data).toHaveLength(1);
  });

  it("student: видит только свои оплаты", async () => {
    const student = await signedIn("student@educrm.demo");
    const { data: me } = await student.from("students").select("id").single();
    const { data } = await student.from("payments").select("student_id");
    for (const p of data ?? []) expect(p.student_id).toBe(me!.id);
  });

  it("student: не может поменять себе роль", async () => {
    const student = await signedIn("student@educrm.demo");
    const { data: { user } } = await student.auth.getUser();
    await student.from("profiles").update({ role: "admin" }).eq("id", user!.id);
    const { data } = await student.from("profiles").select("role").eq("id", user!.id).single();
    expect(data!.role).toBe("student");
  });

  it("anon: ничего не видит", async () => {
    const anon = createClient(url!, anonKey!, { auth: { persistSession: false } });
    const { data } = await anon.from("students").select("id");
    expect(data ?? []).toHaveLength(0);
  });
});
