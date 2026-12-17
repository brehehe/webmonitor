# Product Requirements Document (PRD): Web Monitor Telegram Bot

**Versi:** 1.2 (Finalized)  
**Tanggal:** 17 Desember 2026  
**Status:** Disetujui — Siap Implementasi  

---

## 1. Ringkasan Eksekutif

**Web Monitor Telegram Bot** adalah sistem pemantauan (*uptime monitoring*) otomatis yang berjalan 24/7 (nonstop) untuk memeriksa ketersediaan dan aksesibilitas daftar URL/website yang telah ditentukan. Hasil pemantauan dikirimkan langsung ke Telegram menggunakan Bot API, sehingga pemilik website dapat mengetahui secara real-time apakah website mereka dapat diakses (*UP*) atau mengalami gangguan (*DOWN*).

---

## 2. Tujuan & Sasaran

- **Pemantauan Nonstop:** Memeriksa seluruh daftar link secara berkala dan otomatis tanpa perlu pengecekan manual.
- **Notifikasi Cepat via Telegram:** Mengirimkan informasi status aksesibilitas link (dapat diakses vs tidak dapat diakses) secara jelas dan informatif.
- **Deteksi Dini Gangguan:** Meminimalkan *downtime* dengan memberi tahu pemilik website sesegera mungkin ketika link gagal diakses (timeout, error 5xx, DNS gagal, SSL error, dll).
- **Mudah Dikelola:** Daftar link dan kontrol bot dapat dikelola dengan mudah (baik lewat konfigurasi maupun perintah Telegram).

---

## 3. Ruang Lingkup (Scope)

### 3.1. Fase 1 — MVP (Minimum Viable Product)
- Pengecekan daftar URL HTTP/HTTPS secara terjadwal dan nonstop (interval dapat diatur, mis. setiap 1–5 menit).
- Pengecekan aksesibilitas berdasarkan HTTP status code, timeout, dan network error.
- **Notifikasi 2 Kategori via Telegram:**
  1. **Notifikasi Langsung (Status Change):** Otomatis terkirim saat status URL berubah (`UP → DOWN` maupun `DOWN → UP`).
  2. **Notifikasi Rutin (Hourly Recap):** Terkirim rutin setiap **1 jam sekali** berisi rekap status seluruh link yang dimonitor.
- Mekanisme *retry* singkat sebelum menandai link *DOWN* (mengurangi *false positive*).
- Penyimpanan data menggunakan **PostgreSQL** (daftar URL, status terakhir, dan riwayat pengecekan) serta manajemen via perintah Telegram (`/add`, `/remove`, `/list`, `/status`, `/check`).
- Konfigurasi berbasis `.env` (Bot Token, `ALLOWED_CHAT_IDS`, `DATABASE_URL`, interval scan, timeout).

### 3.2. Fase 2 — Pengembangan Lanjutan (Post-MVP)
- Perintah `/pause` dan `/resume` per-URL atau global.
- Analitik uptime harian/mingguan dan grafik/statistik *response time* (latency) dari riwayat PostgreSQL.
- Pengecekan lanjutan: validasi kata kunci di halaman (*keyword check*), peringatan masa berlaku sertifikat SSL (*SSL expiry alert*).
- Dukungan multi-penerima / grup Telegram dengan pembatasan akses admin.

---

## 4. Alur Kerja Sistem (Workflow)

```mermaid
flowchart TD
    A[Scheduler / Loop Nonstop] --> B[Ambil Daftar URL Aktif]
    B --> C[Scan URL Secara Paralel / Terbatas]
    C --> D{Request HTTP/HTTPS Berhasil & Status Valid?}
    D -- Ya (2xx / 3xx) --> E[Catat Status: ACCESSIBLE / UP + Latency]
    D -- Tidak (Timeout / 4xx / 5xx / Error) --> F[Retry 1-2x]
    F --> G{Masih Gagal?}
    G -- Tidak --> E
    G -- Ya --> H[Catat Status: NOT ACCESSIBLE / DOWN + Alasan Error]
    E --> I[Evaluasi Aturan Notifikasi]
    H --> I
    I --> J[Kirim Pesan ke Telegram Bot]
    J --> K[Tunggu Interval Berikutnya]
    K --> A
```

