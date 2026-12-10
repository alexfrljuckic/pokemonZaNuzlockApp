// Cached PokeAPI fetch shared by the PokeAPI dataset tools. Same cache scheme
// as build-species-lines.mjs (.cache/pokeapi/<sha1(url)>.json, gitignored), so
// the tools share a cache and re-runs never hit the API (PokeAPI fair use).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const datasetsRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const cacheDir = join(datasetsRoot, '.cache', 'pokeapi');

export async function fetchJson(url) {
  const file = join(cacheDir, `${createHash('sha1').update(url).digest('hex')}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const res = await fetch(url, { headers: { 'User-Agent': 'nuzlocke-tracker-dataset-builder' } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  const data = await res.json();
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(file, JSON.stringify(data));
  return data;
}
