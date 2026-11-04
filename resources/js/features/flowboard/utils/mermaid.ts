// Mermaid -> editable Flowboard elements. Supports the diagram types AI assistants write most:
// flowchart/graph, sequenceDiagram, stateDiagram(-v2), erDiagram, classDiagram and mindmap.
// Unsupported statements (styling, notes, loops...) are skipped and reported, never fatal.
import type {
    AnchorSide,
    BoardElement,
    ConnectorElement,
    FlowCardElement,
    FlowShapeType,
    FontFamily,
    ShapeElement,
} from '../types/board';
import { autoLayout, type LayoutDirection } from './autoLayout';
import {
    calculateCardDimensions,
    getAnchorableBounds,
    measureTextWidth,
    syncConnectorAttachments,
} from './geometry';
import { fontStack, isHandFont } from './fonts';
import { newId } from './id';

export type MermaidKind =
    | 'flowchart'
    | 'sequence'
    | 'state'
    | 'er'
    | 'class'
    | 'mindmap'
    | 'text';
/** the kinds written in real Mermaid syntax ('text' is the plain-text flow) */
export type MermaidSyntax = Exclude<MermaidKind, 'text'>;

export interface MermaidResult {
    kind: MermaidKind;
    elements: BoardElement[];
    /** Statements that were skipped (unsupported syntax), for an info message */
    skipped: number;
}

export class MermaidError extends Error {}

const INK = '#334155';
const SLATE = '#64748b';
const BRANCH_COLORS = [
    '#2563eb',
    '#059669',
    '#d97706',
    '#7c3aed',
    '#dc2626',
    '#0891b2',
];

const HEADERS: [RegExp, MermaidSyntax][] = [
    [/^(flowchart|graph)\b/i, 'flowchart'],
    [/^sequenceDiagram\b/, 'sequence'],
    [/^stateDiagram(-v2)?\b/, 'state'],
    [/^erDiagram\b/, 'er'],
    [/^classDiagram(-v2)?\b/, 'class'],
    [/^mindmap\b/, 'mindmap'],
];

/** Lines without code fences, %% comments, front matter or %%{init}%% directives */
function cleanLines(text: string): string[] {
    const lines = text.replace(/\r/g, '').split('\n');
    const out: string[] = [];
    let frontMatter = false;
    for (const raw of lines) {
        const t = raw.trim();
        if (t.startsWith('```')) continue;
        if (t === '---' && (out.length === 0 || frontMatter)) {
            frontMatter = !frontMatter;
            continue;
        }
        if (frontMatter || t.startsWith('%%')) continue;
        out.push(raw.replace(/\s+$/, ''));
    }
    return out;
}

/** The diagram type if `text` is Mermaid we can import, else null */
export function detectMermaid(text: string): MermaidSyntax | null {
    const first = cleanLines(text).find((l) => l.trim());
    if (!first) return null;
    return HEADERS.find(([re]) => re.test(first.trim()))?.[1] ?? null;
}

// ---- element builders ----

export interface Ctx {
    font: FontFamily;
    hand: boolean;
}

const unquote = (s: string) =>
    s
        .trim()
        .replace(/^"(.*)"$/, '$1')
        .replace(/^`(.*)`$/, '$1')
        .replace(/<br\s*\/?>/gi, '\n')
        .trim();

function textWidth(ctx: Ctx, label: string, size: number) {
    const longest = label
        .split('\n')
        .reduce((a, b) => (b.length > a.length ? b : a), '');
    return measureTextWidth(longest, `600 ${size}px ${fontStack(ctx.font)}`);
}

export function node(
    ctx: Ctx,
    shapeType: FlowShapeType,
    label: string,
    color = INK,
    fill = '#ffffff',
): ShapeElement {
    const fontSize = ctx.hand ? 20 : 15;
    const lines = Math.max(1, label.split('\n').length);
    let w = Math.min(280, Math.max(110, textWidth(ctx, label, fontSize) + 44));
    let h = 40 + lines * fontSize * 1.3;
    if (shapeType === 'diamond') {
        w = Math.max(140, w * 1.35);
        h = Math.max(90, h * 1.6);
    }
    if (shapeType === 'circle') {
        w = h = Math.max(80, w * 0.85);
    }
    if (shapeType === 'hexagon' || shapeType === 'parallelogram') w += 30;
    if (shapeType === 'cylinder') {
        w = Math.max(110, w);
        h = Math.max(84, h + 18);
    }
    return {
        id: newId('shape'),
        type: 'shape',
        shapeType,
        x: 0,
        y: 0,
        width: Math.round(w),
        height: Math.round(h),
        color,
        fillColor: fill,
        strokeWidth: 2.5,
        label,
        fontFamily: ctx.font,
        fontSize,
    };
}

