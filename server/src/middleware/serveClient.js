import express from 'express';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Serve the built React client from the API process (Azure App Service: one origin for the
 * site and /api, so the SameSite=Strict session cookie works without CORS). Off unless
 * CLIENT_DIR points at a build containing index.html; local dev keeps using Vite.
 *
 * Hashed files under /assets are immutable; any other non-API GET returns index.html
 * (client-side routes) with no-cache. /api paths are never handled here.
 */
export function serveClient(dir) {
  const router = express.Router();
  if (!dir) return router;
  const root = resolve(dir);
  if (!existsSync(join(root, 'index.html'))) {
    console.warn(`CLIENT_DIR ${root} has no index.html; not serving the client.`);
    return router;
  }
  router.use(
    '/assets',
    express.static(join(root, 'assets'), {
      immutable: true,
      maxAge: '1y',
      index: false,
      fallthrough: false,
    }),
  );
  router.use(express.static(root, { index: false, maxAge: 0 }));
  router.get(/^\/(?!api(?:\/|$)).*/, (req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.sendFile(join(root, 'index.html'));
  });
  return router;
}
