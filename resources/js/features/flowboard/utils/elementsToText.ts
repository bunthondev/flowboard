// The reverse of the text flow: write a set of board elements (e.g. a hand-made group) as flow text,
// so it can be edited in the text diagram tool. Shapes / cards / texts become names, arrows become "A -> B".
import type { BoardElement, ConnectorElement } from '../types/board';
import { getAnchorableBounds, getElementBox } from './geometry';
import { resolveHeads, resolvePattern } from './arrowStyle';

/** Node text on one line; wrappers keep the shape ("(Start)", "[(DB)]"...) */
function nodeText(el: BoardElement): string | null {
    const one = (t: string | undefined) =>
        (t ?? '').replace(/\s*\n\s*/g, ' ').trim();
    if (el.type === 'card') return one(el.title) || null;
    if (el.type === 'text') return one(el.text) || null;
    if (el.type === 'step') return `Step ${el.stepNumber}`;
    if (el.type !== 'shape') return null;
    const label = one(el.label);
    if (!label) return null;
    switch (el.shapeType) {
        case 'pill':
            return `(${label})`;
        case 'cylinder':
            return `[(${label})]`;
        case 'subprocess':
            return `[[${label}]]`;
        case 'circle':
            return `((${label}))`;
        case 'parallelogram':
            return `/${label}/`;
        case 'diamond':
            return label.endsWith('?') ? label : `{${label}}`;
        default:
            return label;
    }
}

