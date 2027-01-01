const fs = require('fs');
for (const f of ['pdf.min.js', 'pdf.worker.min.js'])
  fs.copyFileSync(`node_modules/pdfjs-dist/build/${f}`, `www/${f}`);
fs.copyFileSync('node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2', 'www/jakarta.woff2');
