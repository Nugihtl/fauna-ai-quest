# Fauna AI Quest

Fauna AI Quest adalah minigame edukasi tentang klasifikasi vertebrata dan pengaruh label terhadap prediksi. Pemain mengajari Fauna dengan memberi label pada foto hewan, lalu melihat hasil prediksi pada 25 foto uji. Game menggunakan HTML, CSS, dan JavaScript serta dapat dimainkan langsung di browser atau dimasukkan ke Kabiru sebagai modul game custom.

## Menjalankan game

Buka [public/index.html](public/index.html) di browser. Untuk menjalankannya lewat server lokal, sajikan folder `public`. Contoh dengan Python 3, jalankan perintah berikut lalu buka `http://localhost:8000`.

```bash
python -m http.server 8000 --directory public
```

- **Binary**. Pilih satu kelas target, lalu tandai setiap foto sebagai termasuk atau bukan termasuk kelas itu.
- **Kelompokkan**. Beri setiap foto satu label dari Mamalia, Aves, Reptil, Amfibi, atau Pisces.

Setelah memberi label pada 25 foto pertama, pemain bisa menganalisis hasil atau meneruskan pelabelan hingga 50 foto. Hasil misi mencakup akurasi prediksi, rincian per foto, bintang, dan estimasi EXP. Browser dapat melanjutkan misi pada tab yang sama jika `sessionStorage` tersedia. Dalam iframe Kabiru, pembatasan sandbox dapat membuat penyimpanan ini tidak tersedia, sehingga pemuatan ulang dapat memulai misi baru.

## Ringkasan algoritme

Dataset terdiri dari 25 jenis hewan, lima jenis per kelas, dengan tiga foto per jenis. Foto pertama dan kedua menjadi data contoh, sedangkan foto ketiga menjadi data uji. Setiap foto memiliki 33 fitur yang diisi manual dalam empat kelompok visual. Nilai `1` berarti ciri terlihat, `0` berarti ciri jelas tidak ada, dan `null` berarti ciri tak dapat dipastikan dari foto.

1. **Bentuk prototipe.** Fauna merata-ratakan fitur yang diketahui dari foto contoh berdasarkan label pemain. Binary membentuk dua prototipe, `target` dan `not_target`. Kelompokkan membentuk lima prototipe. Setiap kelas kandidat perlu memiliki minimal satu foto berlabel.
2. **Bandingkan foto uji.** Fauna membandingkan fitur yang tersedia pada foto uji dan seluruh prototipe kandidat. Jarak dihitung dengan jarak Euclidean ternormalisasi per kelompok, lalu dirata-ratakan dengan bobot kelompok yang tersedia. Fauna memilih kelas dengan jarak terkecil. Prediksi ditandai sebagai belum terklasifikasi ketika fitur bersama kurang dari tiga, kelompok fitur bersama kurang dari dua, atau kandidat terdekat seri.
3. **Evaluasi.** Kelas sebenarnya dipakai setelah prediksi selesai. Ketepatan label mengukur pilihan pemain pada foto contoh. Akurasi prediksi mengukur jumlah prediksi benar dari seluruh 25 foto uji, termasuk foto yang belum terklasifikasi dalam pembaginya. Binary juga menghitung recall target, specificity, dan balanced accuracy. Kelompokkan menampilkan akurasi per kelas.

Klasifikasi bersifat deterministik dan menggunakan fitur manual dari foto yang sudah disiapkan. Pada simulasi dengan 50 label benar, Kelompokkan memperoleh 92% dan Binary memperoleh 72–100% bergantung pada kelas target. Foto uji menampilkan jenis hewan yang sama dengan contoh, sehingga evaluasi ini mengukur performa pada dataset permainan. Rincian rumus, fitur, metrik, dan keterbatasan tersedia di [dokumentasi algoritme](docs/ALGORITHM.md).

## Impor ke Kabiru CMS

Folder [`kabiru/`](kabiru/) berisi `index.html`, `style.css`, dan `script.js` yang siap diimpor. Gambar WebP dan font Nunito tertanam di dalam ketiga file itu. Untuk memperbarui paket setelah mengedit game di [`public/`](public/), gunakan Node.js 20.9 atau lebih baru:

```bash
npm ci
npm run export:kabiru
```

