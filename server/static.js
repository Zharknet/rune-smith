import path from 'node:path';
import { readFile, realpath } from 'node:fs/promises';

const publicDir = path.resolve(import.meta.dirname, '../public');
const routes = new Map();
const files = [
  'index.html',
  'tft.html',
  'sw.js',
  'manifest.webmanifest',
  'assets/icons/icon.svg',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'css/styles.css',
  'css/styles-extra.css',
  'css/tft.css',
  'js/draft/app.js',
  'js/draft/live-api.js',
  'js/draft/live-assets.js',
  'js/draft/dashboard.js',
  'js/tft/tft.js',
  'js/shared/rune-tooltip.js',
  'js/shared/pwa.js',
  'js/shared/router.js',
  'js/shared/profile-cooldown.js',
];
for (const file of files) {
  routes.set(file, file);
  // Installed clients can still request assets by their original flat URLs.
  routes.set(path.basename(file), file);
}

const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png'
};

export async function serveStatic(requestPath, res) {
  const file = routes.get(requestPath);
  if (!file) {
    res.writeHead(404, {'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff'});
    res.end(JSON.stringify({error:'not_found'}));
    return;
  }
  const target = path.resolve(publicDir, file);
  const physical = await realpath(target).catch(() => null);
  if (!physical || physical !== target || !physical.startsWith(publicDir + path.sep)) {
    res.writeHead(404, {'cache-control':'no-store'});
    return res.end();
  }
  const body = await readFile(physical);
  res.writeHead(200, {'content-type':types[path.extname(file)] + '; charset=utf-8', 'x-content-type-options':'nosniff'});
  res.end(body);
}
