// Tiny HTML helpers for scraping Serebii's table-heavy pages. No DOM: the pages
// are static and regular enough that targeted regexes are simpler and faster,
// and this keeps the datasets package dependency-free.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', Eacute: 'É', egrave: 'è', iacute: 'í', oacute: 'ó', uacute: 'ú' };

export function unescapeHtml(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => NAMED[name] ?? m);
}

/** Visible text of an HTML fragment: tags dropped, entities decoded, whitespace collapsed. */
export function text(fragment) {
  return unescapeHtml(fragment.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

/** Raw inner HTML of every <td> in a table row. */
export function cells(row) {
  return [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
}