Paket gambar tertanam mengikuti batas 5 MiB per versi modul. Untuk menggunakan gambar asli melalui URL publik HTTPS dari Cloudflare R2 atau dari domain media yang diizinkan oleh sandbox Kabiru, gunakan salah satu jalur ekspor berikut. Hasilnya tersimpan di `dist/kabiru`.

**Jika aset tersedia dalam satu direktori publik**, tempatkan folder `assets/images` di bawah URL dasar dengan struktur dan nama file yang sama seperti dalam [public](public). Ganti domain contoh dengan URL penyimpanan tim Kabiru.

```bash
node scripts/export-kabiru.mjs --asset-base-url https://fauna-assets.example.com/fauna/
```

**Jika gambar diunggah satu per satu lewat CMS**, buat peta aset dan isi setiap nilai dengan URL publik yang dikembalikan Kabiru. Kunci JSON adalah path gambar relatif terhadap `public`.

```bash
node scripts/export-kabiru.mjs --asset-map-template tmp/fauna-assets.json
node scripts/export-kabiru.mjs --asset-map tmp/fauna-assets.json
```

1. Di Kabiru, buka **Modul Game → Buat Modul Game Baru → Buat Game Custom (Monaco)**.
2. Di Studio, gunakan **Impor Kode** untuk memasukkan ketiga file dari `kabiru/` atau dari `dist/kabiru` jika menggunakan ekspor dengan URL gambar. Jadikan `index.html` sebagai entrypoint. Tetapkan **Max Score** ke `100` dan aktifkan **Layar Skor Kustom di Dalam Game**.
3. Klik **Simpan Kode**. Jalankan kedua mode sampai layar hasil dan klik **Selesai**. Log Studio akan memperlihatkan `kabiru:complete` dan balasan `kabiru:result`.
4. Publikasikan versi modul, lalu tautkan versi tersebut ke Quiz Interaktif di **Kurikulum**. Gunakan **Uji Runtime Quiz → Mode Siswa** untuk menguji penyimpanan skor dan EXP akun.

## Alur skor dan EXP

1. Saat pemain menekan **Selesai**, [layar hasil Fauna](public/assets/js/reward.js) memanggil `window.Kabiru.complete()` dengan `rawScore` sebagai jumlah prediksi benar, `rawMax` sebagai jumlah foto uji, dan `unit: 'foto'`. Fauna menunggu balasan di layar hasil dan mengunci tombol untuk mencegah pengiriman berulang dari misi yang sama. Saat dimainkan tanpa SDK Kabiru, tombol mengembalikan pemain ke menu mode.
2. SDK mengirim pesan `kabiru:complete` dari iframe ke Kabiru. Bridge Kabiru memeriksa asal jendela, nonce sesi, dan struktur pesan. Player membatasi skor mentah ke rentang `0` sampai `rawMax` dan menghitung persentase dari `rawScore / rawMax`. Contohnya, `23/25` menghasilkan **92/100**.
3. Dalam **Mode Preview**, player mengembalikan hasil simulasi dengan `expEarned: 0`. Dalam **Mode Siswa** dengan `testId` kuis, player mengirim `score` berskala 0–100, `rawScore`, `rawMax`, dan `unit` ke `/api/progress/submissions`. Route Kabiru meneruskannya ke `/v1/progress/submissions`. Layanan progres memproses skor dan menentukan EXP resmi siswa.
4. Player mengembalikan `kabiru:result` ke Fauna. Skor simulasi tampil di panel Preview Kabiru. Pada hasil resmi, Fauna menampilkan `finalScore` dan `expEarned` dari Kabiru. Jika panggilan SDK gagal, Fauna menampilkan status bahwa penyimpanan belum terkonfirmasi.

Fauna menampilkan **Estimasi EXP** berdasarkan aturan bawaan Kabiru untuk kelulusan pertama. Di Mode Siswa, setelah Kabiru mengonfirmasi hasil, kartu menampilkan **EXP Akun Kabiru** sesuai `expEarned`. Siswa yang sudah pernah mendapat EXP dari kuis yang sama menerima 0 EXP meskipun lulus lagi.

| Skor Kabiru | Estimasi EXP pada kelulusan pertama |
| --- | ---: |
| Di bawah 70 | 0 |
| 70 sampai di bawah 75 | 30 |
| 75 sampai di bawah 85 | 40 |
| 85 sampai di bawah 95 | 50 |
| 95 sampai di bawah 100 | 60 |
| 100 | 85 |
