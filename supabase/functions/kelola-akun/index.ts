// Edge Function: kelola akun (khusus admin) — buat akun, reset password, hapus akun.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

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

    const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).single();
    if (me?.role !== "admin") return json({ error: "Hanya admin yang dapat mengelola akun." }, 403);

    const body = await req.json();

    if (body.action === "create") {
      const { email, password, nama_lengkap, role, nisn_atau_nip, kelas_id } = body;
      if (!email || !nama_lengkap) return json({ error: "Email dan nama wajib diisi." }, 400);
      if (!["admin", "guru", "murid"].includes(role)) return json({ error: "Role tidak valid." }, 400);
      if (!password || String(password).length < 6) return json({ error: "Password minimal 6 karakter." }, 400);

      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { nama_lengkap, nisn_atau_nip: nisn_atau_nip || null },
        app_metadata: { role, kelas_id: role === "murid" ? kelas_id || "" : "" },
      });
      if (error) return json({ error: error.message }, 400);
      return json({ id: data.user.id });
    }

    if (body.action === "reset_password") {
      if (!body.id || !body.password || String(body.password).length < 6)
        return json({ error: "Password minimal 6 karakter." }, 400);
      const { error } = await admin.auth.admin.updateUserById(body.id, { password: body.password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (body.action === "delete") {
      if (!body.id) return json({ error: "ID wajib diisi." }, 400);
      if (body.id === user.id) return json({ error: "Tidak bisa menghapus akun sendiri." }, 400);
      const { error } = await admin.auth.admin.deleteUser(body.id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    return json({ error: "Aksi tidak dikenal." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
