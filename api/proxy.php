<?php
header('Content-Type: application/json'); header('Cache-Control: no-store');
function env($k,$d=''){ $v=getenv($k); return $v===false||$v===''?$d:$v; }
function out($d,$c=200){ http_response_code($c); echo json_encode($d); exit; }
function fail($m,$c=400){ out(['ok'=>false,'error'=>$m],$c); }
function http($method,$url,$body=null,$headers=[]){
  $h=[]; $c=curl_init($url);
  curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>1,CURLOPT_TIMEOUT=>20,CURLOPT_CUSTOMREQUEST=>$method,
    CURLOPT_HTTPHEADER=>array_merge(['Content-Type: application/json'],$headers),
    CURLOPT_HEADERFUNCTION=>function($c,$l)use(&$h){$p=explode(':',$l,2); if(isset($p[1]))$h[strtolower($p[0])]=trim($p[1]); return strlen($l);}]);
  if($body!==null) curl_setopt($c,CURLOPT_POSTFIELDS,json_encode($body));
  $r=curl_exec($c); $code=curl_getinfo($c,CURLINFO_HTTP_CODE);
  return [$code,json_decode((string)$r,true),$h];
}
function mb($method,$path,$body=null){
  [$c,$j]=http($method,env('MBJEBE_BASE','https://c--9a086e41-703f-485d-b7c0-fb1c2fb2ab83-prod.lovable.cloud/functions/v1/public-api').$path,$body,['Authorization: Bearer '.env('MBJEBE_API_KEY')]);
  return [$c,is_array($j)?$j:['ok'=>false,'error'=>'Server pusat bermasalah']];
}
function good($c,$j){ return $c>=200&&$c<300&&($j['ok']??true)!==false; }
// Ubah dompet secara atomik (ETag) agar saldo tidak bisa dipakai dua kali
function tx($uid,$fn){
  $url=rtrim(env('FIREBASE_DB_URL'),'/')."/wallet/$uid.json?auth=".env('FIREBASE_DB_SECRET');
  for($i=0;$i<5;$i++){
    [$c,$w,$h]=http('GET',$url,null,['X-Firebase-ETag: true']);
    if($c!==200) fail('Database tidak bisa diakses',500);
    $w=$w?:['balance'=>0]; $res=$fn($w);
    [$c2]=http('PUT',$url,$w,['if-match: '.($h['etag']??'')]);
    if($c2===200) return $res;
  }
  fail('Sistem sibuk, coba lagi',503);
}
if(!env('MBJEBE_API_KEY')||!env('FIREBASE_DB_SECRET')||!env('FIREBASE_DB_URL')) fail('Environment Variables belum lengkap',500);
$token=$_SERVER['HTTP_X_ID_TOKEN']??'';
[$c,$a]=http('POST','https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='.env('FIREBASE_API_KEY'),['idToken'=>$token]);
$uid=$a['users'][0]['localId']??null; if(!$uid) fail('Silakan login ulang',401);
$act=$_GET['action']??''; $in=json_decode(file_get_contents('php://input'),true)?:[];
$post=$_SERVER['REQUEST_METHOD']==='POST';
if(in_array($act,['order','cancel','deposit','deposit_cancel'])&&!$post) fail('Metode salah',405);
$markup=1+(float)env('MARKUP_PERSEN','0')/100;
$sell=fn($p)=>(int)ceil($p*$markup);

