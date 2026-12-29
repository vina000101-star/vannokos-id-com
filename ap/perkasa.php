<?php
header('Content-Type: application/json');
function env($k){return trim((string)(getenv($k)?:($_ENV[$k]??$_SERVER[$k]??'')));}
function out($d){exit(json_encode(['data'=>$d]));}
function stop($c,$m){http_response_code($c);exit(json_encode(['error'=>$m]));}
function http($method,$url,$head,$body=null){
  $h=[];$c=curl_init($url);
  curl_setopt_array($c,[CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_RETURNTRANSFER=>true,CURLOPT_HTTPHEADER=>$head,CURLOPT_TIMEOUT=>15,
    CURLOPT_HEADERFUNCTION=>function($c,$l)use(&$h){$p=explode(':',$l,2);if(isset($p[1]))$h[strtolower($p[0])]=trim($p[1]);return strlen($l);}]);
  if($body!==null)curl_setopt($c,CURLOPT_POSTFIELDS,json_encode($body));
  $r=curl_exec($c);return [curl_getinfo($c,CURLINFO_HTTP_CODE),json_decode((string)$r,true),$h];
}
function pf($method,$path,$body=null,$key=null){
  $head=['Authorization: Bearer '.env('PERKASA_API_KEY'),'Content-Type: application/json'];
  if($key)$head[]="Idempotency-Key: $key";
  [$code,$j]=http($method,'https://perkasafastotp.biz.id/api/v1'.$path,$head,$body);
  $ok=$code>=200&&$code<300&&isset($j['data']);
  return [$ok,$ok?$j['data']:($j['error']['message']??"Server pusat bermasalah (HTTP $code)"),$code];
}
function get($path){[$ok,$d]=pf('GET',$path);if(!$ok)stop(502,$d);return $d;}
function sell($p){return (int)ceil($p*110/100);} // komisi 10%
function prices($s,$c){return get('/prices?'.http_build_query(['service'=>$s,'country'=>$c]));}
function tx($uid,$fn){
  $url="https://asentas-4fda5-default-rtdb.asia-southeast1.firebasedatabase.app/vannokos/$uid.json?auth=".urlencode(env('FIREBASE_SECRET'));
  for($i=0;$i<5;$i++){
    [$code,$u,$h]=http('GET',$url,['X-Firebase-ETag: true']);
    if($code!==200)stop(500,'Database gagal, cek FIREBASE_SECRET');
    $new=$fn($u?:[]);
    [$code]=http('PUT',$url,['if-match: '.$h['etag']],$new);
    if($code===200)return $new;
  }
  stop(409,'Sedang sibuk, coba lagi');
}
function mutasi(&$u,$n,$ket){$u['saldo']=($u['saldo']??0)+$n;$u['mutasi'][]=['n'=>$n,'ket'=>$ket,'at'=>time()*1000];$u['mutasi']=array_slice($u['mutasi'],-30);}
function akhiri($uid,$id,$status){
  tx($uid,function($u)use($id,$status){
    $o=$u['order']??null;if(!$o||$o['id']!==$id)return $u;
    if($status!=='selesai')mutasi($u,$o['price'],'Refund '.$o['service']);
    $o['status']=$status;$u['history'][]=$o;$u['history']=array_slice($u['history'],-30);unset($u['order']);return $u;
  });
}
$q=$_GET;$a=$q['a']??'';
$in=json_decode(file_get_contents('php://input'),true)?:[];
if($a==='services'){header('Cache-Control: s-maxage=300');out(get('/services'));}
if($a==='countries'){header('Cache-Control: s-maxage=60');out(get('/countries?'.http_build_query(['service'=>$q['service']??''])));}
if($a==='prices'){$l=prices($q['service']??'',$q['country']??'');foreach($l as &$p)$p['price']=sell($p['price']);out($l);}

