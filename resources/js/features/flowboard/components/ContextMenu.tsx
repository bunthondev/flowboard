import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';

export type MenuEntry =
    | { kind: 'title'; label: string }
    | { kind: 'sep' }
    | {
          kind: 'item';
          label: string;
          icon?: React.ReactNode;
          shortcut?: string;
          danger?: boolean;
          disabled?: boolean;
          /** Shows a check mark: the current value (color, route) or an on toggle (Dashed, Arrowhead) */
          checked?: boolean;
          onSelect: () => void;
      }
    | {
          /** Opens a flyout with more options (Color, Align, Order...) */
          kind: 'submenu';
          label: string;
          icon?: React.ReactNode;
          /** Small preview of the current value, shown before the chevron (e.g. the color dot) */
          preview?: React.ReactNode;
          disabled?: boolean;
          entries: MenuEntry[];
      };

interface ContextMenuProps {
    x: number;
    y: number;
    entries: MenuEntry[];
    onClose: () => void;
}

const GAP = 8; // keep panels this far from the window edges

/** One panel (the main menu or a flyout), kept inside the window. */
const Panel: React.FC<{
    entries: MenuEntry[];
    /** Main menu: the click point. Flyout: the row it opens from. */
    anchor: { x: number; y: number } | DOMRect;
    sub?: boolean;
    onPick: (fn: () => void) => void;
    onOpenSub: (
        index: number,
        rect: DOMRect | null,
        focusFirst?: boolean,
    ) => void;
    openIndex: number | null;
    panelRef: React.RefObject<HTMLDivElement | null>;
}> = ({ entries, anchor, sub, onPick, onOpenSub, openIndex, panelRef }) => {
    const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

    useLayoutEffect(() => {
        const el = panelRef.current;
        if (!el) return;
        const { width, height } = el.getBoundingClientRect();
        let left: number, top: number;
        if (anchor instanceof DOMRect) {
            // flyout: to the right of its row, flipped left when there's no room
            left =
                anchor.right + width + GAP > window.innerWidth
                    ? anchor.left - width + 4
                    : anchor.right - 4;
            top = anchor.top - 5;
        } else {
            left =
                anchor.x + width + GAP > window.innerWidth
                    ? anchor.x - width
                    : anchor.x;
            top = anchor.y;
        }
        top = Math.max(GAP, Math.min(top, window.innerHeight - height - GAP));
        left = Math.max(GAP, left);
        setPos({ left, top });
    }, [anchor, entries.length, panelRef]);

    return (
        <div
            ref={panelRef}
            className={`ctx-menu ${sub ? 'ctx-sub' : ''}`}
            style={pos ?? { left: -9999, top: -9999 }}
            role="menu"
        >
            {entries.map((entry, i) => {
                if (entry.kind === 'title')
                    return (
                        <div key={i} className="ctx-title" title={entry.label}>
                            {entry.label}
                        </div>
                    );
                if (entry.kind === 'sep')
                    return <div key={i} className="ctx-sep" />;
                if (entry.kind === 'submenu') {
                    return (
                        <button
                            key={i}
                            type="button"
                            role="menuitem"
                            aria-haspopup="menu"
                            aria-expanded={openIndex === i}
                            className={`ctx-item ctx-has-sub ${openIndex === i ? 'open' : ''}`}
                            disabled={entry.disabled}
                            data-sub-index={i}
                            onMouseEnter={(e) =>
                                onOpenSub(
                                    i,
                                    e.currentTarget.getBoundingClientRect(),
                                )
                            }
                            onClick={(e) =>
                                onOpenSub(
                                    i,
                                    e.currentTarget.getBoundingClientRect(),
                                    true,
                                )
                            }
                        >
                            <span className="ctx-icon">{entry.icon}</span>
                            <span className="ctx-label">{entry.label}</span>
                            {entry.preview && (
                                <span className="ctx-preview">
                                    {entry.preview}
                                </span>
                            )}
                            <ChevronRight size={13} className="ctx-chevron" />
                        </button>
                    );
                }
                return (
                    <button
                        key={i}
                        type="button"
                        role="menuitem"
                        className={`ctx-item ${entry.danger ? 'danger' : ''} ${entry.checked ? 'checked' : ''}`}
                        disabled={entry.disabled}
                        // hovering a plain item of the main menu closes any open flyout
                        onMouseEnter={
                            sub ? undefined : () => onOpenSub(-1, null)
                        }
                        onClick={() => onPick(entry.onSelect)}
                    >
                        <span className="ctx-icon">{entry.icon}</span>
                        <span className="ctx-label">{entry.label}</span>
                        {entry.shortcut && (
                            <kbd className="ctx-kbd">{entry.shortcut}</kbd>
                        )}
                        {entry.checked && (
                            <Check size={14} className="ctx-check" />
                        )}
                    </button>
                );
            })}
        </div>
    );
};

