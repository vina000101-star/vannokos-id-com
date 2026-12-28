<?php
// Opsional untuk hosting PHP biasa. Vercel memakai api/proxy.js (Node.js), bukan file ini.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$allowed = ['/balance','/deposit','/deposit/status','/deposit/cancel','/nokos/s3/services','/nokos/s3/countries','/nokos/s3/products','/nokos/order','/nokos/status','/nokos/cancel'];
$path = $_GET['path'] ?? '';
if (!in_array($path, $allowed, true)) { http_response_code(400); echo json_encode(['error'=>'Endpoint tidak diizinkan']); exit; }
$key = getenv('MBJEBE_API_KEY');
if (!$key) { http_response_code(503); echo json_encode(['error'=>'MBJEBE_API_KEY belum diatur']); exit; }
$base = rtrim('https://c--9a086e41-703f-485d-b7c0-fb1c2fb2ab83-prod.lovable.cloud/functions/v1/public-api', '/');
$query = $_GET; unset($query['path']);
$url = $base . $path . (count($query) ? '?' . http_build_query($query) : '');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($method, ['GET','POST'], true)) { http_response_code(405); echo json_encode(['error'=>'Method tidak diizinkan']); exit; }
$body = file_get_contents('php://input');
$ch = curl_init($url);
curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER=>true, CURLOPT_CUSTOMREQUEST=>$method, CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$key,'Accept: application/json','Content-Type: application/json'], CURLOPT_POSTFIELDS=>$method==='POST' ? $body : null, CURLOPT_TIMEOUT=>25]);
$out = curl_exec($ch); $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
if ($out === false) { http_response_code(502); echo json_encode(['error'=>'Upstream unavailable']); curl_close($ch); exit; }
curl_close($ch); http_response_code($status ?: 200); echo $out;
