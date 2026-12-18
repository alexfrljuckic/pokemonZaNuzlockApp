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

/**
 * Sword/Shield area pages: sections (h3: "Overworld", "Random in Grass",
 * "In the Water", "Fishing", …), Wild Area weather sub-sections (h3 or black
 * bars: "Normal Weather", "Overcast", …) and per-version tables ("Pokémon
 * Sword" / "Pokémon Shield" bars) with sprite, rate and level rows.
 * → rows { section, weather, version, dexSlug, sprite, rate, level:[min,max], part }.
 * Only the "Wild Pokémon" part of the page is read (raid dens/trainers follow).
 */
const SWSH_WEATHERS = new Set(['All Weather', 'Normal Weather', 'Overcast', 'Raining', 'Thunderstorm', 'Snowing', 'Snowstorm', 'Intense Sun', 'Sandstorm', 'Fog']);
export function parseSwshTables(html) {
  // A page can hold several "Wild Pokémon" sections (Route 8's second one is
  // Steamdrift Way); read each up to the next raid-den / trainer / item block.
  const out = [];
  let part = 0; // which "Wild Pokémon" section of the page (Route 2: main area / lake / lakeside)
  for (const m of html.matchAll(/Wild Pok(?:&eacute;|é)mon<\/h[2-4]>/g)) {
    let end = html.length;
    for (const stop of ['Max Raid Battle Dens', '<h3>Trainers</h3>', 'Items - Sword']) {
      const i = html.indexOf(stop, m.index);
      if (i > m.index && i < end) end = i;
    }
    out.push(...parseSwshSection(html.slice(m.index, end)).map((r) => ({ ...r, part })));
    part++;
  }
  return out;
}

function parseSwshSection(segment) {
  const out = [];
  let section = null;
  let weather = null;
  let version = null;
  let sprites = null;
  let rates = null;
  for (const [, row] of segment.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    // section headers are <h3> on most pages, <h4> on some (e.g. Route 2)
    const h3 = row.match(/<h[34]>([\s\S]*?)<\/h[34]>/);
    const bar = row.match(/<td colspan="32" class="(lgpika|lgeevee|black)">([^<]+)<\/td>/);
    if (h3) {
      const label = text(h3[1]);
      if (SWSH_WEATHERS.has(label)) weather = label;
      else {
        section = label;
        weather = null;
      }
      continue;
    }
    if (bar) {
      const label = unescapeHtml(bar[2]).trim();
      if (bar[1] === 'black') weather = label;
      else version = label.includes('Sword') ? 'sword' : 'shield';
      continue;
    }
    if (row.includes('wildsprite')) {
      sprites = [...row.matchAll(/href="\/pokedex-swsh\/([^"]+)"><img src="[^"]*\/([^"/]+)\.png"/g)].map((m) => ({ dexSlug: m[1], sprite: m[2] }));
      rates = null;
      continue;
    }
    if (sprites && row.includes('class="rate"')) {
      rates = [...row.matchAll(/class="rate">([^<]*)</g)].map((m) => parseFloat(m[1]));
      continue;
    }
    if (sprites && row.includes('class="level"')) {
      // "3 - 6", or a single level (strong Pokémon are written "60 - " / "60")
      const levels = [...row.matchAll(/class="level">([^<]*)</g)].map((m) => m[1].split(/\s*-\s*/).filter((x) => x.trim() !== '').map(Number));
      sprites.forEach((s, i) => {
        const lv = levels[i];
        if (!lv || lv.some(Number.isNaN)) return;
        out.push({ section, weather, version, ...s, rate: rates?.[i] ?? null, level: [lv[0], lv[1] ?? lv[0]] });
      });
      sprites = null;
    }
  }
  return out;
}

/**
 * Sword/Shield area page "Max Raid Battle Dens" section → one row per species
 * per version: { dexSlug, sprite, version }. The section is a table of den
 * pairs (common | rare), each with a Sword and a Shield column of species, so
 * the species cells cycle Sword, Shield, Sword, Shield. Gigantamax raids
 * (icon suffix "-gi") are returned with the suffix stripped: a Gigantamax
 * Pokémon is caught as its base species. [] when the page has no dens.
 */
export function parseSwshDens(html) {
  const out = [];
  // every den table opens with its picture (alt "<Area> - Pokémon Den"); read
  // each one up to the next table or section heading
  const parts = html.split(/alt="[^"]*- Pok(?:é|&eacute;)mon Den"[^>]*>/).slice(1);
  for (const part of parts) {
    const end = part.search(/<table align="center"|<h3>|class="trainer"/);
    const body = end < 0 ? part : part.slice(0, end);
    const cells = [...body.matchAll(/<td class="fooinfo" valign="top"><table>([\s\S]*?)<\/table><\/td>/g)];
    cells.forEach(([, cell], i) => {
      const version = i % 2 === 0 ? 'sword' : 'shield';
      for (const [, dexSlug, icon] of cell.matchAll(/<a href="\/pokedex-swsh\/([^"/]+)"><img src="\/pokedex-swsh\/icon\/([0-9a-z-]+)\.png"/g)) {
        out.push({ dexSlug, sprite: icon.replace(/-gi$/, ''), version });
      }
    });
  }
  return out;
}