export function card(
    ctx: Ctx,
    title: string,
    bullets: string[],
    color = INK,
): FlowCardElement {
    const { width, height } = calculateCardDimensions(title, bullets, ctx.font);
    return {
        id: newId('card'),
        type: 'card',
        x: 0,
        y: 0,
        width,
        height,
        title,
        bullets,
        color,
        bgFill: '#ffffff',
        fontFamily: ctx.font,
    };
}

export function link(
    from: BoardElement,
    to: BoardElement,
    opts: {
        label?: string;
        dashed?: boolean;
        head?: boolean;
        thick?: boolean;
        style?: ConnectorElement['style'];
        color?: string;
    } = {},
): ConnectorElement {
    const side: AnchorSide = 'bottom';
    return {
        id: newId('arrow'),
        type: 'arrow',
        startPoint: { x: 0, y: 0 },
        endPoint: { x: 0, y: 0 },
        color: opts.color ?? INK,
        strokeWidth: opts.thick ? 3.5 : 2.5,
        style: opts.style ?? 'orthogonal',
        label: opts.label || undefined,
        dashed: opts.dashed || undefined,
        ...(opts.head === false ? { showArrowheads: false } : {}),
        startAttachment: { elementId: from.id, side, auto: true },
        endAttachment: { elementId: to.id, side: 'top', auto: true },
    };
}

export const layout = (
    els: BoardElement[],
    dir: LayoutDirection,
    gaps?: { layer?: number; node?: number },
) => autoLayout(els, [], dir, gaps);

// ---- flowchart ----

const NODE_SHAPES: [RegExp, FlowShapeType][] = [
    [/^\(\[(.*?)\]\)/, 'pill'],
    [/^\[\[(.*?)\]\]/, 'subprocess'],
    [/^\[\((.*?)\)\]/, 'cylinder'],
    [/^\(\(\((.*?)\)\)\)/, 'circle'],
    [/^\(\((.*?)\)\)/, 'circle'],
    [/^\{\{(.*?)\}\}/, 'hexagon'],
    [/^\[[/\\](.*?)[/\\]\]/, 'parallelogram'],
    [/^\((.*?)\)/, 'rounded-rect'],
    [/^\[(.*?)\]/, 'rect'],
    [/^\{(.*?)\}/, 'diamond'],
    [/^>(.*?)\]/, 'rect'],
];
// plain links, optionally with |label|:  -->  ---  -.->  -.-  ==>  ===  --o  --x  <-->
const EDGE_PLAIN =
    /^\s*(<?)(-{2,}>|-{3,}|={2,}>|={3,}|-\.+->|-\.+-|-{2,}[ox]|={2,}[ox])\s*(?:\|([^|]*)\|)?\s*/;
// links with the label inside:  -- text -->   -. text .->   == text ==>
const EDGE_TEXT =
    /^\s*(<?)(-{2}|={2}|-\.)\s*([^\s>|-][^|]*?)\s*(-{2,}>|={2,}>|\.+->|-{3,}|={3,}|\.+-)\s*/;

