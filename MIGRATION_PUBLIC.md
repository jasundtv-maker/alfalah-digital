# Serah terima publik Al-Falah Digital

React di https://alfalahdigital.pages.dev/ adalah aplikasi utama. Streamlit tetap tersedia sebagai cadangan baca.
Catat transaksi baru hanya melalui React. Jika layanan terganggu, simpan bukti di catatan sementara dan cocokkan dengan riwayat sebelum memasukkan transaksi yang belum tercatat.

- Kas dan laporan menggunakan Supabase. Pengunjung hanya bisa melihat ringkasan yang diterbitkan.
- Kalender DKM menggunakan SIHAT Kabupaten Cianjur sebagai sumber utama. Cadangan astronomis diberi label. Kalender menyediakan koreksi menit, pengecualian agenda, penggantian pengisi, dan kegiatan khusus.
- WhatsApp otomatis tetap OFF sambil menunggu pemeriksaan perangkat pengirim, penjadwal, cakupan penerima, serta persetujuan pemilik.
- Pengujian dilakukan tanpa transaksi kas nyata atau pengiriman ke jamaah.

## Penutupan migrasi inti

- Data Google Sheets yang dipakai Streamlit cocok dengan cadangan setempat setelah penyamaan format tanggal. Seluruh transaksi historis dan total per kas cocok dengan Supabase. Transaksi yang kemudian masuk melalui React diverifikasi terpisah dalam rekonsiliasi baca-saja.
- Identitas, kontak dan status jamaah, struktur DKM, pengaturan pengajian, serta isi pengumuman diverifikasi. Perbedaan pada data jamaah terbatas pada kapitalisasi catatan. Daftar Admin menampilkan seluruh rekaman terkait. Pengumuman publik tetap mengikuti masa aktif.
- Jadwal pengajian publik mengikuti hari kegiatan Streamlit. Hari pengingat dalam arsip dapat berbeda dari hari kegiatan. Log pengiriman lama dan status rotasi historis disimpan dalam cadangan privat. Riwayat React mencatat pengiriman dari sistem baru.
- Kalender DKM berhasil disimpan melalui sesi Admin dengan nilai yang sama. Tombol pembaruan PWA berhasil memuat versi terbaru di browser. Uji instalasi pada HP fisik masuk pemeliharaan.
- Galeri menggunakan banner lama yang sudah dipublikasikan. Audit aset repositori tidak menemukan foto dokumentasi tambahan untuk dipindahkan.
- Prosedur pemulihan dan hasil rinci rekonsiliasi disimpan bersama catatan privat.

## Aktivasi WhatsApp

WhatsApp otomatis tetap OFF dan antrean kosong saat audit. Skrip penjadwal sudah tersedia. Aktivasi memerlukan verifikasi perangkat oleh backend, konfigurasi penjadwal dan kredensial di Supabase, pemeriksaan jadwal eksternal, serta persetujuan khusus pemilik. Workflow pengingat pada cabang utama Streamlit memakai Telegram. Skrip WhatsApp lama tidak dijalankan oleh workflow tersebut. Pastikan penjadwal di luar repositori juga diperiksa sebelum mengaktifkan WhatsApp.

## Audit lanjutan

- Kalender DKM hanya bisa disimpan oleh administrator yang lolos pemeriksaan server. Koreksi dan pengecualian yang telah disimpan menjadi informasi publik kalender.
- Nama jamaah, nomor kontak, isi antrean dan riwayat WhatsApp berada di ruang Admin. Riwayat menampilkan penerimaan oleh penyedia dan tidak menyatakan pesan telah tiba pada perangkat.
- Pengiriman otomatis tetap OFF. Penyambungan scheduler Supabase memerlukan verifikasi perangkat pengirim dan pemeriksaan pengingat lama agar satu pengumuman tidak dikirim dari dua sumber. Fitur pilihan penerima, template, dan riwayat tidak memerlukan pengiriman uji.
- Riwayat kas Admin mendukung pencarian seluruh periode. Rincian publik dibatasi pada transaksi terbaru. Kolom historis kosong dipertahankan. Simpan hasil rekonsiliasi dan cadangan di catatan privat.
- Menu Jamaah, Pengurus DKM, Pengajian dan Pengumuman menggunakan Supabase. Status nonaktif tetap bisa dilihat dalam daftar Admin; pengumuman publik disaring berdasarkan tanggal mulai dan masa aktif. Foto yang tersedia berasal dari banner yang sebelumnya sudah dipublikasikan.
