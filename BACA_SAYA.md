# Suara Komik

## Cara jadi APK (lewat GitHub, bisa dari HP)
1. Ekstrak ZIP, unggah SEMUA isi folder SuaraKomik ke repository GitHub baru (termasuk folder `.github`).
   Jika `.github` tidak ikut terunggah: Add file > Create new file, beri nama `.github/workflows/build-apk.yml`, tempel isinya.
2. Buka tab Actions > Build APK > Run workflow.
3. Setelah selesai, unduh artifact `SuaraKomik-APK`, ekstrak, pasang `app-debug.apk`.

Bisa juga dibuka di Android Studio lalu Build APK.

## Cara pakai
1. Menu Kunci: isi key utama, tambah cadangan sebanyak yang diperlukan.
2. Menu Studio: tulis `Nama: [reaksi] dialog`, tekan Generate Speech.
3. Menu Pemeran: cek gender dan suara tiap tokoh (tebakan nama bisa keliru).

Reaksi: sedih, marah, tertawa, menangis, bisik, teriak, kaget, takut, gugup, senang, semangat,
menghela napas, kesal, bingung, penasaran, lelah, sinis, batuk, jeda.

## Catatan
- Jangan menulis API key di kode atau mengunggahnya ke GitHub. Masukkan hanya di aplikasi.
- Jangan tutup aplikasi saat proses berjalan. Jika tertutup, buka lagi lalu tekan Lanjutkan.
- Pakai key sesuai aturan ElevenLabs. Banyak akun gratis untuk menambah kuota dapat membuat akun diblokir.
- Suara bawaan memakai pengganti resmi ElevenLabs (suara lama berakhir 31 Desember 2026).
  Jika muncul "Suara ini tidak bisa dipakai", akunmu mungkin perlu paket berbayar untuk suara tersebut.
  Tekan "Muat suara dari akun" di menu Pemeran lalu pilih suara lain.
- Semua akun cadangan harus bisa memakai suara yang sama.
