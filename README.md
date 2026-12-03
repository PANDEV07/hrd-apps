# NusantaraHR — Portal Absensi & Layanan HRD

Aplikasi web HRD full-stack berbasis **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, dan **Neon Postgres** (`@neondatabase/serverless`) yang siap di-deploy ke **Vercel**.

## Fitur Utama

- **Absensi Online (GPS & Kamera Selfie)**: Clock-in dan clock-out harian dengan deteksi titik koordinat GPS, perhitungan jarak otomatis terhadap radius kantor, pilihan mode kerja (`WFO`, `WFH`, `Dinas`), serta verifikasi foto kamera langsung.
- **Pengajuan Cuti**: Cuti Tahunan, Cuti Keperluan Penting, Menikah, Melahirkan, dan Duka dengan penghitungan durasi hari dan pengurangan kuota cuti tahunan otomatis saat disetujui HRD.
- **Pengajuan Sakit**: Form laporan sakit (Rawat Jalan / Rawat Inap / Istirahat Dokter) lengkap dengan unggah lampiran Surat Keterangan Dokter (JPG/PNG/PDF).
- **Form Izin Pulang Cepat & Datang Terlambat**: Pengajuan khusus perubahan jam kehadiran dengan input tanggal, jam rencana pulang / estimasi kedatangan, kategori, alasan, dan lampiran pendukung.
- **Panel Admin HRD**:
  - Persetujuan (Setujui / Tolak) seluruh pengajuan karyawan dengan catatan HRD & pratinjau lampiran.
  - Rekap absensi bulanan seluruh karyawan lengkap dengan bukti foto selfie, tautan Google Maps, serta fitur **Ekspor CSV**.
  - Manajemen akun karyawan & pengaturan lokasi GPS kantor, radius absensi, dan jam kerja standar.

## Akun Demo (Dibuat Otomatis)

Saat pertama kali terhubung ke database Neon Postgres, skema tabel dan akun demo berikut dibuat otomatis:

| Peran | Email | Password |
| :--- | :--- | :--- |
| **Admin HRD** | `hrd@perusahaan.id` | `hrd12345` |
| **Karyawan** | `budi@perusahaan.id` | `karyawan123` |
| **Karyawan** | `nadia@perusahaan.id` | `karyawan123` |
| **Karyawan** | `dimas@perusahaan.id` | `karyawan123` |

## Menjalankan Secara Lokal

1. Salin `.env.example` menjadi `.env.local` lalu isi `DATABASE_URL` dari Neon Console:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependensi:
   ```bash
   npm install
   ```
3. (Opsional) Inisialisasi tabel & akun demo secara manual:
   ```bash
   npm run db:init
   ```
4. Jalankan server lokal:
   ```bash
   npm run dev
   ```

## Deploy ke Vercel

1. Push repositori ini ke GitHub/GitLab/Bitbucket, lalu impor di dashboard [Vercel](https://vercel.com).
2. Tambahkan **Environment Variables** pada proyek Vercel:
   - `DATABASE_URL` — Pooled connection string dari Neon Postgres (atau hubungkan langsung melalui Vercel Marketplace Neon integration).
   - `SESSION_SECRET` — String acak panjang minimal 32 karakter untuk menandatangani cookie sesi login.
3. Deploy! Skema tabel Neon dan akun demo akan otomatis diinisialisasi saat aplikasi pertama kali diakses.
