// Text diagram tool: plain-text formats besides the flow (A -> B). Each mode turns easy-to-type text into
// laid-out elements: mind map, database tables, sticky notes and page layout (wireframe) ideas.
import type {
    BoardElement,
    ConnectorElement,
    FlowShapeType,
    FontFamily,
    ShapeElement,
    TextElement,
} from '../types/board';
import { isHandFont } from './fonts';
import { newId } from './id';
import { measureTextWidth } from './geometry';
import {
    buildMindmap,
    card,
    layout,
    link,
    MermaidError,
    parseDiagramText,
    splitGroup,
    type Ctx,
    type MermaidResult,
} from './mermaid';

export type TextDiagramMode =
    | 'flow'
    | 'mindmap'
    | 'tables'
    | 'notes'
    | 'layout'
    | 'mobile';

export interface TextModeInfo {
    id: TextDiagramMode;
    label: string;
    /** one line for the toolbar menu */
    hint: string;
    placeholder: string;
    /** shown under the input: [example, what it does] */
    tips: [string, string][];
    /** Help panel: how to write it, one rule per line ("code — meaning") */
    help: [string, string][];
}

export const TEXT_MODES: TextModeInfo[] = [
    {
        id: 'flow',
        label: 'Flow',
        hint: 'Steps and arrows: A -> B -> C',
        placeholder:
            'Accounting -> Expend -> Vendor system\nExpend -> Payroll, Travel, Office',
        tips: [
            ['A -> B', 'step'],
            ['A -> B, C', 'split'],
            ['B, C -> D', 'join'],
            ['A -yes-> B', 'label'],
            ['Done?', 'decision'],
        ],
        help: [
            ['A -> B -> C', 'steps in a chain'],
            ['A -> B, C, D', 'one to many (split)'],
            ['B, C -> D', 'many to one (join)'],
            ['A -yes-> B', 'text on the arrow'],
            ['A ..> B', 'dashed arrow'],
            ['A <-> B', 'two-way arrow'],
            ['Approved?', 'ends with ? → decision'],
            [
                '(Start)  [(DB)]  [[Sub]]  {Check}',
                'pill, database, subprocess, diamond',
            ],
            [
                '# Heading / - bullet',
                'outline: each item links from its parent',
            ],
            ['direction TB', 'top to bottom (default left to right)'],
            ['"Smith, John"', 'quotes keep a comma in a name'],
            ['flowchart LR …', 'Mermaid works too'],
        ],
    },
    {
        id: 'mindmap',
        label: 'Mind map',
        hint: 'A centre topic with indented branches',
        placeholder:
            'Product launch\n  Marketing\n    Ads, Social\n  Product\n    Beta\n    Docs',
        tips: [
            ['Topic', 'centre'],
            ['  Branch', 'indent'],
            ['    Leaf', 'deeper'],
            ['A, B', 'siblings'],
        ],
        help: [
            ['Topic', 'first line is the centre'],
            ['  Branch', 'indent 2 spaces for each level'],
            ['    Leaf', 'indent more to go deeper'],
            ['  A, B, C', 'commas make siblings'],
            ['- item', 'bullets work too'],
        ],
    },
    {
        id: 'tables',
        label: 'Tables',
        hint: 'Database tables and their links',
        placeholder:
            'User: id, name, email\nOrder: id, user_id, total\nUser 1-* Order: places',
        tips: [
            ['User: id, name', 'table'],
            ['  email', 'field'],
            ['A 1-* B', 'one to many'],
            ['A 1-1 B: has', 'label'],
        ],
        help: [
            ['User: id, name, email', 'a table with its fields'],
            ['Order', 'a table name on its own line…'],
            ['  total', '…then its fields, indented'],
            ['User 1-* Order', 'one to many (ends show 1 and *)'],
            ['User 1-1 Profile: has', 'label after the colon'],
            ['A *-* B', 'many to many'],
            ['A .. B', 'dashed link'],
            ['A -> B', 'plain arrow, no ends'],
        ],
    },
    {
        id: 'notes',
        label: 'Notes',
        hint: 'A sticky note per line, grouped',
        placeholder:
            '# Ideas\nFaster checkout\nDark mode\n# Risks\nScope creep',
        tips: [
            ['Any line', 'sticky'],
            ['# Group', 'column'],
            ['- item', 'also sticky'],
        ],
        help: [
            ['Any line', 'becomes a sticky note'],
            ['# Group', 'starts a new coloured column'],
            ['- item', 'bullets work too'],
            ['Long text', 'wraps onto the note by itself'],
        ],
    },
    {
        id: 'layout',
        label: 'Web layout',
        hint: 'Web page: header, sidebar, content, footer',
        placeholder:
            'Header (sticky): Logo, Products, Pricing, Search, Sign in, Profile\nSidebar (left): Dashboard, Orders, Customers, Settings\nContent\n  Stats: Revenue, Orders, Users\n  Chart: Sales\n  Table: Order, Customer, Status, Date\n  Form: Name, Email, Save\nFooter: Help, Privacy, © 2026',
        tips: [
            ['Header (sticky): Logo, Search', 'top bar'],
            ['Sidebar (left): A, B', 'side nav'],
            ['  Map · Table · Chart · Form', 'blocks'],
            ['Footer: Help', 'footer'],
        ],
        help: [
            [
                'Header (sticky): Logo, Search, Sign in, Profile',
                'Logo → brand, Search → search box, Sign in → button, Profile → avatar, others → links',
            ],
            [
                'Sidebar (left): Dashboard, Orders',
                'side navigation; (right) puts it on the right',
            ],
            ['Content', 'then indent the blocks under it'],
            [
                '  Table: Name, Status',
                'items after : fill the block (columns, fields, plans…)',
            ],
            ['  Map: Deliveries', 'one item becomes the title'],
            ['  + chips below', 'add any block: Hero, Pricing, Chat, Login…'],
            ['Footer: Help, Privacy', 'links in the footer'],
        ],
    },
    {
        id: 'mobile',
        label: 'Mobile layout',
        hint: 'Phone screen: top bar, content, bottom tabs',
        placeholder:
            'Top bar: Back, Orders, Search\nSearch\nTabs: All, Active, Done\nList: Order #1024, Order #1023, Order #1022\nMap: Courier\nFAB\nTabs (bottom): Home, Orders, Cart, Profile',
        tips: [
            ['Top bar: Back, Title', 'app bar'],
            ['  List · Cards · Form', 'blocks'],
            ['FAB', 'add button'],
            ['Tabs (bottom): A, B', 'tab bar'],
        ],
        help: [
            [
                'Top bar: Back, Title, Search',
                'Back / Menu / Close become ‹ ≡ ✕, then the title, then actions',
            ],
            ['List: A, B, C', 'blocks stack down the screen'],
            ['  + chips below', 'add any block: Cart, Chat, Settings…'],
            ['FAB', 'floating + button'],
            ['Bottom sheet: Share, Delete', 'menu sliding up from the bottom'],
            [
                'Tabs (bottom): Home, Cart, Profile',
                'tab bar; the first is active',
            ],
        ],
    },
];

export const getTextMode = (id: string | null | undefined) =>
    TEXT_MODES.find((m) => m.id === id) ?? TEXT_MODES[0];
export const isTextDiagramMode = (v: unknown): v is TextDiagramMode =>
    TEXT_MODES.some((m) => m.id === v);

/** Parse text in the given mode (flow also reads Mermaid). Positions start near 0,0. */
export function parseTextDiagram(
    text: string,
    font: FontFamily,
    mode: TextDiagramMode,
): MermaidResult {
    if (mode === 'flow') return parseDiagramText(text, font);
    const ctx: Ctx = { font, hand: isHandFont(font) };
    const lines = text
        .replace(/\r/g, '')
        .split('\n')
        .filter((l) => l.trim() && !/^\s*(\/\/|%%)/.test(l));
    if (!lines.length) throw new MermaidError('Type something first');
    const elements = {
        mindmap: mindmap,
        tables: tables,
        notes: notes,
        layout: webLayout,
        mobile: mobileLayout,
    }[mode](lines, ctx);
    return { kind: 'text', elements, skipped: 0 };
}

// ---- shared bits ----

const indentOf = (line: string) =>
    line.replace(/\t/g, '  ').match(/^\s*/)![0].length;
const stripBullet = (t: string) => t.trim().replace(/^([-*+]|\d+[.)])\s+/, '');
const isBulleted = (t: string) => /^\s*([-*+]|\d+[.)])\s+/.test(t);

// ---- mind map: first line is the centre, indentation nests, commas make siblings ----

function mindmap(lines: string[], ctx: Ctx): BoardElement[] {
    const items: { depth: number; label: string }[] = [];
    for (const line of lines) {
        const depth = indentOf(line) + (isBulleted(line) ? 1 : 0);
        for (const part of splitGroup(stripBullet(line)))
            if (part.trim()) items.push({ depth, label: part.trim() });
    }
    if (!items.length) throw new MermaidError('Start with a centre topic');
    return buildMindmap(items, ctx);
}

// ---- database tables: "User: id, name" or a name with indented fields; "A 1-* B: label" relations ----

const CARD_TOKEN = '(?:[01*nNmM](?:\\.\\.[01*nNmM])?)';
const REL = new RegExp(
    `^(.+?)\\s+(${CARD_TOKEN})?(-{1,2}>?|\\.{2}>?)(${CARD_TOKEN})?\\s+(.+?)(?:\\s*:\\s*(.+))?$`,
);
const cardLabel = (c?: string) => (!c ? undefined : c.replace(/[nNmM]/g, '*'));

