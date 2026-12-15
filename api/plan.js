// Node/Vercel-compatible HTTP handler without third-party runtime dependencies.
const http = require('node:http');
const MAX_BODY_BYTES = 80 * 1024;

function reply(res, code, payload) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJSON(req) {
  // Vercel's Node runtime may supply the already parsed body.
  if (req.body !== undefined) {
    if (Buffer.byteLength(typeof req.body === 'string' ? req.body : JSON.stringify(req.body)) > MAX_BODY_BYTES)
      throw new Error('Invalid or oversized request');
    return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  }
  let chunks = [], total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) throw new Error('Invalid or oversized request');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function handler(req, res) {
  const path = new URL(req.url || '/', 'http://localhost').pathname;
  if (path !== '/api/plan') return reply(res, 404, { error: 'Not found' });
  if (req.method !== 'GET' && req.method !== 'POST')
    return reply(res, 405, { error: 'Method not allowed' });
  try {
    const { plan } = await import('../public/engine.mjs');
    const body = req.method === 'GET'
      ? { input: require('../public/demo.json') }
      : await readJSON(req);
    return reply(res, 200, plan(body?.input, body?.manual));
  } catch (error) {
    return reply(res, 400, { error: error instanceof SyntaxError ? 'Invalid JSON request' : error.message });
  }
}
handler.listen = (port, callback) => http.createServer(handler).listen(port, callback);
module.exports = handler;
