-- CekKom: data demo. Semua akun demo berpassword: cekkom123
create or replace function private.seed_user(p_email text, p_nama text, p_role text, p_no text)
returns uuid language plpgsql set search_path = '' as $$
declare v uuid;
begin
  select id into v from auth.users where email = p_email;
  if v is not null then return v; end if;
  v := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', v, 'authenticated', 'authenticated', p_email,
    extensions.crypt('cekkom123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('nama_lengkap', p_nama, 'role', p_role, 'nisn_atau_nip', p_no),
    now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v, v::text,
    jsonb_build_object('sub', v::text, 'email', p_email, 'email_verified', true), 'email', now(), now(), now());
  return v;
end $$;

do $$
declare
  r record; k record;
  g_rpl uuid; g_akl uuid; g_mp uuid; g_br uuid; g_dkv uuid; g_umum uuid;
  firsts text[] := array['Aditya','Bunga','Cahya','Dimas','Eka','Fajar','Galih','Hana','Indah','Joko','Kirana','Laras',
                         'Muhammad','Nadia','Oka','Putri','Rizky','Salsabila','Taufik','Umi','Vina','Wahyu','Yoga','Zahra'];
  lasts text[]  := array['Pratama','Saputra','Wulandari','Nugroho','Lestari','Hidayat','Permata','Kurniawan',
                         'Anggraini','Ramadhan','Maharani','Firmansyah'];
  i int := 0; n int; d int; v uuid; nisn text;
  base numeric; off numeric; grow numeric; s int;
