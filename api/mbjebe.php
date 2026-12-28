<?php
header('Content-Type: application/json');
function stop($code, $msg) { http_response_code($code); exit(json_encode(['ok' => false, 'error' => $msg])); }
function call($url, $headers, $body = null) {
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 9]);
  if ($body !== null) curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body]);
  $res = curl_exec($c);
  return [$res, curl_getinfo($c, CURLINFO_HTTP_CODE)];
}
$q = $_GET; $path = $q['path'] ?? ''; unset($q['path']);
$public = ['/nokos/s3/services', '/nokos/s3/countries', '/nokos/s3/products'];
$private = ['/nokos/order', '/nokos/status', '/nokos/cancel'];
$method = $_SERVER['REQUEST_METHOD'];
if (in_array($path, $private)) {
  // Sementara hanya admin, sampai saldo user dipotong di server
  [$res] = call('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyCeTO-EP7CoQyFrbEpsc5QF-qW3ST3IGTo',
    ['Content-Type: application/json'], json_encode(['idToken' => $_SERVER['HTTP_X_TOKEN'] ?? '']));
  $uid = json_decode($res, true)['users'][0]['localId'] ?? null;
  if (!$uid || $uid !== getenv('ADMIN_UID')) stop(403, 'Pembelian belum dibuka untuk umum');
} elseif (!in_array($path, $public) || $method !== 'GET') stop(404, 'Tidak ditemukan');
$base = 'https://c--9a086e41-703f-485d-b7c0-fb1c2fb2ab83-prod.lovable.cloud/functions/v1/public-api';
[$res, $code] = call($base . $path . ($q ? '?' . http_build_query($q) : ''),
  ['Authorization: Bearer ' . getenv('mbj_43293116fb4dbcdaf6da6383dad38a5653e466b80434019b8cbe8366e2960c13'), 'Content-Type: application/json'],
  $method === 'POST' ? file_get_contents('php://input') : null);
if ($res === false) stop(502, 'Server pusat tidak merespons');
http_response_code($code); echo $res;
