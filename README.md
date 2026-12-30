# Trip Planner 2027

## Deployment VPS

Panduan dan contoh Nginx, worker, serta Reverb tersedia di
[deploy/README.md](deploy/README.md). Contoh tersebut harus disesuaikan dengan
domain, versi PHP-FPM, dan direktori VPS sebelum dipakai. Tidak ada deployment
otomatis atau perubahan pada data lokal.

## Aplikasi di HP dan sesi login

Aplikasi dapat dipasang menggunakan tombol **Instal aplikasi** pada halaman
awal di HP. Jika browser tidak menyediakan prompt instalasi, ikuti petunjuk
yang muncul; pada iPhone gunakan Safari → Bagikan → Tambah ke
Layar Utama. PWA memerlukan HTTPS di VPS (localhost bisa digunakan saat uji).
Saat offline, aplikasi hanya menampilkan pesan koneksi, bukan data perjalanan.

Saat halaman aplikasi dimuat, splash screen menggunakan desain Family
Gathering dan menutup otomatis setelah aplikasi siap. Navigasi antarhalaman
tidak menampilkan splash kembali; halaman offline tetap menampilkan pesan
koneksi.

Login, pendaftaran, dan passkey menggunakan fitur "ingat saya" Laravel secara
otomatis. Sesi dapat dipulihkan setelah browser ditutup atau sesi biasa berakhir,
tetapi tidak dapat dijamin selamanya: browser dapat membatasi masa cookie atau
menghapusnya, dan pengguna harus login kembali jika data situs dihapus, kata
sandi berubah, atau token dicabut. Di perangkat bersama, gunakan tombol
**Keluar** agar orang lain tidak mengakses akun. Jika aplikasi di layar utama
tidak berbagi login dengan Safari/browser, login sekali di aplikasi terpasang.
Pengguna yang sudah masuk sebelum fitur ini dipasang perlu keluar dan masuk
kembali sekali agar perangkat menerima cookie "ingat saya".

Saat peserta yang disetujui membuka aplikasi atau kembali dari latar belakang,
pop-up menampilkan semua kegiatan yang sedang berlangsung menurut waktu WIB.
Kegiatan tanpa jam mulai tidak ditampilkan. Akhir kegiatan mengikuti jam
selesai jika ada; jika tidak, kegiatan berlangsung sampai jam mulai berikutnya
yang lebih besar pada hari itu, atau tengah malam untuk kegiatan terakhir.
Jam mulai termasuk, jam selesai tidak termasuk. Pop-up tidak mengubah status
atau checklist, dan tidak muncul untuk admin, tamu, atau jika tidak ada kegiatan.
Jika koneksi gagal, aplikasi menampilkan pemberitahuan alih-alih jadwal lama.

## Musik perjalanan

Admin dapat mengelola playlist dari **Dashboard → Playlist perjalanan**.
Unggah file MP3, M4A, OGG, atau WAV hingga 20 MB; judul dan penyanyi boleh
diisi, dengan judul otomatis diambil dari nama file bila dikosongkan. File
disimpan privat dan hanya dapat diputar oleh peserta yang disetujui serta
pengunjung yang mendapat akses Intip. Tombol **Lagu berikutnya** berada di
bawah tombol Putar dan berpindah ke lagu berikutnya dalam playlist. Info judul
dan penyanyi muncul sebentar saat lagu berganti. Lagu bawaan tetap digunakan
sebelum admin mengunggah lagu.

## Penghargaan dan sertifikat

Admin menghubungkan setiap akun yang sudah disetujui ke orang yang sesuai melalui
**Info trip → Peserta → Ubah → Akun aplikasi**. Daftar peserta tetap dapat
memuat orang tanpa akun. Menu **Packing** peserta langsung membuka packing
pribadi, terpisah dari checklist bersama. Admin dapat membuka packing pribadi
melalui halaman packing bersama.
Admin juga dapat mengunggah, mengganti, atau menghapus foto sertifikat peserta
melalui **Info trip → Peserta → Ubah**. Foto yang tersedia otomatis tampil pada
sertifikat setelah diterbitkan dan mengikuti perubahan foto berikutnya.

### Jabatan dan badge pengguna

Jabatan dihitung otomatis dan tampil di identitas pengguna serta di samping
nama setiap pengunggah foto di galeri. Jabatan awal adalah **Si Paling Jalan
Jalan** (1 bintang). **Si Paling Mengerti** (2 bintang) didapat setelah
pengguna membuka aplikasi sebelum perjalanan dan setidaknya sekali selama
tanggal acara.

