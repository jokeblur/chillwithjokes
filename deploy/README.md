use-trip-live-CY3G9ALt.js:2 WebSocket connection to 'wss://chillwithjokes.my.id/app/3e33f28e0cb3400bc3163147f36f7090205af1a83765868107e7556cecf0325c?protocol=7&client=js&version=8.6.0&flash=false' failed: Error during WebSocket handshake: Unexpected response code: 404# Panduan VPS Nginx

Contoh ini untuk Ubuntu/Debian, satu VPS dengan Nginx dan PHP-FPM langsung
melayani HTTPS, MySQL/MariaDB di server yang sama, serta aplikasi
`chillwithjokes.my.id` di `/var/www/chillwithjokes`. Konfigurasi Nginx di
repo disesuaikan untuk Ubuntu 24.04 dan PHP 8.4-FPM. Belum ada koneksi langsung
ke VPS, jadi jalankan langkah-langkahnya secara berurutan dan periksa hasilnya.

## 1. Persiapan

- DNS A untuk `chillwithjokes.my.id` saat terakhir diperiksa mengarah ke
  `202.10.34.24`. Pastikan IP itu benar-benar VPS milikmu dan port 80/443
  diizinkan. Jangan buka port Reverb 8080 ke internet.
- Siapkan Nginx, PHP-FPM dan PHP CLI **8.3 atau lebih baru** dengan ekstensi
  yang diminta Composer, termasuk `pdo_mysql`, `mbstring`, `xml`, `curl`,
  `zip`, `bcmath`, `fileinfo`, `gd`, dan `openssl`; juga MySQL/MariaDB, Composer,
  Node.js 22.12 atau lebih baru, npm, Certbot, dan systemd. Sesuaikan paket
  dengan OS.
- Buat database kosong dan akun database khusus aplikasi dengan izin hanya pada
  database tersebut. Simpan password di tempat aman, jangan kirim ke chat.
- Salin source aplikasi dan kedua lockfile ke direktori tersebut. Jangan
  menyalin `.env`, `vendor`, `node_modules`, `public/hot`, cache Laravel,
  atau database sementara dari komputer tanpa memahami isinya.
- Siapkan user deploy dan grup web server (`www-data` di contoh). Source
  sebaiknya dimiliki user deploy dan dapat dibaca grup web; hanya `storage`
  dan `bootstrap/cache` yang perlu bisa ditulis oleh PHP-FPM dan worker.
  Jangan gunakan `chmod 777`.

**Data yang sudah ada:** backup database, file galeri di `storage/app/private`,
file lain yang digunakan aplikasi, dan `APP_KEY` secara aman sebelum pindah.
Jika database lokal dan VPS berbeda jenis, misalnya SQLite ke MySQL, jangan
menyalin file database atau menjalankan seeder sebagai pengganti migrasi data.
Lakukan konversi/import yang kompatibel dan uji hasilnya di staging. File Drive
tetap di Drive; token koneksinya ada di database dan dienkripsi dengan `APP_KEY`.

## 2. Konfigurasi aplikasi

Pada instalasi baru, buat `.env` dari `.env.example` dan edit langsung di VPS.
File ini harus dapat dibaca PHP-FPM/worker, tetapi tidak dapat dibaca publik
atau pengguna lain; contohnya pemilik user deploy, grup `www-data`, mode `640`.
Atur sedikitnya:

```dotenv
APP_NAME="Family Gathering"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://chillwithjokes.my.id
LOG_LEVEL=warning

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=family_gathering
DB_USERNAME=family_gathering
DB_PASSWORD=ISI_DI_VPS

SESSION_DRIVER=database
SESSION_SECURE_COOKIE=true
QUEUE_CONNECTION=database
CACHE_STORE=database
FILESYSTEM_DISK=local
```

Jangan isi contoh password sebagai password sebenarnya. Untuk data hasil
pindahan, gunakan `APP_KEY` asli dan **jangan**
buat kunci baru: token Drive dan data terenkripsi lama dapat menjadi tidak
terbaca. Jangan bagikan `.env` atau kunci.

