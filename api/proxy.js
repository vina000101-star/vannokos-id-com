// Vercel Node.js Serverless Function. Base URL dan API Key dibaca dari config.js.
import { MBJEBE_API_BASE, MBJEBE_API_KEY } from "../config.js";
const API_ORIGIN = MBJEBE_API_BASE;
const ALLOWED = new Set([
  "/balance", "/deposit", "/deposit/status", "/deposit/cancel",
  "/nokos/s3/services", "/nokos/s3/countries", "/nokos/s3/products",
  "/nokos/order", "/nokos/status", "/nokos/cancel"
]);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!["GET", "POST"].includes(req.method || "")) {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const key = MBJEBE_API_KEY;
  if (!key || key === "ISI_API_KEY_MB_JEBE_DI_SINI") return res.status(503).json({ error: "Isi MBJEBE_API_KEY di config.js terlebih dahulu." });

  const path = String(req.query.path || "");
  if (!ALLOWED.has(path)) return res.status(400).json({ error: "Endpoint tidak diizinkan." });
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(req.query || {})) {
    if (k !== "path" && typeof v === "string") params.set(k, v);
  }
  const url = API_ORIGIN.replace(/\/$/, "") + path + (params.size ? "?" + params.toString() : "");
  try {
    const headers = { Authorization: `Bearer ${key}`, Accept: "application/json" };
    let body;
    if (req.method === "POST") {
      headers["Content-Type"] = "application/json";
      body = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
    }
    const upstream = await fetch(url, { method: req.method, headers, body, signal: AbortSignal.timeout(25000) });
    const raw = await upstream.text();
    let data;
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = { raw }; }
    if (upstream.status === 429 && data.retry_after_seconds == null) {
      data.retry_after_seconds = Number(upstream.headers.get("retry-after") || 5);
    }
    return res.status(upstream.status).json(data);
  } catch (error) {
    return res.status(502).json({ error: "Gagal menghubungi server API.", detail: error?.name === "TimeoutError" ? "Upstream timeout" : "Upstream unavailable" });
  }
}