**Si Paling Aktif** (3 bintang) memerlukan packing pribadi minimal 80% sebelum
hari pertama dan kunjungan aplikasi dalam 24 jam terakhir. Progres packing yang
mencapai batas itu sebelum hari pertama tetap tercatat setelah acara dimulai.
**Si Paling Eksis** (3 bintang) memerlukan minimal empat foto dalam 30 hari;
jika syarat Aktif dan Eksis sama-sama terpenuhi, kedua jabatan tampil.

**Si Paling Jenius** (4 bintang) didapat setelah menjawab keenam soal kuis yang
ditugaskan pada hari tersebut; jawaban benar tidak diwajibkan. Jabatan ini
dihitung ulang setiap hari dan hilang sampai semua soal hari baru dijawab.
Pangkat tertinggi, **Panglima Tempur** (5 bintang), memerlukan aktivitas pada
minimal enam hari dalam tujuh hari terakhir, packing pribadi 80% sebelum hari
pertama, dan minimal lima foto dalam 30 hari. Panglima Tempur menggantikan
jabatan lainnya.

Penilaian: Si Paling Aktif mendapat 1 poin per hari aktif membuka halaman trip,
1 per barang pribadi yang siap, dan 1 per posting galeri (maksimal 3 posting per
hari WIB). Si Paling Siap dinilai dari jumlah barang pribadi siap; Si Paling
Eksis dari jumlah posting dengan batas yang sama. Hari aktif mulai tercatat
sejak fitur dipasang, bukan dari riwayat sebelumnya. Skor nol tidak memenangkan
kategori; peserta tanpa aktivitas mendapat Si Paling Biasa. Nilai tertinggi
yang sama mendapat penghargaan bersama.

Pada hari terakhir harus ada **tepat satu** kegiatan bernama `Berangkat pulang`
dan admin harus mengisi jam mulainya. Ketika waktunya tiba, scheduler mengunci
hasil berdasarkan daftar peserta saat itu; peserta yang ditambahkan setelahnya
tidak termasuk. Jika jam belum diisi atau nama kegiatan tidak cocok, hasil tidak
terbit. Scheduler wajib aktif seperti dijelaskan di bawah; kunjungan aplikasi
setelah jadwal juga akan mencoba menerbitkannya. Hasil dan halaman sertifikat
tersedia untuk peserta, admin, dan tamu yang masuk melalui Intip. Sertifikat
dapat dicetak atau disimpan sebagai PDF menggunakan browser.
Perubahan yang sedang diproses tepat di sekitar waktu pengumuman dapat tidak
terhitung jika bersamaan dengan penerbitan. Hindari mengubah data peserta,
packing, dan galeri pada saat tersebut.

Admin dapat melihat desain sertifikat contoh dari Dashboard → Penghargaan &
sertifikat → Preview sertifikat kapan saja, termasuk sebelum hasil diumumkan.

Admin dapat mengganti judul utama hero melalui **Dashboard → Nama perjalanan
→ Atur**. Nama terbaru juga digunakan oleh semua sertifikat, termasuk yang
sudah terbit; nama peserta dan penghargaan tetap terkunci.

## Penyelesaian kegiatan otomatis

Kegiatan otomatis dicentang saat jam selesai tiba. Jika jam selesai tidak diisi,
kegiatan dicentang saat jam mulai kegiatan berikutnya pada hari yang sama tiba.
Kegiatan tanpa jam selesai maupun kegiatan berikutnya yang memiliki jam mulai
tetap ditandai manual. Agenda dashboard menampilkan semua kegiatan hari ini,
atau hari pertama sebelum perjalanan dan hari terakhir setelah perjalanan.
Kegiatan yang selesai tetap terlihat dengan coretan untuk tamu Intip, peserta,
dan admin. Dashboard memperbarui data setiap 30 detik.

Jalankan scheduler Laravel agar otomatisasi bekerja tanpa kunjungan pengguna.
Di VPS, tambahkan cron untuk pengguna aplikasi (sesuaikan direktori dan PHP):

```cron
* * * * * cd /path/ke/aplikasi && php artisan schedule:run >> /dev/null 2>&1
```

Untuk pengujian lokal, jalankan `php artisan schedule:work` selama diperlukan.

## Tanggal perjalanan

Admin mengubah tanggal mulai dan selesai melalui **Dashboard → Tanggal
pelaksanaan → Atur**, dengan durasi 1–7 hari. Tanggal dimasukkan dalam format
DD/MM/YY, dengan tahun 00–99 berarti 2000–2099. Tanggal lama tidak berubah
sampai admin menyimpan tanggal baru. Tanggal rundown bergeser mengikuti
tanggal mulai, sedangkan tanggal penginapan dan lomba tetap dan harus diperbarui
secara terpisah. Jika durasi diperpendek, hari yang masih memiliki kegiatan atau
foto tidak dapat dihapus. Pindahkan atau hapus kegiatannya dan hapus fotonya
terlebih dahulu. Hari baru ditambahkan tanpa kegiatan.

