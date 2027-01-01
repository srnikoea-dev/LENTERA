'use strict';
const KOLEKSI_URL = 'koleksi.json';   // boleh diganti link Raw GitHub
const API = 'https://api.buku.cloudapp.web.id/api/catalogue/';
const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const { Filesystem, CapacitorHttp, App } = window.Capacitor?.Plugins || {};

const CATS = ['Semua', 'Buku Paket', 'Agama Islam', 'Fiksi/Cerita', 'Biografi', 'Ensiklopedia', 'Karya Siswa', 'Bahasa Inggris'];
let sibi = load('sibi', []), school = load('school', []), world = [], nextUrl = 'https://gutendex.com/books/?languages=en&copyright=false&mime_type=text%2Fplain&topic=juvenile';
let user = load('user', null), prog = load('prog', {}), fav = load('fav', {}), saved = load('saved', {}), news = [];
let tab = 'home', cat = 'Semua', kelas = '', query = '', limit = 30, status = 'Memuat katalog…';
let pdf, pages, cur, page = 1, zoom = 1, session = 0, task, busy = false;

const isIslam = t => /\bislam|\bnabi\b|rasul|qur.?an|fikih|akhlak/i.test(t);
function make(b) {
  const k = String(b.class || (b.title.match(/kelas\s*(VIII|VII|IX|7|8|9)\b/i) || [])[1] || '').toUpperCase();
  const cat = b.category || (isIslam(b.title) ? 'Agama Islam' : b.type === 'teks' ? 'Buku Paket' : /biografi|pahlawan|tokoh/i.test(b.title) ? 'Biografi' : /ensiklopedi/i.test(b.title) ? 'Ensiklopedia' : 'Fiksi/Cerita');
  return { title: b.title, writer: b.writer || '', image: b.image || '', url: b.url, cat, kelas: { VII: '7', VIII: '8', IX: '9' }[k] || k, year: b.year || '', desc: b.desc || '' };
}
const all = () => [...school, ...sibi, ...world];
const json = async url => {
  const headers = url.startsWith(API) ? { Accept: 'application/json', Referer: 'https://buku.kemendikdasmen.go.id/', 'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' } : {};
  const r = await CapacitorHttp.get({ url, headers, connectTimeout: 20000, readTimeout: 60000 });
  if (r.status >= 400) throw new Error('HTTP ' + r.status);
  return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
};

// Server SIBI kadang menolak permintaan tertentu, jadi dicoba beberapa bentuk.
async function catalogue(ep) {
  let last;
  for (const q of ['?limit=2000&type_pdf&order_by=updated_at', '?limit=2000&order_by=updated_at', '?limit=100&type_pdf', '?limit=20', '']) {
    try {
      const list = (await json(API + ep + q)).results;
      if (list?.length) return list;
      last = new Error('data kosong');
    } catch (e) { last = e; }
  }
  throw new Error(`${ep} (${last.message})`);
}
const convert = (list, type) => list.filter(b => b.attachment && !/guru/i.test(b.title))
  .map(b => make({ title: b.title, writer: b.writer, image: b.image, url: b.attachment, class: b.class, type, year: b.publish_year || b.year, desc: b.description }));

async function sync() {
  status = 'Memuat katalog…'; render();
  const sources = [['getPenggerakTextBooks', 'teks'], ['getTextBooks', 'teks'], ['getNonTextBooks', 'bacaan']];
  const res = await Promise.allSettled(sources.map(async ([ep, type]) => convert(await catalogue(ep), type)));
  const ok = res.flatMap(r => r.status === 'fulfilled' ? r.value : []);
  const failed = res.find(r => r.status === 'rejected');
  if (ok.length) { sibi = [...new Map([...(failed ? sibi : []), ...ok].map(b => [b.url, b])).values()]; save('sibi', sibi); }
  status = failed ? 'Katalog SIBI gagal dimuat: ' + res.filter(r => r.status === 'rejected').map(r => r.reason.message).join(', ') : '';
  render();
}
async function loadWorld() {
  if (!nextUrl) return;
  try {
    const d = await json(nextUrl);
    nextUrl = d.next;
    world.push(...d.results.map(b => make({ title: b.title, writer: b.authors.map(a => a.name).join(', '), image: b.formats['image/jpeg'],
      url: Object.entries(b.formats).find(([t]) => t.startsWith('text/plain'))?.[1], category: 'Bahasa Inggris' })).filter(b => b.url));
    status = '';
  } catch (e) { status = 'Gagal memuat buku Inggris: ' + e.message; }
  render();
}
async function local() {
  try {
    const snap = await (await fetch('katalog.json')).json();
    if (!sibi.length) sibi = snap.flatMap(s => convert(s.results, s.type));
  } catch {}
  try { school = (await (await fetch(KOLEKSI_URL, { cache: 'no-store' })).json()).filter(b => /\.(pdf|txt)/i.test(b.url)).map(make); save('school', school); } catch {}
  try { news = await (await fetch('pengumuman.json')).json(); } catch {}
  render();
}

