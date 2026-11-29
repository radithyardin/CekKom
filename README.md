# CekKom — Sistem Pemantauan Kompetensi Siswa

Aplikasi web untuk memantau capaian kompetensi murid SMK (jurusan **AKL, MP, BR, DKV, RPL**; 8 kelas per angkatan).

- **Frontend:** React 19 + Vite, React Router, Recharts, lucide-react, font Poppins
- **Backend & database:** Supabase (Postgres + Auth + RLS + Edge Function)
- **Hosting:** Vercel (`vercel.json` sudah disiapkan untuk SPA)

## Fitur per role

| Role | Fitur |
|---|---|
| **Admin** | Dashboard sekolah (rata-rata per jurusan, peringkat kelas, tren), kelola kelas & wali kelas, mapel & kompetensi (KKM), kelola akun guru/murid (buat, reset password, hapus), input penilaian, laporan |
| **Guru** | Dashboard mapel yang diampu, input nilai satu kelas sekaligus + umpan balik, data murid & rapor detail, kelola kompetensi mapelnya, laporan matriks (CSV/cetak) |
| **Murid** | Dashboard pribadi: level capaian, radar per kategori, tren perkembangan, umpan balik guru, riwayat nilai |

Level capaian: **Mahir** ≥ 90 · **Cakap** ≥ 75 · **Cukup** ≥ 60 · **Perlu Bimbingan** < 60. Nilai dianggap tuntas jika ≥ KKM kompetensi.

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local   # isi URL & publishable key Supabase
npm run dev
```

## Akun demo

Semua berpassword `cekkom123`:

- Admin: `admin@cekkom.sch.id`
- Guru: `guru.rpl@`, `guru.akl@`, `guru.mp@`, `guru.br@`, `guru.dkv@`, `guru.umum@cekkom.sch.id`
- Murid: `murid.rpl@cekkom.sch.id` (X RPL 1), murid lain `<NISN>@siswa.cekkom.sch.id`

> Sebelum dipakai sungguhan: ganti/hapus akun demo dan set `VITE_SHOW_DEMO=false` agar tombol akun demo di halaman login hilang.

## Database (Supabase)

Migrasi ada di `supabase/migrations/` (sudah diterapkan ke project `CekKom`):

1. `..._skema_jurusan_rls.sql` — kolom jurusan/KKM/tanggal/wali kelas, level otomatis dari skor, RLS per role
2. `..._riwayat_penilaian.sql` — tabel riwayat (diisi trigger setiap nilai berubah) untuk grafik perkembangan
3. `..._seed_demo.sql` — 24 kelas, 13 mapel, 41 kompetensi, akun demo, nilai Sep–Nov 2026
4. `..._amankan_handle_new_user.sql` — role hanya dari `app_metadata` (tidak bisa diisi sendiri saat sign up)

Edge Function `supabase/functions/kelola-akun` (khusus admin) membuat akun, reset password, dan menghapus akun memakai service role di server.

**Disarankan di dashboard Supabase → Authentication:** matikan *Allow new users to sign up* (akun dibuat oleh admin) dan aktifkan *Leaked password protection*.

## Deploy ke Vercel

1. Push repo ini ke GitHub, lalu *Import Project* di Vercel (framework terdeteksi: Vite), **atau** jalankan `npx vercel`.
2. Tambahkan Environment Variables di Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - (opsional) `VITE_SHOW_DEMO=false`
3. Di Supabase → Authentication → URL Configuration, tambahkan domain Vercel ke *Site URL / Redirect URLs*.