## Persetujuan akun peserta

Akun baru harus disetujui admin sebelum mengakses
dashboard, rundown, packing, informasi privat, checklist, atau unggahan galeri.
Halaman publik dan galeri tetap dapat dilihat tanpa persetujuan. Admin membuka
**Rundown → Atur akses peserta → Setujui akun**; izin mencentang kegiatan
diatur terpisah. Akun yang sudah ada saat migrasi tetap disetujui.
Periksa daftar akun lama sebelum aplikasi dibuka untuk umum.

Verifikasi email dinonaktifkan; alamat email belum dibuktikan sebagai milik
pendaftar. Persetujuan admin tetap wajib. Reset kata sandi tetap membutuhkan
layanan email yang dikonfigurasi; `MAIL_MAILER=log` tidak mengirim email ke inbox.

## Pertanyaan Intip

Admin dapat menambah, mengubah, dan menghapus pertanyaan dari **Dashboard →
Pertanyaan untuk intip → Atur**. Tambahkan sedikitnya dua pertanyaan agar
tebakan berganti setiap kali tombol Intip dibuka. Jawaban lama tidak dapat
ditampilkan kembali; saat mengubah pertanyaan, kosongkan jawaban untuk
mempertahankannya. Perubahan daftar membatalkan akses Intip sebelumnya sehingga
pengunjung perlu menjawab lagi. Pertanyaan lama dipertahankan saat migrasi.
Jawaban tidak membedakan huruf besar-kecil dan mengabaikan semua spasi.
Untuk jawaban yang disimpan sebelum aturan ini berlaku, admin perlu mengedit
pertanyaan dan mengisi ulang jawabannya agar semua variasi spasi diterima;
sebelum itu jawaban lama tetap dapat digunakan seperti sebelumnya.

Tebakan merupakan akses ringan, bukan perlindungan untuk informasi rahasia:
jawaban dapat dibagikan oleh pengunjung.

## Kuis harian

Admin dapat melihat, menambah, mengubah, menonaktifkan, dan menghapus
pertanyaan esai atau pilihan ganda A/B/C melalui **Dashboard → Pertanyaan
kuis → Atur**, atau mengimpor file Excel (.xlsx/.xls) dan CSV. Soal yang sudah
pernah dipakai tidak dapat dihapus agar riwayat jawaban dan skor tetap aman;
nonaktifkan soal tersebut. Unduh template Excel dari bagian impor untuk mendapatkan sheet
pertanyaan kosong dan petunjuk pengisian. Baris pertama menjadi judul kolom:
`Pertanyaan`, `Jenis`, `Jawaban`,
`A`, `B`, `C`. Kolom `Pertanyaan` dan `Jawaban` wajib; jenis soal dapat diisi
`Esai` atau `Pilihan Ganda`. Untuk esai, `Jawaban` berisi jawaban benar. Untuk
pilihan ganda, isi pilihan A/B/C dan isi `Jawaban` dengan huruf opsi yang benar.
Baris esai boleh membiarkan kolom A/B/C kosong. Import menerima hingga 500 soal
per file, memvalidasi semua baris sebelum menyimpan, dan membatalkan seluruh
import jika ada baris yang tidak valid.

Jawaban tidak membedakan huruf besar-kecil dan mengabaikan spasi. Jawaban
disimpan sebagai hash untuk pemeriksaan dan terenkripsi untuk ditampilkan hanya
setelah peserta salah menjawab. Untuk soal lama bertipe esai yang dibuat sebelum
fitur ini, admin perlu mengedit dan mengisi ulang jawaban benar karena hash lama
tidak dapat dikembalikan menjadi teks. Kuis harian memerlukan sedikitnya 50
pertanyaan aktif. Setiap peserta mendapat enam pertanyaan acak yang disimpan
khusus untuk akunnya pada hari tersebut, mulai tanggal pertama perjalanan.
Sebelum tanggal tersebut, kuis dan leaderboard belum tersedia. Satu pertanyaan
ditampilkan setiap kali peserta membuka aplikasi; pertanyaan yang belum
dijawab tetap menunggu.
Setiap pertanyaan hanya bisa dijawab sekali, dan jawaban benar bernilai 10 poin.

## Penyimpanan galeri Google Drive

1. Aktifkan Google Drive API di project Google Cloud. Pada Google Auth Platform,
   atur OAuth consent screen dan tambahkan akun pemilik Drive sebagai test user
   jika aplikasi masih berstatus Testing.
