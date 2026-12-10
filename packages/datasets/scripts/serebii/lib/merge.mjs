// How rebuilt (Serebii-derived) encounters combine with what the dataset already
// holds. A slot is keyed by (species, first method).

export const slotKey = (e) => `${e.species}|${e.methods[0]}`;

/**
 * Refresh slots Serebii lists IN PLACE (keeping dataset order → minimal diffs),
 * keep slots it does not list (hand-curated spawns Serebii's tables omit) unless
 * `prune`, then append brand-new slots. Duplicate existing keys collapse to one.
 */
export function mergeEncounters(existing, derived, prune = false) {
  const byKey = new Map(derived.map((d) => [slotKey(d), d]));
  const used = new Set();
  const out = [];
  for (const e of existing) {
    const k = slotKey(e);
    const d = byKey.get(k);
    if (d) {
      if (!used.has(k)) out.push(d);
      used.add(k);
    } else if (!prune) {
      out.push(e);
    }
  }
  for (const d of derived) if (!used.has(slotKey(d))) out.push(d);
  return out;
}
