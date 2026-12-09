import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDatabase } from './db.mjs';
import { HttpError, sendError, sendJson } from './httpUtils.mjs';
import { handleAuthRoutes } from './routes/auth.mjs';
import { handleInquiryRoutes } from './routes/inquiries.mjs';
import { handlePropertyRoutes } from './routes/properties.mjs';
import { handleVisitRoutes } from './routes/visits.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

export function createApp({ dbPath, otpProvider, adminCredentials } = {}) {
  const { db, withTransaction } = createDatabase(dbPath, adminCredentials);
  const distDir = path.resolve(process.cwd(), 'dist');

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin || '*';
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;
      const searchParams = url.searchParams;

      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { status: 'ok', service: 'staynest-api', timestamp: new Date().toISOString() });
        return;
      }

      if (pathname.startsWith('/api/')) {
        const handled =
          (await handleAuthRoutes(req, res, pathname, {
            db,
            otpProvider,
            adminCredentials: adminCredentials ?? {
              email: process.env.STAYNEST_ADMIN_EMAIL,
              password: process.env.STAYNEST_ADMIN_PASSWORD,
            },
          })) ||
          (await handlePropertyRoutes(req, res, pathname, searchParams, { db })) ||
          (await handleInquiryRoutes(req, res, pathname, searchParams, { db, withTransaction })) ||
          (await handleVisitRoutes(req, res, pathname, { db }));

        if (!handled) {
          sendError(res, 404, 'NOT_FOUND', `API endpoint ${req.method} ${pathname} not found.`);
        }
        return;
      }

      // Serve built frontend in production if dist/ exists
      if (fs.existsSync(distDir)) {
        const cleanPath = pathname === '/' ? '/index.html' : pathname;
        const candidate = path.resolve(distDir, `.${cleanPath}`);
        if (candidate.startsWith(distDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          const ext = path.extname(candidate).toLowerCase();
          res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
          fs.createReadStream(candidate).pipe(res);
          return;
        }
        const indexHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(indexHtml)) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          fs.createReadStream(indexHtml).pipe(res);
          return;
        }
      }

      sendError(res, 404, 'NOT_FOUND', 'Resource not found.');
    } catch (err) {
      if (err instanceof HttpError) {
        sendError(res, err.status, err.code, err.message, err.fieldErrors);
        return;
      }
      console.error('[staynest-api] Unhandled error:', err);
      sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
    }
  });

  return { server, db };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const port = Number(process.env.PORT || 4000);
  const { server } = createApp();
  server.listen(port, '127.0.0.1', () => {
    console.log(`STAYNEST API server listening on http://127.0.0.1:${port}`);
  });
}
