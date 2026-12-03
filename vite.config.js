import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function vercelApiDevPlugin() {
  return {
    name: 'vercel-api-dev-middleware',
    configureServer(server) {
      loadEnvLocal();

      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) {
          return next();
        }

        const routeName = req.url.split('?')[0].replace(/^\/api\//, '').replace(/\/$/, '');
        const handlerPath = path.resolve(process.cwd(), 'api', `${routeName}.js`);

        if (!routeName || !fs.existsSync(handlerPath)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: `API route /api/${routeName} not found.` }));
          return;
        }

        try {
          // Parse JSON body for POST/PUT/PATCH requests
          let rawBody = '';
          await new Promise((resolve, reject) => {
            req.on('data', (chunk) => {
              rawBody += chunk;
            });
            req.on('end', resolve);
            req.on('error', reject);
          });

          if (rawBody) {
            try {
              req.body = JSON.parse(rawBody);
            } catch {
              req.body = rawBody;
            }
          } else {
            req.body = {};
          }

          // Provide Vercel-compatible res.status() and res.json() helpers
          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (data) => {
            if (!res.headersSent) {
              res.setHeader('Content-Type', 'application/json');
            }
            res.end(JSON.stringify(data));
            return res;
          };

          const mod = await import(`${pathToFileURL(handlerPath).href}?t=${Date.now()}`);
          const handler = mod.default;
          if (typeof handler !== 'function') {
            throw new Error(`No default export handler in api/${routeName}.js`);
          }

          await handler(req, res);
        } catch (err) {
          console.error(`[vite-api] Error in /api/${routeName}:`, err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message || 'Internal server error' }));
          }
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [vercelApiDevPlugin()]
});
