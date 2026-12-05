# alfalah-digital
Aplikasi Kas Masjid Jami Al-Falah Digital

## Akses Admin

Tambahkan pengaturan berikut di **Settings → Secrets** pada Streamlit Community Cloud. Untuk menjalankan aplikasi di komputer sendiri, isi `.streamlit/secrets.toml` atau variabel lingkungan dengan nama yang sama.

```toml
ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "admin"
```

Gunakan `admin` / `admin` untuk uji lokal. Sebelum mengaktifkan akses Admin di aplikasi publik, isi password pilihan Anda di Secrets. Ganti kedua nilai tersebut kapan saja untuk mengubah akun Admin. Menu Jamaah bisa digunakan tanpa login. Pengaturan ini mengunci menu aplikasi, sedangkan izin akses ke sumber data tetap diatur di Google Sheets.

## Jadwal salat dan waktu Istiwa

Dasbor mengambil jadwal bulanan Kabupaten Cianjur dari [Bimas Islam Kemenag RI (SIHAT)](https://bimasislam.kemenag.go.id/jadwal-sholat). Saat sumber tersebut tidak tersedia, dasbor memakai estimasi astronomis lokal dan menampilkan sumbernya. Perhitungan WIS mengikuti [konvensi perata waktu NOAA](https://gml.noaa.gov/grad/solcalc/calcdetails.html), dengan meridian WIB 105° BT. Koordinat awal mendekati pusat Cianjur.

Admin dapat menyimpan koordinat dan koreksi menit DKM melalui **Pengaturan Pengajian → Jadwal Salat & WIS**. Penyimpanan pertama membuat tab **Setting Salat** di Google Sheets yang sudah terhubung. Jadwal dan jam diperbarui tanpa mengulang seluruh aplikasi setiap detik.