2. Buat OAuth client berjenis **Web application**. Tambahkan authorized redirect
   URI yang persis sesuai alamat aplikasi, misalnya
   `http://localhost:8000/admin/google-drive/callback` untuk pengujian lokal.
   Untuk VPS, tambahkan URL HTTPS domain sebenarnya dengan path yang sama.
3. Isi variabel berikut langsung di `.env`, tanpa membagikan rahasia:

    ```dotenv
    GOOGLE_DRIVE_CLIENT_ID=
    GOOGLE_DRIVE_CLIENT_SECRET=
    GOOGLE_DRIVE_ACCOUNT_EMAIL=
    ```

    Email harus sama dengan akun Drive yang akan mengotorisasi aplikasi.

4. Jalankan `php artisan migrate` dan `php artisan config:clear`, lalu masuk
   sebagai admin, buka galeri, dan pilih **Hubungkan Google Drive**. Masuk dengan
   akun yang dikonfigurasi dan berikan izin. Aplikasi membuat folder
   `Trip Planner 2027` pada koneksi pertama.
5. Unggah foto percobaan dan pastikan foto muncul di galeri dan folder Drive.

Sebelum Drive terhubung, unggahan disimpan di server. Foto lama tidak dipindahkan
otomatis. Setelah terhubung, unggahan baru masuk Drive; jika koneksi bermasalah,
unggahan gagal dan tidak diam-diam disimpan di server. Foto Drive diberi izin
publik: siapa pun yang memiliki tautannya dapat melihatnya. Menghapus postingan
tidak menghapus foto Drive atau izin publiknya; kelola arsip dan izinnya
langsung di Drive. Gambar mungkin tidak tampil jika koneksi Drive terputus.

Refresh token disimpan terenkripsi dengan `APP_KEY`; simpan cadangan kunci
tersebut dengan aman. OAuth External dalam mode Testing umumnya mengharuskan
penghubungan ulang setelah tujuh hari. Batas upload PHP dan Nginx harus cukup
untuk seluruh permintaan, hingga 10 foto masing-masing 5 MB.

## Hadiah game Kapalo Batu

Tiga peserta pertama yang menyelesaikan semua level dapat memilih satu dari tiga
kartu hadiah. Urutan pemenang dicatat saat level terakhir selesai, sedangkan
pilihan hadiah tersimpan satu kali per akun dan tidak dapat diubah. Admin tidak
masuk leaderboard. Admin dapat mengganti nama dan mengunggah foto JPG, PNG, atau
WEBP maksimal 5 MB untuk setiap kartu di halaman game, melihat daftar klaim pada
bagian **Klaim hadiah**, lalu menandai hadiah sebagai diberikan setelah
menyerahkannya kepada pemain.

Admin juga dapat membuat dan menonaktifkan **Pertanyaan penyelamat** dari
halaman game. Saat kepala pemain jatuh di Level 2, satu pertanyaan aktif dipilih
secara acak dan pemain memiliki 10 detik untuk menjawab. Jawaban benar
melanjutkan permainan dengan skor dikurangi 50 poin; jawaban salah atau waktu
habis mengakhiri permainan. Peserta hanya mendapat fitur ini di Level 2; admin
dapat menguji pertanyaan dengan memilih Level 2 langsung. Setelah kepala jatuh,
pop-up konfirmasi menawarkan **Lanjut** atau **Berhenti**. Memilih Lanjut baru
menampilkan pertanyaan dan memulai batas 10 detik. Fitur ini tidak berlaku di
Level 1 atau Level 3. Setiap permainan memberi maksimal dua kesempatan
penyelamatan; jumlahnya kembali menjadi dua saat game baru dimulai.

Di Level 2, sekitar 20% balok dipilih acak sebagai balok batu. Balok ini perlu
lima benturan untuk dihancurkan dan warnanya berubah lebih terang saat rusak.

Setidaknya satu pertanyaan harus aktif agar peluang penyelamat tersedia.
Jawaban pertanyaan disimpan dalam bentuk hash dan tidak ditampilkan kepada
pemain.

## Laporan aktivitas peserta

Admin dapat membuka **Laporan aktivitas** untuk melihat jumlah peserta yang
online dan sedang bermain Kapalo Batu, serta 10 peserta dengan durasi penggunaan
terlama. Data online dan game diperbarui setiap 15 detik; peserta dianggap
online jika mengirim heartbeat dalam 90 detik terakhir. Durasi dihitung saat
aplikasi terbuka dan tab terlihat, mulai sejak fitur laporan ini diaktifkan.
Riwayat penggunaan sebelum fitur dipasang tidak tersedia.
