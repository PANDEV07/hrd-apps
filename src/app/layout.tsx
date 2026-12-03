import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NusantaraHR — Portal Absensi & Layanan HRD",
  description:
    "Sistem HRD terintegrasi untuk absensi online GPS & kamera, pengajuan cuti, pengajuan sakit, izin pulang cepat, dan izin datang terlambat.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