function parseFlowchart(lines: string[], ctx: Ctx): MermaidResult {
    const header = lines[0].trim();
    const dirToken = header.split(/\s+/)[1]?.toUpperCase() ?? 'TD';
    const dir: LayoutDirection =
        dirToken === 'LR' || dirToken === 'RL' ? 'LR' : 'TB';

    const nodes = new Map<string, ShapeElement>();
    const edges: ConnectorElement[] = [];
    const groups: { id: string; title: string }[] = [];
    const memberOf = new Map<string, { id: string; title: string }>();
    let skipped = 0;

    const getNode = (id: string, label?: string, shape?: FlowShapeType) => {
        let n = nodes.get(id);
        if (!n) {
            n = node(ctx, shape ?? 'rect', label ?? id);
            nodes.set(id, n);
        } else if (label !== undefined || shape) {
            const fresh = node(
                ctx,
                shape ?? n.shapeType,
                label ?? n.label ?? id,
            );
            n = { ...fresh, id: n.id };
            nodes.set(id, n);
        }
        if (groups.length && !memberOf.has(id))
            memberOf.set(id, groups[groups.length - 1]);
        return n;
    };

    const readNode = (s: string): [string, string] | null => {
        const m = s.match(/^\s*([\p{L}\p{N}_][\p{L}\p{N}_\-.]*)/u);
        if (!m) return null;
        const id = m[1];
        let rest = s.slice(m[0].length);
        let label: string | undefined;
        let shape: FlowShapeType | undefined;
        for (const [re, sh] of NODE_SHAPES) {
            const sm = rest.match(re);
            if (sm) {
                label = unquote(sm[1]);
                shape = sh;
                rest = rest.slice(sm[0].length);
                break;
            }
        }
        rest = rest.replace(/^:::[\w-]+/, '');
        getNode(id, label, shape);
        return [id, rest];
    };

    const readGroup = (s: string): [string[], string] | null => {
        const first = readNode(s);
        if (!first) return null;
        const ids = [first[0]];
        let rest = first[1];
        for (
            let amp = rest.match(/^\s*&\s*/);
            amp;
            amp = rest.match(/^\s*&\s*/)
        ) {
            const next = readNode(rest.slice(amp[0].length));
            if (!next) break;
            ids.push(next[0]);
            rest = next[1];
        }
        return [ids, rest];
    };

    for (const raw of lines.slice(1).flatMap((l) => l.split(';'))) {
        const line = raw.trim();
        if (!line) continue;
        if (/^(classDef|class|style|linkStyle|click|direction)\b/.test(line)) {
            skipped++;
            continue;
        }
        const sub = line.match(/^subgraph\s+(.+)$/);
        if (sub) {
            const def = sub[1].trim();
            const titled = def.match(/^([\w-]+)\s*\[(.*)\]$/);
            groups.push({
                id: newId('group'),
                title: unquote(titled ? titled[2] : def),
            });
            continue;
        }
        if (line === 'end') {
            groups.pop();
            continue;
        }

        let parsed = readGroup(line);
        if (!parsed) {
            skipped++;
            continue;
        }
        let [prev, rest] = parsed;
        while (rest.trim()) {
            const m = rest.match(EDGE_PLAIN) ?? rest.match(EDGE_TEXT);
            if (!m) {
                skipped++;
                break;
            }
            const op = EDGE_PLAIN.test(rest) ? m[2] : `${m[2]}${m[4]}`;
            const label = unquote(EDGE_PLAIN.test(rest) ? (m[3] ?? '') : m[3]);
            parsed = readGroup(rest.slice(m[0].length));
            if (!parsed) {
                skipped++;
                break;
            }
            const [next, after] = parsed;
            for (const a of prev)
                for (const b of next) {
                    edges.push(
                        link(nodes.get(a)!, nodes.get(b)!, {
                            label,
                            dashed: op.includes('.'),
                            thick: op.startsWith('='),
                            head: /[>ox]$/.test(op),
                        }),
                    );
                }
            prev = next;
            rest = after;
        }
    }

    if (nodes.size === 0)
        throw new MermaidError('No nodes found in this flowchart');
    const shapes = [...nodes.entries()].map(([id, n]) => {
        const g = memberOf.get(id);
        return g ? { ...n, groupId: g.id, groupLabel: g.title } : n;
    });
    return {
        kind: 'flowchart',
        elements: layout([...shapes, ...edges], dir),
        skipped,
    };
}

// ---- sequence ----

function parseSequence(lines: string[], ctx: Ctx): MermaidResult {
    const order: string[] = [];
    const names = new Map<string, string>();
    const msgs: { from: string; to: string; text: string; reply: boolean }[] =
        [];
    let skipped = 0;
    const see = (id: string, label?: string) => {
        if (!names.has(id)) {
            order.push(id);
            names.set(id, label ?? id);
        } else if (label) names.set(id, label);
    };
    for (const raw of lines.slice(1)) {
        const line = raw.trim();
        if (!line) continue;
        const p = line.match(
            /^(?:participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/,
        );
        if (p) {
            see(unquote(p[1]), p[2] ? unquote(p[2]) : undefined);
            continue;
        }
        const m = line.match(
            /^(.+?)\s*(--?>>|--?>|--?x|--?\))\s*[+-]?\s*(.+?)\s*:\s*(.*)$/,
        );
        if (m) {
            const from = unquote(m[1]);
            const to = unquote(m[3]);
            see(from);
            see(to);
            msgs.push({
                from,
                to,
                text: unquote(m[4]),
                reply: m[2].startsWith('--'),
            });
            continue;
        }
        skipped++; // notes, loops, alt/else/end, activate, autonumber...
    }
    if (order.length === 0)
        throw new MermaidError(
            'No participants found in this sequence diagram',
        );

    const W = 150,
        gap = 230,
        top = 100,
        row = 58;
    const H = top + Math.max(1, msgs.length) * row + 50;
    const lifelines = order.map((id, i) => ({
        ...node(ctx, 'lifeline', names.get(id)!),
        x: i * gap,
        y: 0,
        width: W,
        height: H,
    }));
    const cx = (id: string) => order.indexOf(id) * gap + W / 2;
    const arrows: ConnectorElement[] = msgs.map((msg, i) => {
        const y = top + i * row;
        const self = msg.from === msg.to;
        return {
            id: newId('arrow'),
            type: 'arrow',
            startPoint: { x: cx(msg.from), y },
            endPoint: {
                x: self ? cx(msg.from) + 70 : cx(msg.to),
                y: self ? y + 24 : y,
            },
            color: msg.reply ? SLATE : INK,
            strokeWidth: 2.5,
            style: self ? 'curved' : 'straight',
            label: msg.text || undefined,
            dashed: msg.reply || undefined,
        };
    });
    return { kind: 'sequence', elements: [...lifelines, ...arrows], skipped };
}

