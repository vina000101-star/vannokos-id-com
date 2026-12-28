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
let items = [], pick;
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
  $('#list').innerHTML = shown.map(x => `<button class="item" data-i="${items.indexOf(x)}">${esc(x.flag)} <b>${esc(x.name ?? x.title)}</b><small>${esc(x.code ?? x.prefix)}${x.price != null ? `Stok: ${esc(x.stock)} · Rp ${rp(x.price)}` : ''}</small></button>`).join('') || 'Tidak ditemukan';
}
const apps = () => load('/nokos/s3/services', {}, a => load('/nokos/s3/countries', {}, c =>
  load('/nokos/s3/products', { platform_id: a.platform_id ?? a.id, country_id: c.country_id ?? c.id }, buy, 'Cari produk...'), 'Cari negara...', 'negara'), 'Cari nama aplikasi...', 'apps');

async function buy(p) {
  if (!auth.currentUser) return location.href = '/auth';
  if (!confirm(`Beli ${p.name ?? p.title} seharga Rp ${rp(p.price)}?`)) return;
  try {
    const o = await api('/nokos/order', {}, { server: 3, product_id: p.product_id ?? p.id });
    localStorage.setItem('order', JSON.stringify({ ...o, at: Date.now() }));
    $('#sheet').close(); showOrder();
  } catch (e) { toast(e.message); }
}
const saved = () => JSON.parse(localStorage.getItem('order'));
function showOrder() {
  const box = $('#order'), o = saved();
  if (!box) return;
  if (!o) return box.innerHTML = '<div class="center">🦊📦<p><b>Tidak ada pesanan</b></p><small>Pesanan aktif akan muncul disini</small><button class="btn" data-buy>+ Buat Pesanan</button></div>';
  const num = o.number ?? o.phone_number ?? o.phone;
  box.innerHTML = `<h2>${esc(num)}</h2><p>Status: ${esc(o.status || 'menunggu')}</p><p class="glass">OTP: <b>${esc(o.otp || o.sms || 'menunggu…')}</b></p><button class="btn" data-copy="${esc(num)}">Salin nomor</button> <button class="btn ghost" id="batal"></button>`;
  tick();
}
function tick() {
  const b = $('#batal'), o = saved();
  if (!b || !o) return;
  const s = Math.max(0, Math.ceil((o.at + 120000 - Date.now()) / 1000));
  b.disabled = s > 0; b.textContent = s ? `Batal dalam ${s} dtk` : 'Batalkan';
}
async function check() {
  const o = saved(); if (!o || !auth.currentUser) return;
  try { const n = await api('/nokos/status', { order_id: o.order_id ?? o.id }); localStorage.setItem('order', JSON.stringify({ ...o, ...n })); showOrder(); }
  catch (e) { toast(e.message); }
}

document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.hasAttribute('data-buy')) { $('#sheet').showModal(); apps(); }
  else if (t.hasAttribute('data-close')) $('#sheet').close();
  else if (t.hasAttribute('data-soon')) toast('Fitur ini belum tersedia');
  else if (t.dataset.i) pick(items[t.dataset.i]);
  else if (t.dataset.copy) { await navigator.clipboard.writeText(t.dataset.copy); toast('Nomor disalin'); }
  else if (t.dataset.tab) $$('section').forEach(s => s.hidden = s.id !== t.dataset.tab);
  else if (t.id === 'refresh') check();
  else if (t.id === 'keluar') { await A.signOut(auth); localStorage.removeItem('order'); location.href = '/'; }
  else if (t.id === 'batal') {
    try { const o = saved(); await api('/nokos/cancel', {}, { order_id: o.order_id ?? o.id }); localStorage.removeItem('order'); showOrder(); }
    catch (err) { toast(err.message); }
  } else if (t.hasAttribute('data-ref')) {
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
      $$('.saldo').forEach(x => x.textContent = rp(d.saldo)); $('#iklan').textContent = rp(d.saldoIklan);
    });
    check();
  });
  showOrder(); setInterval(tick, 1000); setInterval(check, 7000);
}
