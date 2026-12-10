// Polite cached fetch for Serebii. Pages are static, so every response is
// cached on disk (packages/datasets/.cache, gitignored) and re-runs never touch
// the network — delete the cache dir to force a refresh. Requests are spaced
// out and identify themselves generically (no personal details in headers).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const datasetsRoot = dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))));
export const CACHE_ROOT = join(datasetsRoot, '.cache', 'serebii');

const DELAY_MS = 400;
let lastRequest = 0;

/** Where a page lives in the cache: <game>/<region>/<slug>.html */
export function cachePath(game, region, slug) {
  return join(CACHE_ROOT, game, region, `${slug}.html`);
}

/** Cached HTML for a page, or null when it isn't cached (and `fetchMissing` is off). */
export function readCached(game, region, slug) {
  const file = cachePath(game, region, slug);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

/** Download a page into the cache (no-op when already cached). Returns the HTML,
 * or null for a 404 — Serebii simply has no page for some areas. */
export async function fetchPage(game, region, slug, url) {
  const cached = readCached(game, region, slug);
  if (cached !== null) return cached;
  const wait = lastRequest + DELAY_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequest = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': 'nuzlocke-tracker-dataset-builder' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  const html = await res.text();
  const file = cachePath(game, region, slug);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  return html;
}
