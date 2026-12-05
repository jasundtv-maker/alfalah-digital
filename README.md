# alfalah-digital
Aplikasi Kas Masjid Jami Al-Falah Digital

## Akses Admin

Tambahkan pengaturan berikut di **Settings → Secrets** pada Streamlit Community Cloud. Untuk menjalankan aplikasi di komputer sendiri, isi `.streamlit/secrets.toml` atau variabel lingkungan dengan nama yang sama.

```toml
ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "admin"
```

Gunakan `admin` / `admin` untuk uji lokal. Sebelum mengaktifkan akses Admin di aplikasi publik, isi password pilihan Anda di Secrets. Ganti kedua nilai tersebut kapan saja untuk mengubah akun Admin. Menu Jamaah bisa digunakan tanpa login. Pengaturan ini mengunci menu aplikasi, sedangkan izin akses ke sumber data tetap diatur di Google Sheets.
