import React from 'react';
import {
    ArrowLeftRight,
    ArrowRight,
    CornerDownRight,
    GitFork,
    RefreshCw,
    Spline,
} from 'lucide-react';
import type {
    ArrowHead,
    BranchStyle,
    ConnectorElement,
    LinePattern,
} from '../../types/board';
import {
    ARROW_HEADS,
    ARROW_PRESETS,
    LINE_PATTERNS,
    currentPreset,
    headShape,
    patternDash,
    resolveHeads,
    resolvePattern,
    type ArrowLinePatch,
} from '../../utils/arrowStyle';
import { MenuItem, MenuSection, ToolbarMenu } from './ToolbarMenu';

type Route = 'straight' | 'orthogonal' | 'curved';
const ROUTES: { id: Route; label: string; icon: React.ReactNode }[] = [
    { id: 'straight', label: 'Straight', icon: <ArrowRight size={14} /> },
    {
        id: 'orthogonal',
        label: 'Corner (elbow)',
        icon: <CornerDownRight size={14} />,
    },
    { id: 'curved', label: 'Curved', icon: <Spline size={14} /> },
];
const SHORT: Record<Route, string> = {
    straight: 'Straight',
    orthogonal: 'Corner',
    curved: 'Curved',
};

/** Small line preview with optional heads, used in the arrow menus */
export const ArrowSample: React.FC<{
    start?: ArrowHead;
    end?: ArrowHead;
    pattern?: LinePattern;
    width?: number;
}> = ({ start = 'none', end = 'none', pattern = 'solid', width = 40 }) => {
    const y = 7,
        x1 = 4,
        x2 = width - 4;
    const heads = [
        headShape(start, { x: x1, y }, Math.PI, 8, false),
        headShape(end, { x: x2, y }, 0, 8, false),
    ];
    return (
        <svg
            width={width}
            height="14"
            aria-hidden="true"
            className="arrow-sample"
        >
            <line
                x1={x1}
                y1={y}
                x2={x2}
                y2={y}
                stroke="currentColor"
                strokeWidth="1.8"
                strokeDasharray={patternDash(pattern, 1.6, false)}
                strokeLinecap="round"
            />
            {heads.map(
                (h, i) =>
                    h && (
                        <path
                            key={i}
                            d={h.d}
                            stroke="currentColor"
                            strokeWidth="1.5"
                            fill={
                                h.filled
                                    ? 'currentColor'
                                    : h.closed
                                      ? '#ffffff'
                                      : 'none'
                            }
                            strokeLinejoin="round"
                            strokeLinecap="round"
                        />
                    ),
            )}
        </svg>
    );
};

/**
 * Selected arrow: route, corners, line pattern, end styles, presets and flip in one tile.
 * Stays open while adjusting several options; click outside or Esc closes it.
 */