// ---- state ----

function parseState(lines: string[], ctx: Ctx): MermaidResult {
    const states = new Map<string, ShapeElement>();
    const edges: ConnectorElement[] = [];
    let dir: LayoutDirection = 'TB';
    let skipped = 0;
    const get = (id: string, label?: string) => {
        if (id === '[*]') return null;
        let s = states.get(id);
        if (!s || label) {
            const fresh = node(ctx, 'rounded-rect', label ?? s?.label ?? id);
            s = s ? { ...fresh, id: s.id } : fresh;
            states.set(id, s);
        }
        return s;
    };
    let start: ShapeElement | null = null;
    let end: ShapeElement | null = null;
    for (const raw of lines.slice(1)) {
        const line = raw.trim();
        if (
            !line ||
            line === '}' ||
            line.startsWith('note') ||
            line === 'end note'
        ) {
            if (line) skipped++;
            continue;
        }
        if (/^direction\s+(LR|RL)/.test(line)) {
            dir = 'LR';
            continue;
        }
        const alias = line.match(/^state\s+"([^"]+)"\s+as\s+(\S+)/);
        if (alias) {
            get(alias[2], alias[1]);
            continue;
        }
        const composite = line.match(/^state\s+(\S+)\s*\{?$/);
        if (composite) {
            get(composite[1]);
            continue;
        }
        const t = line.match(/^(\S+)\s*-->\s*(\S+)(?:\s*:\s*(.+))?$/);
        if (t) {
            let a: ShapeElement | null;
            let b: ShapeElement | null;
            if (t[1] === '[*]') {
                start ??= {
                    ...node(ctx, 'circle', ''),
                    width: 28,
                    height: 28,
                    color: INK,
                    fillColor: INK,
                };
                a = start;
            } else a = get(t[1]);
            if (t[2] === '[*]') {
                end ??= {
                    ...node(ctx, 'circle', ''),
                    width: 30,
                    height: 30,
                    color: INK,
                    fillColor: INK,
                };
                b = end;
            } else b = get(t[2]);
            edges.push(
                link(a!, b!, { label: t[3] ? unquote(t[3]) : undefined }),
            );
            continue;
        }
        const desc = line.match(/^(\S+)\s*:\s*(.+)$/);
        if (desc) {
            get(desc[1], unquote(desc[2]));
            continue;
        }
        skipped++;
    }
    if (states.size === 0)
        throw new MermaidError('No states found in this state diagram');
    const els = [
        ...(start ? [start] : []),
        ...states.values(),
        ...(end ? [end] : []),
        ...edges,
    ];
    return { kind: 'state', elements: layout(els, dir), skipped };
}

// ---- ER ----

const CARD: Record<string, string> = {
    '||': '1',
    '|o': '0..1',
    'o|': '0..1',
    '}|': '1..N',
    '|{': '1..N',
    '}o': '0..N',
    'o{': '0..N',
};

