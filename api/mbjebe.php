<?php
header('Content-Type: application/json'); header('Cache-Control: no-store');
function env($k) { return trim((string)(getenv($k) ?: ($_ENV[$k] ?? $_SERVER[$k] ?? ''))); }
function out($d) { exit(json_encode(['ok' => true, 'data' => $d])); }
function stop($c, $m) { http_response_code($c); exit(json_encode(['ok' => false, 'error' => $m])); }
function http($method, $url, $headers, $body = null) {
  $h = []; $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 12,
    CURLOPT_HEADERFUNCTION => function ($c, $l) use (&$h) { $p = explode(':', $l, 2); if (isset($p[1])) $h[strtolower($p[0])] = trim($p[1]); return strlen($l); }]);
  if ($body !== null) curl_setopt($c, CURLOPT_POSTFIELDS, json_encode($body));
  $res = curl_exec($c);
  return [curl_getinfo($c, CURLINFO_HTTP_CODE), json_decode((string)$res, true), $h];
}
function mbj($method, $path, $body = null) {
  if (!env('MBJ_API_KEY')) stop(500, 'MBJ_API_KEY belum terbaca di server');
  [$code, $j] = http($method, 'https://c--9a086e41-703f-485d-b7c0-fb1c2fb2ab83-prod.lovable.cloud/functions/v1/public-api' . $path,
    ['Authorization: Bearer ' . env('MBJ_API_KEY'), 'Content-Type: application/json'], $body);
  $ok = $code >= 200 && $code < 300 && is_array($j) && ($j['ok'] ?? $j['success'] ?? true) !== false;
  return [$ok, $ok ? ($j['data'] ?? $j) : ($j['error'] ?? $j['message'] ?? 'Server pusat bermasalah'), $code];
}
// Ubah dompet user secara atomik (ETag)
function tx($uid, $fn) {
  $url = "https://asentas-4fda5-default-rtdb.asia-southeast1.firebasedatabase.app/users/$uid.json?auth=" . urlencode(env('FIREBASE_SECRET'));
  for ($i = 0; $i < 5; $i++) {
    [$code, $u, $h] = http('GET', $url, ['X-Firebase-ETag: true']);
    if ($code !== 200) stop(500, 'Database gagal, cek FIREBASE_SECRET');
    $new = $fn($u ?: []);
    [$code] = http('PUT', $url, ['if-match: ' . $h['etag']], $new);
    if ($code === 200) return $new;
  }
  stop(409, 'Sedang sibuk, coba lagi');
}
function sell($p) { return (int)ceil($p * (1 + (float)env('MARKUP') / 100)) + 300; } // +300 biaya admin
function products($platform, $country) {
  [$ok, $d] = mbj('GET', '/nokos/s3/products?' . http_build_query(['platform_id' => $platform, 'country_id' => $country]));
  if (!$ok) stop(502, $d);
  if (!isset($d[0])) foreach ($d as $v) if (is_array($v) && isset($v[0])) return $v;
  return $d;
}
function refund($uid, $id) {
  tx($uid, function ($u) use ($id) {
    if (($u['order']['id'] ?? null) === $id) { $u['saldo'] = ($u['saldo'] ?? 0) + $u['order']['price']; unset($u['order']); }
    return $u;
  });
}

$q = $_GET; $path = $q['path'] ?? ''; unset($q['path']);
$in = json_decode(file_get_contents('php://input'), true) ?: [];
$post = $_SERVER['REQUEST_METHOD'] === 'POST';

if ($path === '/nokos/s3/services' || $path === '/nokos/s3/countries') { [$ok, $d] = mbj('GET', $path); $ok ? out($d) : stop(502, $d); }
if ($path === '/nokos/s3/products') {
  $list = products($q['platform_id'] ?? 0, $q['country_id'] ?? 0);
  foreach ($list as &$p) $p['price'] = sell($p['price'] ?? 0);
  out($list);
}

