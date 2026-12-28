# VanNokos

## Deploy
1. Firebase: aktifkan Authentication > Email/Password.
2. Realtime Database > Rules: tempel isi `database.rules.json` (menimpa rules lama).
3. Upload folder ini ke GitHub lalu import di Vercel (Framework: Other).
4. Vercel > Settings > Environment Variables, lalu Redeploy:

| Nama | Isi |
|---|---|
| MBJEBE_API_KEY | API key MB JEBE (buat yang baru) |
| FIREBASE_API_KEY | sama dengan apiKey di firebase-config.js |
| FIREBASE_DB_URL | URL Realtime Database |
| FIREBASE_DB_SECRET | Project settings > Service accounts > Database secrets |
| MARKUP_PERSEN | keuntungan, misal 10 |
| BONUS_AKTIF | 1 untuk bonus deposit (ditanggung Anda) |

## Catatan
- Uji dengan nominal kecil dulu; format respons API belum diuji.
- Saldo MB JEBE Anda harus cukup untuk memenuhi order member.
- Pesanan `perlu_cek`: cek di MB JEBE, lalu koreksi saldo manual di Firebase.

## Domain: https://vannokos-id-com.vercel.app
1. Beri nama proyek Vercel `vannokos-id-com`.
2. Firebase > Authentication > Settings > Authorized domains: tambahkan `vannokos-id-com.vercel.app`.
3. Setelah deploy, buka Google Search Console dan klik Verifikasi (metode tag HTML).
