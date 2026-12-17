# Web Monitor Telegram Bot

Bot pemantauan website 24/7 menggunakan **Bun**, **TypeScript**, **PostgreSQL**, dan **Telegram Bot API (`grammy`)**.

## Fitur
- **Scan Nonstop:** Mengecek daftar URL HTTP/HTTPS secara paralel sesuai interval (`SCAN_INTERVAL_SECONDS`) dengan mekanisme *retry*.
- **Notifikasi Langsung:** Mengirim pesan ke Telegram segera saat status URL berubah (`UP → DOWN` maupun `DOWN → UP`).
- **Notifikasi Rutin (Tiap 1 Jam):** Mengirim pesan rekap status seluruh URL setiap `HOURLY_REPORT_MINUTES` (default 60 menit).
- **Perintah Telegram:** `/list`, `/status`, `/check`, `/add <url> [label]`, `/remove <url>`, `/pause <url>`, `/resume <url>`.

## Setup Lokal

1. **Install dependencies**
   ```bash
   bun install
   ```

2. **Siapkan PostgreSQL & Database**
   Pastikan PostgreSQL berjalan, lalu buat database `webmonitor`:
   ```bash
   createdb webmonitor
   ```
   *(Tabel `monitored_urls` dan `check_logs` akan dibuat otomatis saat aplikasi pertama kali dijalankan).*

3. **Konfigurasi Environment**
   ```bash
   cp .env.example .env
   ```
   Isi `TELEGRAM_BOT_TOKEN`, `ALLOWED_CHAT_IDS`, dan `DATABASE_URL` di `.env`.

4. **Jalankan di Lokal**
   ```bash
   bun run dev
   ```

5. **Typecheck & Unit Test**
   ```bash
   bun run typecheck
   bun test
   ```

## Deploy di VPS Linux (systemd)

1. Copy project ke `/opt/webmonitor` dan install dependencies (`bun install --production`).
2. Buat `.env` di `/opt/webmonitor/.env`.
3. Copy `deploy/webmonitor.service` ke `/etc/systemd/system/webmonitor.service` (sesuaikan `User` dan path `bun` jika berbeda).
4. Aktifkan service agar berjalan nonstop:
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now webmonitor
   sudo systemctl status webmonitor
   ```
# webmonitor