Login berkelanjutan menggunakan cookie remember Laravel, bukan jaminan login
selamanya. Atur SMTP sungguhan sebelum menggunakan reset password; nilai
`MAIL_MAILER=log` tidak mengirim email. Untuk Drive, daftarkan URI tepat
`https://chillwithjokes.my.id/admin/google-drive/callback` di Google Cloud dan
lengkapi variabel Drive di `.env`, lalu hubungkan dari panel admin.

## 3. Instalasi dan build

Jalankan sebagai user deploy di direktori aplikasi, dengan versi PHP CLI yang
sama dengan PHP-FPM:

```bash
cd /var/www/chillwithjokes
composer install --no-dev --optimize-autoloader --no-interaction
npm ci --include=dev
```

Untuk instalasi baru tanpa data terenkripsi lama, jalankan
`php artisan key:generate --force` **sekali saja** sekarang. Jangan jalankan
perintah tersebut saat memindahkan database yang sudah memakai `APP_KEY`.
Kemudian:

```bash
npm run build
php artisan migrate --force
php artisan storage:link
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

`storage:link` dibuat sekali; jika sudah ada, periksa bahwa tautannya benar,
jangan menimpanya sembarangan. Untuk **database baru yang benar-benar kosong**
saja, jalankan `php artisan db:seed --force` setelah migrasi. Seeder mengisi
contoh perjalanan, bukan data pindahan. Jangan menjalankannya pada database
yang sudah berisi data tanpa meninjau dampaknya.

Pada instalasi baru, daftarkan akun dari website setelah HTTPS aktif, lalu
jadikan akun tersebut admin dengan `php artisan trip:make-admin EMAIL_AKUN`.
Gunakan email akun yang benar-benar didaftarkan dan jangan membagikan password.

Pastikan user PHP-FPM dan service dapat menulis `storage` dan
`bootstrap/cache`. Sebagai contoh, setelah menyesuaikan user/grup:

```bash
sudo chgrp -R www-data storage bootstrap/cache
sudo chmod -R ug+rwX storage bootstrap/cache
sudo find storage bootstrap/cache -type d -exec chmod g+s {} +
```

Atur `upload_max_filesize=5M`, `post_max_size=56M`, dan
`max_file_uploads=20` pada konfigurasi **PHP-FPM**, lalu restart service PHP-FPM
yang sesuai. Konfigurasi Nginx contoh memakai `client_max_body_size 56m` untuk
hingga 10 foto masing-masing 5 MB ditambah overhead. Pastikan PHP mempunyai
memory dan timeout yang cukup untuk memproses unggahan; uji batas pada staging.

## 4. HTTPS dan Nginx

Contoh [nginx.conf.example](nginx.conf.example) menggunakan domain ini,
direktori `/var/www/chillwithjokes`, socket `/run/php/php8.4-fpm.sock`, dan
sintaks HTTP/2 yang kompatibel dengan Nginx Ubuntu 24.04. Pastikan domain
tidak bentrok dengan server block lain.

Untuk memperoleh sertifikat pertama dengan webroot, buat direktori
`/var/www/letsencrypt` yang dapat dibaca Nginx, misalnya dengan
`sudo install -d -m 755 /var/www/letsencrypt`. Aktifkan **sementara** server
block HTTP khusus domain yang memuat lokasi challenge berikut:

```nginx
server {
    listen 80;
    server_name chillwithjokes.my.id;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/letsencrypt;
    }
    location / { return 404; }
}
```

Periksa `sudo nginx -t`, reload Nginx, lalu jalankan:

```bash
sudo certbot certonly --webroot -w /var/www/letsencrypt -d chillwithjokes.my.id
```

Setelah sertifikat tersedia, ganti server block sementara dengan contoh Nginx
yang telah disesuaikan. Jalankan `sudo nginx -t` dan, hanya jika berhasil,
`sudo systemctl reload nginx`. Pastikan renewal Certbot terjadwal, jalankan
`sudo certbot renew --dry-run`, dan konfigurasikan deploy hook Certbot untuk
reload Nginx setelah sertifikat baru diterbitkan. Periksa kembali HTTPS dan
jadwal renewal; tidak cukup hanya memasang sertifikat sekali.
Contohnya, buat file executable
`/etc/letsencrypt/renewal-hooks/deploy/reload-nginx` berisi:

```sh
#!/bin/sh
systemctl reload nginx
```

Pastikan hook dimiliki root dan executable. Jangan menimpa hook lain yang
sudah ada; `certbot renew --dry-run` tidak selalu menjalankan deploy hook
tanpa opsi `--run-deploy-hooks`.

## 5. Queue, Reverb, dan scheduler

Realtime memerlukan queue worker **dan** Reverb. Buat nilai acak terpisah
untuk ID, key, dan secret Reverb; simpan di `.env`, bukan di source/chat:

```dotenv
BROADCAST_CONNECTION=reverb
REVERB_APP_ID=ISI_ID
REVERB_APP_KEY=ISI_KEY
REVERB_APP_SECRET=ISI_SECRET
REVERB_SERVER_HOST=127.0.0.1
REVERB_SERVER_PORT=8080
REVERB_HOST=127.0.0.1
REVERB_PORT=8080
REVERB_SCHEME=http
REVERB_CLIENT_HOST=chillwithjokes.my.id
REVERB_CLIENT_PORT=443
REVERB_CLIENT_SCHEME=https
```

Host `REVERB_HOST` di atas adalah jalur **server-ke-Reverb** lokal, sedangkan
`REVERB_CLIENT_HOST` adalah domain publik yang diakses browser melalui WSS
dan Nginx. Setelah mengubah `.env`, jalankan `php artisan config:cache`.
Salin dan sesuaikan contoh [queue](family-gathering-queue.service.example)
dan [Reverb](family-gathering-reverb.service.example) ke
`/etc/systemd/system/family-gathering-queue.service` dan
`/etc/systemd/system/family-gathering-reverb.service`. Periksa user, grup,
path PHP dan aplikasi, lalu:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now family-gathering-queue
sudo systemctl enable --now family-gathering-reverb
sudo systemctl status family-gathering-queue family-gathering-reverb
```