/** a name the parser reads back as one node: quote it when it has a comma or looks like an arrow */
const safe = (name: string) =>
    /,|->|=>|\.\.>|<->/.test(name) && !/^["']/.test(name)
        ? `"${name.replace(/"/g, "'")}"`
        : name;

/**
 * Flow text for `elements` (arrows only count when both ends are among them). Returns null when it isn't
 * a flow (no named nodes linked by an arrow).
 */
export function elementsToFlowText(elements: BoardElement[]): string | null {
    const names = new Map<string, string>(); // element id -> unique name
    const used = new Map<string, number>();
    const nodes = elements.filter(
        (el) =>
            el.type !== 'arrow' &&
            el.type !== 'branch' &&
            el.type !== 'artboard',
    );
    // reading order: top to bottom, left to right
    const pos = (el: BoardElement) =>
        getAnchorableBounds(el) ?? { x: 0, y: 0, width: 0, height: 0 };
    nodes.sort((a, b) => pos(a).y - pos(b).y || pos(a).x - pos(b).x);
    for (const el of nodes) {
        const t = nodeText(el);
        if (!t) continue;
        // the same name means the same box in flow text: number repeats so they stay separate
        const key = t.toLowerCase();
        const n = (used.get(key) ?? 0) + 1;
        used.set(key, n);
        names.set(el.id, safe(n === 1 ? t : `${t} ${n}`));
    }
    if (!names.size) return null;

    const lines: string[] = [];
    const linked = new Set<string>();
    for (const el of elements) {
        if (el.type !== 'arrow' && el.type !== 'branch') continue;
        const conn = el as ConnectorElement;
        const from =
            conn.startAttachment && names.get(conn.startAttachment.elementId);
        if (!from) continue;
        if (conn.type === 'branch') {
            const targets = (conn.branchTargetAttachments ?? [])
                .map((a) => a && names.get(a.elementId))
                .filter((t): t is string => !!t);
            if (!targets.length) continue;
            lines.push(`${from} -> ${targets.join(', ')}`);
            [
                conn.startAttachment!.elementId,
                ...(conn.branchTargetAttachments ?? []).map(
                    (a) => a?.elementId ?? '',
                ),
            ].forEach((id) => linked.add(id));
            continue;
        }
        const to =
            conn.endAttachment && names.get(conn.endAttachment.elementId);
        if (!to) continue;
        const heads = resolveHeads(conn);
        const label = conn.label
            ?.replace(/\s*\n\s*/g, ' ')
            .replace(/[<>]/g, '')
            .trim(); // < > would read as arrows
        const op =
            heads.start !== 'none' && heads.end !== 'none'
                ? '<->'
                : resolvePattern(conn) !== 'solid'
                  ? '..>'
                  : label
                    ? `-${label}->`
                    : '->';
        lines.push(`${from} ${op} ${to}`);
        linked.add(conn.startAttachment!.elementId);
        linked.add(conn.endAttachment!.elementId);
    }
    if (!lines.length) return null; // no connected arrows: not a flow
    // nodes with no arrows still belong to the diagram
    for (const [id, name] of names) if (!linked.has(id)) lines.push(name);

    // keep the overall direction of the drawing
    const boxes = nodes.filter((n) => names.has(n.id)).map(pos);
    const w =
        Math.max(...boxes.map((b) => b.x + b.width)) -
        Math.min(...boxes.map((b) => b.x));
    const h =
        Math.max(...boxes.map((b) => b.y + b.height)) -
        Math.min(...boxes.map((b) => b.y));
    return [`direction ${w >= h ? 'LR' : 'TB'}`, ...lines].join('\n');
}

// ---- page layouts drawn by the text diagram tool (before groups kept their text) ----

type Box = { x: number; y: number; width: number; height: number };
const inside = (b: Box, o: Box, pad = 2) =>
    b.x >= o.x - pad &&
    b.y >= o.y - pad &&
    b.x + b.width <= o.x + o.width + pad &&
    b.y + b.height <= o.y + o.height + pad;
const titleCase = (s: string) =>
    s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const DEFAULT_TITLES =
    /^(map|table|list|form|chart|line chart|pie|calendar|timeline|progress|settings|checklist|select|chat|comments|faq|team|cart|kanban|image|video|text)$/i;

/** One content block (its elements, with boxes) as a line of layout text */
function blockLine(
    els: { el: BoardElement; b: Box }[],
    framed: boolean,
): string | null {
    const texts = els
        .filter((e) => e.el.type === 'text')
        .map((e) => ({
            ...e,
            t: (e.el as { text: string }).text,
            size: (e.el as { fontSize: number }).fontSize,
        }))
        .sort((a, b) => a.b.y - b.b.y || a.b.x - b.b.x);
    const shapes = els
        .filter((e) => e.el.type === 'shape')
        .map((e) => ({
            ...e,
            s: e.el as Extract<BoardElement, { type: 'shape' }>,
        }));
    const has = (re: RegExp) => texts.some((t) => re.test(t.t));
    const shape = (
        pred: (s: Extract<BoardElement, { type: 'shape' }>, b: Box) => boolean,
    ) => shapes.filter((x) => pred(x.s, x.b));
    const title = framed
        ? texts.find((t) => t.size === 14 || t.size === 13)?.t
        : undefined;
    const named = (kind: string, items: string[] = []) => {
        const t =
            title &&
            !DEFAULT_TITLES.test(title) &&
            title.toLowerCase() !== kind.toLowerCase()
                ? title
                : null;
        if (items.length) return `${kind}: ${items.join(', ')}`;
        return t ? `${kind}: ${t}` : kind;
    };
    const without = (...skip: (string | undefined)[]) =>
        texts.filter((t) => !skip.includes(t.t));

    if (shape((s) => s.shapeType === 'pin').length) return named('Map');
    if (has(/^Forgot password\?$/)) return 'Login';
    if (has(/^Subtotal$/))
        return named(
            'Cart',
            without(title)
                .filter(
                    (t) =>
                        t.size === 13 &&
                        !/^(\$|Qty|Subtotal|Shipping|Total|Checkout|Free)/.test(
                            t.t,
                        ),
                )
                .map((t) => t.t),
        );
    if (has(/^★/))
        return `Product: ${texts.find((t) => t.size >= 18)?.t ?? 'Product'}`;
    const inPill = (b: Box) =>
        shapes.some((x) => x.s.shapeType === 'pill' && inside(b, x.b, 1));
    if (has(/^Followers$/)) {
        const name = texts.find((t) => t.size === 18)?.t;
        const role = texts.find(
            (t) => t.size === 13 && !inPill(t.b) && t.t !== name,
        )?.t;
        return `Profile: ${[name, role].filter(Boolean).join(', ')}`;
    }
    if (has(/^Type a message…$/))
        return named(
            'Chat',
            texts
                .filter(
                    (t) =>
                        t.size === 13 &&
                        t.t !== title &&
                        !/^(Type a message…|➤)$/.test(t.t),
                )
                .map((t) => t.t),
        );
    if (has(/^Drop files here/)) return 'Upload';
    if (has(/^∅$/))
        return `Empty: ${[texts.find((t) => t.size === 17)?.t ?? 'Nothing here yet', texts.find((t) => inPill(t.b))?.t].filter(Boolean).join(', ')}`;
    // steps: numbered / ticked circles with a label under each
    if (
        shape((s) => s.shapeType === 'circle' && s.width === 28).length >= 2 &&
        has(/^(✓|\d)$/)
    )
        return `Steps: ${texts
            .filter((t) => t.size === 12 && !/^(✓|\d+)$/.test(t.t))
            .map((t) => t.t)
            .join(', ')}`;
    // kanban: grey columns with a header each
    if (
        shape(
            (s) =>
                s.shapeType === 'rounded-rect' &&
                s.fillColor === '#f1f5f9' &&
                s.height > 200,
        ).length >= 2
    ) {
        return `Kanban: ${shape(
            (s) =>
                s.shapeType === 'rounded-rect' &&
                s.fillColor === '#f1f5f9' &&
                s.height > 200,
        )
            .sort((a, b) => a.b.x - b.b.x)
            .map(
                (c) =>
                    texts
                        .filter((t) => t.size === 13 && inside(t.b, c.b, 2))
                        .sort((a, b) => a.b.y - b.b.y)[0]?.t,
            )
            .filter(Boolean)
            .join(', ')}`;
    }
    if (has(/^\/ month$/))
        return `Pricing: ${texts
            .filter((t) => t.size === 14)
            .map((t) => t.t)
            .join(', ')}`;
    if (
        has(/^(MTWTFSS|M)$/) &&
        texts.filter((t) => /^\d+$/.test(t.t)).length > 20
    )
        return named('Calendar');
    if (
        texts.some(
            (t) =>
                t.size === 10.5 &&
                t.t === t.t.toUpperCase() &&
                /[A-Z]/.test(t.t),
        ) &&
        framed
    ) {
        return named(
            'Table',
            texts.filter((t) => t.size === 10.5).map((t) => titleCase(t.t)),
        );
    }
    if (has(/^Reply$/))
        return named(
            'Comments',
            texts.filter((t) => t.size === 13 && t.t !== title).map((t) => t.t),
        );
    if (
        has(/^2m ago$/) ||
        (framed &&
            shape((s) => s.shapeType === 'circle' && s.width === 36).length >=
                2)
    ) {
        return named(
            'List',
            texts.filter((t) => t.size === 13 && t.t !== title).map((t) => t.t),
        );
    }
    if (has(/^(Enter |Write something|Select )/)) {
        const labels = texts
            .filter(
                (t) =>
                    t.size === 12 &&
                    t.t !== title &&
                    !/^(Enter |Write|Select )/.test(t.t),
            )
            .map((t) => t.t);
        const buttons = shape((s) => s.shapeType === 'pill' && s.height >= 36)
            .map((x) => texts.find((t) => inside(t.b, x.b, 1))?.t)
            .filter((t): t is string => !!t);
        if (has(/^Select /)) return named('Select', labels);
        return named('Form', [...labels, ...buttons]);
    }
    if (
        has(/%$/) &&
        shape((s) => s.shapeType === 'pill' && s.height === 10).length
    )
        return named(
            'Progress',
            texts.filter((t) => t.size === 13).map((t) => t.t),
        );
    if (
        shape(
            (s) => s.shapeType === 'pill' && s.width === 44 && s.height === 24,
        ).length
    )
        return named(
            'Settings',
            texts.filter((t) => t.size === 13).map((t) => t.t),
        );
    if (
        shape(
            (s) =>
                s.shapeType === 'rounded-rect' &&
                s.width === 20 &&
                s.height === 20,
        ).length
    )
        return named(
            'Checklist',
            texts.filter((t) => t.size === 13).map((t) => t.t),
        );
    if (has(/^(Mon|Tue|M|T) \d|^Expected/))
        return named(
            'Timeline',
            texts.filter((t) => t.size === 13).map((t) => t.t),
        );
    if (has(/^[+−]$/) && framed)
        return named(
            'FAQ',
            texts.filter((t) => t.size === 13).map((t) => t.t),
        );
    if (shape((s) => s.shapeType === 'circle' && s.width === 52).length)
        return named(
            'Team',
            texts.filter((t) => t.size === 13).map((t) => t.t),
        );
    if (has(/^62%$/))
        return named(
            'Pie',
            texts.filter((t) => t.size === 13).map((t) => t.t),
        );
    if (
        shape(
            (s) =>
                s.fillColor === '#93c5fd' ||
                (s.fillColor === '#2563eb' && s.shapeType === 'rect'),
        ).length >= 3
    )
        return named('Chart');
    if (
        framed &&
        els.filter(
            (e) =>
                e.el.type === 'arrow' &&
                (e.el as ConnectorElement).color === '#2563eb',
        ).length >= 3
    )
        return named('Line chart');
    if (has(/^Cancel$/) && has(/^✕$/)) {
        const ok = texts.find((t) => inPill(t.b) && t.t !== 'Cancel')?.t;
        return `Modal: ${[texts.find((t) => t.size === 17)?.t ?? 'Are you sure?', ok && ok !== 'Confirm' ? ok : null].filter(Boolean).join(', ')}`;
    }
    // unframed rows
    if (has(/^(\$48\.2k|1,284|9,431|86%|312)$/))
        return `Stats: ${texts
            .filter((t) => t.size === 12)
            .map((t) => t.t)
            .join(', ')}`;
    if (has(/^\$24\.00$/))
        return `Cards: ${texts
            .filter((t) => t.size === 13 && !t.t.startsWith('$'))
            .map((t) => t.t)
            .join(', ')}`;
    if (
        shape(
            (s) =>
                s.width === 40 && s.height === 40 && s.fillColor === '#eff6ff',
        ).length
    )
        return `Features: ${texts
            .filter((t) => t.size === 15 || t.size === 14)
            .map((t) => t.t)
            .join(', ')}`;
    if (
        texts.some((t) => t.size === 34 || t.size === 22) &&
        shape((s) => s.fillColor === '#eff6ff' && s.width > 300).length
    ) {
        const head = texts.find((t) => t.size === 34 || t.size === 22)!.t;
        return `Hero: ${[head, ...texts.filter((t) => t.size === 13).map((t) => t.t)].join(', ')}`;
    }
    if (has(/^▶$/))
        return `Video: ${texts.find((t) => t.size === 12)?.t ?? 'Video'}`;
    if (shape((s) => s.shapeType === 'triangle').length)
        return `Image: ${texts.find((t) => t.size === 12)?.t ?? 'Image'}`;
    if (has(/^Search…$/) || has(/^Search/)) return 'Search';
    if (has(/^Drop files/)) return 'Upload';
    if (has(/^‹$/) && has(/^›$/)) return 'Pagination';
    if (has(/^\/$/))
        return `Breadcrumb: ${texts
            .filter((t) => t.t !== '/')
            .map((t) => t.t)
            .join(', ')}`;
    if (shape((s) => s.shapeType === 'pill' && s.height === 32).length)
        return `Chips: ${texts.map((t) => t.t).join(', ')}`;
    if (shape((s) => s.shapeType === 'pill' && s.height === 40).length)
        return `Buttons: ${texts.map((t) => t.t).join(', ')}`;
    if (
        shape((s) => s.shapeType === 'circle' && s.width === 24).length &&
        shape((s) => s.height === 56).length
    )
        return `Alert: ${texts.find((t) => t.size === 13 && t.t.length > 1)?.t ?? ''}`;
    if (
        texts.length &&
        texts.every((t) => t.size === 13) &&
        els.some((e) => e.el.type === 'arrow')
    )
        return `Tabs: ${texts.map((t) => t.t).join(', ')}`;
    if (texts.some((t) => t.size === 22 || t.size === 18) && !shapes.length)
        return `Text: ${texts[0].t}`;
    if (!texts.length && els.length === 1 && els[0].el.type === 'arrow')
        return 'Divider';
    return title ?? texts[0]?.t ?? null;
}

/**
 * Text for a page layout the tool drew (web page in a browser frame, or a phone), read back from its shapes.
 * Best effort for layouts made before groups remembered their text; null when it isn't one.
 */
export function layoutElementsToText(
    members: BoardElement[],
): { mode: 'layout' | 'mobile'; text: string } | null {
    const frame = members.find(
        (el): el is Extract<BoardElement, { type: 'shape' }> =>
            el.type === 'shape' &&
            (el.shapeType === 'browser' || el.shapeType === 'mobile-phone'),
    );
    if (!frame) return null;
    const mobile = frame.shapeType === 'mobile-phone';
    const items = members
        .filter((el) => el !== frame)
        .map((el) => ({ el, b: getElementBoxRel(el, frame) }))
        .filter((x): x is { el: BoardElement; b: Box } => !!x.b);
    const texts = (pred: (b: Box, size: number, t: string) => boolean) =>
        items
            .filter(
                (x) =>
                    x.el.type === 'text' &&
                    pred(
                        x.b,
                        (x.el as { fontSize: number }).fontSize,
                        (x.el as { text: string }).text,
                    ),
            )
            .sort((a, b) => a.b.x - b.b.x)
            .map((x) => (x.el as { text: string }).text);
    const lines: string[] = [];

    if (!mobile) {
        const W = frame.width,
            BAR = 24;
        // the content surface (soft grey) tells where the header ends and where the footer starts
        const surface = items.find(
            (x) =>
                x.el.type === 'shape' &&
                (x.el as { fillColor?: string }).fillColor === '#f8fafc' &&
                x.b.y > BAR - 2,
        );
        const top = surface ? Math.round(surface.b.y) : BAR;
        const bottom = surface ? surface.b.y + surface.b.height : frame.height;
        if (top > BAR + 20) {
            const band = items
                .filter(
                    (x) =>
                        x.b.y >= BAR - 1 &&
                        x.b.y + x.b.height <= top + 2 &&
                        x.el.type !== 'arrow',
                )
                .sort((a, b) => a.b.x - b.b.x);
            const parts: string[] = [];
            let afterLogo = false;
            for (const x of band) {
                const el = x.el;
                if (
                    el.type === 'shape' &&
                    el.shapeType === 'rounded-rect' &&
                    el.fillColor === '#2563eb' &&
                    x.b.width <= 30
                ) {
                    afterLogo = true;
                    continue;
                }
                if (el.type === 'shape' && el.shapeType === 'circle') {
                    parts.push('Profile');
                    continue;
                }
                if (
                    el.type === 'shape' &&
                    el.shapeType === 'pill' &&
                    x.b.width >= 200
                ) {
                    parts.push('Search');
                    continue;
                }
                if (el.type === 'text') {
                    const t = el.text;
                    if (t === 'Search…') continue;
                    parts.push(afterLogo && t === 'Brand' ? 'Logo' : t);
                    afterLogo = false;
                }
            }
            const sticky = items.some(
                (x) =>
                    x.el.type === 'shape' &&
                    (x.el as { label?: string }).label === 'sticky',
            );
            lines.push(
                `Header${sticky ? ' (sticky)' : ''}${parts.length ? `: ${parts.join(', ')}` : ''}`,
            );
        }
        // sidebar: a white panel the height of the content, on the left or the right
        const side = items.find(
            (x) =>
                x.el.type === 'shape' &&
                (x.el as { fillColor?: string }).fillColor === '#ffffff' &&
                Math.abs(x.b.y - top) < 3 &&
                x.b.width >= 200 &&
                x.b.width <= 260 &&
                x.b.height > 100,
        );
        let content = { x: 0, w: W };
        if (side) {
            const right = side.b.x > W / 2;
            const head = texts(
                (b, size) => size === 10.5 && inside(b, side.b, 4),
            )[0];
            const nav = items
                .filter(
                    (x) =>
                        x.el.type === 'text' &&
                        (x.el as { fontSize: number }).fontSize === 13 &&
                        inside(x.b, side.b, 4),
                )
                .sort((a, b) => a.b.y - b.b.y)
                .map((x) => (x.el as { text: string }).text);
            lines.push(
                `${head ? titleCase(head) : 'Sidebar'} (${right ? 'right' : 'left'})${nav.length ? `: ${nav.join(', ')}` : ''}`,
            );
            content = right
                ? { x: 0, w: W - side.b.width }
                : { x: side.b.width, w: W - side.b.width };
        }
        const area = {
            x: content.x,
            y: top,
            width: content.w,
            height: bottom - top,
        };
        const inArea = items.filter(
            (x) => x !== surface && x !== side && inside(x.b, area, 4),
        );
        lines.push(
            'Content',
            ...contentLines(inArea, content.w - 48, area).map((l) => `  ${l}`),
        );
        const foot = texts((b) => b.y >= bottom - 2)
            .join(', ')
            .split(/\s+·\s+/)
            .filter((t) => t && !/^footer$/i.test(t));
        if (foot.length || frame.height - bottom > 20)
            lines.push(`Footer${foot.length ? `: ${foot.join(', ')}` : ''}`);
        return { mode: 'layout', text: lines.join('\n') };
    }

    // phone: the screen sits inside the frame at 7%..93% wide, 10%..88% tall
    const SX = frame.width * 0.07,
        SY = frame.height * 0.1,
        SW = frame.width * 0.86,
        SH = frame.height * 0.78;
    const scr = items.map((x) => ({
        el: x.el,
        b: { ...x.b, x: x.b.x - SX, y: x.b.y - SY },
    }));
    const bar = scr.filter(
        (x) => x.b.y >= 26 && x.b.y + x.b.height <= 84 && x.el.type === 'text',
    );
    if (bar.length) {
        const lead = bar.find((x) =>
            /^[‹≡✕]$/.test((x.el as { text: string }).text),
        );
        const title = bar.find(
            (x) => (x.el as { fontSize: number }).fontSize === 16,
        );
        const leadName = lead
            ? (
                  { '‹': 'Back', '≡': 'Menu', '✕': 'Close' } as Record<
                      string,
                      string
                  >
              )[(lead.el as { text: string }).text]
            : null;
        const actions = scr.filter(
            (x) =>
                x.el.type === 'shape' &&
                x.b.y >= 40 &&
                x.b.y < 70 &&
                x.b.width === 20,
        ).length;
        lines.push(
            `Top bar: ${[leadName, title && (title.el as { text: string }).text, ...Array.from({ length: actions }, (_, i) => ['Search', 'More', 'Share'][i])].filter(Boolean).join(', ')}`,
        );
    }
    const tabsTop = SH - 64;
    const tabNames = scr
        .filter(
            (x) =>
                x.el.type === 'text' &&
                (x.el as { fontSize: number }).fontSize === 11 &&
                x.b.y > tabsTop,
        )
        .sort((a, b) => a.b.x - b.b.x)
        .map((x) => (x.el as { text: string }).text);
    const fab = scr.some(
        (x) =>
            x.el.type === 'text' &&
            (x.el as { text: string }).text === '+' &&
            (x.el as { fontSize: number }).fontSize === 26,
    );
    const top = bar.length ? 80 : 28;
    const area = {
        x: 0,
        y: top,
        width: SW,
        height: (tabNames.length ? tabsTop : SH) - top,
    };
    const inArea = scr.filter(
        (x) =>
            inside(x.b, area, 4) &&
            !(
                x.el.type === 'shape' &&
                (x.el as { fillColor?: string }).fillColor === '#f8fafc' &&
                x.b.width > SW * 0.9
            ) &&
            !(
                x.el.type === 'text' &&
                (x.el as { text: string }).text === '+' &&
                (x.el as { fontSize: number }).fontSize === 26
            ) &&
            !(
                x.el.type === 'shape' &&
                (x.el as { shapeType: string }).shapeType === 'circle' &&
                x.b.width === 54
            ),
    );
    lines.push(...contentLines(inArea, SW - 28, area));
    if (fab) lines.push('FAB');
    if (tabNames.length) lines.push(`Tabs (bottom): ${tabNames.join(', ')}`);
    return { mode: 'mobile', text: lines.join('\n') };
}

/** element box relative to the frame's top-left */
function getElementBoxRel(el: BoardElement, frame: Box): Box | null {
    const b = getElementBox(el);
    return b
        ? {
              x: b.x - frame.x,
              y: b.y - frame.y,
              width: b.width,
              height: b.height,
          }
        : null;
}

/** content blocks top to bottom: white full-width cards are blocks; anything else is grouped by vertical gaps */
function contentLines(
    all: { el: BoardElement; b: Box }[],
    fullWidth: number,
    area?: Box,
): string[] {
    // the header / tab bar borders sit on the edges of the content area: not content
    const els = area
        ? all.filter(
              (x) =>
                  !(
                      x.el.type === 'arrow' &&
                      (Math.abs(x.b.y - area.y) < 4 ||
                          Math.abs(x.b.y - (area.y + area.height)) < 4)
                  ),
          )
        : all;
    const cards = els.filter(
        (x) =>
            x.el.type === 'shape' &&
            (x.el as { shapeType: string }).shapeType === 'rounded-rect' &&
            (x.el as { fillColor?: string }).fillColor === '#ffffff' &&
            x.b.width >= fullWidth * 0.9,
    );
    const rest = els.filter(
        (x) => !cards.includes(x) && !cards.some((c) => inside(x.b, c.b, 2)),
    );
    const blocks: { y: number; line: string | null }[] = cards.map((c) => ({
        y: c.b.y,
        line: blockLine(
            els.filter((x) => x !== c && inside(x.b, c.b, 2)),
            true,
        ),
    }));
    const sorted = [...rest].sort((a, b) => a.b.y - b.b.y);
    let cluster: typeof sorted = [];
    let bottom = -Infinity;
    const flush = () => {
        if (cluster.length)
            blocks.push({ y: cluster[0].b.y, line: blockLine(cluster, false) });
        cluster = [];
    };
    for (const x of sorted) {
        // lines (placeholder text bars, row rules) belong with the block just above them
        const gap = x.el.type === 'arrow' ? 26 : 10;
        if (cluster.length && x.b.y > bottom + gap) flush();
        cluster.push(x);
        bottom = Math.max(
            bottom === -Infinity ? x.b.y + x.b.height : bottom,
            x.b.y + x.b.height,
        );
        if (cluster.length === 1) bottom = x.b.y + x.b.height;
    }
    flush();
    return blocks
        .sort((a, b) => a.y - b.y)
        .map((b) => b.line)
        .filter((l): l is string => !!l);
}
