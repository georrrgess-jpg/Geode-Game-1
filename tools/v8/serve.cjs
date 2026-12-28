const http = require('http'), fs = require('fs'), path = require('path'); const [dir, port] = process.argv.slice(2);
const M = { '.html': 'text/html', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.json': 'application/json' };
http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', M[path.extname(f)] || 'application/octet-stream'); r.end(b); }); }).listen(+port, '127.0.0.1');