Tambahkan satu baris cron berikut **untuk user aplikasi** (`crontab -e`);
jangan mengganti crontab yang sudah ada:

```cron
* * * * * cd /var/www/chillwithjokes && /usr/bin/php artisan schedule:run >> /dev/null 2>&1
```

Scheduler dibutuhkan untuk checklist otomatis dan penerbitan penghargaan.
Setelah update aplikasi, backup dahulu, deploy source dan aset, jalankan
migrasi yang diperlukan serta ulangi cache pada langkah 3, kemudian restart
kedua service agar memuat kode dan konfigurasi terbaru. Periksa status dan
log service jika gagal.

## 6. Pemeriksaan setelah pemasangan

- Buka `https://chillwithjokes.my.id/up`, halaman awal, login, dan dashboard.
  Pastikan HTTP diarahkan ke HTTPS, `APP_DEBUG=false`, dan `.env` tidak dapat
  diakses melalui web. Jangan menampilkan nilai rahasia saat memeriksa.
- Uji akun admin dan persetujuan peserta, CRUD, checklist dari dua sesi, dan
  koneksi realtime/WSS. Periksa worker dan Reverb jika pembaruan tidak tiba.
- Periksa scheduler dan jadwal WIB; uji penghargaan hanya dengan data staging.
- Uji galeri, batas unggahan, foto lama, koneksi Drive, backup dan pemulihan.
  Drive sungguhan membutuhkan kredensial dan persetujuan akun pemilik.
- Buka domain HTTPS di HP Android dan iPhone, uji pemasangan PWA, login kembali,
  dan tampilan offline. `localhost` di HP mengarah ke HP, bukan VPS/komputer.

Jangan menjalankan `migrate:fresh`, menghapus database, mengganti `APP_KEY`,
atau menjalankan seeder ulang pada data produksi sebagai langkah update rutin.
