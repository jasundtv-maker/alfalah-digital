# Audit migrasi React Masjid Jami Al-Falah

Audit kode Streamlit (`app.py`, modul dashboard, jadwal, dan pengingat) terhadap `react-app`.

| Area | Status di React | Pekerjaan yang tersisa |
| --- | --- | --- |
| Jamaah dan dashboard | Navigasi, banner foto, rekening donasi, WIB, WIS, hitung mundur salat dan pengajian, DKM dan pengumuman | Jadwal salat masih estimasi astronomis lokal. Integrasikan jadwal resmi Kemenag dan koreksi DKM, lalu cocokkan keluaran harian. |
| Pengajian dan syahriahan | Agenda rutin, rotasi dan override dari Supabase. Syahriahan mengikuti pengumuman DKM. | Cocokkan pengecualian kalender dan kendali rotasi dari Streamlit. |
| Admin | Login Supabase, ingat sesi, ganti kata sandi, editor Jamaah, DKM, Pengumuman dan Pengaturan Pengajian | Audit padanan status khusus/inaktif, pelaporan, hak akses, dan perubahan username. |
| Input kas | Ketiga kas ditulis ke ledger yang sama. Telegram tersedia untuk transaksi baru. | Alur khusus Input Kotak Amal, kategori terstruktur untuk pencatatan baru, petugas, dan pelaporan WA bulanan. |
| Rincian Kas | Total, saldo dan maksimal 20 transaksi terbaru. Ekspor CSV disiapkan untuk data yang ditampilkan. | Laporan periode, pencarian lintas riwayat, tren kas, dan laporan lengkap bulanan memerlukan baca terpaginasikan dan agregasi Supabase. |
| WhatsApp | Bagikan tautan aplikasi secara manual melalui WhatsApp. | Template pengumuman, pemilihan jamaah, status pengiriman, log, otomatisasi dan deduplikasi belum setara. |
| Telegram | Menu pengaturan, uji koneksi dan antrean di Admin. | Verifikasi pengiriman terisolasi dan rekonsiliasi status antrean tanpa membuat transaksi asli. |
| Foto dan dokumentasi | Banner foto dan ikon PWA ikut dibundel. Dokumen serah terima tersedia. | Galeri atau editor foto belum ada. Inventaris aset dan hak publikasi diperlukan sebelum membuat galeri. |
| PWA | Manifest, ikon, service worker, cache shell, dan pembaruan tersedia dalam build. | Uji instalasi perangkat HP fisik dan buka ulang setelah pembaruan. |
| Streamlit | Tersedia sebagai cadangan. | Jika memakai cadangan, perhatikan pencatatan React berada di Supabase. Perlu prosedur cadangan yang mencegah penulisan ganda di dua sumber. |

Fungsi publik yang disetujui mengembalikan tanggal, kategori, keterangan dan nominal. Skema buku kas privat. Izin tulis tetap dibatasi admin melalui RPC. Pengujian tidak menulis transaksi asli.

## Tahap pengembangan berikutnya

- CSV publik diuji melalui unduhan nyata. Cakupannya mengikuti riwayat terbaru yang sudah disetujui.
- Admin Laporan Kas disiapkan untuk periode harian, bulanan, tahunan, rentang tanggal dan semua waktu. Pencarian mencakup seluruh riwayat dan hasil dipaginasi. Draf WhatsApp bulanan berasal dari agregat periode Supabase. SQL baru dan uji sesi Admin masih menjadi prasyarat rilis laporan ini.
- Prosedur penggunaan Streamlit saat gangguan tersedia di dokumen serah terima. Saldo offline tidak ditampilkan oleh React saat ini sehingga saldo lama tidak disajikan sebagai saldo terkini.

Laporan Kas Admin sudah lulus pemeriksaan SQL dan pratinjau dengan sesi Admin. Draf WhatsApp bulanan diverifikasi dari hasil Supabase tanpa mengirim pesan.

- Rotasi empat pengisi, sakelar WhatsApp, dan antrean broadcast sedang disiapkan di branch migrasi. Pengaktifan butuh migrasi Supabase, sambungan perangkat pengirim, penjadwal, dan pemeriksaan pengiriman ganda dengan jalur lama. Draf WhatsApp bulanan dan laporan kas produksi sudah tersedia.

- Supabase sudah menerima pengaturan rotasi dan antrean WhatsApp. Fungsi worker tersedia. Pengiriman produksi masih OFF dan menunggu penjadwal serta validasi perangkat pengirim.
- Menu Kotak Amal, kategori, dan petugas disiapkan dengan RPC tambahan yang mempertahankan ID percobaan ulang dan alur Telegram. Tidak ada perubahan massal ke data lama. Rilis frontend yang memanggil RPC ini bergantung pada pemasangan migrasi 012.
