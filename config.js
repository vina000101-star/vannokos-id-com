// Firebase web config is public by design. Protect data with strict Realtime Database Rules.
export const firebaseConfig = {
  apiKey: "AIzaSyCeTO-EP7CoQyFrbEpsc5QF-qW3ST3IGTo",
  authDomain: "asentas-4fda5.firebaseapp.com",
  databaseURL: "https://asentas-4fda5-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "asentas-4fda5",
  storageBucket: "asentas-4fda5.appspot.com",
  messagingSenderId: "",
  appId: ""
};

export const DOMAIN = "https://vannokos-id-com.vercel.app";
export const MBJEBE_API_BASE = "https://c--9a086e41-703f-485d-b7c0-fb1c2fb2ab83-prod.lovable.cloud/functions/v1/public-api";
// Ganti placeholder ini dengan API Key MB JEBE milikmu. PERINGATAN: file config.js dapat dibaca publik.
export const MBJEBE_API_KEY = "mbj_d347b3f1b2be5f7c8d4383614434dd709ec156b568d922bd9520a025b31485db";
export const API_BASE = "/api/proxy"; // Browser hanya memanggil proxy lokal Vercel.
export const USE_API_PROXY = true;
export const CACHE_TTL = { services: 30 * 60_000, countries: 30 * 60_000, products: 5 * 60_000 };
export const MIN_DEPOSIT = 5000;
export const MAX_DEPOSIT = 1_000_000;
