// Dependency-free local development server. Vercel uses api/plan.js directly.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const handler = require('./api/plan');
const root = path.resolve(__dirname, 'public');
const types = {'.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.ico':'image/x-icon'};
const server = http.createServer(async (req,res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) return handler(req,res);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  if (pathname.includes('\0')) { res.writeHead(400); return res.end(); }
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (file !== root && !file.startsWith(root + path.sep)) {res.writeHead(403); return res.end();}
  fs.stat(file, (err,stat) => {
    if (err || !stat.isFile()) {res.writeHead(404); return res.end('Not found');}
    res.writeHead(200, {'Content-Type':(types[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8', 'X-Content-Type-Options':'nosniff'});
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
});
if (require.main === module) server.listen(process.env.PORT || 3000, () => console.log('StudyPilot on http://localhost:' + (process.env.PORT || 3000)));
module.exports = server;
