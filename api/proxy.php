<?php
header('Content-Type: application/json');
header('Cache-Control: no-store');
function out($code,$body){http_response_code($code);echo json_encode($body);exit;}
function fail($code,$id,$msg){out($code,['success'=>false,'error'=>['code'=>$id,'message'=>$msg]]);}
function http($url,$headers,$post=null){
  $c=curl_init($url);
  curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>8,CURLOPT_HTTPHEADER=>$headers]);
  if($post!==null)curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>$post]);
  $r=curl_exec($c);return [curl_getinfo($c,CURLINFO_HTTP_CODE),json_decode($r?:'',true)];
}
if($_SERVER['REQUEST_METHOD']!=='GET')fail(405,'METHOD','Metode tidak diizinkan');
// Verifikasi Firebase ID token lewat Identity Toolkit
$auth=$_SERVER['HTTP_AUTHORIZATION']??'';
if(!preg_match('/^Bearer (.+)$/',$auth,$m))fail(401,'NO_TOKEN','Silakan masuk');
[$s,$u]=http('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='.getenv('FIREBASE_WEB_API_KEY'),
  ['Content-Type: application/json'],json_encode(['idToken'=>$m[1]]));
if($s!==200||empty($u['users'][0]['localId']))fail(401,'BAD_TOKEN','Sesi tidak valid');
$a=$_GET['action']??'';
if($a==='services')$path='/nokos/s3/services';
elseif($a==='countries')$path='/nokos/s3/countries';
elseif($a==='products'){
  $p=$_GET['platform_id']??'';$n=$_GET['country_id']??'';
  if(!is_string($p)||!is_string($n)||!ctype_digit($p)||!ctype_digit($n))fail(400,'BAD_PARAM','ID harus angka');
  $path="/nokos/s3/products?platform_id=$p&country_id=$n";
}else fail(400,'BAD_ACTION','Aksi tidak dikenal');
$ttl=$a==='products'?300:1800;
$file=sys_get_temp_dir().'/vn_'.md5($path);
if(is_file($file)&&time()-filemtime($file)<$ttl)out(200,['success'=>true,'data'=>json_decode(file_get_contents($file),true)]);
$key=getenv('mbj_d347b3f1b2be5f7c8d4383614434dd709ec156b568d922bd9520a025b31485db');$base=rtrim(getenv('https://c--9a086e41-703f-485d-b7c0-fb1c2fb2ab83-prod.lovable.cloud/functions/v1/public-api')?:'','/');
if(!$key||!$base)fail(500,'CONFIG','Server belum dikonfigurasi');
for($i=0;$i<2;$i++){
  [$s,$d]=http($base.$path,["Authorization: Bearer $key"]);
  if($s!==429)break;
  $w=(int)($d['retry_after_seconds']??1);
  if($w>3||$i===1)fail(429,'RATE_LIMIT',"Coba lagi dalam $w detik");
  sleep(max(1,$w));
}
if($s!==200||$d===null)fail($s>=400?$s:502,'PROVIDER',"Provider gagal (HTTP $s)");
file_put_contents($file,json_encode($d));
out(200,['success'=>true,'data'=>$d]);
