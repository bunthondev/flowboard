// Arrow line and end styles: heads at either end, line patterns, rounded elbows, presets, flip.
// Older boards store only `dashed` / `showArrowheads`; the resolve* helpers read both forms.
import type {
    ArrowHead,
    ConnectorElement,
    LinePattern,
    LineStyle,
    Point,
} from '../types/board';

export const ARROW_HEADS: { id: ArrowHead; label: string }[] = [
    { id: 'none', label: 'None' },
    { id: 'arrow', label: 'Arrow' },
    { id: 'filled', label: 'Filled triangle' },
    { id: 'hollow', label: 'Hollow triangle' },
    { id: 'diamond', label: 'Hollow diamond' },
    { id: 'diamond-filled', label: 'Filled diamond' },
    { id: 'circle', label: 'Circle' },
    { id: 'dot', label: 'Dot' },
    { id: 'bar', label: 'Bar' },
];

export const LINE_PATTERNS: { id: LinePattern; label: string }[] = [
    { id: 'solid', label: 'Solid' },
    { id: 'dashed', label: 'Dashed' },
    { id: 'dotted', label: 'Dotted' },
    { id: 'dash-dot', label: 'Dash-dot' },
    { id: 'long-dash', label: 'Long dash' },
];

export const resolveHeads = (
    conn: ConnectorElement,
): { start: ArrowHead; end: ArrowHead } => ({
    start: conn.startHead ?? 'none',
    end: conn.showArrowheads === false ? 'none' : (conn.endHead ?? 'arrow'),
});

export const resolvePattern = (conn: ConnectorElement): LinePattern =>
    conn.linePattern ?? (conn.dashed ? 'dashed' : 'solid');

/** stroke-dasharray for a pattern; round caps make the 0-length dashes into dots */
export function patternDash(
    pattern: LinePattern,
    width: number,
    crisp: boolean,
): string | undefined {
    const w = Math.max(1, width);
    switch (pattern) {
        case 'dashed':
            return crisp ? '5 4' : `${w * 3} ${w * 2.5}`;
        case 'dotted':
            return `0.01 ${w * 2.4}`;
        case 'dash-dot':
            return `${w * 4} ${w * 2} 0.01 ${w * 2}`;
        case 'long-dash':
            return `${w * 7} ${w * 3}`;
        default:
            return undefined;
    }
}

export interface ArrowStylePatch {
    startHead?: ArrowHead;
    endHead?: ArrowHead;
    linePattern?: LinePattern;
    sharpCorners?: boolean;
}

/** What the arrow menus send: the older line toggles, the new styles, or a flip */
export type ArrowLinePatch = Partial<LineStyle> &
    ArrowStylePatch & { flip?: boolean };

/** Apply a style change, keeping the older `dashed` / `showArrowheads` fields in step */
export function applyArrowStyle(
    conn: ConnectorElement,
    patch: ArrowStylePatch,
): ConnectorElement {
    const next = { ...conn };
    if (patch.startHead !== undefined)
        next.startHead =
            patch.startHead === 'none' ? undefined : patch.startHead;
    if (patch.endHead !== undefined) {
        next.endHead =
            patch.endHead === 'none' || patch.endHead === 'arrow'
                ? undefined
                : patch.endHead;
        next.showArrowheads = patch.endHead === 'none' ? false : undefined;
    }
    if (patch.linePattern !== undefined) {
        next.linePattern =
            patch.linePattern === 'solid' || patch.linePattern === 'dashed'
                ? undefined
                : patch.linePattern;
        next.dashed = patch.linePattern === 'dashed' || undefined;
    }
    if (patch.sharpCorners !== undefined)
        next.sharpCorners = patch.sharpCorners || undefined;
    return next;
}

