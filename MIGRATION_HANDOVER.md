# Serah terima migrasi Masjid Jami Al-Falah

- React dan Cloudflare Pages: https://alfalahdigital.pages.dev/
- Project Cloudflare Pages: `alfalahdigital`. Branch produksi: `alfalah-cash-details`.
- Supabase: project `alfalah-digital`, khusus Masjid Jami Al-Falah.
- Streamlit cadangan: https://masjidjamialfalah.streamlit.app/
- Kandidat yang disetujui: commit `57228a5b319b3128d1f2d6c2279d0a1a172c2894`. Pratinjau: https://646f8d35.alfalahdigital.pages.dev/
- Produksi sebelum peralihan: deployment `07b88e6a-6a0a-40bf-bbf4-02836b485ac8`, commit `70d72505eb911c750e6ee08444e26c0ca394ba59`, branch `react-pwa-migration`. Salinan build: https://07b88e6a.alfalahdigital.pages.dev/

## Jika perlu rollback

Di Cloudflare Pages, buka project `alfalahdigital` dan pilih deployment produksi sebelumnya berdasarkan ID di atas. Gunakan opsi rollback ke deployment tersebut dan periksa domain produksi sesudahnya. Jika hendak mengembalikan sumber build otomatis juga, kembalikan pengaturan production branch ke `react-pwa-migration`. Rollback frontend tidak memerlukan pemulihan transaksi atau penghapusan fungsi SQL.

## Kas dan cadangan

Cadangan sumber `Al-Falah-backup-2026-12-12.xlsx` dan ekspor privat Supabase `Al-Falah-cadangan-kas-2026-12-12.csv` telah tersedia. CSV memuat 42 transaksi unik dan nominalnya dicocokkan dengan Supabase. Simpan keduanya di akses terbatas.

| Kas | Baris | Masuk | Keluar | Saldo |
| --- | ---: | ---: | ---: | ---: |
| Masjid | 19 | Rp15.612.500 | Rp5.813.500 | Rp9.799.000 |
| Madrasah | 8 | Rp813.000 | Rp338.000 | Rp475.000 |
| Iuran PHBI | 15 | Rp6.368.000 | Rp3.000.000 | Rp3.368.000 |

Kas Madrasah mencakup satu pengeluaran Rp50.000 tanggal 12 Desember 2026 yang tersimpan melalui Admin. Tujuh baris lama menghasilkan Rp525.000. Fungsi `alfalah_cash_details` yang sudah dipasang bersifat baca saja dan menampilkan maksimal 20 baris terbaru per kas. Pengeluaran ini tidak diimpor ulang.

## Build dan pengujian

Dari `react-app`, jalankan `npm ci`, `npm run build`, dan `npm test`. Cloudflare membangun dari `react-app` ke `dist`. Variabel build produksi harus menunjuk ke project Al-Falah dan memakai kunci publik Supabase. Rahasia Telegram disimpan di Supabase. Gunakan pembacaan atau pengujian terisolasi untuk validasi kas.

## Verifikasi produksi

Build yang terverifikasi di domain pendek menggunakan deployment `3c37784b`. Pengaturan produksi sempat memuat nilai yang berbeda dari pratinjau dan diperbaiki sebelum verifikasi. Navigasi desktop dan metadata PWA lolos pemeriksaan. UI publik menampilkan 42 baris pada tiga kas dan hanya satu pengeluaran Madrasah Rp50.000. Pemeriksaan izin Supabase mengonfirmasi `anon` bisa menjalankan fungsi baca tanpa izin tulis langsung atau melalui RPC pencatatan.

## Ekspor CSV dan kelanjutan laporan

- Kandidat CSV `7548597603de8e1bfffc935bbc124052d1f8bdb5` diuji dengan unduhan nyata di pratinjau. CSV Kas Masjid berisi 19 baris dan total Rp15.612.500 masuk serta Rp5.813.500 keluar. Kandidat dipromosikan melalui fast-forward pada branch produksi.
- Laporan periodik Admin berada di branch pekerjaan. Migrasi `202612120009_admin_cash_report.sql` harus diterapkan sebelum halaman ini digunakan. RPC baca ini memerlukan akun Admin Kas, menampilkan maksimum 50 transaksi per halaman, dan menggunakan semua baris yang cocok untuk total. Petugas berasal dari kolom historis `legacy_operator`. Draf WhatsApp bulanan memakai hasil agregasi Supabase dan pengguna memilih penerima di WhatsApp.
- Uji regresi aman dilakukan dengan hasil pembacaan atau akun/lingkungan uji tanpa transaksi atau pesan sungguhan.

## Saat menggunakan Streamlit sebagai cadangan

Gunakan Streamlit untuk membaca data lama. Catat transaksi baru hanya di React/Supabase. Jika React tidak tersedia, catat bukti dan nominal di daftar sementara yang dipegang bendahara. Setelah React pulih, cocokkan daftar dengan riwayat Supabase sebelum memasukkan transaksi yang belum tercatat. Jika penyimpanan sempat timeout, periksa laporan sebelum mengulang atau gunakan tombol coba simpan untuk transaksi yang sama. Simpan daftar sementara untuk audit dan tandai transaksi yang sudah direkonsiliasi.

## Verifikasi Laporan Kas Admin

SQL laporan Admin sudah dipasang. Pratinjau dengan sesi Admin membaca 42 transaksi, menemukan lima transaksi Madrasah dengan pencarian kotak amal, dan menyiapkan draf Desember dengan pengeluaran Rp150.000. Kandidat f57ff95 dipromosikan ke branch produksi setelah pemeriksaan.

## Pengaturan rotasi dan broadcast WhatsApp

- Migrasi 010 menambahkan empat slot rotasi opsional untuk Malam Rebo dan Senenan Ibu-Ibu. Pengisi manual tetap didahulukan. Slot kosong mengikuti rotasi sebelumnya.
- Migrasi 011 menyiapkan antrean privat, sakelar awal OFF, deduplikasi nomor per broadcast, dan jeda minimal lima menit antar klaim. Nomor pengirim disimpan dalam konfigurasi privat saat perangkat disambungkan. Nomor aktual ditentukan perangkat Fonnte yang terhubung ke token.
- Sebelum aktivasi, hubungkan perangkat pengirim yang disetujui, simpan `ALFALAH_FONNTE_TOKEN` dan `ALFALAH_WA_SCHEDULER_KEY` di Supabase, deploy fungsi `wa-broadcast`, dan verifikasi penjadwal privat. Pastikan pengingat Streamlit tidak mengirim kampanye yang sama. Jangan antrekan pesan uji kepada jamaah.
- Status diterima penyedia belum membuktikan pesan sampai. Klaim dengan hasil tak pasti perlu diperiksa di penyedia sebelum dipertimbangkan untuk pengiriman ulang.

Migrasi 010 dan 011 sudah diterapkan di Supabase Al-Falah. Edge Function `wa-broadcast` sudah tersedia dan token perangkat Fonnte tercatat. Antrean terverifikasi kosong dengan WA Otomatis OFF. Kunci dan penjadwal privat serta verifikasi perangkat pengirim masih diperlukan sebelum aktivasi.

Migrasi 012 menambah RPC pencatatan kategori dan petugas tanpa mengubah baris lama atau RPC pencatatan lama. Menu Kotak Amal menggunakan Kas Masjid untuk Kotak Amal biasa dan memilih Kas Madrasah secara bawaan untuk Senenan. Pilihan kas tetap terlihat sebelum simpan.
