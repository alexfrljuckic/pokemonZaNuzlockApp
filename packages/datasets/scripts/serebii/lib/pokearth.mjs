// Parsers for Serebii "pokearth" area pages. Two layouts exist:
//
//  • spawn tables (Legends: Arceus): one <table class="extradextable"> per
//    method/time/weather block, with a sprite row, a rate row and a level row.
//  • species grid (Scarlet/Violet): a clickable icon grid of everything that
//    lives in the area, with NO per-species rate or level.
import { cells, text, unescapeHtml } from './html.mjs';

/**
 * Spawn-table layout → flat rows, one per (method, time, weather, species slot).
 * `alt` is the display name, `dex`/`suf` come from the sprite filename
 * (`/pokemon/small/<dex>[-<form>].png`) so callers can map regional forms.
 */
export function parseSpawnTables(html) {
  const tables = [...html.matchAll(/<table class="extradextable"[^>]*>([\s\S]*?)<\/table>/g)].map((m) => m[1]);
  const out = [];
  let method = null;
  for (const tbl of tables) {
    const inter = tbl.match(/class="interact">([\s\S]*?)<\/td>/);
    if (inter) {
      method = text(inter[1]);
      continue;
    }
    const black = tbl.match(/class="black">([\s\S]*?)<\/td>/);
    if (!black) continue;
    const cond = text(black[1]);
    const [time, weather] = cond.includes(' - ') ? cond.split(' - ', 2) : [cond, ''];
    let sprites = null;
    let rates = null;
    for (const row of tbl.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
      const cs = cells(row[1]);
      if (!cs.length) continue;
      if (row[1].includes('pokemon/small/') && cs.some((c) => c.includes('alt='))) {
        sprites = cs.map((c) => {
          const alt = c.match(/alt="([^"]+)"/);
          const n = c.match(/\/pokemon\/small\/(\d+)(-[a-z]+)?\.png/);
          return { alt: alt ? alt[1] : null, dex: n ? n[1] : null, suf: n ? (n[2] ?? '') : '' };
        });
        rates = null;
        continue;
      }
      const vals = cs.map(text);
      const filled = vals.filter(Boolean);
      if (filled.length && filled.every((v) => /^\d+\.\d+%$/.test(v))) {
        rates = vals.map((v) => parseFloat(v));
        continue;
      }
      if (sprites && filled.length && filled.every((v) => /^\d+ - \d+$/.test(v))) {
        const levels = vals.map((v) => (v ? v.split(/\s*-\s*/).map(Number) : null));
        sprites.forEach((s, i) => {
          if (!s.alt || s.dex === null) return;
          out.push({
            method,
            time,
            weather,
            alt: s.alt,
            dex: s.dex,
            suf: s.suf,
            rate: rates && i < rates.length ? rates[i] : null,
            level: i < levels.length ? levels[i] : null,
          });
        });
        sprites = null;
      }
    }
  }
  return out;
}

/**
 * Species-grid layout → `[{ id, name }]` in page order. `id` is Serebii's
 * dex*10+form number. The grid sits after the "Pokémon" filter header; the
 * same icon markup also appears in the page navigation above it, which must not
 * be mistaken for area species — hence anchoring on the header.
 */
export function parseSpeciesGrid(html) {
  let start = -1;
  for (const m of html.matchAll(/list-style-type: none;"\s*>([\s\S]*?)<\/a><\/td>/g)) {
    if (text(m[1]) === 'Pokémon') start = m.index;
  }
  if (start < 0) return [];
  const seen = new Set();
  const grid = [];
  for (const m of html.slice(start).matchAll(/pokeToggle\((\d+),this\)"[^>]*>(?:<img[^>]*>)?<br \/>([^<]*)<\/a>/g)) {
    const id = Number(m[1]);
    if (seen.has(id)) continue;
    seen.add(id);
    grid.push({ id, name: unescapeHtml(m[2]).trim() });
  }
  return grid;
}