function tables(lines: string[], ctx: Ctx): BoardElement[] {
    const defs = new Map<string, { title: string; fields: string[] }>();
    const rels: {
        a: string;
        b: string;
        from?: string;
        to?: string;
        label?: string;
        dashed: boolean;
    }[] = [];
    const see = (name: string) => {
        const key = name.trim().toLowerCase();
        if (!defs.has(key)) defs.set(key, { title: name.trim(), fields: [] });
        return defs.get(key)!;
    };
    let open: { title: string; fields: string[] } | null = null;
    for (const raw of lines) {
        const t = raw.trim();
        if (t === '}') {
            open = null;
            continue;
        }
        // indented (or bulleted) lines under a table are its fields
        if (open && (indentOf(raw) > 0 || isBulleted(raw)) && !REL.test(t)) {
            for (const f of splitGroup(stripBullet(t)))
                if (f.trim()) open.fields.push(f.trim());
            continue;
        }
        open = null;
        // a relation unless the colon comes first ("User: id, name" is a table)
        const m = t.match(REL);
        const colon = t.indexOf(':');
        if (m && (colon < 0 || colon > m[1].length)) {
            see(m[1]);
            see(m[5]);
            rels.push({
                a: m[1].trim().toLowerCase(),
                b: m[5].trim().toLowerCase(),
                from: cardLabel(m[2]),
                to: cardLabel(m[4]),
                label: m[6]?.trim(),
                dashed: m[3].startsWith('.'),
            });
            continue;
        }
        const def = t.match(/^([^:{]+?)\s*(?::\s*(.*)|\{\s*)?$/);
        if (def) {
            const tbl = see(def[1]);
            if (def[2] !== undefined)
                for (const f of splitGroup(def[2]))
                    if (f.trim()) tbl.fields.push(f.trim());
            open = tbl;
        }
    }
    if (!defs.size)
        throw new MermaidError('Write a table like "User: id, name, email"');
    const cards = new Map(
        [...defs].map(([k, d]) => [
            k,
            card(
                ctx,
                d.title,
                d.fields.length
                    ? d.fields.map((f) => `- ${f}`)
                    : ['(no fields)'],
                '#2563eb',
            ),
        ]),
    );
    const links: ConnectorElement[] = rels.map((r) => ({
        ...link(cards.get(r.a)!, cards.get(r.b)!, {
            label: r.label,
            dashed: r.dashed,
            head: !(r.from || r.to),
        }),
        startLabel: r.from,
        endLabel: r.to,
    }));
    const widest = Math.max(
        0,
        ...rels.map((r) =>
            measureTextWidth(r.label ?? '', '600 13px sans-serif'),
        ),
    );
    return layout([...cards.values(), ...links], 'LR', {
        layer: Math.max(140, widest + 80),
        node: 60,
    });
}

// ---- sticky notes: one note per line, "# Group" starts a column ----

const NOTE_COLORS: [string, string][] = [
    ['#ca8a04', '#fef9c3'],
    ['#16a34a', '#dcfce7'],
    ['#2563eb', '#dbeafe'],
    ['#db2777', '#fce7f3'],
    ['#ea580c', '#ffedd5'],
    ['#7c3aed', '#ede9fe'],
];

/** Break a note into short lines so it fits the sticky */
function wrap(text: string, max = 16): string {
    const out: string[] = [];
    let cur = '';
    for (const w of text.split(/\s+/)) {
        if (cur && (cur + ' ' + w).length > max) {
            out.push(cur);
            cur = w;
        } else cur = cur ? `${cur} ${w}` : w;
    }
    if (cur) out.push(cur);
    return out.slice(0, 5).join('\n');
}

function notes(lines: string[], ctx: Ctx): BoardElement[] {
    const groups: { title?: string; items: string[] }[] = [];
    for (const raw of lines) {
        const h = raw.trim().match(/^#{1,6}\s+(.*)$/);
        if (h) {
            groups.push({ title: h[1].trim(), items: [] });
            continue;
        }
        if (!groups.length) groups.push({ items: [] });
        groups[groups.length - 1].items.push(stripBullet(raw));
    }
    const S = 150,
        GAP = 20;
    const perRow = groups.length > 1 ? 2 : 4;
    const out: BoardElement[] = [];
    let x = 0;
    groups.forEach((g, gi) => {
        const [stroke, fill] = NOTE_COLORS[gi % NOTE_COLORS.length];
        const top = g.title ? 50 : 0;
        if (g.title)
            out.push(
                textEl(ctx, g.title, x, 30, ctx.hand ? 28 : 20, stroke, true),
            );
        g.items.forEach((it, i) => {
            const nx = x + (i % perRow) * (S + GAP),
                ny = top + Math.floor(i / perRow) * (S + GAP);
            out.push(
                box(
                    ctx,
                    wrap(it),
                    nx,
                    ny,
                    S,
                    S,
                    '#334155',
                    fill,
                    'sticky-note',
                    ctx.hand ? 20 : 14,
                ),
            );
        });
        x += Math.min(perRow, Math.max(1, g.items.length)) * (S + GAP) + 40;
    });
    return out;
}

// ---- page layouts (wireframes): web page and mobile screen ----

type Comp =
    | 'map'
    | 'table'
    | 'form'
    | 'chart'
    | 'line'
    | 'pie'
    | 'list'
    | 'cards'
    | 'stats'
    | 'image'
    | 'search'
    | 'tabs'
    | 'buttons'
    | 'text'
    | 'calendar'
    | 'video'
    | 'fab'
    | 'hero'
    | 'pricing'
    | 'profile'
    | 'steps'
    | 'progress'
    | 'settings'
    | 'checklist'
    | 'select'
    | 'breadcrumb'
    | 'pagination'
    | 'alert'
    | 'modal'
    | 'chat'
    | 'comments'
    | 'timeline'
    | 'kanban'
    | 'faq'
    | 'features'
    | 'upload'
    | 'team'
    | 'product'
    | 'cart'
    | 'login'
    | 'empty'
    | 'divider'
    | 'chips'
    | 'carousel'
    | 'sheet'
    | 'box';

// first match wins: specific names before general ones ("line chart" before "chart", "product" before "products")
const COMP_RE: [RegExp, Comp][] = [
    [/^map/i, 'map'],
    [/^(table|grid|data ?table)/i, 'table'],
    [/^(log ?in|sign ?in)\b/i, 'login'],
    [/^(form|sign ?up|contact|register)/i, 'form'],
    [/^(line ?chart|line|trend)\b/i, 'line'],
    [/^(pie|donut)/i, 'pie'],
    [/^(chart|graph|analytics|bar ?chart)/i, 'chart'],
    [/^(chat|messages|conversation)/i, 'chat'],
    [/^comments?/i, 'comments'],
    [/^(timeline|history|activity|tracking)/i, 'timeline'],
    [/^(list|feed|inbox|results)/i, 'list'],
    [/^(product|item detail|detail)\b(?!s)/i, 'product'],
    [/^(cards?|products|gallery|grid view)/i, 'cards'],
    [/^(stats|kpis?|metrics|numbers)/i, 'stats'],
    [/^hero/i, 'hero'],
    [/^(image|banner image|photo|cover)/i, 'image'],
    [/^search/i, 'search'],
    [/^tabs?\b(?!.*bottom)/i, 'tabs'],
    [/^(buttons?|actions?|cta)/i, 'buttons'],
    [/^(text|paragraph|description|about)/i, 'text'],
    [/^(calendar|schedule)/i, 'calendar'],
    [/^video/i, 'video'],
    [/^(fab|floating)/i, 'fab'],
    [/^(pricing|plans?)/i, 'pricing'],
    [/^(profile|user card|account)/i, 'profile'],
    [/^(steps|stepper|wizard)/i, 'steps'],
    [/^progress/i, 'progress'],
    [/^(settings|toggles?|preferences|switch)/i, 'settings'],
    [/^(checklist|todo|to-do|tasks|checkbox)/i, 'checklist'],
    [/^(select|dropdown|picker)/i, 'select'],
    [/^(breadcrumbs?)/i, 'breadcrumb'],
    [/^(pagination|pager|pages)/i, 'pagination'],
    [/^(alert|banner|notification|toast|warning|error|success)/i, 'alert'],
    [/^(modal|dialog|popup|confirm)/i, 'modal'],
    [/^(kanban|board|columns)/i, 'kanban'],
    [/^(faq|accordion|questions)/i, 'faq'],
    [/^(features?|benefits)/i, 'features'],
    [/^(upload|dropzone|attach)/i, 'upload'],
    [/^(team|members|avatars|people)/i, 'team'],
    [/^(cart|basket|order summary|summary|checkout)/i, 'cart'],
    [/^(empty|empty state|no results)/i, 'empty'],
    [/^(divider|separator|or)\b/i, 'divider'],
    [/^(chips|filters?|tags|categories)/i, 'chips'],
    [/^(carousel|slider|slides)/i, 'carousel'],
    [/^(bottom ?sheet|sheet|action ?sheet|menu sheet)/i, 'sheet'],
];

/** Blocks for the chip row in the layout box: name and a line to start from */
export const LAYOUT_BLOCKS: { name: string; line: string }[] = [
    { name: 'Hero', line: 'Hero: Plan your week in minutes, Get started' },
    { name: 'Stats', line: 'Stats: Revenue, Orders, Users' },
    { name: 'Chart', line: 'Chart: Sales' },
    { name: 'Line chart', line: 'Line chart: Visitors' },
    { name: 'Pie', line: 'Pie: Direct, Search, Social' },
    { name: 'Table', line: 'Table: Name, Status, Date' },
    { name: 'List', line: 'List: First, Second, Third' },
    { name: 'Cards', line: 'Cards: One, Two, Three' },
    { name: 'Form', line: 'Form: Name, Email, Save' },
    { name: 'Login', line: 'Login' },
    { name: 'Select', line: 'Select: Country, Language' },
    { name: 'Search', line: 'Search' },
    { name: 'Tabs', line: 'Tabs: Overview, Details, History' },
    { name: 'Chips', line: 'Chips: All, New, Sale' },
    { name: 'Buttons', line: 'Buttons: Save, Cancel' },
    { name: 'Map', line: 'Map: Deliveries' },
    { name: 'Calendar', line: 'Calendar' },
    { name: 'Timeline', line: 'Timeline: Ordered, Packed, Shipped, Delivered' },
    { name: 'Steps', line: 'Steps: Cart, Shipping, Payment, Done' },
    { name: 'Progress', line: 'Progress: Storage, Bandwidth' },
    { name: 'Settings', line: 'Settings: Notifications, Dark mode' },
    { name: 'Checklist', line: 'Checklist: Design, Build, Ship' },
    { name: 'Chat', line: 'Chat: Hi!, Hello, how can I help?' },
    { name: 'Comments', line: 'Comments: Sam, Jordan' },
    { name: 'Profile', line: 'Profile: Alex Morgan, Designer' },
    { name: 'Team', line: 'Team: Ana, Ben, Chen, Dee' },
    { name: 'Pricing', line: 'Pricing: Basic, Pro, Team' },
    { name: 'Features', line: 'Features: Fast, Secure, Reliable' },
    { name: 'FAQ', line: 'FAQ: How do I start?, Can I cancel?' },
    { name: 'Product', line: 'Product: Everyday Sneaker' },
    { name: 'Cart', line: 'Cart: Sneaker, Socks' },
    { name: 'Kanban', line: 'Kanban: To do, Doing, Done' },
    { name: 'Carousel', line: 'Carousel: Summer sale, New in' },
    { name: 'Image', line: 'Image: Cover' },
    { name: 'Video', line: 'Video: Intro' },
    { name: 'Upload', line: 'Upload' },
    { name: 'Alert', line: 'Alert: Your changes were saved' },
    { name: 'Modal', line: 'Modal: Delete this item?, Delete' },
    { name: 'Empty', line: 'Empty: No orders yet, Create order' },
    { name: 'Breadcrumb', line: 'Breadcrumb: Home, Shop, Shoes' },
    { name: 'Pagination', line: 'Pagination' },
    { name: 'Text', line: 'Text: About us' },
    { name: 'Divider', line: 'Divider' },
    { name: 'Bottom sheet', line: 'Bottom sheet: Share, Duplicate, Delete' },
    { name: 'FAB', line: 'FAB' },
];

interface Item {
    name: string;
    subs: string[];
    children: Item[];
    depth: number;
}

// wireframe palette: light borders, soft surfaces, one accent
const UI_FONT: FontFamily = 'Inter';
const C = {
    border: '#e2e8f0',
    line: '#cbd5e1',
    muted: '#94a3b8',
    text: '#475569',
    strong: '#0f172a',
    soft: '#f8fafc',
    tint: '#f1f5f9',
    blue: '#2563eb',
    blueSoft: '#eff6ff',
    blueLine: '#bfdbfe',
    white: '#ffffff',
};

function textEl(
    ctx: Ctx,
    t: string,
    x: number,
    y: number,
    size: number,
    color: string = C.text,
    heading = false,
    font?: FontFamily,
): TextElement {
    return {
        id: newId('text'),
        type: 'text',
        x: Math.round(x),
        y: Math.round(y),
        text: t,
        fontSize: size,
        color,
        fontFamily: font ?? ctx.font,
        isHeading: heading,
    };
}
function box(
    ctx: Ctx,
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string = C.muted,
    fill: string = C.white,
    shapeType: FlowShapeType = 'rect',
    fontSize?: number,
    font?: FontFamily,
): ShapeElement {
    return {
        id: newId('shape'),
        type: 'shape',
        shapeType,
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(w),
        height: Math.round(h),
        color,
        fillColor: fill,
        strokeWidth: 1.2,
        label,
        fontFamily: font ?? ctx.font,
        fontSize: fontSize ?? (ctx.hand ? 18 : 13),
    };
}
function rule(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string = C.border,
    width = 1.2,
    dashed = false,
): ConnectorElement {
    return {
        id: newId('arrow'),
        type: 'arrow',
        startPoint: { x: x1, y: y1 },
        endPoint: { x: x2, y: y2 },
        color,
        strokeWidth: width,
        style: 'straight',
        showArrowheads: false,
        dashed: dashed || undefined,
    };
}

/** Wireframe drawing kit: everything in a clean sans face, labels as text over unlabelled shapes */
function kit(ctx: Ctx, out: BoardElement[]) {
    const ui: Ctx = { ...ctx, font: UI_FONT, hand: false };
    const width = (t: string, size: number, bold = false) =>
        measureTextWidth(t, `${bold ? 700 : 600} ${size}px Inter, sans-serif`);
    const k = {
        text: (
            t: string,
            x: number,
            y: number,
            size = 13,
            color: string = C.text,
            bold = false,
        ) => {
            out.push(textEl(ui, t, x, y, size, color, bold));
        },
        /** text centred on x */
        centred: (
            t: string,
            cx: number,
            y: number,
            size = 13,
            color: string = C.text,
            bold = false,
        ) => {
            out.push(
                textEl(
                    ui,
                    t,
                    cx - width(t, size, bold) / 2,
                    y,
                    size,
                    color,
                    bold,
                ),
            );
        },
        rect: (
            x: number,
            y: number,
            w: number,
            h: number,
            fill: string = C.white,
            stroke: string = C.border,
            shape: FlowShapeType = 'rect',
        ) => {
            out.push(box(ui, '', x, y, w, h, stroke, fill, shape));
        },
        card: (x: number, y: number, w: number, h: number) => {
            out.push(
                box(ui, '', x, y, w, h, C.border, C.white, 'rounded-rect'),
            );
        },
        line: (
            x1: number,
            y1: number,
            x2: number,
            y2: number,
            color: string = C.border,
            w = 1.2,
            dashed = false,
        ) => {
            out.push(rule(x1, y1, x2, y2, color, w, dashed));
        },
        /** grey placeholder bar standing in for text */
        bar: (
            x: number,
            y: number,
            w: number,
            color: string = C.border,
            thick = 7,
        ) => {
            out.push(rule(x, y, x + w, y, color, thick));
        },
        button: (t: string, x: number, y: number, primary = true, h = 36) => {
            const w = Math.max(84, width(t, 13, true) + 36);
            out.push(
                box(
                    ui,
                    '',
                    x,
                    y,
                    w,
                    h,
                    primary ? C.blue : C.line,
                    primary ? C.blue : C.white,
                    'pill',
                ),
            );
            k.centred(
                t,
                x + w / 2,
                y + h / 2 + 5,
                13,
                primary ? C.white : C.text,
                true,
            );
            return w;
        },
        input: (
            placeholder: string,
            x: number,
            y: number,
            w: number,
            h = 38,
            pill = false,
        ) => {
            out.push(
                box(
                    ui,
                    '',
                    x,
                    y,
                    w,
                    h,
                    C.line,
                    C.white,
                    pill ? 'pill' : 'rounded-rect',
                ),
            );
            k.text(
                placeholder,
                x + (pill ? 18 : 12),
                y + h / 2 + 5,
                13,
                C.muted,
            );
        },
        avatar: (x: number, y: number, d: number, fill: string = C.tint) => {
            out.push(box(ui, '', x, y, d, d, C.line, fill, 'circle'));
        },
        icon: (x: number, y: number, s = 16, color: string = C.muted) => {
            out.push(box(ui, '', x, y, s, s, color, C.white, 'rounded-rect'));
        },
        width,
    };
    return k;
}

const ISBUTTON =
    /^(submit|save|send|sign ?in|log ?in|sign ?up|continue|next|cancel|apply|buy|pay|register|update|delete|get started|try|book|order now|checkout|add)\b/i;

/** Draw one content block at (x, y), `w` wide; returns its height. `compact` for phones. */
function component(
    ctx: Ctx,
    it: Item,
    x: number,
    y: number,
    w: number,
    out: BoardElement[],
    compact: boolean,
): number {
    const k = kit(ctx, out);
    const kind = COMP_RE.find(([re]) => re.test(it.name))?.[1] ?? 'box';
    // a single "sub" on a map / table / chart / list reads as its title ("Map: Deliveries")
    const titled =
        it.subs.length === 1 &&
        [
            'map',
            'table',
            'chart',
            'line',
            'pie',
            'list',
            'image',
            'video',
            'calendar',
            'kanban',
            'progress',
            'timeline',
            'text',
        ].includes(kind);
    const title = titled ? it.subs[0] : it.name;
    const subs = [
        ...(titled ? [] : it.subs),
        ...it.children.map((c) => c.name),
    ];
    const P = compact ? 12 : 16;
    const iw = w - P * 2;
    const head = (h: number) => {
        k.card(x, y, w, h);
        k.text(title, x + P, y + P + 12, compact ? 13 : 14, C.strong, true);
    };
    const top = y + P + 26; // content starts under the title

    switch (kind) {
        case 'map': {
            const h = compact ? 190 : 260;
            head(h);
            const mh = y + h - P - top;
            k.rect(x + P, top, iw, mh, '#ecfdf5', '#bbf7d0');
            k.line(
                x + P,
                top + mh * 0.35,
                x + P + iw,
                top + mh * 0.55,
                C.white,
                9,
            );
            k.line(
                x + P + iw * 0.38,
                top,
                x + P + iw * 0.52,
                top + mh,
                C.white,
                9,
            );
            k.line(
                x + P,
                top + mh * 0.8,
                x + P + iw * 0.6,
                top + mh * 0.9,
                C.white,
                6,
            );
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x + P + iw * 0.45 - 16,
                    top + mh * 0.4 - 42,
                    32,
                    44,
                    '#dc2626',
                    '#fecaca',
                    'pin',
                ),
            );
            // zoom control
            k.rect(
                x + P + iw - 34,
                top + 10,
                24,
                48,
                C.white,
                C.border,
                'rounded-rect',
            );
            k.centred('+', x + P + iw - 22, top + 29, 14, C.text, true);
            k.centred('–', x + P + iw - 22, top + 52, 14, C.text, true);
            return h;
        }
        case 'table': {
            const cols = (
                subs.length ? subs : ['Name', 'Status', 'Date']
            ).slice(0, compact ? 3 : 8);
            const rows = compact ? 3 : 4,
                rowH = 40;
            const h = top - y + rowH * (rows + 1) + P;
            head(h);
            const cw = iw / cols.length;
            k.rect(x + P, top, iw, rowH, C.soft, C.border);
            cols.forEach((c, i) =>
                k.text(
                    c.toUpperCase(),
                    x + P + i * cw + 12,
                    top + 25,
                    10.5,
                    C.muted,
                    true,
                ),
            );
            for (let r = 1; r <= rows; r++) {
                const ry = top + r * rowH;
                cols.forEach((c, i) => {
                    const cx = x + P + i * cw + 12;
                    if (/status|state/i.test(c)) {
                        const [label, color, fill] = [
                            ['Active', '#16a34a', '#dcfce7'],
                            ['Pending', '#d97706', '#fef3c7'],
                            ['Done', '#2563eb', '#dbeafe'],
                            ['Active', '#16a34a', '#dcfce7'],
                        ][r - 1];
                        out.push(
                            box(
                                { ...ctx, font: UI_FONT },
                                label,
                                cx,
                                ry + 10,
                                70,
                                22,
                                color,
                                fill,
                                'pill',
                                11,
                                UI_FONT,
                            ),
                        );
                    } else
                        k.bar(
                            cx,
                            ry + rowH / 2,
                            Math.min(cw - 28, 40 + ((r * 31 + i * 17) % 50)),
                            i === 0 ? C.line : C.border,
                        );
                });
                k.line(x + P, ry + rowH, x + P + iw, ry + rowH);
            }
            return h;
        }
        case 'form': {
            const fields = subs.length
                ? subs.filter((s) => !ISBUTTON.test(s))
                : ['Name', 'Email'];
            const buttons = subs.filter((s) => ISBUTTON.test(s));
            if (!buttons.length) buttons.push('Submit');
            const h = top - y + fields.length * 70 + 56;
            head(h);
            const fw = compact ? iw : Math.min(iw, 460);
            fields.forEach((f, i) => {
                const fy = top + i * 70;
                k.text(f, x + P, fy + 14, 12, C.text, true);
                k.input(
                    /message|note|comment|description/i.test(f)
                        ? 'Write something…'
                        : `Enter ${f.toLowerCase()}`,
                    x + P,
                    fy + 22,
                    fw,
                    38,
                );
            });
            let bx = x + P;
            buttons.forEach((b, i) => {
                bx += k.button(b, bx, y + h - P - 38, i === 0, 38) + 10;
            });
            return h;
        }
        case 'chart': {
            const h = compact ? 180 : 240;
            head(h);
            const labels = subs.length
                ? subs
                : compact
                  ? ['M', 'T', 'W', 'T', 'F']
                  : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
            const base = y + h - P - 18,
                ch = base - top - 6;
            [0.25, 0.5, 0.75].forEach((f) =>
                k.line(
                    x + P,
                    base - ch * f,
                    x + P + iw,
                    base - ch * f,
                    C.border,
                    1,
                    true,
                ),
            );
            const slot = iw / labels.length,
                bw = Math.min(40, slot * 0.55);
            labels.forEach((l, i) => {
                const bh = ch * (0.35 + ((i * 37) % 60) / 100);
                const bx = x + P + i * slot + (slot - bw) / 2;
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        bx,
                        base - bh,
                        bw,
                        bh,
                        '#60a5fa',
                        i === labels.length - 2 ? C.blue : '#93c5fd',
                        'rect',
                    ),
                );
                k.centred(l, bx + bw / 2, base + 16, 11, C.muted);
            });
            k.line(x + P, base, x + P + iw, base, C.line);
            return h;
        }
        case 'list': {
            const rows = subs.length
                ? subs
                : ['First item', 'Second item', 'Third item'];
            const rowH = compact ? 56 : 60;
            const h = top - y + rows.length * rowH;
            head(h);
            rows.forEach((r, i) => {
                const ry = top + i * rowH;
                k.avatar(x + P, ry + 10, 36);
                k.text(r, x + P + 48, ry + 25, 13, C.strong, true);
                k.bar(
                    x + P + 48,
                    ry + 40,
                    Math.min(iw - 120, 160),
                    C.border,
                    6,
                );
                if (!compact)
                    k.text('2m ago', x + w - P - 46, ry + 25, 11, C.muted);
                if (i < rows.length - 1)
                    k.line(x + P + 48, ry + rowH, x + P + iw, ry + rowH);
            });
            return h;
        }
        case 'stats': {
            const names = subs.length ? subs : ['Revenue', 'Orders', 'Users'];
            const gap = compact ? 8 : 16,
                perRow = compact ? Math.min(2, names.length) : names.length;
            const cw = (w - gap * (perRow - 1)) / perRow,
                ch = compact ? 84 : 104;
            names.forEach((n, i) => {
                const cx = x + (i % perRow) * (cw + gap),
                    cy = y + Math.floor(i / perRow) * (ch + gap);
                k.card(cx, cy, cw, ch);
                k.text(n, cx + P, cy + P + 10, 12, C.muted, true);
                k.text(
                    ['$48.2k', '1,284', '9,431', '86%', '312'][i % 5],
                    cx + P,
                    cy + P + (compact ? 42 : 48),
                    compact ? 20 : 26,
                    C.strong,
                    true,
                );
                k.text(
                    i % 3 === 2 ? '−2.1%' : `+${8 + i * 3}.4%`,
                    cx + P,
                    cy + ch - P + 2,
                    11,
                    i % 3 === 2 ? '#dc2626' : '#16a34a',
                    true,
                );
            });
            return Math.ceil(names.length / perRow) * (ch + gap) - gap;
        }
        case 'cards': {
            const names = subs.length
                ? subs
                : ['Item one', 'Item two', 'Item three'];
            const gap = compact ? 10 : 16,
                perRow = compact ? 2 : Math.min(4, names.length);
            const cw = (w - gap * (perRow - 1)) / perRow,
                ch = compact ? 170 : 210,
                img = ch * 0.5;
            names.forEach((n, i) => {
                const cx = x + (i % perRow) * (cw + gap),
                    cy = y + Math.floor(i / perRow) * (ch + gap);
                k.card(cx, cy, cw, ch);
                k.rect(
                    cx + 8,
                    cy + 8,
                    cw - 16,
                    img,
                    C.tint,
                    C.tint,
                    'rounded-rect',
                );
                k.text(n, cx + 12, cy + img + 34, 13, C.strong, true);
                k.bar(cx + 12, cy + img + 52, cw * 0.6, C.border, 6);
                k.text('$24.00', cx + 12, cy + ch - 14, 13, C.blue, true);
            });
            return Math.ceil(names.length / perRow) * (ch + gap) - gap;
        }
        case 'image':
        case 'video': {
            const h = compact ? 180 : 260;
            k.rect(
                x,
                y,
                w,
                h,
                kind === 'video' ? '#1e293b' : C.tint,
                kind === 'video' ? '#1e293b' : C.border,
                'rounded-rect',
            );
            if (kind === 'image') {
                // mountain + sun placeholder
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        x + w * 0.3,
                        y + h * 0.45,
                        w * 0.4,
                        h * 0.4,
                        C.line,
                        '#e2e8f0',
                        'triangle',
                    ),
                );
                k.avatar(x + w * 0.62, y + h * 0.22, 30, '#fde68a');
                k.text(title, x + 14, y + h - 14, 12, C.muted, true);
            } else {
                k.avatar(x + w / 2 - 28, y + h / 2 - 28, 56, C.white);
                k.centred('▶', x + w / 2 + 2, y + h / 2 + 8, 22, C.strong);
                k.text(title, x + 14, y + h - 14, 12, '#cbd5e1', true);
            }
            return h;
        }
        case 'search': {
            k.input(
                subs[0] ?? 'Search…',
                x,
                y,
                compact ? w : Math.min(w, 520),
                42,
                true,
            );
            return 42;
        }
        case 'tabs': {
            const names = subs.length
                ? subs
                : ['Overview', 'Details', 'History'];
            let tx = x;
            names.forEach((n, i) => {
                k.text(n, tx, y + 22, 13, i === 0 ? C.blue : C.text, true);
                const tw = k.width(n, 13, true);
                if (i === 0) k.line(tx, y + 36, tx + tw, y + 36, C.blue, 2.5);
                tx += tw + 28;
            });
            k.line(x, y + 37, x + w, y + 37);
            return 40;
        }
        case 'buttons': {
            const names = subs.length ? subs : ['Primary', 'Secondary'];
            let bx = x;
            names.forEach((n, i) => {
                bx += k.button(n, bx, y, i === 0, 40) + 10;
            });
            return 40;
        }
        case 'text': {
            k.text(title, x, y + 22, compact ? 18 : 22, C.strong, true);
            [1, 0.94, 0.7].forEach((f, i) =>
                k.bar(x, y + 46 + i * 20, w * f, C.border, 8),
            );
            return 46 + 2 * 20 + 8;
        }
        case 'calendar': {
            const cell = Math.min(compact ? 44 : 60, iw / 7);
            const h = top - y + 22 + cell * 5;
            head(h);
            'MTWTFSS'
                .split('')
                .forEach((d, i) =>
                    k.centred(
                        d,
                        x + P + i * cell + cell / 2,
                        top + 12,
                        11,
                        C.muted,
                        true,
                    ),
                );
            for (let r = 0; r < 5; r++)
                for (let c = 0; c < 7; c++) {
                    const day = r * 7 + c + 1;
                    if (day > 31) continue;
                    const cx = x + P + c * cell,
                        cy = top + 22 + r * cell;
                    if (day === 12)
                        out.push(
                            box(
                                { ...ctx, font: UI_FONT },
                                '',
                                cx + cell / 2 - 14,
                                cy + cell / 2 - 14,
                                28,
                                28,
                                C.blue,
                                C.blue,
                                'circle',
                            ),
                        );
                    k.centred(
                        String(day),
                        cx + cell / 2,
                        cy + cell / 2 + 4,
                        12,
                        day === 12 ? C.white : C.text,
                        day === 12,
                    );
                }
            return h;
        }
        case 'hero': {
            const buttons = subs.filter((s) => ISBUTTON.test(s));
            const headline =
                subs.find((s) => !ISBUTTON.test(s)) ??
                'Build faster with Brand';
            const h = compact ? 280 : 340;
            k.rect(x, y, w, h, C.blueSoft, C.blueLine, 'rounded-rect');
            const tw = compact ? iw : w * 0.52;
            k.text(
                headline,
                x + P + 8,
                y + (compact ? 54 : 92),
                compact ? 22 : 34,
                C.strong,
                true,
            );
            [0.95, 0.75].forEach((f, i) =>
                k.bar(
                    x + P + 8,
                    y + (compact ? 84 : 132) + i * 20,
                    tw * f,
                    C.blueLine,
                    8,
                ),
            );
            let bx = x + P + 8;
            (buttons.length ? buttons : ['Get started', 'Learn more']).forEach(
                (b, i) => {
                    bx +=
                        k.button(
                            b,
                            bx,
                            y + (compact ? 136 : 190),
                            i === 0,
                            42,
                        ) + 12;
                },
            );
            if (!compact) {
                k.rect(
                    x + w * 0.6,
                    y + 40,
                    w * 0.36,
                    h - 80,
                    C.white,
                    C.blueLine,
                    'rounded-rect',
                );
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        x + w * 0.66,
                        y + h * 0.42,
                        w * 0.24,
                        h * 0.36,
                        C.blueLine,
                        '#dbeafe',
                        'triangle',
                    ),
                );
                k.avatar(x + w * 0.86, y + 70, 34, '#fde68a');
            } else {
                k.rect(
                    x + P,
                    y + 194,
                    iw,
                    h - 194 - P,
                    C.white,
                    C.blueLine,
                    'rounded-rect',
                );
            }
            return h;
        }
        case 'pricing': {
            const plans = subs.length ? subs : ['Basic', 'Pro', 'Team'];
            const gap = 14,
                perRow = compact ? 1 : Math.min(4, plans.length);
            const cw = (w - gap * (perRow - 1)) / perRow,
                ch = compact ? 236 : 300;
            plans.forEach((p, i) => {
                const cx = x + (i % perRow) * (cw + gap),
                    cy = y + Math.floor(i / perRow) * (ch + gap);
                const hot = plans.length > 1 && i === 1;
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        cx,
                        cy,
                        cw,
                        ch,
                        hot ? C.blue : C.border,
                        C.white,
                        'rounded-rect',
                    ),
                );
                if (hot)
                    out.push(
                        box(
                            { ...ctx, font: UI_FONT },
                            'Popular',
                            cx + cw - 86,
                            cy + 14,
                            72,
                            22,
                            C.blue,
                            C.blueSoft,
                            'pill',
                            11,
                            UI_FONT,
                        ),
                    );
                k.text(p, cx + P, cy + 34, 14, C.text, true);
                k.text(
                    ['$0', '$19', '$49', '$99'][i % 4],
                    cx + P,
                    cy + 74,
                    30,
                    C.strong,
                    true,
                );
                k.text(
                    '/ month',
                    cx +
                        P +
                        4 +
                        k.width(['$0', '$19', '$49', '$99'][i % 4], 30, true),
                    cy + 74,
                    12,
                    C.muted,
                );
                for (let f = 0; f < 3; f++) {
                    k.text('✓', cx + P, cy + 108 + f * 26, 13, '#16a34a', true);
                    k.bar(
                        cx + P + 20,
                        cy + 104 + f * 26,
                        cw * (0.5 - f * 0.08),
                        C.border,
                        6,
                    );
                }
                const bw = cw - P * 2;
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        cx + P,
                        cy + ch - P - 38,
                        bw,
                        38,
                        hot ? C.blue : C.line,
                        hot ? C.blue : C.white,
                        'pill',
                    ),
                );
                k.centred(
                    'Choose plan',
                    cx + P + bw / 2,
                    cy + ch - P - 14,
                    13,
                    hot ? C.white : C.text,
                    true,
                );
            });
            return Math.ceil(plans.length / perRow) * (ch + gap) - gap;
        }
        case 'profile': {
            const name = subs[0] ?? 'Alex Morgan',
                role = subs[1] ?? 'Product designer';
            const h = compact ? 250 : 190;
            k.card(x, y, w, h);
            const d = compact ? 72 : 84;
            const ax = compact ? x + w / 2 - d / 2 : x + P + 8,
                ay = y + P + 8;
            k.avatar(ax, ay, d, '#dbeafe');
            const tx = compact ? x + w / 2 : x + P + d + 32;
            const say = (
                t: string,
                ty: number,
                size: number,
                color: string,
                bold: boolean,
            ) =>
                compact
                    ? k.centred(t, tx, ty, size, color, bold)
                    : k.text(t, tx, ty, size, color, bold);
            say(name, compact ? ay + d + 28 : y + 46, 18, C.strong, true);
            say(role, compact ? ay + d + 48 : y + 68, 13, C.muted, false);
            const stats: [string, string][] = [
                ['128', 'Posts'],
                ['4.2k', 'Followers'],
                ['310', 'Following'],
            ];
            stats.forEach(([n, l], i) => {
                const sx = compact ? x + w / 6 + i * (w / 3) : tx + i * 110;
                const sy = compact ? ay + d + 84 : y + 112;
                (compact ? k.centred : k.text)(n, sx, sy, 16, C.strong, true);
                (compact ? k.centred : k.text)(
                    l,
                    sx,
                    sy + 18,
                    11,
                    C.muted,
                    false,
                );
            });
            if (compact) {
                k.button('Follow', x + w / 2 - 100, y + h - P - 36, true, 36);
                k.button('Message', x + w / 2 + 6, y + h - P - 36, false, 36);
            } else {
                const bx = x + w - P - 220;
                k.button('Follow', bx, y + P + 14, true, 36);
                k.button('Message', bx + 104, y + P + 14, false, 36);
            }
            return h;
        }
        case 'steps': {
            const names = subs.length
                ? subs
                : ['Cart', 'Shipping', 'Payment', 'Done'];
            const h = 96;
            k.card(x, y, w, h);
            const slot = iw / names.length;
            names.forEach((n, i) => {
                const cx = x + P + slot * i + slot / 2,
                    cy = y + 36;
                if (i < names.length - 1)
                    k.line(
                        cx + 16,
                        cy,
                        cx + slot - 16,
                        cy,
                        i < 1 ? C.blue : C.border,
                        2.5,
                    );
                const done = i < 1,
                    current = i === 1;
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        cx - 14,
                        cy - 14,
                        28,
                        28,
                        done || current ? C.blue : C.line,
                        done ? C.blue : C.white,
                        'circle',
                    ),
                );
                k.centred(
                    done ? '✓' : String(i + 1),
                    cx,
                    cy + 5,
                    12,
                    done ? C.white : current ? C.blue : C.muted,
                    true,
                );
                k.centred(
                    n,
                    cx,
                    cy + 40,
                    12,
                    current ? C.blue : done ? C.strong : C.muted,
                    current || done,
                );
            });
            return h;
        }
        case 'progress': {
            const names = subs.length
                ? subs
                : ['Storage', 'Bandwidth', 'Seats'];
            const h = top - y + names.length * 52;
            head(h);
            names.forEach((n, i) => {
                const py = top + i * 52,
                    pct = [72, 45, 90, 30][i % 4];
                k.text(n, x + P, py + 14, 13, C.text, true);
                k.text(`${pct}%`, x + w - P - 34, py + 14, 12, C.muted, true);
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        x + P,
                        py + 24,
                        iw,
                        10,
                        C.tint,
                        C.tint,
                        'pill',
                    ),
                );
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        x + P,
                        py + 24,
                        (iw * pct) / 100,
                        10,
                        C.blue,
                        C.blue,
                        'pill',
                    ),
                );
            });
            return h;
        }
        case 'settings': {
            const rows = subs.length
                ? subs
                : ['Notifications', 'Dark mode', 'Location', 'Auto update'];
            const rowH = 54,
                h = top - y + rows.length * rowH - 6;
            head(h);
            rows.forEach((r, i) => {
                const ry = top + i * rowH,
                    on = i % 3 !== 1;
                k.text(r, x + P, ry + 22, 13, C.strong, true);
                k.bar(x + P, ry + 38, Math.min(iw * 0.4, 180), C.border, 6);
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        x + w - P - 44,
                        ry + 10,
                        44,
                        24,
                        on ? C.blue : C.line,
                        on ? C.blue : C.tint,
                        'pill',
                    ),
                );
                k.avatar(
                    on ? x + w - P - 22 : x + w - P - 42,
                    ry + 12,
                    20,
                    C.white,
                );
                if (i < rows.length - 1)
                    k.line(x + P, ry + rowH - 4, x + P + iw, ry + rowH - 4);
            });
            return h;
        }
        case 'checklist': {
            const rows = subs.length
                ? subs
                : ['Design review', 'Write tests', 'Ship release'];
            const h = top - y + rows.length * 40;
            head(h);
            rows.forEach((r, i) => {
                const ry = top + i * 40,
                    done = i === 0;
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        x + P,
                        ry + 6,
                        20,
                        20,
                        done ? C.blue : C.line,
                        done ? C.blue : C.white,
                        'rounded-rect',
                    ),
                );
                if (done)
                    k.centred('✓', x + P + 10, ry + 21, 12, C.white, true);
                k.text(
                    r,
                    x + P + 32,
                    ry + 21,
                    13,
                    done ? C.muted : C.strong,
                    !done,
                );
            });
            return h;
        }
        case 'select': {
            const fields = subs.length ? subs : ['Country', 'Language'];
            const h = top - y + fields.length * 70 - 6;
            head(h);
            const fw = compact ? iw : Math.min(iw, 360);
            fields.forEach((f, i) => {
                const fy = top + i * 70;
                k.text(f, x + P, fy + 14, 12, C.text, true);
                k.input(`Select ${f.toLowerCase()}`, x + P, fy + 22, fw, 38);
                k.text('▾', x + P + fw - 24, fy + 46, 13, C.text, true);
            });
            return h;
        }
        case 'breadcrumb': {
            const parts = subs.length ? subs : ['Home', 'Products', 'Details'];
            let bx = x;
            parts.forEach((p, i) => {
                const last = i === parts.length - 1;
                k.text(p, bx, y + 17, 13, last ? C.strong : C.blue, last);
                bx += k.width(p, 13, last) + 10;
                if (!last) {
                    k.text('/', bx, y + 17, 13, C.muted);
                    bx += 18;
                }
            });
            return 24;
        }
        case 'pagination': {
            const labels = ['‹', '1', '2', '3', '…', '10', '›'];
            const n = labels.length,
                s = 34,
                gap = 6,
                total = n * s + (n - 1) * gap;
            let px = compact ? x + (w - total) / 2 : x + w - total;
            labels.forEach((l) => {
                const active = l === '1';
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        px,
                        y,
                        s,
                        s,
                        active ? C.blue : C.border,
                        active ? C.blue : C.white,
                        'rounded-rect',
                    ),
                );
                k.centred(
                    l,
                    px + s / 2,
                    y + 22,
                    13,
                    active ? C.white : C.text,
                    true,
                );
                px += s + gap;
            });
            return s;
        }
        case 'alert': {
            const tone = /error|danger/i.test(it.name)
                ? ['#dc2626', '#fef2f2', '#fecaca', '!']
                : /warn/i.test(it.name)
                  ? ['#d97706', '#fffbeb', '#fde68a', '!']
                  : /success|done/i.test(it.name)
                    ? ['#16a34a', '#f0fdf4', '#bbf7d0', '✓']
                    : [C.blue, C.blueSoft, C.blueLine, 'i'];
            const h = 56;
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x,
                    y,
                    w,
                    h,
                    tone[2],
                    tone[1],
                    'rounded-rect',
                ),
            );
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x + 16,
                    y + 16,
                    24,
                    24,
                    tone[0],
                    tone[0],
                    'circle',
                ),
            );
            k.centred(tone[3], x + 28, y + 33, 13, C.white, true);
            k.text(
                subs[0] ?? 'Your changes have been saved.',
                x + 52,
                y + 33,
                13,
                C.strong,
                true,
            );
            k.text('✕', x + w - 30, y + 34, 13, C.muted);
            return h;
        }
        case 'modal': {
            const mw = Math.min(w, compact ? w : 480),
                mx = x + (w - mw) / 2,
                h = 210;
            k.rect(x, y, w, h + 40, '#e2e8f0', '#e2e8f0', 'rounded-rect'); // dimmed backdrop
            const my = y + 20;
            k.card(mx, my, mw, h);
            k.text(
                subs[0] ?? 'Delete this item?',
                mx + 20,
                my + 40,
                17,
                C.strong,
                true,
            );
            k.text('✕', mx + mw - 32, my + 38, 14, C.muted);
            [0.85, 0.6].forEach((f, i) =>
                k.bar(mx + 20, my + 72 + i * 20, (mw - 40) * f, C.border, 7),
            );
            // first item is the question, the next one (if any) the confirm button
            const ok =
                subs.slice(1).find((s) => ISBUTTON.test(s)) ??
                subs[1] ??
                'Confirm';
            const okW = Math.max(84, k.width(ok, 13, true) + 36);
            k.button(ok, mx + mw - 20 - okW, my + h - 56, true, 38);
            k.button('Cancel', mx + mw - 30 - okW - 96, my + h - 56, false, 38);
            return h + 40;
        }
        case 'chat': {
            const msgs = subs.length
                ? subs
                : [
                      'Hi! Where is my order?',
                      'It left the warehouse today.',
                      'Great, thanks!',
                  ];
            const bubble = 44,
                h = top - y + msgs.length * (bubble + 12) + 56;
            head(h);
            msgs.forEach((m, i) => {
                const mine = i % 2 === 1;
                const bw = Math.min(iw * 0.75, k.width(m, 13) + 32);
                const by = top + i * (bubble + 12);
                if (!mine) k.avatar(x + P, by + 8, 28);
                const bx = mine ? x + w - P - bw : x + P + 38;
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        bx,
                        by,
                        bw,
                        bubble,
                        mine ? C.blue : C.tint,
                        mine ? C.blue : C.tint,
                        'rounded-rect',
                    ),
                );
                k.text(
                    m,
                    bx + 16,
                    by + 27,
                    13,
                    mine ? C.white : C.strong,
                    false,
                );
            });
            const iy = y + h - P - 40;
            k.input('Type a message…', x + P, iy, iw - 52, 40, true);
            k.avatar(x + w - P - 40, iy, 40, C.blue);
            k.centred('➤', x + w - P - 20, iy + 26, 14, C.white, true);
            return h;
        }
        case 'comments': {
            const names = subs.length ? subs : ['Sam', 'Jordan'];
            const rowH = 86,
                h = top - y + names.length * rowH;
            head(h);
            names.forEach((n, i) => {
                const ry = top + i * rowH;
                k.avatar(x + P, ry + 4, 36);
                k.text(n, x + P + 48, ry + 18, 13, C.strong, true);
                k.text(
                    '2h',
                    x + P + 54 + k.width(n, 13, true),
                    ry + 18,
                    11,
                    C.muted,
                );
                k.bar(x + P + 48, ry + 36, iw * 0.7, C.border, 7);
                k.bar(x + P + 48, ry + 54, iw * 0.45, C.border, 7);
                k.text('Reply', x + P + 48, ry + 76, 12, C.blue, true);
            });
            return h;
        }
        case 'timeline': {
            const items = subs.length
                ? subs
                : ['Order placed', 'Packed', 'Shipped', 'Delivered'];
            const rowH = 56,
                h = top - y + items.length * rowH - 10;
            head(h);
            k.line(
                x + P + 9,
                top + 10,
                x + P + 9,
                top + (items.length - 1) * rowH + 10,
                C.border,
                2,
            );
            items.forEach((t, i) => {
                const ty = top + i * rowH,
                    done = i < items.length - 1;
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        x + P,
                        ty + 1,
                        18,
                        18,
                        done ? C.blue : C.line,
                        done ? C.blue : C.white,
                        'circle',
                    ),
                );
                k.text(t, x + P + 32, ty + 15, 13, C.strong, true);
                k.text(
                    ['Mon 09:12', 'Mon 14:40', 'Tue 08:05', 'Expected Wed'][
                        i % 4
                    ],
                    x + P + 32,
                    ty + 34,
                    11,
                    C.muted,
                );
            });
            return h;
        }
        case 'kanban': {
            const cols = subs.length ? subs : ['To do', 'Doing', 'Done'];
            const gap = 12,
                colW = (w - gap * (cols.length - 1)) / cols.length;
            const h = compact ? 250 : 300;
            cols.forEach((c, i) => {
                const cx = x + i * (colW + gap);
                k.rect(cx, y, colW, h, C.tint, C.tint, 'rounded-rect');
                k.text(c, cx + 12, y + 26, 13, C.strong, true);
                k.text(
                    String(3 - (i % 3)),
                    cx + colW - 22,
                    y + 26,
                    12,
                    C.muted,
                    true,
                );
                for (let n = 0; n < 3 - (i % 3); n++) {
                    const cy = y + 42 + n * (compact ? 66 : 82);
                    k.card(cx + 8, cy, colW - 16, compact ? 56 : 70);
                    k.bar(cx + 18, cy + 20, (colW - 36) * 0.8, C.line, 6);
                    k.bar(cx + 18, cy + 36, (colW - 36) * 0.5, C.border, 6);
                }
            });
            return h;
        }
        case 'faq': {
            const qs = subs.length
                ? subs
                : [
                      'How do I reset my password?',
                      'Can I change my plan?',
                      'Do you offer refunds?',
                  ];
            const h = top - y + qs.length * 52 + 46;
            head(h);
            let qy = top;
            qs.forEach((q, i) => {
                k.text(q, x + P, qy + 22, 13, C.strong, true);
                k.text(
                    i === 0 ? '−' : '+',
                    x + w - P - 14,
                    qy + 23,
                    16,
                    C.text,
                    true,
                );
                if (i === 0) {
                    k.bar(x + P, qy + 44, iw * 0.8, C.border, 7);
                    k.bar(x + P, qy + 62, iw * 0.55, C.border, 7);
                    qy += 46;
                }
                qy += 52;
                if (i < qs.length - 1)
                    k.line(x + P, qy - 8, x + P + iw, qy - 8);
            });
            return h;
        }
        case 'features': {
            const names = subs.length ? subs : ['Fast', 'Secure', 'Reliable'];
            const gap = 16,
                perRow = compact ? 1 : Math.min(3, names.length);
            const cw = (w - gap * (perRow - 1)) / perRow,
                ch = compact ? 104 : 150;
            names.forEach((n, i) => {
                const cx = x + (i % perRow) * (cw + gap),
                    cy = y + Math.floor(i / perRow) * (ch + gap);
                k.card(cx, cy, cw, ch);
                k.rect(
                    cx + P,
                    cy + P,
                    40,
                    40,
                    C.blueSoft,
                    C.blueLine,
                    'rounded-rect',
                );
                if (compact) {
                    k.text(n, cx + P + 56, cy + P + 18, 14, C.strong, true);
                    k.bar(cx + P + 56, cy + P + 38, cw * 0.55, C.border, 6);
                    k.bar(cx + P + 56, cy + P + 56, cw * 0.4, C.border, 6);
                } else {
                    k.text(n, cx + P, cy + P + 70, 15, C.strong, true);
                    k.bar(cx + P, cy + P + 92, cw * 0.75, C.border, 6);
                    k.bar(cx + P, cy + P + 110, cw * 0.5, C.border, 6);
                }
            });
            return Math.ceil(names.length / perRow) * (ch + gap) - gap;
        }
        case 'pie': {
            const parts = subs.length ? subs : ['Direct', 'Search', 'Social'];
            const h = compact ? 220 : 240;
            head(h);
            const d = Math.min(150, h - (top - y) - P);
            const colors = [C.blue, '#60a5fa', '#bfdbfe', '#93c5fd', '#1d4ed8'];
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x + P + 10,
                    top + 4,
                    d,
                    d,
                    C.white,
                    colors[0],
                    'circle',
                ),
            );
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x + P + 10 + d * 0.5,
                    top + 4,
                    d * 0.5,
                    d * 0.5,
                    C.white,
                    colors[2],
                    'rect',
                ),
            );
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x + P + 10 + d * 0.27,
                    top + 4 + d * 0.27,
                    d * 0.46,
                    d * 0.46,
                    C.white,
                    C.white,
                    'circle',
                ),
            );
            k.centred(
                '62%',
                x + P + 10 + d / 2,
                top + 4 + d / 2 + 6,
                15,
                C.strong,
                true,
            );
            parts.forEach((p, i) => {
                const ly = top + 20 + i * 28,
                    lx = x + P + d + 50;
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        lx,
                        ly - 10,
                        12,
                        12,
                        colors[i % colors.length],
                        colors[i % colors.length],
                        'circle',
                    ),
                );
                k.text(p, lx + 20, ly, 13, C.text, true);
                k.text(
                    `${[62, 25, 13, 8, 4][i % 5]}%`,
                    lx + 20 + k.width(p, 13, true) + 10,
                    ly,
                    12,
                    C.muted,
                );
            });
            return h;
        }
        case 'line': {
            const h = compact ? 180 : 240;
            head(h);
            const base = y + h - P - 18,
                ch = base - top - 6,
                n = 8;
            [0.25, 0.5, 0.75].forEach((f) =>
                k.line(
                    x + P,
                    base - ch * f,
                    x + P + iw,
                    base - ch * f,
                    C.border,
                    1,
                    true,
                ),
            );
            const pts = Array.from({ length: n }, (_, i) => ({
                x: x + P + (iw / (n - 1)) * i,
                y: base - ch * (0.25 + ((i * 41 + 13) % 60) / 100),
            }));
            pts.slice(1).forEach((p, i) =>
                k.line(pts[i].x, pts[i].y, p.x, p.y, C.blue, 2.5),
            );
            pts.forEach((p) =>
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        p.x - 4,
                        p.y - 4,
                        8,
                        8,
                        C.blue,
                        C.white,
                        'circle',
                    ),
                ),
            );
            k.line(x + P, base, x + P + iw, base, C.line);
            return h;
        }
        case 'upload': {
            const h = compact ? 150 : 170;
            const drop = box(
                { ...ctx, font: UI_FONT },
                '',
                x,
                y,
                w,
                h,
                C.line,
                C.soft,
                'rounded-rect',
            );
            out.push({ ...drop, borderStyle: 'dashed' });
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x + w / 2 - 22,
                    y + 30,
                    44,
                    44,
                    C.blueLine,
                    C.blueSoft,
                    'circle',
                ),
            );
            k.centred('↑', x + w / 2, y + 60, 20, C.blue, true);
            k.centred(
                'Drop files here or browse',
                x + w / 2,
                y + 102,
                14,
                C.strong,
                true,
            );
            k.centred(
                subs[0] ?? 'PNG, JPG or PDF up to 10 MB',
                x + w / 2,
                y + 124,
                12,
                C.muted,
            );
            return h;
        }
        case 'team': {
            const names = subs.length
                ? subs
                : ['Ana', 'Ben', 'Chen', 'Dee', 'Eli'];
            const gap = 12,
                per = compact ? 3 : Math.min(6, names.length),
                cw = (iw - gap * (per - 1)) / per;
            const rows = Math.ceil(names.length / per),
                h = top - y + rows * 96;
            head(h);
            names.forEach((n, i) => {
                const cx = x + P + (i % per) * (cw + gap) + cw / 2,
                    cy = top + Math.floor(i / per) * 96;
                k.avatar(
                    cx - 26,
                    cy,
                    52,
                    ['#dbeafe', '#dcfce7', '#fef3c7', '#fce7f3', '#ede9fe'][
                        i % 5
                    ],
                );
                k.centred(n, cx, cy + 72, 13, C.strong, true);
            });
            return h;
        }
        case 'product': {
            const name = subs[0] ?? 'Everyday Sneaker';
            const imgW = compact ? iw : w * 0.45,
                h = compact ? 520 : 380;
            k.card(x, y, w, h);
            k.rect(
                x + P,
                y + P,
                imgW,
                compact ? 220 : h - P * 2,
                C.tint,
                C.tint,
                'rounded-rect',
            );
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x + P + imgW * 0.3,
                    y + P + (compact ? 70 : 120),
                    imgW * 0.4,
                    compact ? 110 : 150,
                    C.line,
                    '#e2e8f0',
                    'triangle',
                ),
            );
            const tx = compact ? x + P : x + P * 2 + imgW + 8,
                ty = compact ? y + P + 250 : y + P + 20;
            const tw = compact ? iw : w - imgW - P * 4;
            k.text(name, tx, ty + 10, compact ? 18 : 22, C.strong, true);
            k.text('★★★★☆', tx, ty + 36, 14, '#f59e0b', true);
            k.text('128 reviews', tx + 92, ty + 36, 12, C.muted);
            k.text('$89.00', tx, ty + 72, 24, C.strong, true);
            [0.9, 0.7].forEach((f, i) =>
                k.bar(tx, ty + 98 + i * 18, tw * f, C.border, 7),
            );
            ['S', 'M', 'L', 'XL'].forEach((sz, i) => {
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        tx + i * 46,
                        ty + 140,
                        38,
                        34,
                        i === 1 ? C.blue : C.border,
                        i === 1 ? C.blueSoft : C.white,
                        'rounded-rect',
                    ),
                );
                k.centred(
                    sz,
                    tx + i * 46 + 19,
                    ty + 162,
                    12,
                    i === 1 ? C.blue : C.text,
                    true,
                );
            });
            const bw = k.button('Add to cart', tx, ty + 196, true, 42);
            k.button(
                'Buy now',
                compact ? tx + bw + 10 : tx + bw + 10,
                ty + 196,
                false,
                42,
            );
            return h;
        }
        case 'cart': {
            const items = subs.length ? subs : ['Sneaker', 'Socks (3 pack)'];
            const rowH = 64,
                h = top - y + items.length * rowH + 140;
            head(h);
            items.forEach((n, i) => {
                const ry = top + i * rowH;
                k.rect(x + P, ry, 48, 48, C.tint, C.tint, 'rounded-rect');
                k.text(n, x + P + 60, ry + 20, 13, C.strong, true);
                k.text(`Qty ${i + 1}`, x + P + 60, ry + 40, 12, C.muted);
                k.text(
                    ['$89.00', '$12.00', '$24.00'][i % 3],
                    x + w - P - 56,
                    ry + 28,
                    13,
                    C.strong,
                    true,
                );
            });
            let ty = top + items.length * rowH + 4;
            k.line(x + P, ty, x + P + iw, ty);
            (
                [
                    ['Subtotal', '$101.00'],
                    ['Shipping', 'Free'],
                    ['Total', '$101.00'],
                ] as const
            ).forEach(([l, v], i) => {
                ty += 24;
                k.text(l, x + P, ty, 13, i === 2 ? C.strong : C.text, i === 2);
                k.text(
                    v,
                    x + w - P - k.width(v, 13, i === 2),
                    ty,
                    13,
                    i === 2 ? C.strong : C.text,
                    i === 2,
                );
            });
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x + P,
                    y + h - P - 40,
                    iw,
                    40,
                    C.blue,
                    C.blue,
                    'pill',
                ),
            );
            k.centred('Checkout', x + w / 2, y + h - P - 15, 14, C.white, true);
            return h;
        }
        case 'login': {
            const cw = Math.min(w, 380),
                cx = x + (w - cw) / 2,
                h = 410;
            k.card(cx, y, cw, h);
            k.rect(
                cx + cw / 2 - 18,
                y + 26,
                36,
                36,
                C.blue,
                C.blue,
                'rounded-rect',
            );
            k.centred(
                subs[0] ?? 'Welcome back',
                cx + cw / 2,
                y + 96,
                20,
                C.strong,
                true,
            );
            k.centred('Sign in to continue', cx + cw / 2, y + 118, 13, C.muted);
            const fx = cx + 24,
                fw = cw - 48;
            k.text('Email', fx, y + 150, 12, C.text, true);
            k.input('you@example.com', fx, y + 158, fw, 40);
            k.text('Password', fx, y + 220, 12, C.text, true);
            k.input('••••••••', fx, y + 228, fw, 40);
            k.text(
                'Forgot password?',
                fx + fw - k.width('Forgot password?', 12, true),
                y + 220,
                12,
                C.blue,
                true,
            );
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    fx,
                    y + 290,
                    fw,
                    42,
                    C.blue,
                    C.blue,
                    'pill',
                ),
            );
            k.centred('Sign in', cx + cw / 2, y + 316, 14, C.white, true);
            k.line(fx, y + 356, fx + fw / 2 - 20, y + 356);
            k.centred('or', cx + cw / 2, y + 360, 11, C.muted);
            k.line(fx + fw / 2 + 20, y + 356, fx + fw, y + 356);
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    fx,
                    y + 372,
                    fw,
                    26,
                    C.white,
                    C.white,
                    'rect',
                ),
            );
            k.centred(
                'Continue with Google',
                cx + cw / 2,
                y + 390,
                13,
                C.text,
                true,
            );
            return h;
        }
        case 'empty': {
            const h = compact ? 240 : 260;
            k.card(x, y, w, h);
            k.avatar(x + w / 2 - 40, y + 30, 80, C.tint);
            k.centred('∅', x + w / 2, y + 82, 30, C.muted, true);
            k.centred(
                subs[0] ?? 'Nothing here yet',
                x + w / 2,
                y + 144,
                17,
                C.strong,
                true,
            );
            k.centred(
                'Create your first item to get started.',
                x + w / 2,
                y + 166,
                13,
                C.muted,
            );
            const bw = Math.max(
                84,
                k.width(subs[1] ?? 'Create', 13, true) + 36,
            );
            k.button(
                subs[1] ?? 'Create',
                x + w / 2 - bw / 2,
                y + 190,
                true,
                38,
            );
            return h;
        }
        case 'divider': {
            if (subs[0] || it.name.length > 7) {
                const t = subs[0] ?? '';
                k.line(x, y + 12, x + w / 2 - 40, y + 12);
                k.centred(t, x + w / 2, y + 16, 12, C.muted);
                k.line(x + w / 2 + 40, y + 12, x + w, y + 12);
            } else k.line(x, y + 12, x + w, y + 12);
            return 24;
        }
        case 'chips': {
            const names = subs.length
                ? subs
                : ['All', 'New', 'Popular', 'Sale'];
            let cx = x,
                cy = y;
            names.forEach((n, i) => {
                const cw = k.width(n, 12, true) + 28;
                if (cx + cw > x + w) {
                    cx = x;
                    cy += 40;
                }
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        cx,
                        cy,
                        cw,
                        32,
                        i === 0 ? C.blue : C.border,
                        i === 0 ? C.blue : C.white,
                        'pill',
                    ),
                );
                k.centred(
                    n,
                    cx + cw / 2,
                    cy + 21,
                    12,
                    i === 0 ? C.white : C.text,
                    true,
                );
                cx += cw + 8;
            });
            return cy - y + 32;
        }
        case 'carousel': {
            const names = subs.length
                ? subs
                : ['Summer sale', 'New arrivals', 'Gift ideas'];
            const cw = compact ? w * 0.78 : w * 0.42,
                ch = compact ? 150 : 200,
                gap = 12;
            names.forEach((n, i) => {
                const cx = x + i * (cw + gap);
                if (cx > x + w - 30) return;
                const vis = Math.min(cw, x + w - cx);
                k.rect(
                    cx,
                    y,
                    vis,
                    ch,
                    i === 0 ? '#dbeafe' : C.tint,
                    i === 0 ? C.blueLine : C.border,
                    'rounded-rect',
                );
                if (vis > 120)
                    k.text(n, cx + 16, y + ch - 20, 15, C.strong, true);
            });
            names.forEach((_, i) =>
                out.push(
                    box(
                        { ...ctx, font: UI_FONT },
                        '',
                        x + w / 2 - names.length * 8 + i * 16,
                        y + ch + 12,
                        8,
                        8,
                        i === 0 ? C.blue : C.line,
                        i === 0 ? C.blue : C.line,
                        'circle',
                    ),
                ),
            );
            return ch + 24;
        }
        case 'sheet': {
            const rows = subs.length
                ? subs
                : ['Share', 'Duplicate', 'Move to…', 'Delete'];
            const h = 60 + rows.length * 48 + 10;
            k.rect(x, y, w, h, C.white, C.border, 'rounded-rect');
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    '',
                    x + w / 2 - 20,
                    y + 10,
                    40,
                    5,
                    C.line,
                    C.line,
                    'pill',
                ),
            );
            k.text(
                it.subs.length && titled ? title : 'Options',
                x + P,
                y + 44,
                15,
                C.strong,
                true,
            );
            rows.forEach((r, i) => {
                const ry = y + 60 + i * 48;
                k.icon(
                    x + P,
                    ry + 14,
                    20,
                    /delete|remove/i.test(r) ? '#dc2626' : C.text,
                );
                k.text(
                    r,
                    x + P + 34,
                    ry + 29,
                    14,
                    /delete|remove/i.test(r) ? '#dc2626' : C.strong,
                    true,
                );
            });
            return h;
        }
        case 'fab':
            return 0; // drawn by the mobile screen, floating over the content
        default: {
            const h = compact ? 96 : 120;
            head(h);
            [0.7, 0.5].forEach((f, i) =>
                k.bar(x + P, top + 8 + i * 18, iw * f, C.border, 7),
            );
            if (subs.length)
                k.text(subs.join(' · '), x + P, y + h - P, 12, C.muted);
            return h;
        }
    }
}

