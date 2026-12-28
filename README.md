# VanNokos

Website Vanilla JS + Firebase Authentication/Realtime Database + Vercel Serverless API proxy.

## Deploy ke Vercel

1. Upload seluruh isi folder ini ke root repository GitHub (jangan upload folder pembungkus `VanNokos`).
2. Import repository di Vercel. Framework Preset pilih **Other**, Build Command dan Output Directory kosong.
3. Buka `config.js`, lalu isi `MBJEBE_API_KEY` dengan API Key MB JEBE milikmu.
4. Deploy repository ke Vercel.
5. Di Firebase Console > Authentication > Sign-in method, aktifkan Email/Password dan Google.
6. Di Firebase Authentication > Settings > Authorized domains, tambahkan `vannokos-id-com.vercel.app` dan domain preview bila perlu.
7. Pastikan Realtime Database Rules diterapkan (contoh di bawah), lalu uji registrasi, login, deposit dan pembelian dengan nominal kecil.

## Firebase Realtime Database Rules

Contoh dasar agar setiap pengguna hanya dapat membaca/menulis profil dan transaksi miliknya sendiri. Untuk produksi, validasi field dan transaksi saldo harus dipindahkan ke backend tepercaya; jangan izinkan client mengubah saldo secara bebas.

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "users": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    },
    "orders": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    },
    "deposits": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    }
  }
}
```

> Rules di atas contoh awal, bukan sistem ledger produksi. User tidak boleh diberi hak mengubah `saldoNokos`, `saldoIklan`, atau status transaksi secara langsung. Buat Cloud Function/backend tepercaya untuk mengkredit saldo setelah provider mengonfirmasi pembayaran.

## Catatan arsitektur penting

- Vercel tidak menjalankan PHP sebagai runtime serverless standar. Karena itu route `/api/proxy` memakai `api/proxy.js` (Node.js). `api/proxy.php` disertakan sebagai opsi untuk hosting PHP biasa dan tidak dipakai Vercel.
- URL Base MB JEBE (`MBJEBE_API_BASE`) dan API Key (`MBJEBE_API_KEY`) sama-sama diatur di `config.js`; `api/proxy.js` mengimpor keduanya.
- **PERINGATAN KEAMANAN:** `config.js` adalah file frontend yang dapat diunduh publik. Menaruh API Key di sana membuat siapa pun dapat melihat dan menyalinnya, meskipun request API dilakukan melalui proxy. Gunakan hanya jika kamu menerima risiko ini dan provider menyediakan pembatasan key/IP/kuota. Untuk produksi, pindahkan key ke secret server Vercel.
- Jika API Key pernah dibagikan secara publik, rotasi/ganti key dari panel provider.
- Struktur JSON respons API MB JEBE dapat berbeda. Kode mencoba membaca bentuk `data`, `items`, `results`, `products`, dan field umum; sesuaikan normalisasi jika dokumentasi provider memakai nama field berbeda.
- Multi Order menjalankan permintaan satu per satu (maksimal 5) agar satu kegagalan tidak menghilangkan seluruh proses.
- Polling status dilakukan selama halaman dashboard terbuka. Untuk notifikasi latar belakang dan settlement yang andal, gunakan webhook/server-side scheduled worker.
- Bonus deposit hanya ditampilkan sebagai pilihan UI. Saldo bonus tidak dikreditkan oleh browser; nilai final harus ditentukan dan dikonfirmasi backend/provider.
- Google OAuth popup memerlukan domain Vercel yang terdaftar pada Authorized domains.
- Statistik landing page adalah copy tampilan dari brief, bukan angka yang diverifikasi secara live.

## File

- `index.html`: landing page
- `auth.html`: login/register dan Google Auth
- `dashboard.html`: dashboard, deposit, pesanan, profil, bottom sheet
- `style.css`: styling responsif
- `index.js`: Firebase, auth, API, polling, UI
- `config.js`: konfigurasi Firebase, URL Base MB JEBE, API Key MB JEBE, dan endpoint proxy
- `api/proxy.js`: proxy Vercel yang membaca URL Base dan API Key dari config.js
- `api/proxy.php`: proxy opsional untuk hosting PHP
- `vercel.json`: rewrite dan headers

## Perbaikan route `/app` dan `/auth`

Versi ini menyediakan halaman statis langsung pada `app/index.html` dan `auth/index.html`, selain file kompatibilitas `dashboard.html` dan `auth.html`. Dengan demikian halaman dashboard dan autentikasi memiliki file fisik pada route folder, bukan hanya mengandalkan rewrite ke file HTML di root. `vercel.json` juga mengarahkan `/app` dan `/auth` ke file index masing-masing.

**Penting:** di Vercel, pastikan Root Directory adalah `.` (root repository), Framework Preset `Other`, Build Command kosong, dan Output Directory kosong. Deploy ulang setelah seluruh isi ZIP diunggah ke root repository.