begin
  perform setseed(0.42);

  perform private.seed_user('admin@cekkom.sch.id', 'Administrator Sekolah', 'admin', 'ADM-0001');
  g_rpl  := private.seed_user('guru.rpl@cekkom.sch.id',  'Budi Santoso, S.Kom.',     'guru', '198705122010011001');
  g_akl  := private.seed_user('guru.akl@cekkom.sch.id',  'Siti Rahmawati, S.E.',     'guru', '198902142012012002');
  g_mp   := private.seed_user('guru.mp@cekkom.sch.id',   'Dewi Lestari, S.Pd.',      'guru', '199001202014022003');
  g_br   := private.seed_user('guru.br@cekkom.sch.id',   'Agus Setiawan, S.E.',      'guru', '198811032011011004');
  g_dkv  := private.seed_user('guru.dkv@cekkom.sch.id',  'Rina Kartika, S.Ds.',      'guru', '199206172015032005');
  g_umum := private.seed_user('guru.umum@cekkom.sch.id', 'Hendra Wijaya, S.Pd.',     'guru', '198504092009011006');

  -- 8 kelas per angkatan: AKL 2, MP 1, BR 1, DKV 2, RPL 2
  insert into public.kelas (nama_kelas, tingkat, jurusan, tahun_ajaran)
  select t || ' ' || v.j || ' ' || g, t, v.j, '2025/2026'
  from unnest(array['X','XI','XII']) t
  cross join (values ('AKL',2),('MP',1),('BR',1),('DKV',2),('RPL',2)) v(j, cnt)
  cross join lateral generate_series(1, v.cnt) g
  on conflict (nama_kelas, tahun_ajaran) do nothing;

  update public.kelas set wali_kelas_id = case jurusan
    when 'RPL' then g_rpl when 'AKL' then g_akl when 'MP' then g_mp when 'BR' then g_br else g_dkv end
  where wali_kelas_id is null;

  -- Mata pelajaran
  update public.mata_pelajaran set guru_id = g_rpl where kode_mapel like 'RPL-%' and guru_id is null;
  update public.mata_pelajaran set guru_id = g_umum where kode_mapel = 'UMUM-MTK' and guru_id is null;
  insert into public.mata_pelajaran (kode_mapel, nama_mapel, jurusan, guru_id) values
    ('AKL-AKD', 'Akuntansi Keuangan Dasar', 'AKL', g_akl),
    ('AKL-KOM', 'Komputer Akuntansi', 'AKL', g_akl),
    ('MP-OTK',  'Otomatisasi Tata Kelola Perkantoran', 'MP', g_mp),
    ('MP-KOR',  'Korespondensi & Kearsipan', 'MP', g_mp),
    ('BR-PMS',  'Pemasaran & Penjualan', 'BR', g_br),
    ('BR-BDG',  'Bisnis Digital', 'BR', g_br),
    ('DKV-DGR', 'Desain Grafis', 'DKV', g_dkv),
    ('DKV-FTV', 'Fotografi & Videografi', 'DKV', g_dkv),
    ('UMUM-BIN','Bahasa Indonesia', null, g_umum)
  on conflict (kode_mapel) do nothing;

  -- Kompetensi
  insert into public.kompetensi (mapel_id, kode_cp, nama_kompetensi, kategori, deskripsi)
  select mp.id, v.kode, v.nama, v.kat, v.des
  from (values
    ('RPL-PBO','CP-PBO-01','Konsep Class, Object & Enkapsulasi','Logika','Mampu memodelkan masalah menjadi class dan object yang terenkapsulasi.'),
    ('RPL-PBO','CP-PBO-02','Pewarisan & Polimorfisme','Praktik','Mampu menerapkan inheritance dan polymorphism dalam program.'),
    ('RPL-PBO','CP-PBO-03','Analisis Desain dengan UML','Analisis','Mampu membaca dan menyusun class diagram UML.'),
    ('UMUM-MTK','CP-MTK-01','Statistika & Pengolahan Data','Analisis','Mampu menghitung ukuran pemusatan dan menyajikan data.'),
    ('UMUM-MTK','CP-MTK-02','Persamaan & Fungsi Linear','Logika','Mampu memodelkan masalah kontekstual dengan fungsi linear.'),
    ('UMUM-MTK','CP-MTK-03','Matematika Keuangan','Praktik','Mampu menghitung bunga, anuitas, dan penyusutan.'),
    ('UMUM-BIN','CP-BIN-01','Menulis Teks Laporan & Prosedur','Komunikasi','Mampu menyusun teks laporan dan prosedur kerja yang runtut.'),
    ('UMUM-BIN','CP-BIN-02','Presentasi Lisan','Komunikasi','Mampu menyampaikan gagasan secara lisan dengan jelas dan santun.'),
    ('UMUM-BIN','CP-BIN-03','Diskusi Kelompok','Kolaborasi','Mampu berdiskusi dan menyimpulkan pendapat bersama.'),
    ('AKL-AKD','CP-AKD-01','Siklus Akuntansi Perusahaan Jasa','Praktik','Mampu mencatat transaksi hingga menyusun laporan keuangan.'),
    ('AKL-AKD','CP-AKD-02','Analisis Laporan Keuangan','Analisis','Mampu membaca neraca dan laba rugi untuk mengambil keputusan.'),
    ('AKL-AKD','CP-AKD-03','Rekonsiliasi Bank','Logika','Mampu menyusun rekonsiliasi bank dan menemukan selisih.'),
    ('AKL-KOM','CP-KOM-01','Pengoperasian Aplikasi Akuntansi','Praktik','Mampu mengelola data perusahaan di aplikasi akuntansi.'),
    ('AKL-KOM','CP-KOM-02','Pengolahan Spreadsheet Keuangan','Logika','Mampu menggunakan rumus spreadsheet untuk data keuangan.'),
    ('AKL-KOM','CP-KOM-03','Kerja Tim Audit Sederhana','Kolaborasi','Mampu bekerja dalam tim memeriksa kelengkapan bukti transaksi.'),
    ('MP-OTK','CP-OTK-01','Pengelolaan Agenda & Rapat','Praktik','Mampu menyusun agenda, notulen, dan jadwal pimpinan.'),
    ('MP-OTK','CP-OTK-02','Pelayanan Prima','Komunikasi','Mampu melayani tamu dan pelanggan secara profesional.'),
    ('MP-OTK','CP-OTK-03','Teknologi Perkantoran','Praktik','Mampu mengoperasikan perangkat dan aplikasi kantor.'),
    ('MP-KOR','CP-KOR-01','Penulisan Surat Dinas','Komunikasi','Mampu menyusun surat dinas sesuai kaidah.'),
    ('MP-KOR','CP-KOR-02','Sistem Kearsipan','Logika','Mampu menerapkan sistem penyimpanan arsip yang tepat.'),
    ('MP-KOR','CP-KOR-03','Koordinasi Antarbagian','Kolaborasi','Mampu berkoordinasi alur dokumen antarbagian.'),
    ('BR-PMS','CP-PMS-01','Riset Pasar Sederhana','Analisis','Mampu mengumpulkan dan menganalisis data pasar.'),
    ('BR-PMS','CP-PMS-02','Teknik Penjualan & Negosiasi','Komunikasi','Mampu melakukan penjualan langsung dan negosiasi.'),
    ('BR-PMS','CP-PMS-03','Penataan Produk (Display)','Praktik','Mampu menata produk agar menarik pembeli.'),
    ('BR-BDG','CP-BDG-01','Pengelolaan Marketplace','Praktik','Mampu membuat dan mengelola toko daring.'),
    ('BR-BDG','CP-BDG-02','Konten Pemasaran Digital','Komunikasi','Mampu membuat konten promosi di media sosial.'),
    ('BR-BDG','CP-BDG-03','Analisis Performa Iklan','Analisis','Mampu membaca metrik kampanye digital.'),
    ('DKV-DGR','CP-DGR-01','Prinsip Desain & Tipografi','Logika','Mampu menerapkan prinsip desain, warna, dan tipografi.'),
    ('DKV-DGR','CP-DGR-02','Pembuatan Media Promosi','Praktik','Mampu membuat poster, brosur, dan identitas visual.'),
    ('DKV-DGR','CP-DGR-03','Kolaborasi Proyek Kreatif','Kolaborasi','Mampu bekerja dalam tim kreatif sesuai brief klien.'),
    ('DKV-FTV','CP-FTV-01','Teknik Dasar Fotografi','Praktik','Mampu mengatur eksposur, komposisi, dan pencahayaan.'),
    ('DKV-FTV','CP-FTV-02','Penyuntingan Video','Praktik','Mampu menyunting video pendek dengan alur yang jelas.'),
    ('DKV-FTV','CP-FTV-03','Kritik & Presentasi Karya','Komunikasi','Mampu mempresentasikan dan mengevaluasi karya visual.')
  ) v(mapel, kode, nama, kat, des)
  join public.mata_pelajaran mp on mp.kode_mapel = v.mapel
  where not exists (select 1 from public.kompetensi x where x.kode_cp = v.kode);

  -- 4 murid per kelas + riwayat penilaian Sep–Nov 2026
  for r in select id, nama_kelas, jurusan from public.kelas order by tingkat, jurusan, nama_kelas loop
    for n in 1..4 loop
      i := i + 1;
      nisn := '0081' || lpad(i::text, 6, '0');
      v := private.seed_user(
        case when r.nama_kelas = 'X RPL 1' and n = 1 then 'murid.rpl@cekkom.sch.id' else nisn || '@siswa.cekkom.sch.id' end,
        firsts[((i - 1) % 24) + 1] || ' ' || lasts[(((i - 1) * 7) % 12) + 1],
        'murid', nisn);
      update public.profiles set kelas_id = r.id where id = v and kelas_id is null;

      if not exists (select 1 from public.penilaian_kompetensi where murid_id = v) then
        base := 58 + random() * 32;
        for k in
          select ko.id, mp.guru_id from public.kompetensi ko
          join public.mata_pelajaran mp on mp.id = ko.mapel_id
          where mp.jurusan is null or mp.jurusan = r.jurusan
        loop
          off := (random() - 0.5) * 16;
          grow := random() * 6 - 1;
          for d in 0..2 loop
            s := greatest(35, least(100, round(base + off + grow * d + (random() - 0.5) * 5)))::int;
            insert into public.penilaian_kompetensi (murid_id, kompetensi_id, guru_id, skor_numerik, tanggal, catatan_umpan_balik, level)
            values (v, k.id, k.guru_id, s, date '2026-09-15' + d * 30,
              case when d < 2 then ''
                   when s >= 90 then 'Sangat baik! Pertahankan dan bantu teman yang masih kesulitan.'
                   when s >= 75 then 'Sudah menguasai. Tingkatkan konsistensi dan ketelitian.'
                   when s >= 60 then 'Cukup. Perbanyak latihan mandiri dan tanyakan bagian yang sulit.'
                   else 'Perlu bimbingan tambahan. Ikuti sesi remedial minggu depan.' end,
              'cukup')
            on conflict (murid_id, kompetensi_id) do update set
              skor_numerik = excluded.skor_numerik, tanggal = excluded.tanggal,
              catatan_umpan_balik = excluded.catatan_umpan_balik, guru_id = excluded.guru_id;
          end loop;
        end loop;
      end if;
    end loop;
  end loop;
end $$;

drop function private.seed_user(text, text, text, text);
