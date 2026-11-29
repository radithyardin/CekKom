# Sistem Monitoring Nilai & Kompetensi Siswa SMK

Platform terpusat untuk memantau **seluruh nilai akademik** (mapel umum & kejuruan) dan **perkembangan kompetensi berbasis indikator & rubrik** siswa SMK program AKL, BR, MP, DKV, dan RPL. Hanya ada tiga role: **Admin, Guru, Siswa**.

- **Frontend:** React 19 + Vite, React Router, Recharts, lucide-react, SheetJS (Excel), jsPDF (PDF)
- **Backend:** Supabase — Postgres + Auth + Row Level Security + Storage + Edge Function
- **Hosting:** Vercel (`vercel.json` untuk SPA)

## Fitur per role

| Role | Fitur |
|---|---|
| **Admin** | Dashboard (jumlah siswa/guru/program/kelas/mapel, ringkasan nilai, grafik per mapel & program, progres kompetensi, siswa perlu perhatian, aktivitas terbaru) · Manajemen pengguna (tambah, ubah, aktif/nonaktif, atur role, reset password) · Data guru · Data siswa (impor/ekspor Excel, pindah kelas dengan riwayat) · Program keahlian · Kelas & anggota · Tahun ajaran & semester aktif · Mata pelajaran (kategori, program, tingkat, semester) · Jenis penilaian & bobot per mapel · Kompetensi, indikator (wajib/pendukung, bobot, standar, kriteria) & rubrik · Penugasan guru per semester · Monitoring nilai (draft/publikasi, belum diinput, rekap, riwayat perubahan) · Koreksi nilai · 7 jenis laporan (PDF & Excel) · Log aktivitas |
| **Guru** | Dashboard · Kelas saya · Mapel saya (kompetensi, indikator, rubrik, bobot) · Input nilai semua jenis (per siswa/banyak siswa, feedback, unggah bukti, draft/publikasi) · Penilaian kompetensi per indikator dengan rubrik · Riwayat penilaian (edit draft, publikasi, ajukan koreksi, riwayat perubahan) · Monitoring siswa (di bawah KKM, penurunan, indikator belum tercapai, catatan evaluasi/rekomendasi) · Portofolio siswa (feedback terhubung kompetensi) |
| **Siswa** | Dashboard (identitas, ringkasan nilai, rata-rata per kategori, progres kompetensi, grafik, penilaian & feedback terbaru) · Nilai saya (filter TA/semester/mapel/jenis) · Kompetensi saya (status & skor tiap indikator) · Portofolio (unggah file/tautan) · Feedback guru · Riwayat perkembangan antarsemester · Profil (ubah kontak & password) |

## Aturan penilaian

- **Nilai akhir mapel** = Σ(rata-rata tiap jenis × bobot) ÷ Σ bobot jenis yang sudah ada nilainya. Bobot diatur per mapel (atau default sekolah); hanya nilai **dipublikasikan** yang dihitung.
- **Kompetensi tercapai** hanya jika **seluruh indikator wajib** memenuhi standar ketuntasan (bukan dari rata-rata). Rubrik bisa berskala level (mis. Belum Mampu → Sangat Kompeten) atau 0–100.
- **Progres kompetensi** = kompetensi tercapai ÷ kompetensi target (sesuai program & tingkat), terpisah dari nilai akademik.
- **Alur publikasi:** draft (tidak terlihat siswa) → dipublikasikan (siswa diberi notifikasi) → perubahan hanya lewat **koreksi** yang disetujui admin; setiap perubahan tercatat di riwayat.

## Keamanan

Hak akses ditegakkan di database (RLS), bukan hanya disembunyikan di menu:
guru hanya mengakses kelas & mapel yang ditugaskan, siswa hanya data miliknya & nilai yang sudah dipublikasikan, akun nonaktif kehilangan seluruh akses, data master hanya bisa diubah admin. Operasi akun memakai Edge Function `kelola-akun` (service role di server). File bukti penilaian & portofolio disimpan di bucket privat dengan kebijakan per folder.

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local   # isi URL & publishable key Supabase
npm run dev
```

## Login

Satu kolom **NIS / NIP / Username** di halaman login:

| Role | Login dengan |
|---|---|
| Admin | Username |
| Guru | NIP (lihat menu Data Guru) |
| Siswa | NIS (lihat menu Data Siswa) |

Password awal dibagikan admin secara langsung (tidak dicatat di repo); admin dapat mengatur ulang password di Manajemen Pengguna, dan pengguna dapat menggantinya di Profil.
Secara teknis setiap akun memakai email login internal `<NIS/NIP/username>@akun.sekolah.sch.id`; bila NIS/NIP diubah admin, login ikut berubah otomatis.

Disarankan di Supabase → Authentication: matikan pendaftaran mandiri dan aktifkan *Leaked password protection*.

## Database

Migrasi di `supabase/migrations/` (sudah diterapkan): skema monitoring (UUID, FK, indeks, `created_at/updated_at`), migrasi data lama + seed demo (2 tahun ajaran, 40 kelas, 19 mapel, 48 kompetensi, ±2.600 penilaian), helper akses, trigger (riwayat, publikasi, notifikasi, progres kompetensi, log), RPC (koreksi, pindah kelas, semester aktif), dan kebijakan RLS & storage.

## Deploy ke Vercel

1. Import repo ini di Vercel (framework: Vite).
2. Environment Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Tambahkan domain Vercel ke Supabase → Authentication → URL Configuration.
