import { describe, expect, it } from 'vitest';
import { parseRaidTier, parseSpawnTables, parseSpeciesGrid, parseSwshTables, parseWildTera } from '../scripts/serebii/lib/pokearth.mjs';
import { defaultSlug, makeResolver } from '../scripts/serebii/lib/slugs.mjs';
import { mergeEncounters } from '../scripts/lib/merge.mjs';
import { text, unescapeHtml } from '../scripts/serebii/lib/html.mjs';
import pla from '../scripts/serebii/games/pla.mjs';

// Minimal pages in Serebii's real markup (trimmed).
const spawnPage = (method, cond, sprites, rates, levels) => `
<table class="extradextable"><tr><td class="interact">${method}</td></tr></table>
<table class="extradextable">
  <tr><td class="black">${cond}</td></tr>
  <tr>${sprites.map(([n, dex]) => `<td><img alt="${n}" src="/pokemon/small/${dex}.png"></td>`).join('')}</tr>
  <tr>${rates.map((r) => `<td>${r}</td>`).join('')}</tr>
  <tr>${levels.map((l) => `<td>${l}</td>`).join('')}</tr>
</table>`;

describe('html helpers', () => {
  it('decodes entities and collapses whitespace', () => {
    expect(unescapeHtml('Flab&eacute;b&eacute; &amp; &#65;')).toBe('Flabébé & A');
    expect(text('<b> Mr.\n  Mime </b>')).toBe('Mr. Mime');
  });
});

describe('parseSpawnTables (Legends: Arceus layout)', () => {
  const html = spawnPage('Standard Spawn', 'Day - Sunny', [['Starly', '396'], ['Bidoof', '399']], ['60.00%', '40.00%'], ['3 - 5', '4 - 6']);
  it('returns one row per sprite with method, time, weather, rate and level range', () => {
    expect(parseSpawnTables(html)).toEqual([
      { method: 'Standard Spawn', time: 'Day', weather: 'Sunny', alt: 'Starly', dex: '396', suf: '', rate: 60, level: [3, 5] },
      { method: 'Standard Spawn', time: 'Day', weather: 'Sunny', alt: 'Bidoof', dex: '399', suf: '', rate: 40, level: [4, 6] },
    ]);
  });
  it('treats a condition with no weather as time-only', () => {
    const rows = parseSpawnTables(spawnPage('Swimming', 'All Day', [['Magikarp', '129']], ['100.00%'], ['1 - 2']));
    expect(rows[0]).toMatchObject({ method: 'Swimming', time: 'All Day', weather: '' });
  });
});

describe('PLA buildEncounters', () => {
  const row = (over) => ({ method: 'Standard Spawn', time: 'All Day', weather: 'All Weather', alt: 'Starly', dex: '396', suf: '', rate: 50, level: [3, 5], ...over });
  it('collapses time/weather slots, keeps the headline rate, and omits all-day/all-weather conditions', () => {
    const { encounters } = pla.buildEncounters([row({ rate: 30, level: [3, 4] }), row({ rate: 70, level: [5, 6] })]);
    expect(encounters).toEqual([{ species: 'starly', methods: ['walk'], rate: 70, levelMin: 5, levelMax: 6 }]);
  });
  it('records restricted times and weather', () => {
    const { encounters } = pla.buildEncounters([row({ time: 'Night', weather: 'Rain' })]);
    expect(encounters[0].conditions).toEqual({ time: ['night'], weather: ['rain'] });
  });
  it('maps forms and drops event mechanics', () => {
    const { encounters } = pla.buildEncounters([
      row({ alt: 'Growlithe', suf: '-h' }),
      row({ alt: 'Basculin', suf: '-w' }),
      row({ alt: 'Wormadam', suf: '-t' }),
      row({ method: 'Mass Outbreak' }),
      row({ method: 'Space-time Distortion' }),
    ]);
    expect(encounters.map((e) => e.species).sort()).toEqual(['basculin-white-striped', 'growlithe-hisui', 'wormadam-trash']);
  });
  it('orders walk → surf → tree → ore → alpha, highest rate first', () => {
    const { encounters } = pla.buildEncounters([
      row({ method: 'Alpha Spawn', alt: 'Bidoof', rate: 100 }),
      row({ method: 'Swimming', alt: 'Magikarp', rate: 90 }),
      row({ alt: 'Starly', rate: 20 }),
      row({ alt: 'Shinx', rate: 80 }),
    ]);
    expect(encounters.map((e) => e.species)).toEqual(['shinx', 'starly', 'magikarp', 'bidoof']);
  });
});

