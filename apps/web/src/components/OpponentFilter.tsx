/** Which opponents a Boss Fights / Trainers list shows. "To fight" is the
 * default so beaten opponents don't push the next one down the page. */
export type OpponentView = 'todo' | 'done' | 'all';

/** Segmented To fight / Defeated / All control, plus an optional search box
 * (Trainers: 200+ entries in some games). Shared by both tabs. */
export function OpponentFilter({
  view,
  onView,
  todo,
  done,
  query,
  onQuery,
  searchLabel,
}: {
  view: OpponentView;
  onView: (v: OpponentView) => void;
  todo: number;
  done: number;
  /** omit (with onQuery) for no search box */
  query?: string;
  onQuery?: (q: string) => void;
  searchLabel?: string;
}) {
  const opts: { v: OpponentView; label: string; n: number }[] = [
    { v: 'todo', label: 'To fight', n: todo },
    { v: 'done', label: 'Defeated', n: done },
    { v: 'all', label: 'All', n: todo + done },
  ];
  return (
    <div className="opponent-filter">
      <div className="opponent-filter-views" role="group" aria-label="Show">
        {opts.map((o) => (
          <button
            key={o.v}
            type="button"
            className={view === o.v ? 'active' : ''}
            aria-pressed={view === o.v}
            onClick={() => onView(o.v)}
          >
            {o.label} <span className="opponent-filter-count">{o.n}</span>
          </button>
        ))}
      </div>
      {onQuery && (
        <input
          type="search"
          className="opponent-filter-search"
          placeholder={searchLabel ?? 'Search'}
          aria-label={searchLabel ?? 'Search'}
          value={query ?? ''}
          onChange={(e) => onQuery(e.target.value)}
        />
      )}
    </div>
  );
}