---

## 5. Kebutuhan Fungsional

### 5.1. Engine Pemantauan (Web Scanner)
| ID | Fitur | Deskripsi |
| :--- | :--- | :--- |
| FR-01 | **Loop Nonstop** | Bot menjalankan siklus pengecekan terus-menerus sesuai interval yang dikonfigurasi (misal default: setiap 60 detik atau 300 detik). |
| FR-02 | **Kriteria Aksesibilitas** | Link dianggap **Dapat Diakses (UP)** jika merespons dalam batas `timeout` (mis. 10 detik) dengan HTTP status code `200–399` (atau status code kustom yang diizinkan). Dianggap **Tidak Dapat Diakses (DOWN)** jika terjadi timeout, DNS error, SSL/TLS error, connection refused, atau HTTP status `4xx`/`5xx`. |
| FR-03 | **Retry Mechanism** | Jika pengecekan pertama gagal, sistem melakukan percobaan ulang (mis. 2 kali dengan jeda 3–5 detik) sebelum menyimpulkan link benar-benar tidak dapat diakses. |
| FR-04 | **Concurrency Control** | Jika jumlah link banyak, pengecekan dilakukan secara paralel dengan batas tertentu (mis. maksimal 5–10 request bersamaan) agar tidak membebani CPU/jaringan server bot. |

### 5.2. Sistem Notifikasi Telegram (2 Kategori)

1. **Kategori 1 — Notifikasi Langsung (Perubahan Status / Real-time)**
   - **Saat Link Mati (`UP → DOWN`):** Bot langsung mengirim pesan peringatan ke Telegram ketika suatu link gagal diakses setelah melewati mekanisme *retry*.
   - **Saat Link Kembali Aktif (`DOWN → UP`):** Bot langsung mengirim pesan pemulihan ketika link yang sebelumnya mati kembali dapat diakses normal.
   - *Catatan:* Untuk status baru pertama kali dicek (`UNKNOWN → DOWN`), bot juga langsung mengirim peringatan jika link sudah dalam kondisi tidak dapat diakses.

2. **Kategori 2 — Notifikasi Rutin (Rekap Tiap 1 Jam)**
   - Setiap **1 jam sekali** (terjadwal), bot mengirim 1 pesan rekap kondisi seluruh link URL yang sedang dimonitor (berapa yang *UP*, berapa yang *DOWN*, beserta daftar masing-masing link dan *latency*/status terakhirnya).

3. **Cek Manual / On-Demand (`/status` & `/check`)**
   - Pengguna dapat mengecek status seluruh link kapan saja melalui perintah Telegram di luar jadwal rutin.

#### Contoh Format Pesan Telegram

**Saat Link Dapat Diakses:**
```text
✅ [ACCESSIBLE] https://example.com
Status: 200 OK
Response Time: 245 ms
Waktu Cek: 2026-12-17 15:45:00 WIB
```

**Saat Link Tidak Dapat Diakses:**
```text
🚨 [NOT ACCESSIBLE] https://example.com
Status: Timeout / Connection Refused (atau 502 Bad Gateway)
Detail: Request timed out after 10000ms
Waktu Cek: 2026-12-17 15:45:00 WIB
```

**Format Rekap Rutin (Tiap 1 Jam):**
```text
📊 Rekap Monitoring Web — Per 1 Jam (16:00:00 WIB)
Total: 3 Link | ✅ Aktif: 2 | 🚨 Mati: 1

✅ https://web1.com (200 OK - 180ms)
✅ https://web2.com (200 OK - 310ms)
🚨 https://web3.com (503 Service Unavailable)
```

### 5.3. Perintah Bot Telegram (Commands)
| Command | Fungsi |
| :--- | :--- |
| `/start` | Menampilkan informasi bot dan daftar perintah yang tersedia. |
| `/status` | Menampilkan status terakhir dari seluruh link yang dimonitor. |
| `/check` | Memicu pengecekan langsung (*on-demand*) di luar jadwal interval. |
| `/list` | Menampilkan daftar semua URL yang terdaftar beserta interval/status aktifnya. |
| `/add <url>` | *(Fase 2 / Opsional MVP)* Menambahkan URL baru ke daftar monitoring. |
| `/remove <url>` | *(Fase 2 / Opsional MVP)* Menghapus URL dari daftar monitoring. |
| `/pause` / `/resume` | Menjeda atau melanjutkan notifikasi/monitoring sementara. |

