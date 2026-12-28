import cfg from './firebase-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword as signIn,createUserWithEmailAndPassword as signUp,signOut} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {getDatabase,ref,set,onValue} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
const fb=initializeApp(cfg),auth=getAuth(fb),db=getDatabase(fb);
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const rp=n=>'Rp '+Number(n||0).toLocaleString('id-ID');
let wallet={},tab='home',unsub,multi=false;
const toast=m=>{$('#toast').textContent=m;clearTimeout(toast.t);toast.t=setTimeout(()=>$('#toast').textContent='',4000)};
let wait=0;
async function api(action,{body,query={}}={}){
  if(Date.now()<wait)throw Error('Terlalu banyak permintaan, tunggu sebentar');
  const r=await fetch('/api/proxy.php?'+new URLSearchParams({action,...query}),{method:body?'POST':'GET',
    headers:{'X-Id-Token':await auth.currentUser.getIdToken()},body:body&&JSON.stringify(body)});
  const j=await r.json().catch(()=>({ok:false,error:'Server error '+r.status}));
  if(r.status===429)wait=Date.now()+1000*(j.retry_after_seconds||30);
  if(!r.ok||j.ok===false)throw Error(j.error||'Terjadi kesalahan');
  return j;
}
const cache={};
async function list(action,query={},mins=30){
  const k=action+JSON.stringify(query);
  if(cache[k]?.until>Date.now())return cache[k].data;
  const j=await api(action,{query});
  const data=[j,j.data,j[action],j.data?.[action]].find(Array.isArray)||[];
  cache[k]={data,until:Date.now()+mins*6e4};return data;
}
const orders=()=>Object.entries(wallet.orders||{}).sort((a,b)=>b[1].created-a[1].created);
const orderCard=([id,o])=>`<div class="card"><b>${esc(o.service||'Pesanan')}</b> · ${rp(o.price)}<br>${esc(o.phone)} <span class="muted">${esc(o.status)}</span>
${o.code?`<div class="big">${esc(o.code)}</div><p>${esc(o.text)}</p><button class="btn" data-copy="${esc(o.code)}">Salin OTP</button>`:''}
${o.phone?`<button class="btn ghost" data-copy="${esc(o.phone)}">Salin Nomor</button>`:''}
${o.status==='waiting_otp'?`<button class="btn ghost" data-cancel="${id}">Batalkan (<span data-left="${o.created+120}">..</span>)</button>`:''}</div>`;
const views={
home:()=>`<div class="banner"><h2>Beli Nomor Virtual</h2><p>Baca informasi sebelum membeli.</p><button class="btn" data-buy>Beli Nomor ›</button></div>
<h3>Pesanan Pending</h3>${orders().filter(o=>o[1].status==='waiting_otp').map(orderCard).join('')||'<div class="card">🦊📦 Tidak ada pesanan<br><span class="muted">Pesanan aktif akan muncul di sini</span></div>'}
<div class="card">📶 <b>SERVER NOKOS</b><p class="muted">Harga murah · OTP cepat · Support aktif</p><button class="btn" data-buy>Beli Nokos</button></div>
<div class="card">⏰ Hindari transaksi pukul 23.00–00.10</div>`,
depo:()=>`<h2>💳 Deposit Saldo</h2><div class="card">Saldo <b class="saldo">${rp(wallet.balance)}</b></div>
<input id="amt" type="number" placeholder="Contoh: 10000"><p class="muted">Min Rp 5.000 · Maks Rp 1.000.000</p>
<div class="grid">${[1e4,2e4,5e4,1e5,2e5,5e5].map(n=>`<button class="item" data-amt="${n}">${rp(n)}</button>`).join('')}</div>
<button class="btn" id="qris">💳 Buat QRIS Deposit</button><h3>Riwayat</h3>${Object.entries(wallet.deposits||{}).sort((a,b)=>b[1].created-a[1].created).map(([k,d])=>`<div class="card">${rp(d.amount)} · ${esc(d.status)}
${d.status==='pending'?`<br><img class="qr" src="${esc(d.qr)}" alt="QRIS"><p>Bayar tepat <b>${rp(d.total)}</b> · <span data-left="${d.created+d.ttl}"></span></p><button class="btn ghost" data-dcancel="${k}">Batalkan</button>`:''}</div>`).join('')||'<p class="muted">Belum ada deposit.</p>'}`,
orders:()=>'<h2>📦 Pesanan Saya</h2>'+(orders().map(orderCard).join('')||'<p class="muted">Belum ada pesanan.</p>'),
profil:()=>{const e=auth.currentUser.email,h=new Date().getHours();return `<div class="card">🩷 <b>MEMBER VANNOKOS</b><h3>Selamat ${h<11?'Pagi':h<15?'Siang':h<18?'Sore':'Malam'}, ${esc(e.split('@')[0])} 👋</h3>${esc(e)}<p>Saldo NOKOS <b>${rp(wallet.balance)}</b></p></div><button class="btn ghost" id="logout">Logout</button>`}
};
function render(){
  document.querySelectorAll('header .saldo').forEach(e=>e.textContent=rp(wallet.balance));
  const amt=$('#amt')?.value;$('#view').innerHTML=views[tab]();if(amt&&$('#amt'))$('#amt').value=amt;tick();
}
function tick(){document.querySelectorAll('[data-left]').forEach(e=>{const s=Math.max(0,Math.floor(e.dataset.left-Date.now()/1000));e.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')})}
setInterval(tick,1000);
// sheet: aplikasi -> negara -> produk
let pick={},items=[];
const name=x=>x.name||x.platform_name||x.country_name||x.service||'Produk';
function draw(q=''){
  $('#list').innerHTML=items.map((x,i)=>[x,i]).filter(([x])=>name(x).toLowerCase().includes(q.toLowerCase())).map(([x,i])=>
  `<button class="item" data-i="${i}"><span>${esc(x.emoji||x.flag||'📱')} ${esc(name(x))}${x.stock!=null?`<br><small class="muted">Stok: ${esc(x.stock)}</small>`:''}</span><b>${x.price!=null?rp(x.price):'›'}</b></button>`).join('')||'<p class="muted">Tidak ditemukan</p>';
}
async function step(n){
  pick.n=n;$('#sheet').hidden=false;
  $('#body').innerHTML=`<h3>Beli Nomor Virtual</h3><div class="grid"><button class="item" data-mode="0">${multi?'':'✅ '}Server 3</button><button class="item" data-mode="1">${multi?'✅ ':''}Multi Order</button></div>
  ${multi?'<div class="card">📦 Pesan 1–5 nomor sekaligus<input id="qty" type="number" min="1" max="5" value="1"></div>':''}
  <p>${['Pilih aplikasi','Pilih negara','Pilih produk'][n]} ${n?'<button id="back">← Kembali</button>':''}</p><input id="q" placeholder="🔍 Cari..."><div id="list">Memuat…</div>`;
  try{
    items=await (n===0?list('services'):n===1?list('countries'):list('products',{platform_id:pick.p,country_id:pick.c},5));
    if(pick.n===n)draw();
  }catch(e){$('#list').textContent=e.message}
}
async function choose(x){
  if(pick.n===0){pick.p=x.platform_id??x.id;return step(1)}
  if(pick.n===1){pick.c=x.country_id??x.id;return step(2)}
  const qty=Math.min(5,Math.max(1,+($('#qty')?.value||1)));
  if(pick.busy||!confirm(`Beli ${qty} × ${name(x)} (${rp(x.price*qty)})?`))return;
  pick.busy=true;toast('Memproses…');
  try{for(let i=0;i<qty;i++)await api('order',{body:{product_id:x.product_id}});$('#sheet').hidden=true;tab='orders';render();toast('Pesanan dibuat')}
  catch(e){toast(e.message)}finally{pick.busy=false}
}
document.addEventListener('input',e=>{if(e.target.id==='q')draw(e.target.value)});
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  try{
    if(d.tab){tab=d.tab;render()}
    else if('buy' in d)step(0);
    else if(b.id==='close')$('#sheet').hidden=true;
    else if(b.id==='back')step(pick.n-1);
    else if(d.mode){multi=d.mode==='1';step(pick.n)}
    else if(d.i)choose(items[d.i]);
    else if(d.copy){await navigator.clipboard.writeText(d.copy);toast('Disalin')}
    else if(d.amt)$('#amt').value=d.amt;
    else if(d.cancel)await api('cancel',{body:{ref:d.cancel}});
    else if(d.dcancel)await api('deposit_cancel',{body:{key:d.dcancel}});
    else if(b.id==='qris'){b.disabled=true;try{await api('deposit',{body:{amount:+$('#amt').value}})}finally{b.disabled=false}}
    else if(b.id==='logout')signOut(auth);
    else if(b.id==='masuk'||b.id==='daftar'){
      const u=$('#email').value.trim(),p=$('#pass').value;
      if(b.id==='masuk')await signIn(auth,u,p);
      else{const c=await signUp(auth,u,p);await set(ref(db,'users/'+c.user.uid),{email:u,created:Date.now()})}
    }
  }catch(x){toast(x.code?'Gagal: periksa email/password ('+x.code+')':x.message)}
});
let n=0;
setInterval(async()=>{
  if(!auth.currentUser||document.hidden)return;n++;
  try{
    for(const [id,o] of orders())if(o.status==='waiting_otp')await api('status',{query:{ref:id}});
    if(n%2===0)for(const [k,d] of Object.entries(wallet.deposits||{}))if(d.status==='pending')await api('deposit_status',{query:{key:k}});
  }catch(e){toast(e.message)}
},7000);
onAuthStateChanged(auth,u=>{
  unsub?.();wallet={};$('#login').hidden=!!u;$('#app').hidden=!u;$('#sheet').hidden=true;
  if(u)unsub=onValue(ref(db,'wallet/'+u.uid),s=>{wallet=s.val()||{};render()});
});
