# Gudang Scrap

Aplikasi web mobile-friendly untuk mendata barang siap jual ke marketplace (dengan 4 foto barang, kamera HP ala Telegram, status fungsi Normal/minus, dan analisa spesifikasi otomatis via RawRouter AI).

## Fitur Utama
- **Login Administrator**: Username `admin` dengan autentikasi cookie HTTP-only (`ADMIN_PASSWORD` default `orimax2027`).
- **Input Barang Mobile-Friendly**:
  - **4 Foto Barang** (kompresi otomatis di browser, mendukung attachment bottom sheet ala Telegram dengan kamera langsung saat dibuka di HP).
  - **Nama Barang**, **Kategori** (`cartridge`, `komputer`, `mesin`, `ATK`, `lain2`), **Jumlah**, **Kondisi** (`baru`, `bekas`).
  - **Deskripsi Fungsi** (`Normal` atau `minus` dengan keterangan detail minusnya).
  - **Deskripsi Singkat Spesifikasi** dengan tombol **Analisa AI** menggunakan RawRouter (`gpt-6-luna` / model vision lainnya).
- **Manajemen & Export**: Pencarian, filter kategori & kondisi, salin info siap posting marketplace, serta export CSV.

## Menjalankan Secara Lokal
```bash
npm install
npm start
```
Default berjalan di `http://localhost:3010` (dapat diubah via environment variable `PORT`).
