// Edge Function: login demo untuk presentasi (tanpa mengetik password).
// Hanya untuk akun guru & siswa yang aktif — akun admin TIDAK bisa dipakai lewat jalur ini.
// Aksi:
//   { action: "list" }                 -> daftar akun demo (guru + siswa XII RPL 1)
//   { action: "login", login_id: "…" } -> token sekali pakai untuk supabase.auth.verifyOtp
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const DEMO_ROLES = ["guru", "siswa"];
const DEMO_CLASS = "XII RPL 1";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Metode tidak didukung." }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: { action?: string; login_id?: string } = {};
  try { body = await req.json(); } catch { /* body kosong */ }

  try {
    if (body.action === "list") {
      const { data: guru, error: eg } = await admin.from("profiles")
        .select("full_name, login_id, teachers(specialization)")
        .eq("role", "guru").eq("is_active", true).not("login_id", "is", null).order("login_id");
      if (eg) throw eg;

      const { data: kelas } = await admin.from("classes").select("id").eq("name", DEMO_CLASS).limit(1).maybeSingle();
      let siswa: { full_name: string; login_id: string }[] = [];
      let unggulan: string[] = [];
      if (kelas) {
        const { data: mem, error: es } = await admin.from("class_members")
          .select("student_id").eq("class_id", kelas.id).eq("is_active", true);
        if (es) throw es;
        const ids = (mem ?? []).map((m) => m.student_id);
        const { data: prof, error: ep } = ids.length
          ? await admin.from("profiles").select("id, full_name, login_id, role, is_active").in("id", ids)
          : { data: [], error: null };
        if (ep) throw ep;
        const aktif = (prof ?? []).filter((p: any) => p.role === "siswa" && p.is_active && p.login_id);
        siswa = aktif
          .map((p: any) => ({ full_name: p.full_name, login_id: p.login_id }))
          .sort((a, b) => a.full_name.localeCompare(b.full_name, "id"));

        // 5 siswa unggulan untuk kartu demo: paling banyak punya nilai, lalu urut NIS
        const { data: det } = ids.length
          ? await admin.from("assessment_details").select("student_id").in("student_id", ids)
          : { data: [] };
        const jumlah = new Map<string, number>();
        for (const d of det ?? []) jumlah.set(d.student_id, (jumlah.get(d.student_id) ?? 0) + 1);
        unggulan = [...aktif]
          .sort((a: any, b: any) => (jumlah.get(b.id) ?? 0) - (jumlah.get(a.id) ?? 0) || a.login_id.localeCompare(b.login_id))
          .slice(0, 5)
          .map((p: any) => p.login_id);
      }
      return json({
        kelas: DEMO_CLASS,
        guru: (guru ?? []).map((g: any) => ({
          full_name: g.full_name, login_id: g.login_id,
          bidang: (Array.isArray(g.teachers) ? g.teachers[0] : g.teachers)?.specialization ?? null,
        })),
        siswa,
        unggulan,
      });
    }

    if (body.action === "login") {
      const id = String(body.login_id ?? "").trim();
      if (!id) return json({ error: "Akun demo tidak dipilih." }, 400);
      const { data: p, error } = await admin.from("profiles")
        .select("email, role, is_active").eq("login_id", id).maybeSingle();
      if (error) throw error;
      if (!p || !DEMO_ROLES.includes(p.role) || !p.is_active) return json({ error: "Akun ini tidak tersedia untuk mode demo." }, 403);

      const { data: link, error: el } = await admin.auth.admin.generateLink({ type: "magiclink", email: p.email });
      if (el) throw el;
      return json({ email: p.email, token_hash: link.properties.hashed_token });
    }

    return json({ error: "Aksi tidak dikenal." }, 400);
  } catch (e) {
    return json({ error: (e as Error).message ?? "Terjadi kesalahan." }, 500);
  }
});
