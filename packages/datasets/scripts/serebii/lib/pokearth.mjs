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

/**
 * Serebii's "Wild Tera Type Pokémon" list (scarletviolet/wildteratypepokemon.shtml)
 * → one row per overworld Tera Pokémon: the pokearth area it's in
 * (`region`/`slug` from the area link), the species (`dexSlug` from the dex
 * link, `sprite` file for forms), its fixed level and Tera Type.
 */
export function parseWildTera(html) {
  const out = [];
  for (const [, tbl] of html.matchAll(/<table class="trainer" align="center">([\s\S]*?)<\/table>/g)) {
    const area = tbl.match(/href="\/pokearth\/(\w+)\/([^"]+)\.shtml"><h3>/);
    if (!area) continue;
    const mons = [...tbl.matchAll(/href="\/pokedex-sv\/([^"]+)"><img src="[^"]*\/([^"/]+)\.png"/g)].map((m) => ({ dexSlug: m[1], sprite: m[2] }));
    const levels = [...tbl.matchAll(/<b>Level<\/b><br\s*\/>\s*Lv\.\s*(\d+)/g)].map((m) => Number(m[1]));
    const teras = [...tbl.matchAll(/alt="Tera Type"\s*\/><br\s*\/>\s*([A-Za-z]+)/g)].map((m) => m[1].toLowerCase());
    mons.forEach((m, i) => out.push({ region: area[1], slug: unescapeHtml(area[2]), ...m, level: levels[i], teraType: teras[i] }));
  }
  return out;
}

/**
 * A Tera Raid tier page (scarletviolet/teraraidbattles/<n>star.shtml) → rows per
 * region section ('paldea' | 'kitakami' | 'terarium'): species (`dexSlug` from
 * the dex link, `sprite` file for forms), `game` ('Both' | 'Scarlet' |
 * 'Violet') and the catch level (6★ cells list a battle AND a catch level —
 * the catch level is the last one).
 */
export function parseRaidTier(html) {
  const out = {};
  const parts = html.split(/<h2><a name="(paldea|kitakami|terarium)"><\/a>/);
  for (let i = 1; i < parts.length; i += 2) {
    const body = parts[i + 1];
    const sprites = [...body.matchAll(/<td class="pkmn"><a href="\/pokedex-sv\/([^"]+)"><img src="[^"]*\/([^"/]+)\.png"/g)];
    const games = [...body.matchAll(/<b>Game\?<\/b><br\s*\/>\s*([A-Za-z]+)/g)].map((m) => m[1]);
    const levels = [...body.matchAll(/<b>Level<\/b>([\s\S]*?)(?=<td|<\/tr)/g)].map((m) => Number([...m[1].matchAll(/Lv\.\s*(\d+)/g)].pop()?.[1]));
    if (sprites.length !== games.length || sprites.length !== levels.length) {
      throw new Error(`raid table mismatch in ${parts[i]}: ${sprites.length} mons, ${games.length} games, ${levels.length} levels`);
    }
    out[parts[i]] = sprites.map((m, k) => ({ dexSlug: m[1], sprite: m[2], game: games[k], level: levels[k] }));
  }
  return out;
}
