import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, set, onValue } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
const app = initializeApp({ apiKey: 'AIzaSyCeTO-EP7CoQyFrbEpsc5QF-qW3ST3IGTo', authDomain: 'asentas-4fda5.firebaseapp.com', projectId: 'asentas-4fda5', databaseURL: 'https://asentas-4fda5-default-rtdb.asia-southeast1.firebasedatabase.app' });
const auth = A.getAuth(app), db = getDatabase(app);
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rp = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
const toast = m => { $('#toast').textContent = m; setTimeout(() => $('#toast').textContent = '', 3500); };
let data = {}, services = [], list = [], step = 'service', sel = {}, shownQr;

async function api(a, q = {}, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (body && auth.currentUser) headers['X-Token'] = await auth.currentUser.getIdToken();
  const r = await fetch('/api/perkasa.php?' + new URLSearchParams({ a, ...q }), { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw Error(j.error);
  return j.data;
}
const act = async (a, body = {}) => { try { await api(a, {}, body); return true; } catch (e) { toast(e.message); } };

function draw() {
  const q = $('#cari').value.toLowerCase();
  $('#ulang').hidden = step === 'service';
  $('#list').innerHTML = list.map((x, i) => {
    const name = step === 'price' ? `Server ${i + 1}` : x.name;
    if (!name.toLowerCase().includes(q)) return '';
    return `<button class="tile" data-i="${i}">${step === 'service' ? `<span class="av">${esc(name[0])}</span>` : ''}${esc(name)}<small>${step === 'price' ? rp(x.price) : esc(x.country_code || '')}</small></button>`;
  }).join('') || '<p>Tidak ada data 🌸</p>';
}
async function open(next, a, q) {
  step = next; list = []; $('#cari').value = ''; $('#list').textContent = 'Memuat… 🐰';
  try { list = await api(a, q); draw(); } catch (e) { $('#list').textContent = e.message; }
}
async function pick(x) {
  if (step === 'service') { sel = { service: x.slug }; return open('country', 'countries', sel); }
  if (step === 'country') { sel.country = x.country_code; return open('price', 'prices', sel); }
  if (!confirm(`Beli ${sel.service} (${sel.country}) seharga ${rp(x.price)}?`)) return;
  if (await act('order', { ...sel, offer: x.id, price: x.price })) go('orders');
}
function go(id) {
  $$('section').forEach(s => s.hidden = s.id !== id);
  $$('nav button').forEach(b => { b.classList.toggle('on', b.dataset.go === id); if (b.dataset.go === id) $('#judul').textContent = b.dataset.t; });
  if (id === 'shop' && !services.length) open('service', 'services').then(() => services = list);
  scrollTo(0, 0);
}
function render() {
  const o = data.order, h = Object.values(data.history || {}).reverse(), d = data.deposit;
  $$('.saldo').forEach(e => e.textContent = rp(data.saldo));
  $('#total').textContent = h.length + (o ? 1 : 0); $('#aktif').textContent = o ? 1 : 0; $('#selesai').textContent = h.filter(x => x.status === 'selesai').length;
  const nama = data.profil?.nama || auth.currentUser.displayName || auth.currentUser.email.split('@')[0];
  $$('.nama').forEach(e => e.textContent = nama); $('#ava').textContent = nama[0].toUpperCase(); $('#mail').textContent = auth.currentUser.email;
  $('#order').innerHTML = o ? `<div class="card mid"><small>${esc(o.service)} · ${esc(o.country)} · ${esc(o.status)}</small><h2>${esc(o.number || 'Menunggu nomor…')}</h2><p class="otp">${esc(o.otp || '••••••')}</p><button class="btn" data-copy="${esc(o.otp || o.number)}">Salin ${o.otp ? 'OTP' : 'nomor'}</button>${o.otp ? '' : '<button class="link" id="batal">Batalkan Pesanan</button>'}</div>` : h.length ? '' : '<div class="card mid"><div class="big">🦔</div><h3>Belum ada pesanan nih~</h3><button class="btn" data-go="shop">Mulai Belanja</button></div>';
  $('#history').innerHTML = h.map(x => `<div class="card row"><span>${esc(x.service)}<small>${esc(x.number)}</small></span><span>${esc(x.otp || '-')}<small>${esc(x.status)}</small></span></div>`).join('');
  $('#mutasi').innerHTML = Object.values(data.mutasi || {}).reverse().map(m => `<div class="row"><span>${esc(m.ket)}</span><b>${m.n > 0 ? '+' : ''}${rp(m.n)}</b></div>`).join('') || '<p>Belum ada mutasi.</p>';
  $('#topup').hidden = !!d;
  if (!d) { shownQr = null; $('#dep').innerHTML = ''; }
  else if (shownQr !== d.id) {
    shownQr = d.id;
    $('#dep').innerHTML = `<div class="card mid"><p>Total pembayaran</p><h1>${rp(d.total)}</h1><div id="qr"></div><p>Saldo masuk ${rp(d.amount)} setelah pembayaran terkonfirmasi.</p><button class="link" id="tutup">Tutup (jangan bayar QR ini)</button></div>`;
    if (d.qr) new QRCode($('#qr'), { text: d.qr, width: 432, height: 432 });
  }
}

document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.go) go(t.dataset.go);
  else if (t.dataset.i) pick(list[t.dataset.i]);
  else if (t.id === 'ulang') { step = 'service'; list = services; $('#cari').value = ''; draw(); }
  else if (t.dataset.amt) $('#amt').value = t.dataset.amt;
  else if (t.id === 'bayar') { t.disabled = true; await act('deposit', { amount: +$('#amt').value }); t.disabled = false; }
  else if (t.id === 'tutup') act('depclose');
  else if (t.id === 'batal') act('cancel');
  else if (t.dataset.copy) { await navigator.clipboard.writeText(t.dataset.copy); toast('Disalin 🌸'); }
  else if (t.id === 'google') A.signInWithPopup(auth, new A.GoogleAuthProvider()).catch(x => toast(x.code));
  else if (t.id === 'masuk' || t.id === 'daftar') (t.id === 'masuk' ? A.signInWithEmailAndPassword : A.createUserWithEmailAndPassword)(auth, $('#email').value, $('#pass').value).catch(x => toast(x.code));
  else if (t.id === 'simpan') set(ref(db, `vannokos/${auth.currentUser.uid}/profil/nama`), $('#nama').value.trim()).then(() => toast('Tersimpan 🎀'));
  else if (t.id === 'keluar') A.signOut(auth).then(() => location.reload());
});
$('#cari').oninput = draw;
A.onAuthStateChanged(auth, u => {
  $('#login').hidden = !!u; $('#app').hidden = !u;
  if (!u) return;
  onValue(ref(db, `vannokos/${u.uid}`), s => { data = s.val() || {}; render(); });
  go('home');
});
setInterval(() => {
  if (document.hidden || !auth.currentUser) return;
  if (data.order) act('status');
  if (data.deposit) act('depstatus');
}, 10000);
