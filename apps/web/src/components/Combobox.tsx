import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isKnownMissing, markMissing } from '../lib/missingImages';

/** Lightweight autocomplete: a text input with a filtered suggestion list.
 * The list is portaled to <body> so it can never be clipped or painted behind
 * following sections (native <datalist> and in-place absolute lists both broke
 * here). It's placed in PAGE coordinates (absolute + scroll offset), not
 * `position: fixed`: on phones the on-screen keyboard shifts the visible area,
 * and a fixed list stayed behind while the input moved; a page-positioned list
 * moves with the input like any other content. Free text is always allowed —
 * options are suggestions, not a constraint. */
export interface ComboboxBadge {
  text: string; // shown in the pill, e.g. "TM" or "Lv 12"
  kind: string; // styling key -> .badge-<kind>
}

export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  max = 60,
  badge,
  icon,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  max?: number;
  badge?: (option: string) => ComboboxBadge | null;
  /** Optional per-option leading icon URL (e.g. item sprite); hidden on 404. */
  icon?: (option: string) => string | null;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = `${useId()}-listbox`;

  const q = value.trim().toLowerCase();
  const matches = (q ? options.filter((o) => o.includes(q)) : options).slice(0, max);
  const listOpen = open && matches.length > 0;

  const reposition = () => {
    if (inputRef.current) setRect(inputRef.current.getBoundingClientRect());
  };

  useLayoutEffect(() => {
    if (open) reposition();
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onScrollResize = () => reposition();
    const onDoc = (e: MouseEvent) => {
      if (
        inputRef.current &&
        !inputRef.current.contains(e.target as Node) &&
        !(e.target as HTMLElement).closest?.('.combobox-list')
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('scroll', onScrollResize, true);
    window.addEventListener('resize', onScrollResize);
    // the mobile on-screen keyboard resizes the VISUAL viewport without any
    // window resize/scroll — without these the fixed list drifts (audit P2)
    window.visualViewport?.addEventListener('resize', onScrollResize);
    window.visualViewport?.addEventListener('scroll', onScrollResize);
    document.addEventListener('mousedown', onDoc);
    return () => {
      window.removeEventListener('scroll', onScrollResize, true);
      window.removeEventListener('resize', onScrollResize);
      window.visualViewport?.removeEventListener('resize', onScrollResize);
      window.visualViewport?.removeEventListener('scroll', onScrollResize);
      document.removeEventListener('mousedown', onDoc);
    };
  }, [open]);

  function choose(v: string) {
    onChange(v);
    setOpen(false);
  }

  return (
    <div className="combobox">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={listOpen}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={listOpen && matches[active] ? `${listId}-opt-${active}` : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) setOpen(true);
          else if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, matches.length - 1));
          else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
          else if (e.key === 'Enter' && open && matches[active]) {
            e.preventDefault();
            choose(matches[active]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {listOpen &&
        rect &&
        createPortal(
          <ul
            id={listId}
            className="combobox-list"
            role="listbox"
            style={{
              position: 'absolute',
              top: rect.bottom + window.scrollY + 2,
              left: rect.left + window.scrollX,
              width: rect.width,
            }}
          >
            {matches.map((o, i) => (
              <li
                key={o}
                id={`${listId}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                className={`combobox-option${i === active ? ' active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(o);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="combobox-option-label">
                  {(() => {
                    const src = icon?.(o);
                    return src && !isKnownMissing(src) ? (
                      <img
                        className="combobox-item-icon"
                        src={src}
                        alt=""
                        width={20}
                        height={20}
                        loading="lazy"
                        onError={(e) => {
                          markMissing(src);
                          (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                        }}
                      />
                    ) : null;
                  })()}
                  <span>{o}</span>
                </span>
                {(() => {
                  const b = badge?.(o);
                  return b ? <span className={`combobox-badge badge-${b.kind}`}>{b.text}</span> : null;
                })()}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  );
}