export const ArrowStyleMenu: React.FC<{
    conn: ConnectorElement;
    onRoute: (
        style: Route,
        cornerMode?: 'auto' | 'horizontal-first' | 'vertical-first',
    ) => void;
    onCornerCount?: (count: 'auto' | 1 | 2 | 3) => void;
    onLine?: (patch: ArrowLinePatch) => void;
}> = ({ conn, onRoute, onCornerCount, onLine }) => {
    const route = (
        ROUTES.some((r) => r.id === conn.style) ? conn.style : 'straight'
    ) as Route;
    const heads = resolveHeads(conn);
    const pattern = resolvePattern(conn);
    const preset = currentPreset(conn);
    const extras = [
        preset && preset.id !== 'flow'
            ? preset.label
            : pattern !== 'solid'
              ? pattern
              : '',
        !preset && heads.end === 'none' && 'no arrowhead',
    ]
        .filter(Boolean)
        .join(', ');
    const headRow = (which: 'startHead' | 'endHead', value: ArrowHead) => (
        <div
            className="arrow-opt-grid"
            role="radiogroup"
            aria-label={which === 'startHead' ? 'Start' : 'End'}
        >
            {ARROW_HEADS.map((h) => (
                <button
                    key={h.id}
                    type="button"
                    role="radio"
                    aria-checked={value === h.id}
                    className={`arrow-opt-btn ${value === h.id ? 'active' : ''}`}
                    title={h.label}
                    onClick={() => onLine?.({ [which]: h.id })}
                >
                    {which === 'startHead' ? (
                        <ArrowSample start={h.id} width={24} />
                    ) : (
                        <ArrowSample end={h.id} width={24} />
                    )}
                </button>
            ))}
        </div>
    );
    return (
        <ToolbarMenu
            icon={ROUTES.find((r) => r.id === route)!.icon}
            label={SHORT[route]}
            title={`Arrow: ${SHORT[route]}${extras ? `, ${extras}` : ''}`}
            width={268}
        >
            {() => (
                <>
                    <MenuSection title="Route" />
                    {ROUTES.map((r) => (
                        <MenuItem
                            key={r.id}
                            icon={r.icon}
                            label={r.label}
                            active={route === r.id}
                            onSelect={() => onRoute(r.id)}
                        />
                    ))}

                    {route === 'orthogonal' && onCornerCount && (
                        <>
                            <MenuSection title="Corners" />
                            <div className="bar-menu-row">
                                <div className="style-segmented-control">
                                    {(['auto', 1, 2, 3] as const).map((cnt) => (
                                        <button
                                            key={cnt}
                                            type="button"
                                            className={`seg-btn ${(conn.cornerCount || 'auto') === cnt ? 'active' : ''}`}
                                            onClick={() => onCornerCount(cnt)}
                                            title={
                                                cnt === 'auto'
                                                    ? 'Auto-route corners'
                                                    : `${cnt} corner${cnt > 1 ? 's' : ''}`
                                            }
                                        >
                                            <span>
                                                {cnt === 'auto' ? 'Auto' : cnt}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <MenuItem
                                icon={<RefreshCw size={13} />}
                                label="Flip corner direction"
                                onSelect={() =>
                                    onRoute(
                                        'orthogonal',
                                        conn.cornerMode === 'horizontal-first'
                                            ? 'vertical-first'
                                            : 'horizontal-first',
                                    )
                                }
                            />
                            {onLine && (
                                <label className="line-option-row">
                                    <input
                                        type="checkbox"
                                        checked={!!conn.sharpCorners}
                                        onChange={(e) =>
                                            onLine({
                                                sharpCorners: e.target.checked,
                                            })
                                        }
                                    />
                                    <svg
                                        width="34"
                                        height="14"
                                        aria-hidden="true"
                                    >
                                        <path
                                            d="M 2 3 H 22 V 13"
                                            stroke="#334155"
                                            strokeWidth="2"
                                            fill="none"
                                            strokeLinecap="round"
                                        />
                                    </svg>
                                    <span>Sharp corners</span>
                                </label>
                            )}
                        </>
                    )}

                    {onLine && (
                        <>
                            <MenuSection title="Line" />
                            <div
                                className="arrow-opt-grid"
                                role="radiogroup"
                                aria-label="Line pattern"
                            >
                                {LINE_PATTERNS.map((p) => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        role="radio"
                                        aria-checked={pattern === p.id}
                                        className={`arrow-opt-btn wide ${pattern === p.id ? 'active' : ''}`}
                                        title={p.label}
                                        onClick={() =>
                                            onLine({ linePattern: p.id })
                                        }
                                    >
                                        <ArrowSample
                                            pattern={p.id}
                                            width={38}
                                        />
                                    </button>
                                ))}
                            </div>
                            <MenuSection
                                title={`Start · ${ARROW_HEADS.find((h) => h.id === heads.start)!.label}`}
                            />
                            {headRow('startHead', heads.start)}
                            <MenuSection
                                title={`End · ${ARROW_HEADS.find((h) => h.id === heads.end)!.label}`}
                            />
                            {headRow('endHead', heads.end)}
                            <MenuItem
                                icon={<ArrowLeftRight size={13} />}
                                label="Flip direction"
                                onSelect={() => onLine({ flip: true })}
                            />

                            <MenuSection title="Presets" />
                            {ARROW_PRESETS.map((p) => (
                                <MenuItem
                                    key={p.id}
                                    icon={
                                        <ArrowSample
                                            start={p.style.startHead}
                                            end={p.style.endHead}
                                            pattern={p.style.linePattern}
                                            width={34}
                                        />
                                    }
                                    label={p.label}
                                    active={preset?.id === p.id}
                                    onSelect={() => onLine(p.style)}
                                />
                            ))}
                        </>
                    )}
                </>
            )}
        </ToolbarMenu>
    );
};

const BRANCH_STYLES: { id: BranchStyle; label: string; hint: string }[] = [
    { id: 'branch-split', label: 'Fork', hint: 'smooth split' },
    { id: 'branch-brace', label: 'Brace', hint: 'curly bracket' },
    { id: 'branch-tree', label: 'Tree', hint: 'right angles' },
];

/** Selected branch connector: shape of the split and arrowheads at the tips. */
export const BranchStyleMenu: React.FC<{
    conn: ConnectorElement;
    onStyle: (style: BranchStyle, showArrowheads?: boolean) => void;
}> = ({ conn, onStyle }) => {
    const style = conn.branchStyle || 'branch-split';
    const current =
        BRANCH_STYLES.find((b) => b.id === style) ?? BRANCH_STYLES[0];
    return (
        <ToolbarMenu
            icon={<GitFork size={14} />}
            label={current.label}
            title={`Branch: ${current.label}`}
            width={210}
        >
            {() => (
                <>
                    <MenuSection title="Branch style" />
                    {BRANCH_STYLES.map((b) => (
                        <MenuItem
                            key={b.id}
                            label={b.label}
                            hint={b.hint}
                            active={style === b.id}
                            onSelect={() => onStyle(b.id)}
                        />
                    ))}
                    <MenuSection title="Tips" />
                    <label className="line-option-row">
                        <input
                            type="checkbox"
                            checked={!!conn.showArrowheads}
                            onChange={(e) => onStyle(style, e.target.checked)}
                        />
                        <svg width="34" height="10" aria-hidden="true">
                            <path
                                d="M 2 5 H 31 M 25 1 L 31 5 L 25 9"
                                stroke="#334155"
                                strokeWidth="2.2"
                                fill="none"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </svg>
                        <span>Arrowheads</span>
                    </label>
                </>
            )}
        </ToolbarMenu>
    );
};