[, $a] = http('POST', 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyCeTO-EP7CoQyFrbEpsc5QF-qW3ST3IGTo', ['Content-Type: application/json'], ['idToken' => $_SERVER['HTTP_X_TOKEN'] ?? '']);
$uid = $a['users'][0]['localId'] ?? null;
if (!$uid) stop(401, 'Silakan login ulang');
$me = tx($uid, fn($u) => $u);

if ($path === '/deposit' && $post) {
  $amount = (int)($in['amount'] ?? 0);
  if ($amount < 5000 || $amount > 1000000) stop(400, 'Deposit Rp5.000 - Rp1.000.000');
  if (isset($me['deposit'])) stop(400, 'Selesaikan atau batalkan deposit sebelumnya');
  [$ok, $d, $code] = mbj('POST', '/deposit', ['amount' => $amount]);
  if (!$ok) stop(502, "MB JEBE (HTTP $code): " . (is_string($d) ? $d : json_encode($d)));
  // cari nilai di respons, termasuk yang bersarang
  $flat = [];
  if (is_array($d)) array_walk_recursive($d, function ($v, $k) use (&$flat) { if (!isset($flat[$k])) $flat[$k] = $v; });
  $pick = function (...$keys) use ($flat) { foreach ($keys as $k) if (!empty($flat[$k])) return $flat[$k]; return null; };
  $qr = $pick('qr_image', 'qr_url', 'qris_url', 'qr_string', 'qr_content', 'qris_string', 'qris_content', 'qr', 'qris');
  foreach ($flat as $v) if (!$qr && is_string($v) && (strpos($v, '000201') === 0 || strpos($v, 'data:image') === 0)) $qr = $v;
  $id = $pick('deposit_id', 'id');
  if (!$id) stop(502, 'Respons deposit tidak dikenali');
  $exp = $pick('expired_at', 'expires_at', 'expiry');
  $dep = ['id' => (string)$id, 'amount' => $amount, 'qr' => (string)$qr,
    'total' => (int)($pick('total_amount', 'total_payment', 'amount_to_pay', 'pay_amount', 'total', 'amount') ?: $amount),
    'exp' => ($exp && strtotime($exp)) ? strtotime($exp) * 1000 : (time() + 900) * 1000];
  tx($uid, function ($u) use ($dep) { $u['deposit'] = $dep; return $u; });
  out($dep);
}
if ($path === '/deposit/status' || $path === '/deposit/cancel') {
  $id = $me['deposit']['id'] ?? null; if (!$id) out(null);
  [$ok, $d] = mbj('GET', '/deposit/status?deposit_id=' . urlencode($id));
  if (!$ok) stop(502, $d);
  $s = strtolower($d['status'] ?? '');
  $paid = in_array($s, ['success', 'paid', 'completed', 'settlement']);
  $dead = in_array($s, ['failed', 'expired', 'cancelled', 'canceled']);
  if ($path === '/deposit/cancel' && !$paid && !$dead) {
    [$ok, $e] = mbj('POST', '/deposit/cancel', ['deposit_id' => $id]);
    if (!$ok) stop(502, $e); $dead = true;
  }
  if ($paid || $dead) tx($uid, function ($u) use ($id, $paid) {
    if (($u['deposit']['id'] ?? null) === $id) { if ($paid) $u['saldo'] = ($u['saldo'] ?? 0) + $u['deposit']['amount']; unset($u['deposit']); }
    return $u;
  });
  out(['status' => $paid ? 'success' : ($dead ? 'batal' : 'pending')]);
}
if ($path === '/nokos/order' && $post) {
  $price = null;
  foreach (products($in['platform_id'] ?? 0, $in['country_id'] ?? 0) as $p)
    if ((string)($p['product_id'] ?? $p['id']) === (string)($in['product_id'] ?? '')) $price = sell($p['price'] ?? 0);
  if (!$price) stop(400, 'Produk tidak tersedia');
  $tmp = uniqid('tmp');
  tx($uid, function ($u) use ($price, $tmp) {
    if (isset($u['order'])) stop(400, 'Selesaikan pesanan aktif dulu');
    if (($u['saldo'] ?? 0) < $price) stop(402, 'Saldo tidak cukup');
    $u['saldo'] -= $price; $u['order'] = ['id' => $tmp, 'price' => $price, 'at' => time() * 1000, 'status' => 'diproses'];
    return $u;
  });
  [$ok, $d, $code] = mbj('POST', '/nokos/order', ['server' => 3, 'product_id' => $in['product_id']]);
  if (!$ok) {
    if ($code >= 400 && $code < 500 || $code === 200) { refund($uid, $tmp); stop(502, $d); }
    stop(502, 'Status pesanan belum pasti, hubungi admin');
  }
  tx($uid, function ($u) use ($d) {
    $u['order']['id'] = (string)($d['order_id'] ?? $d['id'] ?? $u['order']['id']);
    $u['order']['number'] = $d['number'] ?? $d['phone_number'] ?? $d['phone'] ?? ''; $u['order']['status'] = 'menunggu';
    return $u;
  });
  out(true);
}
$o = $me['order'] ?? null; if (!$o) out(null);
$id = $o['id'];
if ($path === '/nokos/done' && !empty($o['otp'])) { tx($uid, function ($u) { unset($u['order']); return $u; }); out(true); }
if ($path === '/nokos/cancel' && $post) {
  if (!empty($o['otp'])) stop(400, 'OTP sudah masuk, tidak bisa dibatalkan');
  [$ok, $d] = mbj('POST', '/nokos/cancel', ['order_id' => $id]);
  if (!$ok) stop(502, $d);
  refund($uid, $id); out(true);
}
if ($path === '/nokos/status') {
  [$ok, $d] = mbj('GET', '/nokos/status?order_id=' . urlencode($id));
  if (!$ok) stop(502, $d);
  $otp = $d['otp'] ?? $d['otp_code'] ?? $d['sms'] ?? $d['code'] ?? '';
  $s = strtolower($d['status'] ?? 'menunggu');
  if (!$otp && empty($o['otp']) && in_array($s, ['cancelled', 'canceled', 'expired', 'refunded', 'timeout', 'failed'])) { refund($uid, $id); out(true); }
  tx($uid, function ($u) use ($otp, $s, $id) {
    if (($u['order']['id'] ?? null) === $id) { $u['order']['status'] = $s; if ($otp) $u['order']['otp'] = $otp; }
    return $u;
  });
  out(true);
}
stop(404, 'Tidak ditemukan');
