# Automatic Testing Fauna AI Quest

Pengujian dilakukan pada 5 Desember 2026 dengan Node.js 24.13.0, Playwright 1.62.1 dan Chrome 158 di Windows. Kode aplikasi yang diuji berasal dari commit `4865f08` pada branch `main`. [Repository Fauna AI Quest](https://github.com/Nugihtl/fauna-ai-quest)

## Analisis repo dan materi

Fauna AI Quest adalah aplikasi edukasi berbasis HTML, CSS, dan JavaScript yang berjalan di browser. Mode Binary membedakan satu kelas target dari empat kelas lain. Mode Kelompokkan melabeli gambar ke dalam lima kelas vertebrata. Modul `dataset.js` menyediakan 50 foto contoh dan 25 foto uji. Modul `features.js` menyediakan 33 fitur visual yang telah diisi untuk setiap foto. Modul `similarity.js` merata-ratakan fitur berdasarkan label pemain, memilih prototipe terdekat, lalu menghitung metrik evaluasi. Modul `binary.js` dan `multiclass.js` menangani alur masing-masing mode. Aplikasi mengambil aset statis dan menjalankan prediksi di browser. Endpoint HTTP aplikasi untuk diuji di Postman tidak ditemukan.

Materi *Automatic Testing* pertemuan 14 membedakan **level** (bagian sistem yang diuji) dan **objective** (tujuan pengujian). Pengujian unit memakai pola Arrange–Act–Assert dan nilai batas. Pengujian integrasi memakai modul dan data asli. Pengujian system menjalankan tindakan pengguna di browser dan menunggu kondisi yang diperiksa. Harapan diambil dari aturan pada [dokumentasi algoritma](ALGORITHM.md) dan alur permainan. Rujukan materi berada di slide 5, 12–13, 17, 20, 40–41, 55, 57–59, dan 74.

## Test case

Untuk setiap kasus UI, prasyaratnya adalah sesi browser baru dan aplikasi dapat dibuka. Untuk unit dan integrasi, prasyaratnya adalah Node.js dan berkas modul proyek.

| ID | Level | Objective | Data atau langkah | Hasil yang diharapkan | Hasil aktual |
| --- | --- | --- | --- | --- | --- |
| UT-01 | Unit | Regresi agregasi | Masukkan dua foto berlabel Aves, salah satunya berkategori asli Mamalia. Nilai fitur `fur` 1/0 dan `feathers` null/1. | Prototipe Aves mempunyai `fur=0.5` dan `feathers=1`. Mamalia tercatat kosong. | Lulus |
| UT-02 | Unit | Regresi batas fitur | Bandingkan 2 fitur valid dalam 2 kelompok. Kandidat kedua mempunyai nilai null pada satu fitur yang terlihat. | `unclassified/insufficient_features`. | Lulus |
| UT-03 | Unit | Regresi batas kelompok | Bandingkan 3 fitur valid dari 1 kelompok dengan satu prototipe. | `unclassified/insufficient_features`. | Lulus |
| UT-04 | Unit | Regresi pemilihan kelas | Berikan 3 fitur dari 2 kelompok. Aves cocok tepat, Mamalia berbeda pada semua fitur. | Aves terpilih, jarak 0 vs 1, kecocokan 100%. | Lulus |
| UT-05 | Unit | Regresi penanganan seri | Bandingkan dua prototipe identik dengan input yang cocok. | `unclassified/ambiguous_tie`, kelas prediksi null. | Lulus |
| UT-06 | Unit | Regresi metrik Binary | Evaluasi 5 kasus dengan masing-masing satu TP, TN, FP, FN dan satu tanpa prediksi. Salah satu dari dua label contoh benar. | Label 50%, akurasi 40%, recall dan specificity 50%. | Lulus |
| IT-01 | Integration | Regresi kontrak data dan baseline | Gabungkan dataset, fitur, prototipe, prediksi, dan evaluasi dengan semua label benar. | 75 ID unik, 50 label tepat, 23/25 prediksi benar (92%), 2 salah, 0 tanpa prediksi. | Lulus |
| UI-01 | System | Regresi navigasi dan pencatatan | Dari sambutan, buka Binary, pilih Aves, klik Aves untuk satu foto. | Dua mode terlihat di menu. Pilihan label memakai Aves dan penghitung naik dari 0/50 ke 1/50. | Lulus |
| UI-02 | System | Regresi validasi input | Buka Kelompokkan. Tekan Enter tanpa label, lalu pilih Mamalia. | Peringatan muncul. Tetap 1/50 sampai label dipilih dan kemudian maju ke 2/50. | Lulus |
| UI-03 | System | Regresi pengelolaan sesi | Setelah satu jawaban Kelompokkan, buka dialog keluar dan pilih Lanjut. Ulangi lalu pilih Keluar dan mulai ulang. | Batal keluar mempertahankan 2/50. Sesi baru mulai pada 1/50 tanpa pilihan terpilih. | Lulus |
| UI-04 | System | Regresi alur pelabelan hingga hasil | Isi 50 jawaban benar melalui UI, mulai prediksi, tampilkan hasil dan pindah halaman. | 25 foto uji, label 50/50, prediksi 92%, 23 benar, 2 salah dan rincian dapat dipaginasi. | Lulus |
| UI-05 | System | Regresi pemulihan setelah validasi | Labeli semua 50 gambar sebagai Mamalia, lanjutkan hingga Mulai Analisis. | Pesan menyebut empat kelas kosong, prediksi tertahan, dan pemain kembali ke pelabelan dengan label lama. | Gagal pada perpindahan layar |

## Tutorial menjalankan tes

Dari root repository dengan Node.js 22 atau 24, jalankan:

```powershell
npm ci
npx playwright install chromium
npm test
npm run test:report
```

`npm run test:unit` menjalankan enam tes fungsi dengan `node:test`. `npm run test:integration` menjalankan satu tes lintas modul dan menampilkan detail jarak untuk dua prediksi yang salah.

`npm run test:e2e` membuka browser secara otomatis. Playwright menjalankan server statis lokal di `http://127.0.0.1:4173` dan menutupnya setelah selesai. Untuk melihat browser selama pengujian, gunakan `npm run test:e2e -- --headed`. Jika memakai Chrome yang sudah terpasang, atur `$env:PLAYWRIGHT_CHANNEL = 'chrome'` di PowerShell. HTML report berada di `playwright-report/index.html`. Buka nama tes untuk melihat lampiran screenshot atau trace. Playwright menyimpan output kegagalan di `test-results/`.

Workflow opsional `.github/workflows/automatic-testing.yml` menjalankan suite unit dan integrasi pada push, pull request, atau dispatch manual. Kedua perintah job telah lulus secara lokal. Eksekusi GitHub Actions belum diverifikasi.

## Hasil dan analisis kegagalan

Ringkasan lokal mencatat **11 kasus lulus dan 1 kegagalan aplikasi yang diketahui**. Suite standar menandai UI-05 sebagai *expected failure*. Untuk mereproduksi kegagalan dengan kode keluar 1, jalankan:

```powershell
$env:FAUNA_STRICT_KNOWN_ISSUES = '1'
npm run test:e2e -- --grep UI-05
Remove-Item Env:FAUNA_STRICT_KNOWN_ISSUES
```

**UI-05 — pemain tertahan sebelum prediksi.** Toast menyebut Aves, Reptil, Amfibi, dan Pisces belum memiliki contoh. Prediksi tertahan sesuai aturan. Layar `#mc-teach` tetap tersembunyi, sehingga pemain tidak mendapatkan jalan untuk mengoreksi label dari layar itu. Di `setupEvents()` pada [multiclass.js](../public/assets/js/multiclass.js), handler untuk tombol prediksi memanggil `runMulticlassPrediction()` dan langsung berhenti saat hasilnya `false`. Cabang `initPredict()` yang memanggil `go('teach', { keepLabels: true })` tidak tercapai. Perbaikan yang diusulkan adalah melakukan validasi melalui `initPredict()` agar jalur kembali ke pelabelan bisa dijalankan. Setelah perbaikan, jalankan kembali UI-05 dan hapus penanda *expected failure* jika kasus sudah lulus.

**IT-01 dan UI-04 — batas akurasi klasifikasi.** Dari 25 foto uji, foto Lumba-lumba dan Paus diprediksi Pisces. Jarak Lumba-lumba ke Pisces 0.2222 dan ke Mamalia 0.2472. Jarak Paus ke Pisces 0.2159 dan ke Mamalia 0.2264. Pada foto uji, ciri sirip dan kulit lebih dekat ke prototipe Pisces, sementara ciri ekor horizontal bernilai `null` karena tidak tampak. Prototipe Mamalia juga menggabungkan foto mamalia darat dan laut. Kedua kasus otomatis lulus karena 23/25 sesuai baseline yang terdokumentasi. Ketepatan label siswa 100% dan akurasi prediksi 92% mengukur dua hal yang berbeda.