function parseEr(lines: string[], ctx: Ctx): MermaidResult {
    const entities = new Map<string, { title: string; attrs: string[] }>();
    const rels: { a: string; b: string; label: string; dashed: boolean }[] = [];
    let skipped = 0;
    let open: string | null = null;
    const see = (id: string, title?: string) => {
        if (!entities.has(id))
            entities.set(id, { title: title ?? id, attrs: [] });
        else if (title) entities.get(id)!.title = title;
    };
    for (const raw of lines.slice(1)) {
        const line = raw.trim();
        if (!line) continue;
        if (open) {
            if (line === '}') {
                open = null;
                continue;
            }
            const a = line.match(
                /^(\S+)\s+(\S+)(?:\s+((?:PK|FK|UK)(?:\s*,\s*(?:PK|FK|UK))*))?(?:\s+"([^"]*)")?/,
            );
            if (a)
                entities
                    .get(open)!
                    .attrs.push([a[2], a[1], a[3]].filter(Boolean).join('  '));
            continue;
        }
        const block = line.match(/^([\w-]+)(?:\["?([^"\]]+)"?\])?\s*\{$/);
        if (block) {
            see(block[1], block[2]);
            open = block[1];
            continue;
        }
        const r = line.match(
            /^([\w-]+)\s+([|}o]{1}[|o{}]{1})(--|\.\.)([|o{}]{1}[|}o{]{1})\s+([\w-]+)\s*:\s*(.+)$/,
        );
        if (r) {
            see(r[1]);
            see(r[5]);
            const left = CARD[r[2]] ?? '';
            const right = CARD[r[4]] ?? '';
            const rel = unquote(r[6]);
            rels.push({
                a: r[1],
                b: r[5],
                label: left && right ? `${rel} (${left} : ${right})` : rel,
                dashed: r[3] === '..',
            });
            continue;
        }
        if (/^[\w-]+$/.test(line)) {
            see(line);
            continue;
        }
        skipped++;
    }
    if (entities.size === 0)
        throw new MermaidError('No entities found in this ER diagram');
    const cards = new Map(
        [...entities].map(([id, e]) => [
            id,
            card(
                ctx,
                e.title,
                e.attrs.length ? e.attrs : ['(no fields)'],
                '#2563eb',
            ),
        ]),
    );
    const links = rels.map((r) =>
        link(cards.get(r.a)!, cards.get(r.b)!, {
            label: r.label,
            dashed: r.dashed,
        }),
    );
    // relationship labels ("places (1 : 0..N)") need wide gaps between the entity columns
    const widest = Math.max(
        0,
        ...rels.map((r) =>
            measureTextWidth(r.label.toUpperCase(), '500 11px monospace'),
        ),
    );
    return {
        kind: 'er',
        elements: layout([...cards.values(), ...links], 'LR', {
            layer: Math.max(150, widest + 60),
            node: 70,
        }),
        skipped,
    };
}

// ---- class ----

const CLASS_REL =
    /^([\w~<>,.-]+)\s*(?:"[^"]*"\s*)?(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|<--|-->|\.\.>|<\.\.|--|\.\.)\s*(?:"[^"]*"\s*)?([\w~<>,.-]+)\s*(?::\s*(.+))?$/;