/**
 * Right-click menu with flyout submenus. Stays inside the window; closes on pick, outside click, Esc or
 * scroll. Keyboard: Up/Down move, Right opens a submenu, Left goes back, Enter picks.
 */
export const ContextMenu: React.FC<ContextMenuProps> = ({
    x,
    y,
    entries,
    onClose,
}) => {
    const layer = useRef<HTMLDivElement>(null);
    const mainRef = useRef<HTMLDivElement>(null);
    const subRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState<{ index: number; rect: DOMRect } | null>(
        null,
    );
    const focusSubFirst = useRef(false);
    const [anchor] = useState({ x, y });

    const openSub = (
        index: number,
        rect: DOMRect | null,
        focusFirst = false,
    ) => {
        if (index < 0 || !rect) {
            setOpen(null);
            return;
        }
        focusSubFirst.current = focusFirst;
        setOpen((prev) => (prev?.index === index ? prev : { index, rect }));
    };

    // keyboard opening (Right / Enter / click) moves focus into the flyout
    useEffect(() => {
        if (open && focusSubFirst.current) {
            focusSubFirst.current = false;
            requestAnimationFrame(() =>
                subRef.current
                    ?.querySelector<HTMLButtonElement>(
                        '.ctx-item:not(:disabled)',
                    )
                    ?.focus(),
            );
        }
    }, [open]);

    useEffect(() => {
        const onDown = (e: MouseEvent) => {
            if (!layer.current?.contains(e.target as Node)) onClose();
        };
        const onKey = (e: KeyboardEvent) => {
            const active = document.activeElement as HTMLElement | null;
            const inSub = !!subRef.current?.contains(active);
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                if (inSub || open) {
                    const parent = open
                        ? mainRef.current?.querySelector<HTMLButtonElement>(
                              `[data-sub-index="${open.index}"]`,
                          )
                        : null;
                    setOpen(null);
                    parent?.focus();
                } else onClose();
                return;
            }
            if (e.key === 'ArrowLeft' && inSub && open) {
                e.preventDefault();
                e.stopPropagation();
                const parent =
                    mainRef.current?.querySelector<HTMLButtonElement>(
                        `[data-sub-index="${open.index}"]`,
                    );
                setOpen(null);
                parent?.focus();
                return;
            }
            if (
                e.key === 'ArrowRight' &&
                active?.classList.contains('ctx-has-sub')
            ) {
                e.preventDefault();
                e.stopPropagation();
                openSub(
                    Number(active.dataset.subIndex),
                    active.getBoundingClientRect(),
                    true,
                );
                return;
            }
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            e.preventDefault();
            e.stopPropagation();
            const panel = inSub ? subRef.current : mainRef.current;
            const items = [
                ...(panel?.querySelectorAll<HTMLButtonElement>(
                    '.ctx-item:not(:disabled)',
                ) ?? []),
            ];
            if (!items.length) return;
            const i = items.indexOf(active as HTMLButtonElement);
            const next =
                e.key === 'ArrowDown'
                    ? (i + 1) % items.length
                    : i <= 0
                      ? items.length - 1
                      : i - 1;
            items[next].focus();
        };
        window.addEventListener('mousedown', onDown);
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('wheel', onClose, { passive: true });
        window.addEventListener('resize', onClose);
        window.addEventListener('blur', onClose);
        return () => {
            window.removeEventListener('mousedown', onDown);
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('wheel', onClose);
            window.removeEventListener('resize', onClose);
            window.removeEventListener('blur', onClose);
        };
    }, [onClose, open]);

    const pick = (fn: () => void) => {
        onClose();
        fn();
    };
    const openEntry = open ? entries[open.index] : null;

    return (
        <div
            ref={layer}
            className="ctx-layer"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => e.stopPropagation()}
        >
            <Panel
                entries={entries}
                anchor={anchor}
                onPick={pick}
                onOpenSub={openSub}
                openIndex={open?.index ?? null}
                panelRef={mainRef}
            />
            {open && openEntry?.kind === 'submenu' && (
                <Panel
                    key={open.index}
                    entries={openEntry.entries}
                    anchor={open.rect}
                    sub
                    onPick={pick}
                    onOpenSub={() => {}}
                    openIndex={null}
                    panelRef={subRef}
                />
            )}
        </div>
    );
};
