// Menyimpan salinan katalog SIBI ke dalam APK, sekaligus mencatat status server di log Actions.
const fs = require('fs');
const API = 'https://api.buku.cloudapp.web.id/api/catalogue/';
(async () => {
  const out = [];
  for (const [ep, type] of [['getPenggerakTextBooks', 'teks'], ['getTextBooks', 'teks'], ['getNonTextBooks', 'bacaan']]) {
    for (const q of ['?limit=2000&type_pdf&order_by=updated_at', '?limit=2000&order_by=updated_at', '?limit=100&type_pdf', '?limit=20', '']) {
      try {
        const r = await fetch(API + ep + q, { headers: { Accept: 'application/json', Referer: 'https://buku.kemendikdasmen.go.id/' }, signal: AbortSignal.timeout(60000) });
        console.log(ep + q, 'HTTP', r.status);
        if (!r.ok) continue;
        const { results } = await r.json();
        console.log('  jumlah:', results?.length);
        if (results?.length) { out.push({ type, results }); break; }
      } catch (e) { console.log(ep + q, e.message); }
    }
  }
  fs.writeFileSync('www/katalog.json', JSON.stringify(out));
})();
