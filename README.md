# VanNokos (tahap 1)
1. Firebase: aktifkan Email/Password dan Google, buat Realtime Database, tempel `database.rules.json` di tab Rules (menimpa aturan lama), tambahkan `vannokos-id-com.vercel.app` ke Authorized domains.
2. Upload folder ini ke GitHub, lalu import di Vercel.
3. Environment variables: `MBJEBE_API_KEY`, `MBJEBE_BASE_URL`, `FIREBASE_WEB_API_KEY` (apiKey di firebase-config.js). Deploy ulang setelah mengisi.

Belum diuji di Vercel, Firebase, maupun API provider.
Belum ada: deposit QRIS, ledger saldo, order, OTP, pembatalan, komisi referral, notifikasi, desain penuh, rate limit per pengguna.