export const ARROW_PRESETS: {
    id: string;
    label: string;
    hint: string;
    style: Required<Omit<ArrowStylePatch, 'sharpCorners'>>;
}[] = [
    {
        id: 'flow',
        label: 'Flow',
        hint: 'solid → arrow',
        style: { startHead: 'none', endHead: 'arrow', linePattern: 'solid' },
    },
    {
        id: 'two-way',
        label: 'Two-way',
        hint: 'arrows at both ends',
        style: { startHead: 'arrow', endHead: 'arrow', linePattern: 'solid' },
    },
    {
        id: 'reply',
        label: 'Sequence reply',
        hint: 'dashed, open arrow',
        style: { startHead: 'none', endHead: 'arrow', linePattern: 'dashed' },
    },
    {
        id: 'dependency',
        label: 'Dependency',
        hint: 'dotted, open arrow',
        style: { startHead: 'none', endHead: 'arrow', linePattern: 'dotted' },
    },
    {
        id: 'inheritance',
        label: 'Inheritance',
        hint: 'solid, hollow triangle',
        style: { startHead: 'none', endHead: 'hollow', linePattern: 'solid' },
    },
    {
        id: 'implements',
        label: 'Implements',
        hint: 'dashed, hollow triangle',
        style: { startHead: 'none', endHead: 'hollow', linePattern: 'dashed' },
    },
    {
        id: 'composition',
        label: 'Composition',
        hint: 'filled diamond at start',
        style: {
            startHead: 'diamond-filled',
            endHead: 'none',
            linePattern: 'solid',
        },
    },
    {
        id: 'aggregation',
        label: 'Aggregation',
        hint: 'hollow diamond at start',
        style: { startHead: 'diamond', endHead: 'none', linePattern: 'solid' },
    },
    {
        id: 'association',
        label: 'Association',
        hint: 'plain line',
        style: { startHead: 'none', endHead: 'none', linePattern: 'solid' },
    },
];

/** Preset the arrow currently matches, if any */
export function currentPreset(conn: ConnectorElement) {
    const h = resolveHeads(conn),
        p = resolvePattern(conn);
    return ARROW_PRESETS.find(
        (pr) =>
            pr.style.startHead === h.start &&
            pr.style.endHead === h.end &&
            pr.style.linePattern === p,
    );
}

/** Reverse an arrow: ends, attachments, heads, end labels and bend points swap over */
export function flipConnector(conn: ConnectorElement): ConnectorElement {
    const h = resolveHeads(conn);
    return applyArrowStyle(
        {
            ...conn,
            startPoint: conn.endPoint,
            endPoint: conn.startPoint,
            startAttachment: conn.endAttachment,
            endAttachment: conn.startAttachment,
            startLabel: conn.endLabel,
            endLabel: conn.startLabel,
            cornerWaypoints: conn.cornerWaypoints
                ? [...conn.cornerWaypoints].reverse()
                : undefined,
            cornerMode:
                conn.cornerMode === 'horizontal-first'
                    ? 'vertical-first'
                    : conn.cornerMode === 'vertical-first'
                      ? 'horizontal-first'
                      : conn.cornerMode,
        },
        { startHead: h.end, endHead: h.start },
    );
}

/** Polyline with rounded turns (radius capped by half of each neighbouring segment) */
export function roundedPolyline(points: Point[], radius: number): string {
    if (points.length < 3)
        return `M ${points.map((p) => `${p.x} ${p.y}`).join(' L ')}`;
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length - 1; i++) {
        const a = points[i - 1],
            b = points[i],
            c = points[i + 1];
        const l1 = Math.hypot(b.x - a.x, b.y - a.y),
            l2 = Math.hypot(c.x - b.x, c.y - b.y);
        const r = Math.min(radius, l1 / 2, l2 / 2);
        if (r < 0.5) {
            d += ` L ${b.x} ${b.y}`;
            continue;
        }
        const p1 = {
            x: b.x + ((a.x - b.x) / l1) * r,
            y: b.y + ((a.y - b.y) / l1) * r,
        };
        const p2 = {
            x: b.x + ((c.x - b.x) / l2) * r,
            y: b.y + ((c.y - b.y) / l2) * r,
        };
        d += ` L ${p1.x} ${p1.y} Q ${b.x} ${b.y} ${p2.x} ${p2.y}`;
    }
    const last = points[points.length - 1];
    return `${d} L ${last.x} ${last.y}`;
}

