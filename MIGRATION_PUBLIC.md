# Serah terima publik Al-Falah Digital

React di https://alfalahdigital.pages.dev/ adalah aplikasi utama. Streamlit tetap tersedia sebagai cadangan baca.
Catat transaksi baru hanya melalui React. Jika layanan terganggu, simpan bukti di catatan sementara dan cocokkan dengan riwayat sebelum memasukkan transaksi yang belum tercatat.

- Kas dan laporan menggunakan Supabase. Pengunjung hanya bisa melihat ringkasan yang diterbitkan.
- Kalender DKM menggunakan SIHAT Kabupaten Cianjur sebagai sumber utama. Cadangan astronomis diberi label. Kalender menyediakan koreksi menit, pengecualian agenda, penggantian pengisi, dan kegiatan khusus.
- WhatsApp otomatis tetap OFF sambil menunggu pemeriksaan perangkat pengirim, penjadwal, cakupan penerima, serta persetujuan pemilik.
- Pengujian dilakukan tanpa transaksi kas nyata atau pengiriman ke jamaah.

## Pemeriksaan sebelum penutupan

Verifikasi penyimpanan Kalender DKM, kesiapan perangkat dan jadwal WhatsApp, aset galeri yang telah memiliki izin, serta instalasi dan pembaruan PWA pada HP fisik. Gunakan catatan serah terima privat untuk rekonsiliasi kas, cadangan, dan referensi rollback.

## Audit lanjutan

- Kalender DKM hanya bisa disimpan oleh administrator yang lolos pemeriksaan server. Koreksi dan pengecualian yang telah disimpan menjadi informasi publik kalender.
- Nama jamaah, nomor kontak, isi antrean dan riwayat WhatsApp berada di ruang Admin. Riwayat menampilkan penerimaan oleh penyedia dan tidak menyatakan pesan telah tiba pada perangkat.
- Pengiriman otomatis tetap OFF. Penyambungan scheduler Supabase memerlukan verifikasi perangkat pengirim dan pemeriksaan pengingat lama agar satu pengumuman tidak dikirim dari dua sumber. Fitur pilihan penerima, template, dan riwayat tidak memerlukan pengiriman uji.
- Riwayat kas Admin mendukung pencarian seluruh periode. Rincian publik dibatasi pada transaksi terbaru. Kolom historis kosong dipertahankan. Simpan hasil rekonsiliasi dan cadangan di catatan privat.
- Menu Jamaah, Pengurus DKM, Pengajian dan Pengumuman menggunakan Supabase. Status nonaktif tetap bisa dilihat dalam daftar Admin; pengumuman publik disaring berdasarkan tanggal mulai dan masa aktif. Foto yang tersedia berasal dari banner yang sebelumnya sudah dipublikasikan.
