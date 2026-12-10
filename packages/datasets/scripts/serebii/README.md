# Serebii encounter pipeline

Rebuilds a game's wild encounter tables from Serebii's `pokearth` area pages.
It replaces the throwaway scrape scripts that produced the Legends: Arceus and
Scarlet/Violet encounter data, so any game that Serebii documents the same way
can be (re)generated reproducibly instead of by hand.

```bash
node packages/datasets/scripts/serebii/build.mjs <game> [--region=<id>] [--fetch] [--write] [--prune] [--check]
# or: npm run build:encounters --workspace=@nuzlocke/datasets -- sv --fetch
```

| flag | meaning |
|---|---|
| _(none)_ | dry run: print what would change, touch nothing |
| `--fetch` | download pages that aren't cached yet (otherwise cache only — offline, deterministic) |
| `--write` | apply the rebuilt encounters to `games/<game>.json` |
| `--prune` | also **drop** existing slots Serebii doesn't list (see below) |
| `--check` | dry run that exits 1 when the dataset has drifted from Serebii |
| `--region=<id>` | one region only (`hisui`, `paldea`, `kitakami`, `terarium`) |

Pages are cached in `packages/datasets/.cache/serebii/<game>/<region>/<slug>.html`
(gitignored), fetched politely (400 ms apart). Delete the cache to refresh.

## Merge, don't replace

A slot is keyed by `(species, first method)`. Slots Serebii lists are refreshed
**in place** (dataset order is kept, so diffs stay small). Slots it does *not*
list are **kept** by default, because the datasets legitimately hold hand-curated
spawns Serebii's tables omit — e.g. PLA's mass-outbreak / shaking-tree spawns
restored and cross-checked against IGN (see `encountersRevision` in `pla.json`).
`--prune` gives a pure Serebii rebuild; review that diff, it can delete curated
data. Trainers, items, quests, milestones and everything else are never touched.

## What each layout provides

| layout | games | per-slot data |
|---|---|---|
| `spawn-tables` | Legends: Arceus | method, spawn rate, level range, time of day, weather |
| `species-grid` | Scarlet/Violet (+ both DLCs) | species only — Serebii publishes no SV wild rates/levels, so levels are per-area bands in `games/sv.mjs` (approximate, hand-maintained) and version exclusivity comes from the exclusives lists in the same file |

## Adding a game

1. Check how Serebii lays out `https://www.serebii.net/pokearth/<region>/` for it.
   If it matches an existing layout, only a config is needed; otherwise add a
   parser to `lib/pokearth.mjs` (with a fixture test in `test/serebii.test.mjs`).
2. Add `games/<id>.mjs` exporting `{ id, layout, datasetFile, regions: [...] }`.
   A region gives `baseUrl`, and either `owns`/`pageSlug` (rebuild areas the
   dataset already has) or `areas` (DLC regions whose areas are created when
   missing, with `dlcTag` and optional `specials`). Species-grid regions also
   need a `resolver` (`makeResolver`) and `versions` sets.
3. `node scripts/serebii/build.mjs <id> --fetch` for a dry run. Fix every line
   under "Unresolved species" with a `formById` / `nameOverride` entry — never
   leave a species silently dropped. A `formById` value of `null` deliberately
   omits a form.
4. Review the diff, `--write`, then `npm run validate:datasets` and `npm test`.
   Cite the Serebii URLs in the PR description.

## Caveats

- Serebii is reliable but has been known to carry planted false entries. Treat a
  new/unexpected species as a lead to verify, not ground truth — especially
  before `--prune`.
- Mass outbreaks, space-time distortions and event spawns are deliberately not
  area first-encounters (see `METHODS` in `games/pla.mjs`).
- Out of scope here: trainers and boss rosters (the SV ones were scraped
  separately), species data (`build-species-data.mjs`), and Bulbapedia/Game8,
  which sit behind bot challenges we don't bypass.
