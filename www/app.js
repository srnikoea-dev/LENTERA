const NAMA_SEKOLAH = 'Perpustakaan SMP';   // ganti nama sekolah
const API = 'https://api.buku.cloudapp.web.id/api/catalogue/';
const SOURCES = [['getPenggerakTextBooks', 'teks'], ['getTextBooks', 'teks'], ['getNonTextBooks', 'bacaan']];
// Agar koleksi bisa diperbarui tanpa build ulang, isi dengan link "Raw" koleksi.json di GitHub.
const KOLEKSI_URL = 'koleksi.json';
const TABS = { teks: 'Pelajaran', bacaan: 'Bacaan', sekolah: 'Sekolah', dunia: 'Dunia (Inggris)', unduh: 'Unduhan' };
const CHIPS = {
  teks: { SMP: 'SMP', SD: 'SD', 'SMA|SMK': 'SMA/SMK', '': 'Semua' },
  dunia: { children: 'Anak', juvenile: 'Remaja', 'fairy tales': 'Dongeng', fables: 'Fabel', 'adventure stories': 'Petualangan', detective: 'Detektif', 'science fiction': 'Fiksi ilmiah', mythology: 'Mitologi' }
};
const pick = { teks: 'SMP', dunia: 'children' };
let school = load('school', []), world = [], nextUrl = null, worldKey = '', pages = null, asList = load('list', false), timer;
const $ = id => document.getElementById(id);
const { Filesystem, CapacitorHttp, App } = Capacitor.Plugins;
pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';

const load = (k, d) => { try { return JSON.parse(localStorage[k]); } catch { return d; } };
const save = (k, v) => { try { localStorage[k] = JSON.stringify(v); } catch {} };
let books = load('books2', []), saved = load('saved', {}), tab = 'teks', shown = 30;
let pdf, book, page = 1, zoom = 1, task, busy = false, session = 0;

async function loadSchool() {
  try {
    const r = await fetch(KOLEKSI_URL, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    school = (await r.json()).filter(b => b.title && /\.pdf/i.test(b.url))
      .map(b => ({ writer: '', image: '', ...b, type: 'sekolah' }));
    save('school', school);
    if (tab === 'sekolah') render();
  } catch {}
}

async function sync() {
  $('status').textContent = books.length ? '' : 'Memuat katalog…';
  const results = await Promise.allSettled(SOURCES.map(async ([ep, type]) => {
    const r = await CapacitorHttp.get({ url: `${API}${ep}?limit=2000&order_by=updated_at`, connectTimeout: 20000, readTimeout: 60000 });
    const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    return d.results
      .filter(b => b.attachment)
      .filter(b => !/guru/i.test(b.title))
      .map(b => ({ title: b.title, writer: b.writer || '', image: b.image, url: b.attachment, level: b.level || '', type }));
  }));
  const ok = results.flatMap((r, i) => r.status === 'fulfilled' ? r.value : books.filter(b => b.type === SOURCES[i][1]));
  if (ok.length) {
    books = [...new Map(ok.map(b => [b.url, b])).values()];
    save('books2', books);
  }
  render();
  if (results.some(r => r.status === 'rejected'))
    $('status').textContent = 'Sebagian katalog gagal dimuat. Periksa internet lalu buka ulang aplikasi.';
}

async function loadWorld(more) {
  const q = $('q').value.trim(), key = pick.dunia + '|' + q;
  if (more && !nextUrl) return;
  if (!more) { if (key === worldKey) return; world = []; nextUrl = null; }
  worldKey = key;
  const url = more ? nextUrl : `https://gutendex.com/books/?languages=en&copyright=false&mime_type=text%2Fplain&topic=${encodeURIComponent(pick.dunia)}&search=${encodeURIComponent(q)}`;
  $('status').textContent = 'Memuat buku…'; $('more').disabled = true;
  try {
    const r = await CapacitorHttp.get({ url, connectTimeout: 20000, readTimeout: 60000 });
    const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    if (key !== worldKey) return;
    nextUrl = d.next;
    world.push(...d.results.map(b => {
      const f = Object.entries(b.formats);
      return { title: b.title, writer: b.authors.map(a => a.name).join(', '), image: b.formats['image/jpeg'],
        url: f.find(([t]) => t.startsWith('text/plain'))?.[1], type: 'dunia' };
    }).filter(b => b.url));
    if (tab === 'dunia') render();
  } catch {
    if (key === worldKey) { worldKey = ''; $('status').textContent = 'Gagal memuat. Periksa internet lalu tekan Dunia lagi.'; }
  } finally { $('more').disabled = false; }
}

function renderChips() {
  $('chips').replaceChildren(...Object.entries(CHIPS[tab] || {}).map(([value, label]) => {
    const c = document.createElement('button');
    c.textContent = label; c.className = pick[tab] === value ? 'on' : '';
    c.onclick = () => { pick[tab] = value; shown = 30; renderChips(); render(); if (tab === 'dunia') loadWorld(); };
    return c;
  }));
}

function render() {
  const q = $('q').value.toLowerCase();
  let list = tab === 'unduh' ? Object.values(saved) : tab === 'dunia' ? world : tab === 'sekolah' ? school : books.filter(b => b.type === tab);
  if (tab === 'teks') list = list.filter(b => new RegExp(pick.teks, 'i').test(b.level));
  if (tab !== 'dunia') list = list.filter(b => (b.title + b.writer).toLowerCase().includes(q));
  const limit = tab === 'dunia' ? list.length : shown;
  $('status').textContent = list.length ? `${list.length} buku` : tab === 'unduh' ? 'Belum ada unduhan. Tekan Unduh pada buku.' : 'Tidak ada buku.';
  $('list').className = asList ? 'rows' : '';
  $('view').textContent = asList ? 'Kisi' : 'Daftar';
  $('list').replaceChildren(...list.slice(0, limit).map(b => {
    const el = document.createElement('article');
    el.innerHTML = '<figure><span></span><img loading="lazy" alt=""></figure><section><b></b><small></small><div><button>Baca</button><button class="alt"></button></div></section>';
    el.querySelector('span').textContent = el.querySelector('b').textContent = b.title;
    el.querySelector('small').textContent = b.writer;
    const img = el.querySelector('img');
    img.onerror = () => img.remove();
    if (b.image) img.src = b.image; else img.remove();
    const [read, dl] = el.querySelectorAll('button');
    read.onclick = () => open(b);
    dl.textContent = saved[b.url] ? 'Hapus' : 'Unduh';
    dl.onclick = () => saved[b.url] ? remove(b) : download(b);
    return el;
  }));
  $('more').hidden = tab === 'dunia' ? !nextUrl : list.length <= shown;
}

const fileName = url => 'buku-' + [...url].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) + (/\.pdf/i.test(url) ? '.pdf' : '.txt');