function parseClass(lines: string[], ctx: Ctx): MermaidResult {
    const classes = new Map<string, { fields: string[]; methods: string[] }>();
    const rels: {
        from: string;
        to: string;
        label?: string;
        dashed?: boolean;
        up: boolean;
    }[] = [];
    let skipped = 0;
    let open: string | null = null;
    const clean = (n: string) => n.replace(/~([^~]*)~/g, '<$1>');
    const see = (id: string) => {
        if (!classes.has(id)) classes.set(id, { fields: [], methods: [] });
        return classes.get(id)!;
    };
    const member = (id: string, m: string) => {
        const c = see(id);
        const text = clean(m.trim());
        if (text) (text.includes('(') ? c.methods : c.fields).push(text);
    };
    for (const raw of lines.slice(1)) {
        const line = raw.trim();
        if (!line) continue;
        if (open) {
            if (line === '}') {
                open = null;
                continue;
            }
            member(open, line);
            continue;
        }
        const block = line.match(
            /^class\s+([\w~<>,.-]+)(?:\s*\[.*\])?\s*(\{)?\s*$/,
        );
        if (block) {
            see(block[1]);
            if (block[2]) open = block[1];
            continue;
        }
        const r = line.match(CLASS_REL);
        if (r) {
            const [, a, op, b, label] = r;
            see(a);
            see(b);
            // arrow from the specialised class to the general one; `up` keeps parents above children
            if (op === '<|--' || op === '<|..')
                rels.push({
                    from: b,
                    to: a,
                    label: label ?? (op === '<|--' ? 'extends' : 'implements'),
                    dashed: op === '<|..',
                    up: true,
                });
            else if (op === '--|>' || op === '..|>')
                rels.push({
                    from: a,
                    to: b,
                    label: label ?? (op === '--|>' ? 'extends' : 'implements'),
                    dashed: op === '..|>',
                    up: true,
                });
            else if (op === '<--' || op === '<..')
                rels.push({
                    from: b,
                    to: a,
                    label,
                    dashed: op === '<..',
                    up: false,
                });
            else
                rels.push({
                    from: a,
                    to: b,
                    label:
                        label ??
                        (op.includes('*')
                            ? 'composition'
                            : op.includes('o')
                              ? 'aggregation'
                              : undefined),
                    dashed: op.includes('.'),
                    up: false,
                });
            continue;
        }
        const m = line.match(/^([\w~<>,.-]+)\s*:\s*(.+)$/);
        if (m) {
            member(m[1], m[2]);
            continue;
        }
        skipped++;
    }
    if (classes.size === 0)
        throw new MermaidError('No classes found in this class diagram');
    const cards = new Map(
        [...classes].map(([id, c]) => {
            const bullets = [
                ...c.fields,
                ...(c.fields.length && c.methods.length ? ['---'] : []),
                ...c.methods,
            ];
            return [
                id,
                card(
                    ctx,
                    clean(id),
                    bullets.length ? bullets : [' '],
                    '#7c3aed',
                ),
            ];
        }),
    );
    // lay out with parents first (edge parent -> child), then draw arrows child -> parent
    const layoutLinks = rels.map((r) =>
        r.up
            ? link(cards.get(r.to)!, cards.get(r.from)!)
            : link(cards.get(r.from)!, cards.get(r.to)!),
    );
    const placed = layout([...cards.values(), ...layoutLinks], 'TB').filter(
        (el) => el.type !== 'arrow',
    );
    const finalLinks = rels.map((r) =>
        link(cards.get(r.from)!, cards.get(r.to)!, {
            label: r.label,
            dashed: r.dashed,
        }),
    );
    return {
        kind: 'class',
        elements: syncConnectorAttachments([...placed, ...finalLinks]),
        skipped,
    };
}

// ---- mindmap ----

function parseMindmap(lines: string[], ctx: Ctx): MermaidResult {
    const items: { depth: number; label: string }[] = [];
    let skipped = 0;
    for (const raw of lines.slice(1)) {
        if (!raw.trim()) continue;
        const t = raw.trim();
        if (/^::icon\(|^:::/.test(t)) {
            skipped++;
            continue;
        }
        const depth = raw.match(/^\s*/)![0].replace(/\t/g, '  ').length;
        const m = t.match(
            /^[\w-]*\s*(?:\(\((.*)\)\)|\(\[(.*)\]\)|\[(.*)\]|\((.*)\)|\{\{(.*)\}\}|\)\)(.*)\(\(|\)(.*)\()$/,
        );
        items.push({
            depth,
            label: unquote(
                m ? (m.slice(1).find((x) => x !== undefined) ?? t) : t,
            ),
        });
    }
    if (items.length === 0)
        throw new MermaidError('No topics found in this mindmap');
    return { kind: 'mindmap', elements: buildMindmap(items, ctx), skipped };
}

/** Mind map from depth-tagged topics: the first is the centre, each branch gets its own colour */
export function buildMindmap(
    items: { depth: number; label: string }[],
    ctx: Ctx,
): BoardElement[] {
    const root = {
        ...node(
            ctx,
            'circle',
            items[0].label,
            '#2563eb',
            'rgba(219, 234, 254, 0.8)',
        ),
    };
    const els: BoardElement[] = [root];
    const stack: { depth: number; el: ShapeElement; color: string }[] = [
        { depth: items[0].depth, el: root, color: '#2563eb' },
    ];
    let branch = 0;
    for (const it of items.slice(1)) {
        while (stack.length > 1 && stack[stack.length - 1].depth >= it.depth)
            stack.pop();
        const parent = stack[stack.length - 1];
        const color =
            parent.el === root
                ? BRANCH_COLORS[branch++ % BRANCH_COLORS.length]
                : parent.color;
        const n = node(ctx, 'rounded-rect', it.label, color);
        els.push(
            n,
            link(parent.el, n, { style: 'curved', head: false, color }),
        );
        stack.push({ depth: it.depth, el: n, color });
    }
    return layout(els, 'LR');
}

// ---- text flow: a quick plain-text format (not Mermaid) ----
//   Accounting -> Expend -> Accounting system (vendor)     chain; same name = same box
//   Order -> Email, Invoice, Ship   /   Email, SMS -> Done  one to many / many to one (quote a name to keep a comma)
//   Approved? -yes-> Pay vendor                            label on the arrow; "?" makes a decision
//   Invoice ..> Archive   /   Client <-> Server            dashed / two-way
//   # Heading, ## Sub, - bullet (indented)                 outline: each item links to its parent
//   (Start)  [(Database)]  [[Subprocess]]  {Decision}  ((Circle))  /Input/   optional shapes
//   direction LR | TB                                      layout (default: LR for chains, TB for outlines)

// leftmost of: " -label->", "<->", "..>" / "-.->", "->" / "-->" / "=>" / "→"
const FLOW_EDGE =
    /(\s+-([^<>\n-][^<>\n]*?)-+>|<-+>|\.{2,}>|-\.+->|-+>|=+>|→|⟶)/;
const OUTLINE_ITEM = /^(\s*)(?:(#{1,6})\s+|[-*+]\s+|\d+[.)]\s+)?(.*)$/;

const TEXT_SHAPES: [RegExp, FlowShapeType][] = [
    [/^\[\((.+)\)\]$/, 'cylinder'],
    [/^\[\[(.+)\]\]$/, 'subprocess'],
    [/^\(\((.+)\)\)$/, 'circle'],
    [/^\((.+)\)$/, 'pill'],
    [/^\{(.+)\}$/, 'diamond'],
    [/^\/(.+)\/$/, 'parallelogram'],
    [/^\[(.+)\]$/, 'rect'],
];

const hasFlowArrow = (line: string) => FLOW_EDGE.test(line);

/** "B, C, D" -> ["B", "C", "D"]; commas inside quotes or brackets stay ("Smith, John", (vendor, EU)) */
export function splitGroup(part: string): string[] {
    const out: string[] = [];
    let depth = 0,
        quote = '',
        cur = '';
    for (const ch of part) {
        if (quote) {
            if (ch === quote) quote = '';
            cur += ch;
            continue;
        }
        if (ch === '"' || ch === "'") {
            quote = ch;
            cur += ch;
            continue;
        }
        if ('([{'.includes(ch)) depth++;
        if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
        if (ch === ',' && depth === 0) {
            out.push(cur);
            cur = '';
            continue;
        }
        cur += ch;
    }
    out.push(cur);
    return out;
}
const isComment = (t: string) => t.startsWith('//') || t.startsWith('%%');

/** True when `text` is the plain-text flow format (an arrow chain or an indented / heading outline) */
export function detectTextFlow(text: string): boolean {
    if (detectMermaid(text)) return false;
    const lines = text
        .replace(/\r/g, '')
        .split('\n')
        .map((l) => l.replace(/\s+$/, ''))
        .filter((l) => l.trim() && !isComment(l.trim()));
    if (!lines.length) return false;
    if (lines.some(hasFlowArrow)) return true;
    // an outline needs structure: headings, or bullets with at least two levels
    const items = lines.map((l) => l.match(OUTLINE_ITEM)!);
    const headings = items.filter((m) => m[2]).length;
    const bulletDepths = new Set(
        items
            .filter((m) => /^\s*([-*+]|\d+[.)])\s/.test(m[0]))
            .map((m) => m[1].replace(/\t/g, '  ').length),
    );
    return (headings >= 1 && lines.length >= 2) || bulletDepths.size >= 2;
}

/** Pasted on the board: only the arrow form converts (bullets alone are usually just text) */
export const looksLikeFlowPaste = (text: string): boolean => {
    if (detectMermaid(text)) return false;
    const lines = text
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !isComment(l));
    return lines.length > 0 && lines.length <= 200 && lines.every(hasFlowArrow);
};

function parseTextFlow(text: string, ctx: Ctx): MermaidResult {
    const nodes = new Map<string, ShapeElement>();
    const els: BoardElement[] = [];
    const seenEdges = new Set<string>();
    let dir: LayoutDirection | null = null;
    let outline = false;
    let skipped = 0;

    const getNode = (raw: string): ShapeElement | null => {
        let label = raw
            .trim()
            .replace(/^["'`](.*)["'`]$/, '$1')
            .replace(/\\n/g, '\n');
        if (!label) return null;
        let shapeType: FlowShapeType = 'rounded-rect';
        for (const [re, t] of TEXT_SHAPES) {
            const m = label.match(re);
            if (m) {
                shapeType = t;
                label = m[1].trim();
                break;
            }
        }
        if (shapeType === 'rounded-rect' && label.endsWith('?'))
            shapeType = 'diamond';
        const key = label.toLowerCase().replace(/\s+/g, ' ');
        let n = nodes.get(key);
        if (!n) {
            n = node(
                ctx,
                shapeType,
                label,
                shapeType === 'diamond'
                    ? '#d97706'
                    : shapeType === 'pill'
                      ? '#059669'
                      : INK,
            );
            nodes.set(key, n);
            els.push(n);
        }
        return n;
    };
    const connect = (
        a: ShapeElement,
        b: ShapeElement,
        kind: { label?: string; dashed?: boolean; twoWay?: boolean } = {},
    ) => {
        const k = `${a.id}>${b.id}>${kind.label ?? ''}`;
        if (a === b || seenEdges.has(k)) return;
        seenEdges.add(k);
        const l = link(a, b, { label: kind.label, dashed: kind.dashed });
        els.push(kind.twoWay ? { ...l, startHead: 'arrow' } : l);
    };

    /** "A -> B, C -yes-> D": creates/links the nodes (commas fan out / in), returns the first and last group */
    const chain = (
        line: string,
    ): { first: ShapeElement[]; last: ShapeElement[] } | null => {
        let rest = line;
        let prev: ShapeElement[] | null = null;
        let first: ShapeElement[] | null = null;
        let pending: {
            label?: string;
            dashed?: boolean;
            twoWay?: boolean;
        } | null = null;
        while (rest.length) {
            const m = rest.match(FLOW_EDGE);
            const part = m ? rest.slice(0, m.index) : rest;
            const group = splitGroup(part)
                .map(getNode)
                .filter((n): n is ShapeElement => !!n);
            if (group.length) {
                if (prev && pending)
                    for (const a of prev)
                        for (const b of group) connect(a, b, pending);
                first ??= group;
                prev = group;
            }
            if (!m) break;
            const tok = m[1];
            pending = {
                label: m[2]?.trim() || undefined,
                dashed: /^\.{2,}>$|^-\.+->$/.test(tok.trim()) || undefined,
                twoWay: /^<-+>$/.test(tok.trim()) || undefined,
            };
            rest = rest.slice(m.index! + tok.length);
        }
        return first && prev ? { first, last: prev } : null;
    };

    const stack: { depth: number; last: ShapeElement[] }[] = [];
    let headingDepth = 0;
    for (const raw of text.replace(/\r/g, '').split('\n')) {
        const t = raw.trim();
        if (!t || isComment(t) || t.startsWith('```')) continue;
        const d = t.match(
            /^(?:direction|dir)\s*:?\s*(LR|RL|TB|TD|BT|right|down)\b/i,
        );
        if (d) {
            dir = /^(LR|RL|right)$/i.test(d[1]) ? 'LR' : 'TB';
            continue;
        }
        const m = raw.replace(/\t/g, '  ').match(OUTLINE_ITEM)!;
        const [, indent, hashes, body] = m;
        const isBullet = /^\s*([-*+]|\d+[.)])\s/.test(m[0]);
        if (!hashes && !isBullet && !indent.length && hasFlowArrow(body)) {
            // a top-level arrow line stands alone
            if (!chain(body)) skipped++;
            continue;
        }
        outline = true;
        const depth = hashes
            ? hashes.length - 1
            : headingDepth +
              Math.floor(indent.length / 2) +
              (isBullet || indent.length ? 1 : 0);
        if (hashes) headingDepth = hashes.length;
        const c = chain(body);
        if (!c) {
            skipped++;
            continue;
        }
        while (stack.length && stack[stack.length - 1].depth >= depth)
            stack.pop();
        if (stack.length)
            for (const a of stack[stack.length - 1].last)
                for (const b of c.first) connect(a, b);
        stack.push({ depth, last: c.last });
    }

    if (!nodes.size)
        throw new MermaidError(
            'Nothing to draw: write steps like "Order -> Pay -> Ship"',
        );
    return {
        kind: 'text',
        elements: layout(els, dir ?? (outline ? 'TB' : 'LR'), { layer: 110 }),
        skipped,
    };
}

/** Text from the dialog or a paste: Mermaid when it has a Mermaid header, else the plain text flow */
export function parseDiagramText(
    text: string,
    font: FontFamily,
): MermaidResult {
    if (detectMermaid(text)) return parseMermaid(text, font);
    const ctx: Ctx = { font, hand: isHandFont(font) };
    return parseTextFlow(text, ctx);
}

/** Parse Mermaid text into laid-out Flowboard elements (positions start near 0,0). */
export function parseMermaid(text: string, font: FontFamily): MermaidResult {
    const lines = cleanLines(text).filter((l) => l.trim());
    const kind = detectMermaid(text);
    if (!kind)
        throw new MermaidError(
            'Not a supported Mermaid diagram (flowchart, sequence, state, ER, class or mindmap)',
        );
    const ctx: Ctx = { font, hand: isHandFont(font) };
    const result = {
        flowchart: parseFlowchart,
        sequence: parseSequence,
        state: parseState,
        er: parseEr,
        class: parseClass,
        mindmap: parseMindmap,
    }[kind](lines, ctx);
    // every anchorable element needs a size before the caller places it
    if (!result.elements.some((el) => getAnchorableBounds(el)))
        throw new MermaidError('Nothing to draw in this diagram');
    return result;
}