export interface HeadShape {
    d: string;
    /** filled with the line colour (else outlined, with the line hidden underneath) */
    filled: boolean;
    /** closed outline: the line must not show through it */
    closed: boolean;
}

/**
 * Head at `tip`, pointing along `angle` (direction the line travels into the tip).
 * `size` is the arrow length; sketch 'arrow' is an open V, crisp draws it filled.
 */
export function headShape(
    kind: ArrowHead,
    tip: Point,
    angle: number,
    size: number,
    crisp: boolean,
): HeadShape | null {
    const ux = Math.cos(angle),
        uy = Math.sin(angle); // along the line, into the tip
    const nx = -uy,
        ny = ux; // perpendicular
    const at = (back: number, side: number) =>
        `${tip.x - ux * back + nx * side} ${tip.y - uy * back + ny * side}`;
    const s = size;
    const half = s * 0.5;
    switch (kind) {
        case 'arrow': {
            // same 30° head as before: sides of length s; crisp fills it, shrunk to 75%
            const k = crisp ? 0.75 : 1;
            const back = s * Math.cos(Math.PI / 6) * k;
            return crisp
                ? {
                      d: `M ${at(back, half * k)} L ${tip.x} ${tip.y} L ${at(back, -half * k)} Z`,
                      filled: true,
                      closed: true,
                  }
                : {
                      d: `M ${at(back, half)} L ${tip.x} ${tip.y} L ${at(back, -half)}`,
                      filled: false,
                      closed: false,
                  };
        }
        case 'filled':
        case 'hollow':
            return {
                d: `M ${at(s, half)} L ${tip.x} ${tip.y} L ${at(s, -half)} Z`,
                filled: kind === 'filled',
                closed: true,
            };
        case 'diamond':
        case 'diamond-filled':
            return {
                d: `M ${tip.x} ${tip.y} L ${at(s * 0.7, s * 0.38)} L ${at(s * 1.4, 0)} L ${at(s * 0.7, -s * 0.38)} Z`,
                filled: kind === 'diamond-filled',
                closed: true,
            };
        case 'circle':
        case 'dot': {
            const r = s * 0.38;
            const c = { x: tip.x - ux * r, y: tip.y - uy * r };
            return {
                d: `M ${c.x - r} ${c.y} A ${r} ${r} 0 1 0 ${c.x + r} ${c.y} A ${r} ${r} 0 1 0 ${c.x - r} ${c.y} Z`,
                filled: kind === 'dot',
                closed: true,
            };
        }
        case 'bar':
            return {
                d: `M ${at(s * 0.25, s * 0.55)} L ${at(s * 0.25, -s * 0.55)}`,
                filled: false,
                closed: false,
            };
        default:
            return null;
    }
}

/** Direction the line travels into each end, from the route's sampled points */
export function endAngles(waypoints: Point[]): { start: number; end: number } {
    const n = waypoints.length;
    const a = waypoints[0],
        b = waypoints[Math.min(1, n - 1)];
    const y = waypoints[Math.max(0, n - 2)],
        z = waypoints[n - 1];
    return {
        start: Math.atan2(a.y - b.y, a.x - b.x),
        end: Math.atan2(z.y - y.y, z.x - y.x),
    };
}

/** Where an end label sits: a little along the line from the end, nudged to the side */
export function endLabelPoint(tip: Point, angle: number, offset = 20): Point {
    const ux = Math.cos(angle),
        uy = Math.sin(angle);
    return {
        x: tip.x - ux * offset + -uy * 12,
        y: tip.y - uy * offset + ux * 12,
    };
}