switch($act){
case 'services': case 'countries':
  [$c,$j]=mb('GET',"/nokos/s3/$act"); out($j,$c);
case 'products':
  [$c,$j]=mb('GET','/nokos/s3/products?'.http_build_query(['platform_id'=>(int)($_GET['platform_id']??0),'country_id'=>(int)($_GET['country_id']??0)]));
  $walk=function(&$x)use(&$walk,$sell){ if(!is_array($x))return; if(isset($x['product_id'],$x['price']))$x['price']=$sell($x['price']); foreach($x as &$v)$walk($v); };
  $walk($j); out($j,$c);
case 'order':
  $pid=(string)($in['product_id']??''); $p=explode(':',$pid);
  if(count($p)!==4) fail('Produk tidak valid');
  // harga selalu diambil dari server, bukan dari browser
  [$c,$j]=mb('GET','/nokos/s3/products?'.http_build_query(['platform_id'=>(int)$p[2],'country_id'=>(int)$p[1]]));
  $price=null; $find=function($x)use(&$find,&$price,$pid){ if(!is_array($x))return; if(($x['product_id']??null)===$pid)$price=$x['price']??null; foreach($x as $v)$find($v); };
  $find($j); if($price===null) fail('Produk tidak tersedia / format ID berubah');
  $price=$sell($price); $ref='r'.bin2hex(random_bytes(8));
  tx($uid,function(&$w)use($price,$ref){
    if(($w['balance']??0)<$price) out(['ok'=>false,'error'=>'Saldo tidak cukup','balance'=>$w['balance']??0,'required'=>$price],402);
    $w['balance']-=$price; $w['orders'][$ref]=['price'=>$price,'status'=>'processing','created'=>time()];
  });
  [$c,$j]=mb('POST','/nokos/order',['server'=>3,'product_id'=>$pid]); $d=$j['data']??$j;
  if(good($c,$j)&&!empty($d['order_id'])){
    tx($uid,function(&$w)use($ref,$d){ $w['orders'][$ref]=array_merge($w['orders'][$ref],['order_id'=>(string)$d['order_id'],'phone'=>$d['phone_number']??'','service'=>$d['service']??'','status'=>'waiting_otp']); });
    out(['ok'=>true,'ref'=>$ref]);
  }
  // hasil tidak pasti (timeout/5xx): jangan refund otomatis, cek manual
  $unsure=$c===0||$c>=500;
  tx($uid,function(&$w)use($ref,$price,$unsure){ if($unsure)$w['orders'][$ref]['status']='perlu_cek'; else { $w['balance']+=$price; unset($w['orders'][$ref]); } });
  fail($unsure?'Status order belum pasti, hubungi admin':($j['error']??'Order gagal'),$c===429?429:400);
case 'status': case 'cancel':
  $ref=(string)($in['ref']??$_GET['ref']??'');
  $o=tx($uid,fn(&$w)=>$w['orders'][$ref]??null);
  if(!$o||empty($o['order_id'])) fail('Pesanan tidak ditemukan',404);
  if($o['status']!=='waiting_otp') out(['ok'=>true]);
  [$c,$j]=$act==='cancel'?mb('POST','/nokos/cancel',['order_id'=>$o['order_id']]):mb('GET','/nokos/status?order_id='.urlencode($o['order_id']));
  if(!good($c,$j)) out($j,$c>=400?$c:400);
  $d=$j['data']??$j; $code=$d['sms_code']??'';
  $st=$act==='cancel'?'cancelled':($d['status']??'waiting_otp');
  tx($uid,function(&$w)use($ref,$st,$code,$d){
    $x=&$w['orders'][$ref]; if($x['status']!=='waiting_otp')return;
    if($code){ $x['status']='completed'; $x['code']=(string)$code; $x['text']=$d['sms_text']??''; }
    elseif(in_array($st,['cancelled','canceled','expired','timeout','refunded'])){ $x['status']=$st; $w['balance']+=$x['price']; }
  });
  out(['ok'=>true]);
case 'deposit':
  $n=(int)($in['amount']??0); if($n<5000||$n>1000000) fail('Nominal Rp 5.000 - Rp 1.000.000');
  [$c,$j]=mb('POST','/deposit',['amount'=>$n]); $d=$j['data']??$j;
  if(!good($c,$j)||empty($d['deposit_id'])) out($j,$c>=400?$c:400);
  $rec=['id'=>(string)$d['deposit_id'],'amount'=>$n,'total'=>$d['total_amount']??$n,'qr'=>$d['qr_image']??'','status'=>'pending','created'=>time(),'ttl'=>60*($d['expiry_minutes']??15)];
  $key=md5($rec['id']); tx($uid,function(&$w)use($key,$rec){ $w['deposits'][$key]=$rec; });
  out(['ok'=>true,'key'=>$key]);
case 'deposit_status': case 'deposit_cancel':
  $key=(string)($in['key']??$_GET['key']??'');
  $r=tx($uid,fn(&$w)=>$w['deposits'][$key]??null); if(!$r) fail('Deposit tidak ditemukan',404);
  if($r['status']!=='pending') out(['ok'=>true]);
  [$c,$j]=$act==='deposit_cancel'?mb('POST','/deposit/cancel',['deposit_id'=>$r['id']]):mb('GET','/deposit/status?deposit_id='.urlencode($r['id']));
  if(!good($c,$j)) out($j,$c>=400?$c:400);
  $st=$act==='deposit_cancel'?'cancelled':(($j['data']??$j)['status']??'pending');
  $bonus=env('BONUS_AKTIF','0')==='1'?[10000=>1000,20000=>3000,50000=>15000,100000=>30000,200000=>60000,500000=>150000]:[];
  tx($uid,function(&$w)use($key,$st,$bonus){
    $x=&$w['deposits'][$key]; if($x['status']!=='pending')return;
    $x['status']=$st; if($st==='success')$w['balance']=($w['balance']??0)+$x['amount']+($bonus[$x['amount']]??0);
  });
  out(['ok'=>true]);
default: fail('Aksi tidak dikenal',404);
}
