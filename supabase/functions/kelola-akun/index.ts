// Edge Function: manajemen akun (khusus admin).
// Aksi: create, bulk_create, update_role, set_active, reset_password, delete
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const ROLES = ["admin", "guru", "siswa"];
const STATUS = ["aktif", "lulus", "pindah", "keluar", "cuti"];
const clean = (v: unknown) => (typeof v === "string" ? v.trim() || null : v ?? null);

const LOGIN_DOMAIN = "akun.sekolah.sch.id";

type Account = {
  username?: string; password: string; full_name: string; role: string; phone?: string;
  teacher?: { nip?: string; gender?: string; specialization?: string };
  student?: { nis?: string; nisn?: string; department_id?: string; class_id?: string; entry_year?: number; gender?: string; status?: string };
};

async function createAccount(admin: SupabaseClient, a: Account) {
  if (!ROLES.includes(a.role)) throw new Error("Role tidak valid.");
  if (!a.full_name) throw new Error("Nama wajib diisi.");
  // Login: admin = username, guru = NIP, siswa = NIS
  const login = String(a.role === "admin" ? a.username ?? "" : a.role === "guru" ? a.teacher?.nip ?? "" : a.student?.nis ?? "").trim();
  const label = a.role === "admin" ? "Username" : a.role === "guru" ? "NIP" : "NIS";
  if (!login) throw new Error(`${label} wajib diisi (dipakai untuk login).`);
  if (!/^[A-Za-z0-9._-]+$/.test(login)) throw new Error(`${label} hanya boleh huruf, angka, titik, garis bawah, atau tanda hubung.`);
  const email = `${login.toLowerCase()}@${LOGIN_DOMAIN}`;
  if (!a.password || String(a.password).length < 8) throw new Error("Password minimal 8 karakter.");

  const { data, error } = await admin.auth.admin.createUser({
    email, password: a.password, email_confirm: true,
    user_metadata: { full_name: a.full_name },
    app_metadata: { role: a.role },
  });
  if (error) throw new Error(error.message.includes("already") ? `${label} ${login} sudah terdaftar.` : error.message);
  const id = data.user.id;

  try {
    // app_metadata diterapkan setelah trigger profil berjalan, jadi role ditetapkan ulang di sini
    const { error: ep } = await admin.from("profiles")
      .update({ full_name: a.full_name, phone: clean(a.phone), login_id: login, role: a.role, must_change_password: true }).eq("id", id);
    if (ep) throw ep;
    if (a.role !== "siswa") await admin.from("students").delete().eq("profile_id", id);
    if (a.role !== "guru") await admin.from("teachers").delete().eq("profile_id", id);
    if (a.role === "guru") {
      const t: NonNullable<Account["teacher"]> = a.teacher ?? {};
      const { error: e } = await admin.from("teachers").upsert({
        profile_id: id, nip: clean(t.nip), gender: clean(t.gender), specialization: clean(t.specialization),
      }, { onConflict: "profile_id" });
      if (e) throw e;
    }
    if (a.role === "siswa" && a.student) {
      const s = a.student;
      let dept = clean(s.department_id);
      if (s.class_id) {
        const { data: c } = await admin.from("classes").select("department_id").eq("id", s.class_id).single();
        if (!c) throw new Error("Kelas tidak ditemukan.");
        dept = c.department_id;
      }
      const { error: e } = await admin.from("students").upsert({
        profile_id: id, nis: clean(s.nis), nisn: clean(s.nisn), department_id: dept, current_class_id: clean(s.class_id),
        entry_year: s.entry_year ? Number(s.entry_year) : null, gender: clean(s.gender),
        status: STATUS.includes(String(s.status)) ? s.status : "aktif",
      }, { onConflict: "profile_id" });
      if (e) throw e;
      if (s.class_id) {
        const { error: e2 } = await admin.from("class_members").insert({ class_id: s.class_id, student_id: id });
        if (e2) throw e2;
      }
    }
  } catch (e) {
    // Gagal melengkapi data: batalkan akun agar tidak setengah jadi
    await admin.auth.admin.deleteUser(id);
    const msg = (e as { message?: string }).message ?? String(e);
    throw new Error(msg.includes("duplicate") ? "NIS/NISN/NIP sudah dipakai." : msg);
  }
  return id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Metode tidak didukung" }, 405);

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: { user }, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !user) return json({ error: "Sesi tidak valid, silakan login ulang." }, 401);
    const { data: me } = await admin.from("profiles").select("role, is_active").eq("id", user.id).single();
    if (me?.role !== "admin" || !me.is_active) return json({ error: "Hanya admin yang dapat mengelola akun." }, 403);

    const log = (action: string, entity_id: string | null, description: string) =>
      admin.from("activity_logs").insert({ actor_id: user.id, action, entity: "user", entity_id, description });
    const body = await req.json();

    switch (body.action) {
      case "create": {
        const id = await createAccount(admin, body.account);
        await log("create", id, `Membuat akun ${body.account.role} ${body.account.full_name}`);
        return json({ id });
      }

      case "bulk_create": {
        const rows: Account[] = Array.isArray(body.accounts) ? body.accounts.slice(0, 500) : [];
        const results = [];
        for (const a of rows) {
          try {
            const id = await createAccount(admin, a);
            results.push({ login: a.role === "siswa" ? a.student?.nis : a.role === "guru" ? a.teacher?.nip : a.username, ok: true, id });
          } catch (e) {
            results.push({ login: a.role === "siswa" ? a.student?.nis : a.role === "guru" ? a.teacher?.nip : a.username, ok: false, error: (e as Error).message });
          }
        }
        const ok = results.filter((r) => r.ok).length;
        await log("import", null, `Mengimpor ${ok} dari ${rows.length} akun`);
        return json({ results });
      }

      case "update_role": {
        const { id, role } = body;
        if (!ROLES.includes(role)) return json({ error: "Role tidak valid." }, 400);
        if (id === user.id) return json({ error: "Tidak bisa mengubah role akun sendiri." }, 400);
        const { error } = await admin.from("profiles").update({ role }).eq("id", id);
        if (error) return json({ error: error.message }, 400);
        await admin.auth.admin.updateUserById(id, { app_metadata: { role } });
        if (role === "guru") await admin.from("teachers").upsert({ profile_id: id }, { onConflict: "profile_id", ignoreDuplicates: true });
        if (role === "siswa") await admin.from("students").upsert({ profile_id: id }, { onConflict: "profile_id", ignoreDuplicates: true });
        await log("update_role", id, `Mengubah role pengguna menjadi ${role}`);
        return json({ ok: true });
      }

      case "set_active": {
        const { id, active } = body;
        if (id === user.id) return json({ error: "Tidak bisa menonaktifkan akun sendiri." }, 400);
        const { error } = await admin.from("profiles").update({ is_active: !!active }).eq("id", id);
        if (error) return json({ error: error.message }, 400);
        const { error: e2 } = await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
        if (e2) return json({ error: e2.message }, 400);
        await log(active ? "activate" : "deactivate", id, `${active ? "Mengaktifkan" : "Menonaktifkan"} akun`);
        return json({ ok: true });
      }

      case "reset_password": {
        if (!body.id || !body.password || String(body.password).length < 8)
          return json({ error: "Password minimal 8 karakter." }, 400);
        const { error } = await admin.auth.admin.updateUserById(body.id, { password: body.password });
        if (error) return json({ error: error.message }, 400);
        // Password dari admin bersifat sementara: pengguna wajib menggantinya saat login berikutnya
        await admin.from("profiles").update({ must_change_password: true }).eq("id", body.id);
        await log("reset_password", body.id, "Mengatur ulang password akun");
        return json({ ok: true });
      }

      case "delete": {
        if (!body.id) return json({ error: "ID wajib diisi." }, 400);
        if (body.id === user.id) return json({ error: "Tidak bisa menghapus akun sendiri." }, 400);
        const { error } = await admin.auth.admin.deleteUser(body.id);
        if (error) return json({ error: error.message }, 400);
        await log("delete", null, "Menghapus akun pengguna");
        return json({ ok: true });
      }

      default:
        return json({ error: "Aksi tidak dikenal." }, 400);
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
