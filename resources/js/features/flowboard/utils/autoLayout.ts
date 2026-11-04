import type { BoardElement, ConnectorElement } from '../types/board';
import { getAnchorableBounds, syncConnectorAttachments } from './geometry';

export type LayoutDirection = 'TB' | 'LR';

const DEFAULT_GAP_LAYER = 90; // space between layers
const DEFAULT_GAP_NODE = 50; // space between nodes in a layer

const isNode = (el: BoardElement) =>
    el.type === 'card' ||
    el.type === 'shape' ||
    el.type === 'image' ||
    el.type === 'step' ||
    el.type === 'text';

/**
 * Layered layout of nodes linked by attached connectors. Moves nodes only; connectors
 * follow via syncConnectorAttachments. `selectedIds` limits the layout when 2+ nodes are selected.
 */
export function autoLayout(
    elements: BoardElement[],
    selectedIds: string[],
    dir: LayoutDirection,
    // wider gaps leave room for long connector labels (e.g. ER relationships)
    gaps: { layer?: number; node?: number } = {},
): BoardElement[] {
    const GAP_LAYER = gaps.layer ?? DEFAULT_GAP_LAYER;
    const GAP_NODE = gaps.node ?? DEFAULT_GAP_NODE;
    let nodes = elements.filter(isNode);
    const selected = nodes.filter((n) => selectedIds.includes(n.id));
    if (selected.length >= 2) nodes = selected;
    if (nodes.length === 0) return elements;

    const ids = new Set(nodes.map((n) => n.id));
    const size = new Map<
        string,
        { w: number; h: number; ox: number; oy: number }
    >();
    for (const n of nodes) {
        const b = getAnchorableBounds(n);
        if (!b) continue;
        // offset from element x/y to its bounding box top-left (steps and text anchor differently)
        size.set(n.id, {
            w: b.width,
            h: b.height,
            ox: b.x - n.x,
            oy: b.y - n.y,
        });
    }

    // Edges from attached connectors (both ends must be laid-out nodes)
    const edges: [string, string][] = [];
    const seen = new Set<string>();
    const addEdge = (a?: string, b?: string) => {
        if (
            !a ||
            !b ||
            a === b ||
            !ids.has(a) ||
            !ids.has(b) ||
            seen.has(`${a}>${b}`)
        )
            return;
        seen.add(`${a}>${b}`);
        edges.push([a, b]);
    };
    for (const el of elements) {
        if (el.type !== 'arrow' && el.type !== 'branch') continue;
        const from = el.startAttachment?.elementId;
        addEdge(from, el.endAttachment?.elementId);
        el.branchTargetAttachments?.forEach((att) =>
            addEdge(from, att?.elementId),
        );
    }

    const linked = new Set(edges.flat());
    const graphIds = nodes.map((n) => n.id).filter((id) => linked.has(id));
    const loose = nodes.map((n) => n.id).filter((id) => !linked.has(id));

    // Drop back edges (DFS) so cycles do not break layering
    const out = new Map<string, string[]>();
    graphIds.forEach((id) => out.set(id, []));
    edges.forEach(([a, b]) => out.get(a)!.push(b));
    const state = new Map<string, 1 | 2>();
    const dag: [string, string][] = [];
    const visit = (id: string) => {
        state.set(id, 1);
        for (const t of out.get(id)!) {
            if (state.get(t) === 1) continue; // back edge
            dag.push([id, t]);
            if (!state.has(t)) visit(t);
        }
        state.set(id, 2);
    };
    const hasIn = new Set(edges.map((e) => e[1]));
    [...graphIds.filter((id) => !hasIn.has(id)), ...graphIds].forEach((id) => {
        if (!state.has(id)) visit(id);
    });

    // Longest-path layering
    const preds = new Map<string, string[]>();
    const succs = new Map<string, string[]>();
    graphIds.forEach((id) => {
        preds.set(id, []);
        succs.set(id, []);
    });
    dag.forEach(([a, b]) => {
        succs.get(a)!.push(b);
        preds.get(b)!.push(a);
    });
    const layerOf = new Map<string, number>();
    const depth = (id: string): number => {
        const known = layerOf.get(id);
        if (known !== undefined) return known;
        const d = preds.get(id)!.reduce((m, p) => Math.max(m, depth(p) + 1), 0);
        layerOf.set(id, d);
        return d;
    };
    graphIds.forEach(depth);

    const layers: string[][] = [];
    graphIds.forEach((id) => {
        (layers[layerOf.get(id)!] ||= []).push(id);
    });

    // Barycentric ordering: a few down/up sweeps
    const pos = new Map<string, number>();
    const reindex = () =>
        layers.forEach((l) => l.forEach((id, i) => pos.set(id, i)));
    reindex();
    const sweep = (idx: number, nbrs: Map<string, string[]>) => {
        const bary = (id: string) => {
            const ns = nbrs.get(id)!;
            return ns.length
                ? ns.reduce((s, n) => s + pos.get(n)!, 0) / ns.length
                : pos.get(id)!;
        };
        layers[idx].sort((a, b) => bary(a) - bary(b));
        reindex();
    };
    for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < layers.length; i++) sweep(i, preds);
        for (let i = layers.length - 2; i >= 0; i--) sweep(i, succs);
    }

    // Coordinates: along = layer axis, across = within-layer axis
    const horizontal = dir === 'LR';
    const alongSize = (id: string) =>
        horizontal ? size.get(id)!.w : size.get(id)!.h;
    const acrossSize = (id: string) =>
        horizontal ? size.get(id)!.h : size.get(id)!.w;
    const origin = nodes.reduce(
        (o, n) => {
            const s = size.get(n.id);
            return s
                ? { x: Math.min(o.x, n.x + s.ox), y: Math.min(o.y, n.y + s.oy) }
                : o;
        },
        { x: Infinity, y: Infinity },
    );

    const target = new Map<string, { x: number; y: number }>(); // bounding-box top-left
    const place = (id: string, along: number, across: number) =>
        target.set(
            id,
            horizontal
                ? { x: origin.x + along, y: origin.y + across }
                : { x: origin.x + across, y: origin.y + along },
        );

    const layerExtent = layers.map(
        (l) =>
            l.reduce((s, id) => s + acrossSize(id), 0) +
            GAP_NODE * (l.length - 1),
    );
    const widest = Math.max(0, ...layerExtent);
    let along = 0;
    layers.forEach((l, i) => {
        let across = (widest - layerExtent[i]) / 2; // centre each layer
        const thick = Math.max(...l.map(alongSize));
        l.forEach((id) => {
            place(id, along + (thick - alongSize(id)) / 2, across);
            across += acrossSize(id) + GAP_NODE;
        });
        along += thick + GAP_LAYER;
    });

    // Unconnected nodes: a row after the graph
    if (loose.length) {
        let across = 0;
        const startAlong = layers.length ? along : 0;
        loose.forEach((id) => {
            place(id, startAlong, across);
            across += acrossSize(id) + GAP_NODE;
        });
    }

    const moved = elements.map((el): BoardElement => {
        const t = target.get(el.id);
        const s = size.get(el.id);
        if (!t || !s || !('x' in el) || el.type === 'artboard') return el;
        return { ...el, x: Math.round(t.x - s.ox), y: Math.round(t.y - s.oy) };
    });

    // Connectors touching a moved node: re-pick facing sides and drop stale manual corners
    const touched = (el: ConnectorElement) =>
        [
            el.startAttachment,
            el.endAttachment,
            ...(el.branchTargetAttachments || []),
        ].some((a) => a && target.has(a.elementId));
    // start from the layout's natural sides (LR: right -> left, TB: bottom -> top); the side chooser keeps
    // a connector's current sides unless another pair is clearly better, so stale ones would otherwise stick
    const [outSide, inSide] = horizontal
        ? (['right', 'left'] as const)
        : (['bottom', 'top'] as const);
    const rerouted = moved.map((el): BoardElement => {
        if ((el.type !== 'arrow' && el.type !== 'branch') || !touched(el))
            return el;
        const auto = <
            T extends { auto?: boolean; side: string } | undefined | null,
        >(
            a: T,
            side: typeof outSide | typeof inSide,
        ): T =>
            a && /^(top|right|bottom|left)$/.test(a.side)
                ? { ...a, side, auto: true }
                : a;
        return {
            ...el,
            startAttachment: auto(el.startAttachment, outSide),
            endAttachment: auto(el.endAttachment, inSide),
            branchTargetAttachments: el.branchTargetAttachments?.map((a) =>
                auto(a, inSide),
            ),
            cornerWaypoint: undefined,
            cornerWaypoints: undefined,
        };
    });
    return syncConnectorAttachments(rerouted);
}