const cover = b => `<div class="cover">${esc(b.title)}${b.image ? `<img loading="lazy" src="${esc(b.image)}" alt="" onerror="this.remove()">` : ''}</div>`;
let shownBooks = [];
const card = b => `<div class="book" data-b="${shownBooks.push(b) - 1}">${cover(b)}<div class="title">${esc(b.title)}</div></div>`;
const grid = (list, empty) => list.length ? `<div class="grid">${list.map(card).join('')}</div>` : `<p class="pad">${empty}</p>`;
const row = (name, list) => list.length ? `<h2>${name}</h2><div class="row">${list.slice(0, 10).map(card).join('')}</div>` : '';
const chips = () => `<div class="row cats">${CATS.map(c => `<button data-cat="${c}" class="${c === cat ? 'on' : ''}">${c}</button>`).join('')}</div>`;
const search = `<div class="pad"><input id="q" type="search" placeholder="Cari judul, penulis, atau pelajaran"></div>`;
const head = (t, extra = '') => `<div class="head">${extra}<h1>${t}</h1></div>`;
const history = () => Object.values(prog).sort((a, b) => b.at - a.at);
const pct = p => p.total ? Math.round(p.page / p.total * 100) : 0;
const progressCard = (p, label) => `<div class="card" data-b="${shownBooks.push(p.book) - 1}">${cover(p.book)}<div><small>${label}</small><div class="title"><b>${esc(p.book.title)}</b></div><progress max="100" value="${pct(p)}"></progress><small>${pct(p)}% selesai</small></div><button data-read="${shownBooks.length - 1}">Lanjut</button></div>`;
function results() {
  const q = query.toLowerCase();
  return all().filter(b => (cat === 'Semua' || b.cat === cat) && (!kelas || b.kelas === kelas) && (b.title + b.writer + b.cat).toLowerCase().includes(q));
}
function katalog() {
  const list = results();
  return `<p class="pad">${esc(status) || list.length + ' buku'}</p>${grid(list.slice(0, limit), 'Tidak ada buku di pilihan ini.')}
  <p class="pad">${list.length > limit || (cat === 'Bahasa Inggris' && nextUrl) ? '<button id="more">Tampilkan lebih banyak</button>' : ''}</p>`;
}
const views = {
  home() {
    const last = history()[0];
    const top = history().sort((a, b) => b.opens - a.opens).map(p => p.book);
    return head(`Halo, ${esc(user.nama)}`, `<div class="ava">${esc(user.nama[0].toUpperCase())}</div>`).replace('</h1>', '</h1><button id="bell">🔔</button>')
      + search + (status ? `<p class="pad">${esc(status)} <button id="retry">Coba lagi</button></p>` : '') + (last ? progressCard(last, 'Lanjutkan membaca') : '')
      + (news[0] ? `<div class="card"><div><b>${esc(news[0].title)}</b><br>${esc(news[0].text)}</div></div>` : '')
      + chips() + row('Buku Terbaru', [...school, ...sibi]) + row('Paling Sering Dibaca', top) + row('Agama Islam', all().filter(b => b.cat === 'Agama Islam'));
  },
  katalog: () => head('Katalog') + search + `<div class="pad"><select id="kelas"><option value="">Semua kelas</option>${['7', '8', '9'].map(k => `<option ${k === kelas ? 'selected' : ''} value="${k}">Kelas ${k}</option>`).join('')}</select></div>` + chips() + `<div id="results">${katalog()}</div>`,
  saya: () => head('Buku Saya') + history().map(p => progressCard(p, p.done ? 'Selesai' : 'Sedang dibaca')).join('') + '<h2>Tersimpan offline</h2>' + grid(Object.values(saved), 'Belum ada buku offline.'),
  favorit: () => head('Favorit') + grid(Object.values(fav), 'Tandai buku lewat halaman detailnya.'),
  profil: () => head('Profil') + `<div class="card"><div><b>${esc(user.nama)}</b><br>NISN ${esc(user.nisn)}<br>Kelas ${esc(user.kelas)}</div></div><div class="card"><div><b>${history().filter(p => p.done).length}</b> buku selesai · <b>${history().length}</b> buku pernah dibaca</div></div><h2>Riwayat baca</h2>${history().map(p => progressCard(p, new Date(p.at).toLocaleDateString('id-ID'))).join('')}<p class="pad"><button id="logout">Keluar</button></p>`
};
const login = () => `<div class="pad" style="text-align:center"><img src="logo.jpg" alt="LENTERA" width="220"><h2>Masuk ke LENTERA</h2></div><div class="pad"><input id="nama" placeholder="Nama"></div><div class="pad"><input id="nisn" inputmode="numeric" placeholder="NISN"></div><div class="pad"><select id="kls"><option>7</option><option>8</option><option>9</option></select></div><p class="pad"><button id="enter">Masuk</button></p>`;

