import { API, STATS } from './config.js';
import cfg from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, get, set, onValue } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
const app = initializeApp(cfg), auth = A.getAuth(app), db = getDatabase(app);
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s), page = document.body.dataset.page;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const toast = m => { $('#toast').textContent = m; setTimeout(() => $('#toast').textContent = '', 3500); };
const rp = n => Number(n || 0).toLocaleString('id-ID');

async function api(path, params = {}, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth.currentUser) headers['X-Token'] = await auth.currentUser.getIdToken();
  const r = await fetch(`${API}?${new URLSearchParams({ path, ...params })}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok || j.ok === false) throw Error(j.error || j.message || 'Permintaan gagal');
  return j.data ?? j;
}
const arr = d => Array.isArray(d) ? d : Object.values(d).find(Array.isArray) || [];

// Katalog: aplikasi -> negara -> produk
let items = [], pick, sel = {};
async function load(path, params, next, hint, key) {
  $('#q').value = ''; $('#q').placeholder = hint; $('#list').textContent = 'Memuat…';
  try {
    let d = key && JSON.parse(sessionStorage.getItem(key));
    if (!d) { d = arr(await api(path, params)); if (key) sessionStorage.setItem(key, JSON.stringify(d)); }
    items = d; pick = next; draw();
  } catch (e) { $('#list').textContent = e.message; }
}
function draw() {
  const q = $('#q').value.toLowerCase();
  const shown = items.filter(x => String(x.name ?? x.title).toLowerCase().includes(q));
  $('#list').innerHTML = shown.map(x => `<button class="item" data-i="${items.indexOf(x)}">${x.flag ? esc(x.flag) : x.price == null ? `<i class="ic" style="--h:${[...String(x.name ?? x.title)].reduce((n, c) => n + c.charCodeAt(0) * 7, 0) % 360}">${esc(String(x.name ?? x.title)[0])}</i>` : ''} <b>${esc(x.name ?? x.title)}</b><small>${esc(x.code ?? x.prefix)}${x.price != null ? `Stok: ${esc(x.stock)} · Rp ${rp(x.price)}` : ''}</small></button>`).join('') || 'Tidak ditemukan';
}
const apps = () => load('/nokos/s3/services', {}, a => load('/nokos/s3/countries', {}, c =>
  load('/nokos/s3/products', sel = { platform_id: a.platform_id ?? a.id, country_id: c.country_id ?? c.id }, buy, 'Cari produk...'), 'Cari negara...', 'negara'), 'Cari nama aplikasi...', 'apps');

async function buy(p) {
  if (!auth.currentUser) return location.href = '/auth';
  if (!confirm(`Beli ${p.name ?? p.title} seharga Rp ${rp(p.price)}?\n(sudah termasuk biaya admin Rp300)`)) return;
  try { await api('/nokos/order', {}, { ...sel, product_id: p.product_id ?? p.id }); toast('Nomor berhasil dibeli'); }
  catch (e) { toast(e.message); }
  $('#sheet').close(); if (page !== 'app') location.href = '/app';
}
let wallet = {};
function showOrder() {
  const box = $('#order'), o = wallet.order;
  if (!box) return;
  if (!o) return box.innerHTML = '<div class="center empty">🦊📦<p><b>Tidak ada pesanan</b></p><small>Pesanan aktif akan muncul disini</small><button class="btn" data-buy>+ Buat Pesanan</button></div>';
  box.innerHTML = `<h2 class="num">${esc(o.number || 'Memproses…')}</h2><p>Status: ${esc(o.status)}</p><p class="otp">${esc(o.otp || 'Menunggu OTP…')}</p><button class="btn" data-copy="${esc(o.number)}">Salin nomor</button> ${o.otp ? `<button class="btn ghost" data-copy="${esc(o.otp)}">Salin OTP</button> <button class="btn" id="selesai">Selesai</button>` : '<button class="btn ghost" id="batal"></button>'}`;
  tick();
}
function tick() {
  const b = $('#batal'), o = wallet.order;
  if (!b || !o) return;
  const s = Math.max(0, Math.ceil((o.at + 120000 - Date.now()) / 1000));
  b.disabled = s > 0; b.textContent = s ? `Batal dalam ${s} dtk` : 'Batalkan & refund';
}
let shownQr;
function showDeposit() {
  const box = $('#dep'), d = wallet.deposit;
  $('#depForm').hidden = !!d;
  if (!d) { shownQr = null; return box.innerHTML = ''; }
  if (shownQr === d.id) return;
  shownQr = d.id;
  const kode = d.total - d.amount;
  box.innerHTML = `<h3>Scan QRIS untuk Deposit</h3><div class="saldobox center"><small>Total yang harus dibayar</small><h1 class="total">Rp ${rp(d.total)}</h1><small>Saldo masuk Rp ${rp(d.amount)}${kode > 0 ? ` + kode unik ${kode}` : ''}</small></div><div class="qris"><b>QRIS</b><p>VANNOKOS PAYMENT</p><div id="qr"></div></div><p class="timer" id="timer"></p><p class="warn">⚠️ Bayar tepat sesuai nominal di atas. Saldo bertambah otomatis setelah pembayaran terverifikasi.</p><p class="wait">● Menunggu pembayaran · auto-verifikasi</p><button class="btn ghost wide" id="batalDep">Batal</button>`;
  if (/^(https?:|data:image)/.test(d.qr)) $('#qr').innerHTML = `<img src="${esc(d.qr)}" alt="QRIS">`;
  else if (d.qr) new QRCode($('#qr'), { text: d.qr, width: 440, height: 440, correctLevel: QRCode.CorrectLevel.M });
  else $('#qr').textContent = 'QR tidak terbaca, batalkan lalu coba lagi';
}
setInterval(() => {
  const el = $('#timer'), d = wallet.deposit;
  if (!el || !d) return;
  const s = Math.max(0, Math.floor((d.exp - Date.now()) / 1000));
  el.textContent = s ? `🕒 Bayar dalam ${s / 60 | 0}:${String(s % 60).padStart(2, '0')}` : 'Waktu habis, batalkan lalu buat QRIS baru';
}, 1000);
const act = async (path, body) => { try { await api(path, {}, body); } catch (e) { toast(e.message); } };
async function poll() {
  if (!auth.currentUser) return;
  if (wallet.order && !wallet.order.otp) await act('/nokos/status');
  if (wallet.deposit) await act('/deposit/status');
}

document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.hasAttribute('data-buy')) { $('#sheet').showModal(); apps(); }
  else if (t.hasAttribute('data-close')) $('#sheet').close();
  else if (t.hasAttribute('data-soon')) toast('Fitur ini belum tersedia');
  else if (t.dataset.i) pick(items[t.dataset.i]);
  else if (t.dataset.copy) { await navigator.clipboard.writeText(t.dataset.copy); toast('Nomor disalin'); }
  else if (t.dataset.tab) $$('section').forEach(s => s.hidden = s.id !== t.dataset.tab);
  else if (t.id === 'refresh') poll();
  else if (t.id === 'selesai') act('/nokos/done', {});
  else if (t.id === 'batalDep') act('/deposit/cancel', {});
  else if (t.dataset.amt) $('#amt').value = t.dataset.amt;
  else if (t.id === 'bayar') { t.disabled = true; await act('/deposit', { amount: +$('#amt').value }); t.disabled = false; }
  else if (t.id === 'keluar') { await A.signOut(auth); location.href = '/'; }
  else if (t.id === 'batal') act('/nokos/cancel', {});
  else if (t.hasAttribute('data-ref')) {
    const code = auth.currentUser.uid.slice(0, 6).toUpperCase(); await navigator.clipboard.writeText(code); toast(`Kode ${code} disalin`);
  }
});
$('#q')?.addEventListener('input', draw);
$$('[data-stat]').forEach(el => el.textContent = STATS[el.dataset.stat]);

async function profile(u, extra = {}) {
  const r = ref(db, `users/${u.uid}/profil`);
  if (!(await get(r)).exists()) await set(r, { nama: extra.nama || u.displayName || 'Member', email: u.email, ref: extra.ref || '' });
}
if (page === 'auth') {
  let mode = 'login', answer;
  const f = $('#auth');
  const soal = () => { const a = 2 + Math.random() * 8 | 0, b = 2 + Math.random() * 8 | 0; answer = a * b; $('#soal').textContent = `${a} × ${b} = ?`; };
  const setMode = m => { mode = m; $$('[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === m)); $('.reg').hidden = m === 'login'; $('#kirim').textContent = m === 'login' ? 'Masuk' : 'Daftar'; soal(); };
  $$('[data-mode]').forEach(x => x.onclick = () => setMode(x.dataset.mode));
  $('#ulang').onclick = soal; setMode(location.hash === '#daftar' ? 'daftar' : 'login');
  const done = async (job, extra) => { try { const c = await job(); await profile(c.user, extra); location.href = '/app'; } catch (e) { toast('Gagal: ' + (e.code || e.message)); soal(); } };
  $('#google').onclick = () => done(() => A.signInWithPopup(auth, new A.GoogleAuthProvider()), { ref: f.ref.value });
  f.onsubmit = e => { e.preventDefault(); if (+f.jawab.value !== answer) { soal(); return toast('Jawaban salah'); }
    const fn = mode === 'login' ? A.signInWithEmailAndPassword : A.createUserWithEmailAndPassword;
    done(() => fn(auth, f.email.value, f.pass.value), { nama: f.nama.value, ref: f.ref.value }); };
}
if (page === 'app') {
  A.onAuthStateChanged(auth, u => {
    if (!u) return location.href = '/auth';
    const h = new Date().getHours(), waktu = h < 11 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam';
    onValue(ref(db, `users/${u.uid}`), s => {
      const d = s.val() || {}, nama = d.profil?.nama || u.displayName || 'Member';
      $('#nama').textContent = nama; $('#email').textContent = u.email; $('#sapa').textContent = `Selamat ${waktu}, ${nama} 👋`;
      wallet = d; showOrder(); showDeposit(); $$('.saldo').forEach(x => x.textContent = rp(d.saldo)); $('#iklan').textContent = rp(d.saldoIklan);
    });
    setTimeout(poll, 1500);
  });
  setInterval(tick, 1000); setInterval(poll, 6000);
}