/** indentation tree of "Name: a, b" items */
function readTree(lines: string[]): Item[] {
    const roots: Item[] = [];
    const stack: Item[] = [];
    for (const raw of lines) {
        const t = stripBullet(raw);
        const i = t.indexOf(':');
        const it: Item = {
            name: (i >= 0 ? t.slice(0, i) : t).trim(),
            subs:
                i >= 0
                    ? splitGroup(t.slice(i + 1))
                          .map((s) => s.trim())
                          .filter(Boolean)
                    : [],
            children: [],
            depth: indentOf(raw) + (isBulleted(raw) ? 1 : 0),
        };
        while (stack.length && stack[stack.length - 1].depth >= it.depth)
            stack.pop();
        (stack.length ? stack[stack.length - 1].children : roots).push(it);
        stack.push(it);
    }
    return roots;
}

const itemsOf = (it: Item) => [...it.subs, ...it.children.map((c) => c.name)];
const bare = (name: string) => name.replace(/\s*\(.*?\)\s*/g, ' ').trim();

// ---- web page ----

function webLayout(lines: string[], ctx: Ctx): BoardElement[] {
    const REGION: [RegExp, 'header' | 'sidebar' | 'footer' | 'content'][] = [
        [/^(header|navbar|nav ?bar|top ?bar|app ?bar|top nav)/i, 'header'],
        [
            /^(sidebar|side ?bar|side ?nav|drawer|left nav|right nav|menu)/i,
            'sidebar',
        ],
        [/^(footer|bottom bar)/i, 'footer'],
        [/^(content|main|body|page)\b/i, 'content'],
    ];
    const regionOf = (n: string) =>
        REGION.find(([re]) => re.test(n))?.[1] ?? null;
    let header: Item | null = null,
        footer: Item | null = null,
        sidebar: Item | null = null;
    const content: Item[] = [];
    for (const r of readTree(lines)) {
        const reg = regionOf(r.name);
        if (reg === 'header' && !header) header = r;
        else if (reg === 'footer' && !footer) footer = r;
        else if (reg === 'sidebar' && !sidebar) sidebar = r;
        else if (reg === 'content')
            content.push(
                ...r.children,
                ...r.subs.map((s) => ({
                    name: s,
                    subs: [],
                    children: [],
                    depth: r.depth + 1,
                })),
            );
        else content.push(r);
    }
    if (!header && !sidebar && !footer && !content.length)
        throw new MermaidError(
            'Describe the page: Header, Sidebar, Content, Footer',
        );

    const W = 1200,
        BAR = 24,
        HEAD = 64,
        SIDE = 240,
        FOOT = 52,
        G = 24;
    const top = BAR + (header ? HEAD : 0);
    const right = !!sidebar && /right/i.test(sidebar.name);
    const cx = (sidebar && !right ? SIDE : 0) + G;
    const cw = W - (sidebar ? SIDE : 0) - G * 2;

    const body: BoardElement[] = [];
    let y = top + G;
    for (const it of content)
        y += component(ctx, it, cx, y, cw, body, false) + G;
    const navItems = sidebar ? itemsOf(sidebar) : [];
    const bottom = Math.max(y, top + G + 60 + navItems.length * 44, top + 240);
    const H = bottom + (footer ? FOOT : 0);

    const out: BoardElement[] = [];
    const k = kit(ctx, out);
    out.push(
        box(
            { ...ctx, font: UI_FONT },
            '',
            0,
            0,
            W,
            H,
            '#94a3b8',
            C.white,
            'browser',
        ),
    );
    k.rect(
        sidebar && !right ? SIDE : 0,
        top,
        W - (sidebar ? SIDE : 0),
        bottom - top,
        C.soft,
        C.soft,
    ); // content surface

    if (header) {
        k.line(0, top, W, top);
        const items = itemsOf(header);
        let lx = G,
            rx = W - G;
        // right side first: avatar, buttons, search (in reverse reading order)
        const rightItems = items.filter(
            (n) =>
                /profile|avatar|account|user|me$/i.test(n) ||
                ISBUTTON.test(n) ||
                /search/i.test(n),
        );
        const leftItems = items.filter((n) => !rightItems.includes(n));
        for (const n of [...rightItems].reverse()) {
            if (/profile|avatar|account|user|me$/i.test(n)) {
                rx -= 36;
                k.avatar(rx, BAR + 14, 36, '#dbeafe');
            } else if (/search/i.test(n)) {
                rx -= 260;
                k.input('Search…', rx, BAR + 13, 260, 38, true);
            } else {
                const bw = Math.max(84, k.width(n, 13, true) + 36);
                rx -= bw;
                k.button(n, rx, BAR + 14, true, 36);
            }
            rx -= 14;
        }
        for (const n of leftItems) {
            if (/logo|brand/i.test(n) || lx === G) {
                k.rect(lx, BAR + 18, 28, 28, C.blue, C.blue, 'rounded-rect');
                lx += 38;
                k.text(
                    /logo|brand/i.test(n) ? 'Brand' : n,
                    lx,
                    BAR + 38,
                    16,
                    C.strong,
                    true,
                );
                lx +=
                    k.width(/logo|brand/i.test(n) ? 'Brand' : n, 16, true) + 36;
            } else {
                k.text(n, lx, BAR + 37, 13, C.text, true);
                lx += k.width(n, 13, true) + 26;
            }
        }
        if (!leftItems.length) {
            k.rect(lx, BAR + 18, 28, 28, C.blue, C.blue, 'rounded-rect');
            k.text(bare(header.name), lx + 38, BAR + 38, 16, C.strong, true);
        }
        if (/sticky|fixed/i.test(header.name))
            out.push(
                box(
                    { ...ctx, font: UI_FONT },
                    'sticky',
                    W / 2 - 40,
                    top - 11,
                    80,
                    22,
                    C.blue,
                    C.blueSoft,
                    'tag',
                    11,
                    UI_FONT,
                ),
            );
    }
    if (sidebar) {
        const sx = right ? W - SIDE : 0;
        k.rect(sx, top, SIDE, bottom - top, C.white, C.white);
        k.line(right ? sx : sx + SIDE, top, right ? sx : sx + SIDE, bottom);
        k.text(
            bare(sidebar.name).toUpperCase(),
            sx + G,
            top + 34,
            10.5,
            C.muted,
            true,
        );
        navItems.forEach((n, i) => {
            const ny = top + 50 + i * 44;
            if (i === 0)
                k.rect(
                    sx + 12,
                    ny,
                    SIDE - 24,
                    36,
                    C.blueSoft,
                    C.blueSoft,
                    'rounded-rect',
                );
            k.icon(sx + 24, ny + 10, 16, i === 0 ? C.blue : C.muted);
            k.text(n, sx + 52, ny + 23, 13, i === 0 ? C.blue : C.text, true);
        });
    }
    out.push(...body);
    if (footer) {
        k.line(0, bottom, W, bottom);
        k.centred(
            footer.subs.length
                ? footer.subs.join('    ·    ')
                : bare(footer.name),
            W / 2,
            bottom + 31,
            12,
            C.muted,
        );
    }
    return out;
}