describe('parseSpeciesGrid (Scarlet/Violet layout)', () => {
  const header = (label) => `<td style="x" ><a href="#" style="font-weight: bold;
list-style-type: none;">${label}</a></td>`;
  const icon = (id, name) => `<td><a href="#id=${id}" onclick="return pokeToggle(${id},this)"><img src="/i/${id}.png" /><br />${name}</a></td>`;
  it('reads only the grid after the "Pokémon" header, decoding names and dropping repeats', () => {
    const html = `${icon(6690, 'Flab&eacute;b&eacute;')}  <!-- nav icon, must be ignored -->
      ${header('Standard')}${header('Pok&eacute;mon')}${icon(540, 'Psyduck')}${icon(6690, 'Flab&eacute;b&eacute;')}${icon(540, 'Psyduck')}`;
    expect(parseSpeciesGrid(html)).toEqual([{ id: 540, name: 'Psyduck' }, { id: 6690, name: 'Flabébé' }]);
  });
  it('returns nothing for a page without a grid (towns)', () => {
    expect(parseSpeciesGrid('<p>No wild Pokémon</p>')).toEqual([]);
  });
});

describe('slug resolution', () => {
  it('normalises display names the way PokeAPI slugs look', () => {
    expect(defaultSlug('Mr. Mime')).toBe('mr-mime');
    expect(defaultSlug("Farfetch'd")).toBe('farfetchd');
    expect(defaultSlug('Flabébé')).toBe('flabebe');
  });
  it('prefers id over name override over default, later layers winning, null = omit', () => {
    const resolve = makeResolver({ formById: { 1941: 'wooper-paldea', 7452: null }, nameOverride: { Oricorio: 'oricorio-baile' } }, { nameOverride: { Oricorio: 'oricorio-pau' } });
    expect(resolve(1941, 'Wooper')).toBe('wooper-paldea');
    expect(resolve(7452, 'Lycanroc')).toBeNull();
    expect(resolve(741, 'Oricorio')).toBe('oricorio-pau');
    expect(resolve(25, 'Pikachu')).toBe('pikachu');
  });
});

describe('mergeEncounters', () => {
  const slot = (species, extra = {}) => ({ species, methods: ['walk'], ...extra });
  it('refreshes derived slots in place, keeps unlisted ones, appends new ones', () => {
    const existing = [slot('a', { rate: 1 }), slot('curated'), slot('b', { rate: 1 })];
    const derived = [slot('b', { rate: 9 }), slot('a', { rate: 8 }), slot('new')];
    expect(mergeEncounters(existing, derived)).toEqual([slot('a', { rate: 8 }), slot('curated'), slot('b', { rate: 9 }), slot('new')]);
  });
  it('drops unlisted slots with prune', () => {
    expect(mergeEncounters([slot('a'), slot('curated')], [slot('a')], true)).toEqual([slot('a')]);
  });
  it('is a no-op when the dataset is already in sync', () => {
    const synced = [slot('a', { rate: 1 }), slot('curated')];
    expect(mergeEncounters(synced, [slot('a', { rate: 1 })])).toEqual(synced);
  });
  it('treats the same species with a different method as a different slot', () => {
    const out = mergeEncounters([slot('a')], [{ species: 'a', methods: ['surf'] }]);
    expect(out).toHaveLength(2);
  });
});

describe('parseWildTera (SV wild Tera list)', () => {
  const block = (area, mons) => `<table class="trainer" align="center">
<tr><td class="interact" colspan="4"><a href="/pokearth/paldea/${area}.shtml"><h3>X</h3></a></td></tr>
<tr>${mons.map(([s, sp]) => `<td class="pkmn"><a href="/pokedex-sv/${s}"><img src="/scarletviolet/pokemon/new/${sp}.png" class="sixsprite" /></a></td>`).join('')}</tr>
<tr>${mons.map(([, , lv]) => `<td ><b>Level</b><br />Lv. ${lv}`).join('')}</tr>
<tr>${mons.map(([, , , t]) => `<td ><b>Tera Type</b><br /><img src="/t.png" alt="Tera Type" /><br />${t}<br /></td>`).join('')}</tr></table>`;
  it('returns area, species, sprite (for forms), fixed level and Tera Type per Pokémon', () => {
    const rows = parseWildTera(block('alfornadacavern', [['houndoom', '229', 42, 'Ghost'], ['tauros', '128-p', 30, 'Fire']]));
    expect(rows).toEqual([
      { region: 'paldea', slug: 'alfornadacavern', dexSlug: 'houndoom', sprite: '229', level: 42, teraType: 'ghost' },
      { region: 'paldea', slug: 'alfornadacavern', dexSlug: 'tauros', sprite: '128-p', level: 30, teraType: 'fire' },
    ]);
  });
});