const ICONS = { home: ['Beranda', 'M3 11l9-8 9 8v10H3z'], katalog: ['Katalog', 'M11 3a8 8 0 100 16 8 8 0 000-16zm6 14l4 4'], saya: ['Buku Saya', 'M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v14'], favorit: ['Favorit', 'M6 3h12v18l-6-4-6 4z'], profil: ['Profil', 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-7 15-7 16 0'] };
function render() {
  shownBooks = [];
  const focused = document.activeElement?.id === 'q';
  $('nav').hidden = !user;
  $('app').innerHTML = user ? views[tab]() : login();
  $('nav').innerHTML = Object.entries(ICONS).map(([k, [n, d]]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg>${n}</button>`).join('');
  if ($('q')) { $('q').value = query; if (focused) $('q').focus(); }
}
function go(t) { tab = t; limit = 30; render(); scrollTo?.(0, 0); }

const fileName = url => 'buku-' + [...url].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) + (/\.pdf/i.test(url) ? '.pdf' : '.txt');
async function fetchFile(b, directory) {
  if (busy) throw new Error('Tunggu unduhan sebelumnya selesai');
  busy = true;
  try {
    const path = fileName(b.url);
    await Filesystem.downloadFile({ url: b.url, path, directory });
    return (await Filesystem.getUri({ path, directory })).uri;
  } finally { busy = false; }
}
function detail(b) {
  const total = prog[b.url]?.total;
  $('detail').innerHTML = `<div class="pad"><br><button id="back">Kembali</button></div>${cover(b)}<div class="pad"><h2>${esc(b.title)}</h2><p>Penulis: ${esc(b.writer) || 'belum tersedia'}<br>Tahun terbit: ${esc(b.year) || 'belum tersedia'}<br>Halaman: ${total || 'terlihat setelah dibuka'}<br>Kategori: ${esc(b.cat)}</p><p>${esc(b.desc) || 'Sinopsis belum tersedia.'}</p><button id="read">Baca Sekarang</button> <button id="off">${saved[b.url] ? 'Hapus Offline' : 'Simpan Offline'}</button> <button id="love">${fav[b.url] ? 'Hapus Favorit' : 'Favorit'}</button></div>`;
  $('detail').hidden = false;
  $('back').onclick = () => { $('detail').hidden = true; render(); };
  $('read').onclick = () => read(b);
  $('love').onclick = () => { fav[b.url] ? delete fav[b.url] : fav[b.url] = b; save('fav', fav); detail(b); };
  $('off').onclick = async () => {
    try {
      if (saved[b.url]) { await Filesystem.deleteFile({ path: fileName(b.url), directory: 'DATA' }); delete saved[b.url]; }
      else { $('off').textContent = 'Mengunduh…'; saved[b.url] = { ...b, uri: await fetchFile(b, 'DATA') }; }
      save('saved', saved);
    } catch (e) { alert('Gagal: ' + e.message); }
    if (!$('detail').hidden) detail(b);
  };
}

async function read(b) {
  const mine = ++session;
  cur = b; pdf = pages = null; zoom = 1; page = prog[b.url]?.page || 1;
  $('reader').hidden = false; $('rtitle').textContent = b.title; $('num').textContent = 'Memuat…'; $('page').width = 0; $('text').textContent = '';
  try {
    const src = Capacitor.convertFileSrc(saved[b.url]?.uri || await fetchFile(b, 'CACHE'));
    if (fileName(b.url).endsWith('.txt')) {
      const t = (await (await fetch(src)).text()).replace(/\r/g, '').replace(/([^\n])\n(?!\n)/g, '$1 ');
      if (mine !== session) return;
      pages = t.match(/[\s\S]{1,1800}(\s|$)/g) || [t];
    } else {
      const doc = await pdfjsLib.getDocument({ url: src, isEvalSupported: false }).promise;
      if (mine !== session) return doc.destroy();
      pdf = doc;
    }
    prog[b.url] = { ...prog[b.url], book: b, opens: (prog[b.url]?.opens || 0) + 1 };
    await draw();
  } catch (e) { if (mine === session) { close(); alert('Buku tidak bisa dibuka: ' + e.message); } }
}
async function draw() {
  const total = pages?.length || pdf?.numPages;
  if (!total) return;
  page = Math.min(Math.max(page, 1), total);
  $('num').textContent = `${page}/${total}`;
  $('mark').textContent = prog[cur.url].marks?.includes(page) ? 'Ditandai ✓' : 'Tandai';
  Object.assign(prog[cur.url], { page, total, at: Date.now(), done: prog[cur.url].done || page === total });
  save('prog', prog);
  if (pages) { $('text').textContent = pages[page - 1]; $('text').style.fontSize = 16 * zoom + 'px'; return; }
  task?.cancel();
  const p = await pdf.getPage(page), width = $('stage').clientWidth * zoom, ratio = Math.min(devicePixelRatio, 2);
  const vp = p.getViewport({ scale: width / p.getViewport({ scale: 1 }).width * ratio }), c = $('page');
  c.width = vp.width; c.height = vp.height; c.style.width = width + 'px';
  task = p.render({ canvasContext: c.getContext('2d'), viewport: vp });
  task.promise.catch(() => {});
}
function close() { session++; task?.cancel(); pdf?.destroy(); pdf = pages = null; $('reader').hidden = true; $('detail').hidden = true; render(); }
const turn = n => { page += n; draw(); $('stage').scrollTop = 0; };
const mode = m => { $('reader').className = 'layer ' + m; save('mode', m); };

document.addEventListener('click', e => {
  const t = e.target.closest('button,[data-b]');
  if (!t) return;
  const d = t.dataset;
  if (d.tab) go(d.tab);
  else if (d.read) read(shownBooks[d.read]);
  else if (d.b) detail(shownBooks[d.b]);
  else if (d.cat) { cat = d.cat; if (cat === 'Bahasa Inggris' && !world.length) loadWorld(); go('katalog'); }
  else if (d.mode) mode(d.mode);
  else if (t.id === 'retry') sync();
  else if (t.id === 'more') { limit += 30; if (cat === 'Bahasa Inggris' && results().length <= limit) loadWorld(); render(); }
  else if (t.id === 'bell') alert(news.map(n => n.title + '\n' + n.text).join('\n\n') || 'Belum ada pengumuman.');
  else if (t.id === 'logout' && confirm('Keluar? Riwayat dan favorit di HP ini akan dihapus.')) { user = null; prog = {}; fav = {}; ['user', 'prog', 'fav'].forEach(k => localStorage.removeItem(k)); go('home'); }
  else if (t.id === 'enter') {
    const nama = $('nama').value.trim(), nisn = $('nisn').value.trim();
    if (!nama || !nisn) return alert('Isi nama dan NISN.');
    user = { nama, nisn, kelas: $('kls').value }; save('user', user); go('home');
  }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'q') return;
  query = e.target.value; limit = 30;
  if (tab !== 'katalog') { cat = 'Semua'; go('katalog'); $('q').focus(); } else $('results').innerHTML = katalog();
});
document.addEventListener('change', e => { if (e.target.id === 'kelas') { kelas = e.target.value; render(); } });
$('close').onclick = close;
$('prev').onclick = () => turn(-1);
$('next').onclick = () => turn(1);
$('in').onclick = () => { zoom = Math.min(zoom + .25, 3); draw(); };
$('out').onclick = () => { zoom = Math.max(zoom - .25, 1); draw(); };
$('mark').onclick = () => { const p = prog[cur.url]; if (!p) return; p.marks = p.marks?.includes(page) ? p.marks.filter(x => x !== page) : [...(p.marks || []), page]; draw(); };
$('marks').onclick = () => { const m = prog[cur.url]?.marks; if (!m?.length) return alert('Belum ada penanda.'); page = m.sort((a, b) => a - b).find(x => x > page) || m[0]; draw(); };
let x0;
$('stage').addEventListener('touchstart', e => x0 = e.touches[0].clientX);
$('stage').addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - x0; if (zoom === 1 && Math.abs(dx) > 60) turn(dx < 0 ? 1 : -1); });
App?.addListener('backButton', () => !$('reader').hidden ? close() : !$('detail').hidden ? $('back').click() : tab !== 'home' ? go('home') : App.exitApp());

mode(load('mode', 'terang'));
render();
setTimeout(() => $('splash').remove(), 1800);
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';
local();
if (CapacitorHttp) sync(); else { status = 'Koneksi aplikasi tidak tersedia.'; render(); }