async function fetchFile(b, directory) {
  if (busy) throw new Error('Tunggu unduhan sebelumnya selesai');
  busy = true;
  const listener = await Filesystem.addListener('progress', p => {
    if (p.url === b.url) $('status').textContent = `Mengunduh ${(p.bytes / 1048576).toFixed(1)} MB…`;
  });
  try {
    const path = fileName(b.url);
    await Filesystem.downloadFile({ url: b.url, path, directory, progress: true });
    return (await Filesystem.getUri({ path, directory })).uri;
  } finally { busy = false; listener.remove(); }
}

async function download(b) {
  try {
    const uri = await fetchFile(b, 'DATA');
    saved[b.url] = { ...b, uri };
    save('saved', saved); render();
  } catch (e) { alert('Gagal mengunduh: ' + e.message); }
}

async function remove(b) {
  try { await Filesystem.deleteFile({ path: fileName(b.url), directory: 'DATA' }); } catch {}
  delete saved[b.url]; save('saved', saved); render();
}

async function open(b) {
  const mine = ++session;
  book = b; zoom = 1; page = load('page:' + b.url, 1);
  $('reader').hidden = false; $('rtitle').textContent = b.title; $('num').textContent = 'Memuat…';
  $('page').width = 0; $('text').textContent = ''; pages = null;
  try {
    const uri = saved[b.url]?.uri || await fetchFile(b, 'CACHE');
    if (fileName(b.url).endsWith('.txt')) {
      let t = await (await fetch(Capacitor.convertFileSrc(uri))).text();
      if (mine !== session) return;
      t = t.replace(/\r/g, '').replace(/([^\n])\n(?!\n)/g, '$1 ');
      pages = t.match(/[\s\S]{1,1800}(\s|$)/g) || [t];
      return draw();
    }
    const doc = await pdfjsLib.getDocument({ url: Capacitor.convertFileSrc(uri), isEvalSupported: false }).promise;
    if (mine !== session) return doc.destroy();
    pdf = doc; draw();
  } catch (e) { if (mine === session) { close(); alert('Buku tidak bisa dibuka: ' + e.message); } }
}

async function draw() {
  if (pages) {
    page = Math.min(Math.max(page, 1), pages.length);
    $('text').textContent = pages[page - 1];
    $('text').style.fontSize = 16 * zoom + 'px';
    $('num').textContent = `${page}/${pages.length}`;
    return save('page:' + book.url, page);
  }
  if (!pdf) return;
  page = Math.min(Math.max(page, 1), pdf.numPages);
  task?.cancel();
  const p = await pdf.getPage(page);
  const width = $('stage').clientWidth * zoom;
  const ratio = Math.min(devicePixelRatio, 2);
  const vp = p.getViewport({ scale: width / p.getViewport({ scale: 1 }).width * ratio });
  const c = $('page');
  c.width = vp.width; c.height = vp.height; c.style.width = width + 'px';
  task = p.render({ canvasContext: c.getContext('2d'), viewport: vp });
  task.promise.catch(() => {});
  $('num').textContent = `${page}/${pdf.numPages}`;
  save('page:' + book.url, page);
}

function close() { session++; task?.cancel(); pdf?.destroy(); pdf = null; pages = null; $('reader').hidden = true; render(); }

$('school').textContent = NAMA_SEKOLAH;
for (const [key, label] of Object.entries(TABS)) {
  const btn = document.createElement('button');
  btn.textContent = label; btn.className = key === tab ? 'on' : '';
  btn.onclick = () => {
    tab = key; shown = 30;
    for (const x of $('tabs').children) x.className = x === btn ? 'on' : '';
    renderChips(); render();
    if (tab === 'dunia') loadWorld();
  };
  $('tabs').append(btn);
}
$('q').oninput = () => {
  shown = 30;
  if (tab !== 'dunia') return render();
  clearTimeout(timer); timer = setTimeout(loadWorld, 600);
};
$('view').onclick = () => { asList = !asList; save('list', asList); render(); };
$('more').onclick = () => { if (tab === 'dunia') return loadWorld(true); shown += 30; render(); };
$('close').onclick = close;
$('prev').onclick = () => { page--; draw(); $('stage').scrollTop = 0; };
$('next').onclick = () => { page++; draw(); $('stage').scrollTop = 0; };
$('in').onclick = () => { zoom = Math.min(zoom + .5, 3); draw(); };
$('out').onclick = () => { zoom = Math.max(zoom - .5, 1); draw(); };
App?.addListener('backButton', () => $('reader').hidden ? App.exitApp() : close());
renderChips(); render(); sync(); loadSchool();