[,$acc]=http('POST','https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyCeTO-EP7CoQyFrbEpsc5QF-qW3ST3IGTo',['Content-Type: application/json'],['idToken'=>$_SERVER['HTTP_X_TOKEN']??'']);
$uid=$acc['users'][0]['localId']??null;
if(!$uid)stop(401,'Silakan login ulang');
if($_SERVER['REQUEST_METHOD']!=='POST')stop(405,'Harus POST');
$me=tx($uid,fn($u)=>$u);

if($a==='deposit'){
  $n=(int)($in['amount']??0);
  if($n<10000||$n>2000000)stop(400,'Nominal Rp10.000 - Rp2.000.000');
  if(isset($me['deposit']))stop(400,'Masih ada pembayaran aktif');
  [$ok,$d]=pf('POST','/deposits',['amount'=>$n],uniqid('dep-'));
  if(!$ok)stop(502,$d);
  tx($uid,function($u)use($d,$n){$u['deposit']=['id'=>$d['id'],'amount'=>$n,'total'=>$d['total_payment']??$n,'qr'=>$d['qr_string']??''];return $u;});
  out(true);
}
if($a==='depstatus'||$a==='depclose'){
  $id=$me['deposit']['id']??null;if(!$id)out(null);
  $d=get('/deposits/status?id='.urlencode($id));
  $paid=!empty($d['credited'])||in_array($d['status']??'',['paid','success','completed']);
  $dead=in_array($d['status']??'',['expired','failed','cancelled'])||$a==='depclose';
  if($paid||$dead)tx($uid,function($u)use($id,$paid){
    if(($u['deposit']['id']??null)===$id){if($paid)mutasi($u,$u['deposit']['amount'],'Top up QRIS');unset($u['deposit']);}
    return $u;
  });
  out(true);
}
if($a==='order'){
  $s=(string)($in['service']??'');$c=(string)($in['country']??'');$offer=(string)($in['offer']??'');
  $cost=null;foreach(prices($s,$c) as $p)if($p['id']===$offer)$cost=$p['price'];
  if(!$cost)stop(400,'Server tidak tersedia');
  $price=sell($cost);$tmp=uniqid('vn-');
  if(($in['price']??0)!==$price)stop(409,'Harga berubah, muat ulang');
  tx($uid,function($u)use($price,$tmp,$s,$c){
    if(isset($u['order']))stop(400,'Selesaikan pesanan aktif dulu');
    if(($u['saldo']??0)<$price)stop(402,'Saldo tidak cukup');
    mutasi($u,-$price,"Beli $s");
    $u['order']=['id'=>$tmp,'service'=>$s,'country'=>$c,'price'=>$price,'status'=>'diproses','at'=>time()*1000];return $u;
  });
  [$ok,$d,$code]=pf('POST','/order/create',['service'=>$s,'country'=>$c,'price'=>$cost,'offer'=>$offer],$tmp);
  if(!$ok){
    if($code>=400&&$code<500){akhiri($uid,$tmp,'gagal');stop(502,$d);}
    stop(502,'Status pesanan belum pasti, hubungi admin');
  }
  tx($uid,function($u)use($d){$u['order']['id']=$d['id'];$u['order']['number']=$d['number']??'';$u['order']['status']=$d['status'];return $u;});
  out(true);
}
$o=$me['order']??null;if(!$o)out(null);
$id=$o['id'];
if(strpos($id,'vn-')===0)out(null);
if($a==='cancel'){[$ok,$d]=pf('POST','/order/cancel',['id'=>$id]);if(!$ok)stop(502,$d);}
if($a==='status'||$a==='cancel'){
  $d=get('/order/status?id='.urlencode($id));
  $otp=$d['otp_code']??'';
  tx($uid,function($u)use($d,$otp,$id){
    if(($u['order']['id']??null)!==$id)return $u;
    $u['order']['status']=$d['status'];$u['order']['number']=$d['number']??'';if($otp)$u['order']['otp']=$otp;return $u;
  });
  if($otp&&$d['status']==='completed')akhiri($uid,$id,'selesai');
  elseif(!$otp&&empty($o['otp'])&&in_array($d['status'],['cancelled','expired','failed']))akhiri($uid,$id,'batal');
  out(true);
}
stop(404,'Tidak ditemukan');