---

## 6. Kebutuhan Non-Fungsional

- **Reliabilitas (24/7 Nonstop):** Bot harus tahan terhadap error jaringan sementara (tidak boleh crash jika 1 URL gagal atau koneksi internet terputus sesaat). Menggunakan process manager seperti **PM2**, **systemd**, atau **Docker** (`restart: always`) untuk auto-recovery.
- **Keamanan:**
  - `TELEGRAM_BOT_TOKEN` disimpan di environment variable (`.env`), tidak di-hardcode.
  - Whitelist `ALLOWED_CHAT_IDS` agar hanya pemilik/grup tertentu yang bisa menerima laporan dan menjalankan command bot.
  - Validasi format URL (`http://` / `https://`) saat penambahan link.
- **Performa & Rate Limit:**
  - Menggunakan antrean/jeda pengiriman pesan Telegram agar tidak melebihi batas Telegram API (~30 pesan/detik global, ~20 pesan/menit ke grup yang sama).
- **Logging:** Menyimpan log aktivitas dan error ke file/console dengan timestamp untuk memudahkan debugging.

---

## 7. Tech Stack & Lingkungan Deployment (Confirmed)

- **Runtime & Bahasa:** **Bun** + **TypeScript**
- **Telegram Bot:** `grammy` (ringan, TypeScript-first, kompatibel penuh dengan Bun)
- **HTTP Client:** `fetch` bawaan Bun + `AbortSignal.timeout()` untuk kontrol timeout yang presisi
- **Database:** **PostgreSQL** (menggunakan `postgres` / `Bun.sql`) untuk menyimpan daftar URL (`monitored_urls`), status terakhir, dan riwayat pengecekan (`check_logs`)
- **Development Lokal:** Menjalankan `bun --watch src/index.ts` di mesin lokal (terhubung ke PostgreSQL lokal / Docker)
- **Production (VPS Linux):** Menjalankan proses nonstop menggunakan **systemd** service (atau **PM2** / **Docker** dengan Bun) dengan auto-restart jika terjadi crash atau server reboot

---

## 8. Rencana Implementasi (Milestones)

1. **Tahap 1 — Setup & Konfigurasi:** Inisialisasi project, konfigurasi `.env` (Bot Token, Chat ID, interval, timeout), dan daftar URL awal.
2. **Tahap 2 — Core Scanner:** Implementasi pengecekan HTTP/HTTPS paralel, timeout handling, dan logika retry.
3. **Tahap 3 — Integrasi Telegram:** Implementasi pengiriman pesan notifikasi (status UP & DOWN) dan formatter pesan.
4. **Tahap 4 — Bot Commands & Kontrol:** Implementasi command `/start`, `/status`, `/check`, `/list`, serta proteksi whitelist Chat ID.
5. **Tahap 5 — Testing & Deployment:** Uji simulasi web UP/DOWN, uji koneksi putus, dan setup agar berjalan nonstop (Docker/PM2).

---

## 9. Keputusan Terkonfirmasi

1. **Tech Stack:** Bun + TypeScript (`grammy` + `fetch` bawaan Bun).
2. **Database:** PostgreSQL (`DATABASE_URL` di `.env`) untuk daftar URL, status terkini, dan log riwayat pengecekan.
3. **Aturan Notifikasi (2 Kategori):**
   - **Langsung:** Saat terjadi perubahan status (`UP → DOWN` dan `DOWN → UP`).
   - **Rutin:** Rekap seluruh URL yang dimonitor setiap **1 jam sekali**.
4. **Manajemen Link:** Tersimpan di PostgreSQL dan dapat dikelola langsung dari chat Telegram (`/add`, `/remove`, `/list`, `/status`, `/check`).
5. **Lingkungan:** Pengembangan awal di **lokal**, lalu di-deploy nonstop di **VPS Linux** (disiapkan konfigurasi `systemd` / Docker).