// ---- mobile screen ----

function mobileLayout(lines: string[], ctx: Ctx): BoardElement[] {
    const REGION: [RegExp, 'top' | 'tabs' | 'content'][] = [
        [
            /^(tab ?bar|bottom ?(nav|navigation|bar|tabs)|tabs?\s*\(bottom\)|nav\s*\(bottom\))/i,
            'tabs',
        ],
        [/^(top ?bar|app ?bar|header|nav ?bar|title ?bar|toolbar)/i, 'top'],
        [/^(content|main|body|screen|page)\b/i, 'content'],
    ];
    const regionOf = (n: string) =>
        REGION.find(([re]) => re.test(n))?.[1] ?? null;
    let topBar: Item | null = null,
        tabs: Item | null = null;
    const content: Item[] = [];
    for (const r of readTree(lines)) {
        const reg = regionOf(r.name);
        if (reg === 'top' && !topBar) topBar = r;
        else if (reg === 'tabs' && !tabs) tabs = r;
        else if (reg === 'content')
            content.push(
                ...r.children,
                ...r.subs.map((s) => ({
                    name: s,
                    subs: [],
                    children: [],
                    depth: r.depth + 1,
                })),
            );
        else content.push(r);
    }
    if (!topBar && !tabs && !content.length)
        throw new MermaidError(
            'Describe the screen: Top bar, content, Tabs (bottom)',
        );

    // the phone's screen sits inside the mobile-phone frame: 7%..93% wide, 10%..88% tall
    const PW = 390,
        SW = PW * 0.86,
        SX = PW * 0.07;
    const STATUS = 28,
        TOP = topBar ? 52 : 0,
        TABS = tabs ? 64 : 0,
        P = 14,
        G = 12;
    const body: BoardElement[] = [];
    let cy = STATUS + TOP + P;
    const fab = content.find((c) => /^(fab|floating)/i.test(c.name));
    for (const it of content) {
        if (it === fab) continue;
        cy += component(ctx, it, P, cy, SW - P * 2, body, true) + G;
    }
    const SH = Math.max(560, cy + P + TABS);
    const PH = SH / 0.78,
        SY = PH * 0.1;

    const out: BoardElement[] = [
        box(
            { ...ctx, font: UI_FONT },
            '',
            0,
            0,
            PW,
            PH,
            '#334155',
            C.white,
            'mobile-phone',
        ),
    ];
    const at = (els: BoardElement[]) =>
        els.map((el) => {
            // move screen-space content into the phone screen
            if (el.type === 'arrow')
                return {
                    ...el,
                    startPoint: {
                        x: el.startPoint.x + SX,
                        y: el.startPoint.y + SY,
                    },
                    endPoint: { x: el.endPoint.x + SX, y: el.endPoint.y + SY },
                };
            return 'x' in el
                ? ({ ...el, x: el.x + SX, y: el.y + SY } as BoardElement)
                : el;
        });
    const screen: BoardElement[] = [];
    const s = kit(ctx, screen);
    s.rect(0, STATUS + TOP, SW, SH - STATUS - TOP - TABS, C.soft, C.soft);
    // status bar
    s.text('9:41', 16, 19, 12, C.strong, true);
    s.rect(SW - 40, 9, 24, 12, C.white, C.strong, 'rounded-rect');
    s.rect(SW - 58, 10, 12, 10, C.strong, C.strong, 'rounded-rect');
    if (topBar) {
        const items = itemsOf(topBar);
        const lead = items.find((n) => /^(back|menu|close|‹|≡)$/i.test(n));
        const rest = items.filter((n) => n !== lead);
        const title =
            rest.find(
                (n) =>
                    !/^(search|filter|more|share|settings|add|edit|bell|notifications?|cart)$/i.test(
                        n,
                    ),
            ) ?? bare(topBar.name);
        const actions = rest.filter((n) => n !== title).slice(0, 3);
        if (lead)
            s.text(
                /menu|≡/i.test(lead) ? '≡' : /close/i.test(lead) ? '✕' : '‹',
                14,
                STATUS + 34,
                /menu|≡/i.test(lead) ? 22 : 26,
                C.strong,
                true,
            );
        s.centred(title, SW / 2, STATUS + 32, 16, C.strong, true);
        actions.forEach((_, i) =>
            s.icon(SW - 36 - i * 32, STATUS + 16, 20, C.text),
        );
        s.line(0, STATUS + TOP, SW, STATUS + TOP);
    }
    screen.push(...body);
    if (fab) {
        const d = 54;
        s.avatar(SW - P - d, SH - TABS - P - d, d, C.blue);
        s.centred(
            '+',
            SW - P - d / 2,
            SH - TABS - P - d / 2 + 9,
            26,
            C.white,
            true,
        );
    }
    if (tabs) {
        const names = itemsOf(tabs).slice(0, 5);
        const n = Math.max(1, names.length),
            slot = SW / n,
            ty = SH - TABS;
        s.rect(0, ty, SW, TABS, C.white, C.white);
        s.line(0, ty, SW, ty);
        names.forEach((t, i) => {
            const mx = i * slot + slot / 2;
            s.icon(mx - 11, ty + 12, 22, i === 0 ? C.blue : C.muted);
            s.centred(t, mx, ty + 52, 11, i === 0 ? C.blue : C.muted, i === 0);
        });
    }
    out.push(...at(screen));
    return out;
}