describe('parseRaidTier (SV Tera Raid tier page)', () => {
  const section = (region, mons) => `<h2><a name="${region}"></a>${region}</h2></td></tr>
<tr>${mons.map(([s, sp]) => `<td class="pkmn"><a href="/pokedex-sv/${s}"><img src="/sv/small/${sp}.png" class="sixsprite" /></a></td>`).join('')}</tr>
<tr>${mons.map(([, , g]) => `<td ><b>Game?</b><br  />${g}<br />`).join('')}</tr>
<tr>${mons.map(([, , , lv]) => `<td ><b>Level</b><br  />${lv}`).join('')}</tr>`;
  it('splits by region and reads version + catch level (the last level on 6★ cells)', () => {
    const html = section('paldea', [['pichu', '172', 'Both', 'Lv. 12'], ['drifloon', '425', 'Scarlet', 'Battle<br />Lv. 90<br />Catch<br />Lv. 75']]) +
      section('kitakami', [['ekans', '023', 'Violet', 'Lv. 12']]);
    expect(parseRaidTier(html)).toEqual({
      paldea: [
        { dexSlug: 'pichu', sprite: '172', game: 'Both', level: 12 },
        { dexSlug: 'drifloon', sprite: '425', game: 'Scarlet', level: 75 },
      ],
      kitakami: [{ dexSlug: 'ekans', sprite: '023', game: 'Violet', level: 12 }],
    });
  });
  it('fails loudly when a table is malformed rather than mis-pairing columns', () => {
    const broken = '<h2><a name="paldea"></a>p</h2><td class="pkmn"><a href="/pokedex-sv/pichu"><img src="/s/172.png" /></a></td>';
    expect(() => parseRaidTier(broken)).toThrow(/mismatch/);
  });
});

describe('parseSwshTables (Sword/Shield area pages)', () => {
  const table = (rows) => `<table class="extradextable">${rows.map((r) => `<tr>${r}</tr>`).join('')}</table>`;
  const mons = (list) =>
    [
      list.map(([s, sp]) => `<td><a href="/pokedex-swsh/${s}"><img src="/swordshield/pokemon/small/${sp}.png" class="wildsprite" /></a></td>`).join(''),
      list.map(([, , rate]) => `<td class="rate">${rate}%</td>`).join(''),
      list.map(([, , , lv]) => `<td class="level">${lv}</td>`).join(''),
    ];
  const section = (title, tag = 'h3') => `<td colspan="32" class="grass"><a name="x"><${tag}>${title}</${tag}></a></td>`;
  const bar = (label, cls) => `<td colspan="32" class="${cls}">${label}</td>`;

  it('reads section (h3 or h4), version, rate and level per species', () => {
    const html = `<h2>Wild Pok&eacute;mon</h2>` + table([section('Overworld', 'h4'), bar('Pok&eacute;mon Sword', 'lgpika'), ...mons([['skwovet', '819', 50, '3 - 6'], ['meowth', '052-g', 10, '4 - 5']])]);
    expect(parseSwshTables(html)).toEqual([
      { section: 'Overworld', weather: null, version: 'sword', dexSlug: 'skwovet', sprite: '819', rate: 50, level: [3, 6], part: 0 },
      { section: 'Overworld', weather: null, version: 'sword', dexSlug: 'meowth', sprite: '052-g', rate: 10, level: [4, 5], part: 0 },
    ]);
  });

  it('reads a single level (strong Pokémon: "60 - ") as min = max', () => {
    const html = `<h3>Wild Pok&eacute;mon</h3>` + table([section('Special Overworld Encounters'), bar('Pok&eacute;mon Sword', 'lgpika'), ...mons([['haxorus', '612', 1, '60 - ']])]);
    expect(parseSwshTables(html)[0].level).toEqual([60, 60]);
  });

  it('tracks Wild Area weather bars and resets weather on a new section', () => {
    const html = `<h3>Wild Pok&eacute;mon</h3>` +
      table([section('Random in Grass'), bar('Snowing', 'black'), bar('Pok&eacute;mon Shield', 'lgeevee'), ...mons([['snorunt', '361', 20, '11 - 15']])]) +
      table([section('Fishing'), bar('Pok&eacute;mon Shield', 'lgeevee'), ...mons([['magikarp', '129', 60, '10 - 12']])]);
    const rows = parseSwshTables(html);
    expect(rows.map((r) => [r.section, r.weather, r.version])).toEqual([
      ['Random in Grass', 'Snowing', 'shield'],
      ['Fishing', null, 'shield'],
    ]);
  });

  it('reads every Wild Pokémon section on a page and stops at trainers', () => {
    const wild = (sp) => `<h2>Wild Pok&eacute;mon</h2>` + table([section('Overworld'), bar('Pok&eacute;mon Sword', 'lgpika'), ...mons([[sp, '001', 100, '20 - 22']])]);
    const html = wild('rolycoly') + `<h3>Trainers</h3>` + table([...mons([['trainermon', '002', 100, '30 - 30']])]) + wild('snom');
    expect(parseSwshTables(html).map((r) => [r.dexSlug, r.part])).toEqual([['rolycoly', 0], ['snom', 1]]);
  });
});
