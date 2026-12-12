# Al-Falah Digital — React migration preview

Branch terpisah; Streamlit `main` tetap menjadi produksi. Desain mengimpor CSS, banner, SVG banking, ikon dan komponen realtime asli. Preview tidak memiliki data kas produksi atau fungsi tulis. Jangan mengganti domain lama atau menjadikannya produksi sebelum seluruh kriteria lulus.

## Jalankan
Node 22: `cd react-app && npm install && npm test && npm run build && npm run dev`. Commit package-lock.json yang dihasilkan setelah verifikasi. Cloudflare preview: root react-app, build npm run build, output dist. Manifest SVG perlu diverifikasi pada Android/iOS dan ditambah PNG 192/512 serta maskable sebelum rilis.

## Tahap berikutnya (belum dikerjakan)
- Audit dan ekspor Google Sheets melalui service account resmi di server, bukan lewat kredensial browser. Catat semua tab termasuk Kas Masjid, Kas Madrasah, Kas Rajaban, Jamaah, Setting Pengajian, Setting Salat, Pengumuman Aplikasi, Log WA; cocokkan nama tab yang sebenarnya, jumlah baris, tanggal, total masuk/keluar dan saldo per kategori/bulan. Backup, checksum dan dry-run; jangan mengubah data sumber. Simpan integer rupiah dan idempotency key untuk setiap transaksi.
- Buat project Supabase terpisah khusus Al-Falah jika kuota gratis tersedia. RLS default deny, Auth admin, private jamaah/nomor WA, publik hanya agregat dan informasi yang telah diizinkan. Jangan menggunakan Supabase SMART RW atau Bani Cibitung.
- Implementasikan API terverifikasi dan semua menu jamaah/admin sesuai app.py, port agenda/rotasi pengisi, SIHAT resmi dan koreksi DKM, kalender Hijriah, laporan, pengumuman, WA, Telegram. Selama transisi, aplikasi lama tetap satu-satunya penulis. Jangan menjalankan cron notifikasi duplikat.
- Uji perbandingan screenshot desktop/mobile, kesetaraan transaksi, peran admin, pemulihan, jadwal salat, WIS, offline dan install PWA, cache tanpa data privat. Cutover hanya setelah rekonsiliasi dan persetujuan pengurus; rollback terdokumentasi.
- Nominal Rp — berarti belum tersedia, bukan Rp 0. Jadwal saat ini hanya estimasi lokal dari rumus Python asli, bukan jadwal resmi Kemenag. Link Streamlit menyediakan fitur aktual.
