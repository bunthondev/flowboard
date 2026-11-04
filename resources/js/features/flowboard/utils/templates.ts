import type {
    AnchorSide,
    ArtboardElement,
    BoardElement,
    ConnectorElement,
    FlowCardElement,
    FlowShapeType,
    FontFamily,
    Point,
    ShapeElement,
    TextElement,
} from '../types/board';
import {
    getAnchorPoint,
    getElementBox,
    syncConnectorAttachments,
} from './geometry';
import { newId } from './id';
import { applyArrowStyle, type ArrowStylePatch } from './arrowStyle';

export type TemplateCategory =
    | 'Process'
    | 'Software'
    | 'Data'
    | 'Product & UX'
    | 'Planning'
    | 'Team & business'
    | 'Strategy'
    | 'Learning';

export interface BoardTemplate {
    id: string;
    name: string;
    description: string;
    category: TemplateCategory;
    build: (origin: Point) => BoardElement[];
}

const INK = '#334155';
const GREEN = '#059669';
const RED = '#d92626';
const BLUE = '#2563eb';
const AMBER = '#d97706';
const PURPLE = '#7c3aed';
const CYAN = '#0891b2';
const SLATE = '#64748b';
const TINT = {
    green: 'rgba(236, 253, 245, 0.7)',
    red: 'rgba(254, 242, 242, 0.7)',
    amber: 'rgba(255, 251, 235, 0.7)',
    blue: 'rgba(239, 246, 255, 0.7)',
    purple: 'rgba(245, 243, 255, 0.7)',
    slate: 'rgba(241, 245, 249, 0.6)',
};

const shape = (
    shapeType: FlowShapeType,
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    color = INK,
    fillColor?: string,
): ShapeElement => ({
    id: newId('shape'),
    type: 'shape',
    shapeType,
    x,
    y,
    width: w,
    height: h,
    color,
    fillColor,
    strokeWidth: 2.5,
    label,
    fontFamily: 'Caveat',
    fontSize: 20,
});

const card = (
    title: string,
    bullets: string[],
    x: number,
    y: number,
    color = INK,
    bgFill?: string,
    fontFamily: FontFamily = 'Caveat',
): FlowCardElement => ({
    id: newId('card'),
    type: 'card',
    x,
    y,
    width: 200,
    height: 100,
    title,
    bullets,
    color,
    bgFill,
    fontFamily,
});

const lane = (
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fill = 'rgba(241, 245, 249, 0.6)',
): ArtboardElement => ({
    id: newId('artboard'),
    type: 'artboard',
    x,
    y,
    width: w,
    height: h,
    name,
    fill,
});

const text = (t: string, x: number, y: number, color = INK): TextElement => ({
    id: newId('text'),
    type: 'text',
    x,
    y,
    text: t,
    fontSize: 24,
    color,
    fontFamily: 'Caveat',
    isHeading: true,
});

/** Plain (non-heading) text; `y` is the baseline. */
const label = (
    t: string,
    x: number,
    y: number,
    color = INK,
    fontSize = 20,
): TextElement => ({
    id: newId('text'),
    type: 'text',
    x,
    y,
    text: t,
    fontSize,
    color,
    fontFamily: 'Caveat',
});

/** Free-standing line between two points (axes, bones, sequence messages); not glued to anything. */
const line = (
    from: Point,
    to: Point,
    opts: {
        label?: string;
        color?: string;
        dashed?: boolean;
        head?: boolean;
        width?: number;
        look?: ArrowStylePatch;
    } = {},
): ConnectorElement =>
    applyArrowStyle(
        {
            id: newId('arrow'),
            type: 'arrow',
            startPoint: from,
            endPoint: to,
            color: opts.color ?? INK,
            strokeWidth: opts.width ?? 2.5,
            style: 'straight',
            label: opts.label,
            dashed: opts.dashed,
            showArrowheads: opts.head ?? true,
        },
        opts.look ?? {},
    );

/** Arrow glued to both nodes; sides are re-picked to face each other. Points are filled by syncConnectorAttachments. */
const link = (
    from: BoardElement,
    to: BoardElement,
    opts: {
        label?: string;
        color?: string;
        style?: ConnectorElement['style'];
        fromSide?: AnchorSide;
        toSide?: AnchorSide;
        dashed?: boolean;
        head?: boolean;
        fixed?: boolean; // keep fromSide/toSide (e.g. card row anchors) instead of re-picking them as nodes move
        look?: ArrowStylePatch; // heads / pattern (e.g. hollow triangle for inheritance)
    } = {},
): ConnectorElement => {
    const auto = !opts.fixed; // sides re-pick when nodes move; fromSide/toSide only set the starting look
    return applyArrowStyle(
        {
            id: newId('arrow'),
            type: 'arrow',
            startPoint: getAnchorPoint(from, opts.fromSide ?? 'bottom') ?? {
                x: 0,
                y: 0,
            },
            endPoint: getAnchorPoint(to, opts.toSide ?? 'top') ?? {
                x: 0,
                y: 0,
            },
            color: opts.color ?? INK,
            strokeWidth: 2.5,
            style: opts.style ?? 'orthogonal',
            label: opts.label,
            dashed: opts.dashed,
            showArrowheads: opts.head,
            startAttachment: {
                elementId: from.id,
                side: opts.fromSide ?? 'bottom',
                auto,
            },
            endAttachment: {
                elementId: to.id,
                side: opts.toSide ?? 'top',
                auto,
            },
        },
        opts.look ?? {},
    );
};

const shift = (p: Point, dx: number, dy: number): Point => ({
    x: p.x + dx,
    y: p.y + dy,
});

/** Move every element so the bounding box centre of the whole set lands on `origin`. */
function centerOn(elements: BoardElement[], origin: Point): BoardElement[] {
    let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
    for (const el of elements) {
        const b = getElementBox(el);
        if (!b) continue;
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.width);
        maxY = Math.max(maxY, b.y + b.height);
    }
    if (minX === Infinity) return elements;
    const dx = Math.round(origin.x - (minX + maxX) / 2);
    const dy = Math.round(origin.y - (minY + maxY) / 2);
    const moved = elements.map((el): BoardElement => {
        if (el.type === 'arrow' || el.type === 'branch') {
            return {
                ...el,
                startPoint: shift(el.startPoint, dx, dy),
                endPoint: shift(el.endPoint, dx, dy),
                branchTargets: el.branchTargets?.map((p) => shift(p, dx, dy)),
                cornerWaypoints: el.cornerWaypoints?.map((p) =>
                    shift(p, dx, dy),
                ),
            };
        }
        if (el.type === 'stroke')
            return { ...el, points: el.points.map((p) => shift(p, dx, dy)) };
        if (!('x' in el)) return el;
        return { ...el, x: el.x + dx, y: el.y + dy };
    });
    return syncConnectorAttachments(moved);
}

const basicFlowchart = (origin: Point): BoardElement[] => {
    const start = shape('pill', 'Start', 0, 0, 140, 60, GREEN);
    const process = shape('rect', 'Process step', -5, 120, 150, 70, BLUE);
    const decision = shape('diamond', 'Approved?', -10, 250, 160, 100, AMBER);
    const yes = shape('rect', 'Publish', -200, 420, 150, 70, BLUE);
    const no = shape('rect', 'Revise', 200, 420, 150, 70, BLUE);
    const end = shape('pill', 'End', -195, 560, 140, 60, RED);
    return centerOn(
        [
            start,
            process,
            decision,
            yes,
            no,
            end,
            link(start, process),
            link(process, decision),
            link(decision, yes, {
                label: 'Yes',
                fromSide: 'left',
                toSide: 'top',
            }),
            link(decision, no, {
                label: 'No',
                fromSide: 'right',
                toSide: 'top',
            }),
            link(yes, end),
            link(no, process, {
                fromSide: 'right',
                toSide: 'right',
                style: 'orthogonal',
            }),
        ],
        origin,
    );
};

const swimlane = (origin: Point): BoardElement[] => {
    const W = 960,
        H = 170;
    const lanes = [
        lane('Customer', 0, 0, W, H),
        lane('Support', 0, H, W, H, 'rgba(239, 246, 255, 0.7)'),
        lane('Engineering', 0, H * 2, W, H),
    ];
    const a = shape('pill', 'Submit request', 40, 50, 150, 60, GREEN);
    const b = shape('rect', 'Triage', 250, H + 45, 140, 70, BLUE);
    const c = shape('diamond', 'Bug?', 450, H + 30, 130, 100, AMBER);
    const d = shape('rect', 'Fix issue', 640, H * 2 + 45, 140, 70, BLUE);
    const e = shape('rect', 'Reply', 640, H + 45, 140, 70, BLUE);
    const f = shape('pill', 'Resolved', 800, 50, 130, 60, RED);
    return centerOn(
        [
            ...lanes,
            a,
            b,
            c,
            d,
            e,
            f,
            link(a, b),
            link(b, c),
            link(c, d, { label: 'Yes' }),
            link(c, e, { label: 'No', fromSide: 'right', toSide: 'left' }),
            link(d, e, { fromSide: 'top', toSide: 'bottom' }),
            link(e, f),
        ],
        origin,
    );
};

const kanban = (origin: Point): BoardElement[] => {
    const colW = 260,
        colH = 460,
        gap = 30;
    const cols: [string, string[], string, string][] = [
        [
            'To do',
            ['Write brief', 'Collect feedback', 'Plan release'],
            RED,
            'rgba(254, 242, 242, 0.7)',
        ],
        [
            'Doing',
            ['Build prototype', 'Review designs'],
            AMBER,
            'rgba(255, 251, 235, 0.7)',
        ],
        ['Done', ['Kick-off meeting'], GREEN, 'rgba(236, 253, 245, 0.7)'],
    ];
    const out: BoardElement[] = [];
    cols.forEach(([name, items, color, fill], i) => {
        const x = i * (colW + gap);
        out.push(lane(name, x, 0, colW, colH, fill));
        items.forEach((t, j) =>
            out.push(card(t, [], x + 30, 60 + j * 120, color, '#ffffff')),
        );
    });
    return centerOn(out, origin);
};

const mindMap = (origin: Point): BoardElement[] => {
    const center = shape(
        'circle',
        'Main idea',
        -80,
        -80,
        160,
        160,
        BLUE,
        'rgba(219, 234, 254, 0.7)',
    );
    const topics = [
        'Goals',
        'Audience',
        'Content',
        'Budget',
        'Timeline',
        'Risks',
    ];
    const colors = [GREEN, BLUE, AMBER, RED, '#7c3aed', '#0891b2'];
    const out: BoardElement[] = [center];
    const links: BoardElement[] = [];
    topics.forEach((t, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / topics.length;
        const cx = Math.cos(angle) * 300,
            cy = Math.sin(angle) * 220;
        const node = shape(
            'rounded-rect',
            t,
            cx - 65,
            cy - 30,
            130,
            60,
            colors[i],
        );
        out.push(node);
        links.push(link(center, node, { color: colors[i], style: 'curved' }));
    });
    return centerOn([...out, ...links], origin);
};

const retro = (origin: Point): BoardElement[] => {
    const colW = 280,
        colH = 420,
        gap = 30;
    const cols: [string, string, string, string[]][] = [
        ['Went well', GREEN, 'rgba(236, 253, 245, 0.7)', ['Add a note']],
        ['To improve', AMBER, 'rgba(255, 251, 235, 0.7)', ['Add a note']],
        ['Actions', BLUE, 'rgba(239, 246, 255, 0.7)', ['Add an action']],
    ];
    const out: BoardElement[] = [];
    cols.forEach(([name, color, fill, notes], i) => {
        const x = i * (colW + gap);
        out.push(lane(name, x, 0, colW, colH, fill));
        notes.forEach((n, j) =>
            out.push(card(n, [], x + 30, 60 + j * 120, color, '#ffffff')),
        );
    });
    out.push(text('Sprint retrospective', 0, -20));
    return centerOn(out, origin);
};

// ---- Process ----

const serviceBlueprint = (origin: Point): BoardElement[] => {
    const W = 1040,
        H = 130;
    const stages = ['Discover', 'Order', 'Receive', 'Get help'];
    const colX = (i: number) => 190 + i * 210;
    const out: BoardElement[] = [
        lane('Customer actions', 0, 0, W, H, TINT.blue),
        lane('Frontstage', 0, H, W, H),
        lane('Backstage', 0, H * 2, W, H, TINT.purple),
        lane('Support processes', 0, H * 3, W, H),
    ];
    stages.forEach((st, i) =>
        out.push(label(st, colX(i) + 20, -16, SLATE, 22)),
    );
    const customer = [
        'Browse site',
        'Place order',
        'Open parcel',
        'Contact us',
    ].map((t, i) => shape('rounded-rect', t, colX(i), 35, 150, 60, BLUE));
    const front = ['Product pages', 'Checkout', 'Delivery', 'Chat widget'].map(
        (t, i) => shape('rect', t, colX(i), H + 35, 150, 60, GREEN),
    );
    const back = [
        'Search index',
        'Payment check',
        'Pick & pack',
        'Agent console',
    ].map((t, i) => shape('rect', t, colX(i), H * 2 + 35, 150, 60, PURPLE));
    const support = ['CMS', 'Payments API', 'Warehouse', 'Help desk'].map(
        (t, i) => shape('subprocess', t, colX(i), H * 3 + 35, 150, 60, SLATE),
    );
    out.push(...customer, ...front, ...back, ...support);
    out.push(
        line(
            { x: 0, y: H * 2 },
            { x: W, y: H * 2 },
            {
                dashed: true,
                head: false,
                color: RED,
                label: 'Line of visibility',
            },
        ),
    );
    stages.forEach((_, i) => {
        out.push(
            link(customer[i], front[i]),
            link(front[i], back[i]),
            link(back[i], support[i]),
        );
    });
    out.push(text('Service blueprint', 0, -60));
    return centerOn(out, origin);
};

const userJourney = (origin: Point): BoardElement[] => {
    const colW = 210,
        colH = 520;
    const stages: [string, string, string, number][] = [
        // stage, action, touchpoint, feeling (-2..2)
        ['Aware', 'Sees an ad', 'Social media', 1],
        ['Consider', 'Compares plans', 'Pricing page', 0],
        ['Buy', 'Signs up', 'Checkout', -1],
        ['Use', 'First project', 'App', 2],
        ['Recommend', 'Invites a friend', 'Email', 2],
    ];
    const out: BoardElement[] = [];
    const dots: ShapeElement[] = [];
    stages.forEach(([stage, action, touch, feel], i) => {
        const x = i * colW;
        out.push(
            lane(stage, x, 0, colW - 10, colH, i % 2 ? TINT.slate : TINT.blue),
        );
        out.push(
            card(action, [`Touchpoint: ${touch}`], x + 15, 50, BLUE, '#ffffff'),
        );
        const color = feel > 0 ? GREEN : feel < 0 ? RED : AMBER;
        const dot = shape(
            'circle',
            feel > 0 ? '+' + feel : String(feel),
            x + colW / 2 - 25,
            370 - feel * 50,
            40,
            40,
            color,
            '#ffffff',
        );
        dots.push(dot);
    });
    out.push(label('Feeling', -90, 375, SLATE, 22));
    out.push(...dots);
    for (let i = 1; i < dots.length; i++)
        out.push(
            link(dots[i - 1], dots[i], {
                style: 'curved',
                head: false,
                fromSide: 'right',
                toSide: 'left',
                color: SLATE,
            }),
        );
    out.push(text('User journey', 0, -30));
    return centerOn(out, origin);
};

// ---- Software ----

const architecture = (origin: Point): BoardElement[] => {
    const user = shape('actor', 'User', 0, 150, 80, 120, INK);
    const cdn = shape('cloud', 'CDN', 140, 160, 160, 100, CYAN);
    const vpc = lane('Cloud (VPC)', 360, 0, 720, 440, TINT.slate);
    const gateway = shape('hexagon', 'API gateway', 400, 170, 160, 80, BLUE);
    const auth = shape('hexagon', 'Auth service', 640, 60, 160, 80, PURPLE);
    const orders = shape(
        'hexagon',
        'Orders service',
        640,
        280,
        160,
        80,
        PURPLE,
    );
    const db = shape('cylinder', 'Postgres', 900, 40, 130, 110, GREEN);
    const queue = shape('queue', 'Events', 880, 290, 170, 64, AMBER);
    const payments = shape(
        'cloud',
        'Payment provider',
        1230,
        270,
        190,
        100,
        SLATE,
    );
    return centerOn(
        [
            vpc,
            user,
            cdn,
            gateway,
            auth,
            orders,
            db,
            queue,
            payments,
            link(user, cdn, { fromSide: 'right', toSide: 'left' }),
            link(cdn, gateway, { fromSide: 'right', toSide: 'left' }),
            link(gateway, auth, { fromSide: 'right', toSide: 'left' }),
            link(gateway, orders, { fromSide: 'right', toSide: 'left' }),
            link(auth, db, { fromSide: 'right', toSide: 'left' }),
            link(orders, db, { fromSide: 'top', toSide: 'bottom' }),
            link(orders, queue, { fromSide: 'right', toSide: 'left' }),
            link(queue, payments, {
                fromSide: 'right',
                toSide: 'left',
                dashed: true,
                label: 'HTTPS',
            }),
            text('System architecture', 0, -30),
        ],
        origin,
    );
};

/** Infrastructure icon tile (see utils/infraIcons) */
const infra = (
    id: string,
    label: string,
    x: number,
    y: number,
    color = INK,
): ShapeElement => ({
    ...shape(`icon:${id}`, label, x, y, 120, 100, color),
    fontSize: 18,
});

const cloudInfra = (origin: Point): BoardElement[] => {
    const users = infra('users', 'Users', 0, 230);
    const dns = infra('dns', 'DNS', 190, 40, CYAN);
    const cdn = infra('cdn', 'CDN', 190, 230, CYAN);
    const waf = infra('waf', 'WAF', 370, 230, RED);
    const vpc = lane('Production VPC', 540, 0, 780, 600, TINT.slate);
    const lb = infra('load-balancer', 'Load balancer', 580, 230, CYAN);
    const app1 = infra('container', 'App (1)', 770, 110, BLUE);
    const app2 = infra('container', 'App (2)', 770, 350, BLUE);
    const cache = infra('cache', 'Cache', 960, 40, GREEN);
    const db = infra('database', 'Database', 960, 230, GREEN);
    const queue = infra('queue', 'Queue', 960, 430, AMBER);
    const worker = infra('worker', 'Worker', 1160, 430, BLUE);
    const storage = infra('object-storage', 'Object storage', 1160, 230, GREEN);
    const monitoring = infra('monitoring', 'Monitoring', 370, 460, SLATE);
    return centerOn(
        [
            vpc,
            users,
            dns,
            cdn,
            waf,
            lb,
            app1,
            app2,
            cache,
            db,
            queue,
            worker,
            storage,
            monitoring,
            link(users, dns, {
                fromSide: 'top',
                toSide: 'left',
                dashed: true,
                label: 'lookup',
            }),
            link(users, cdn, { fromSide: 'right', toSide: 'left' }),
            link(cdn, waf, { fromSide: 'right', toSide: 'left' }),
            link(waf, lb, {
                fromSide: 'right',
                toSide: 'left',
                label: 'HTTPS',
            }),
            link(lb, app1, { fromSide: 'right', toSide: 'left' }),
            link(lb, app2, { fromSide: 'right', toSide: 'left' }),
            link(app1, cache, { fromSide: 'right', toSide: 'left' }),
            link(app1, db, { fromSide: 'right', toSide: 'left' }),
            link(app2, db, { fromSide: 'right', toSide: 'left' }),
            link(app2, queue, { fromSide: 'right', toSide: 'left' }),
            link(queue, worker, { fromSide: 'right', toSide: 'left' }),
            link(worker, storage, { fromSide: 'top', toSide: 'bottom' }),
            link(monitoring, app2, {
                fromSide: 'right',
                toSide: 'bottom',
                dashed: true,
                color: SLATE,
            }),
            text('Cloud infrastructure', 0, -30),
        ],
        origin,
    );
};

const sequence = (origin: Point): BoardElement[] => {
    const names = ['Browser', 'API', 'Auth service', 'Database'];
    const W = 140,
        gap = 230,
        H = 470;
    const lifelines = names.map((n, i) =>
        shape('lifeline', n, i * gap, 0, W, H, i === 0 ? BLUE : INK),
    );
    const cx = (i: number) => i * gap + W / 2;
    const msgs: [number, number, string, boolean][] = [
        [0, 1, 'POST /login', false],
        [1, 2, 'verify(credentials)', false],
        [2, 3, 'SELECT user', false],
        [3, 2, 'user row', true],
        [2, 1, 'session token', true],
        [1, 0, '200 OK + cookie', true],
    ];
    const lines = msgs.map(([from, to, text, reply], i) =>
        line(
            { x: cx(from), y: 100 + i * 58 },
            { x: cx(to), y: 100 + i * 58 },
            { label: text, dashed: reply, color: reply ? SLATE : INK },
        ),
    );
    return centerOn(
        [...lifelines, ...lines, text('Sign-in sequence', 0, -30)],
        origin,
    );
};

const stateMachine = (origin: Point): BoardElement[] => {
    const start = shape('circle', '', 0, 38, 28, 28, INK, INK);
    const draft = shape('rounded-rect', 'Draft', 90, 20, 140, 64, BLUE);
    const review = shape('rounded-rect', 'In review', 330, 20, 140, 64, AMBER);
    const approved = shape('rounded-rect', 'Approved', 570, 20, 140, 64, GREEN);
    const rejected = shape('rounded-rect', 'Rejected', 330, 200, 140, 64, RED);
    const published = shape(
        'rounded-rect',
        'Published',
        570,
        200,
        140,
        64,
        GREEN,
    );
    const end = shape('circle', '', 625, 340, 30, 30, INK, INK);
    return centerOn(
        [
            start,
            draft,
            review,
            approved,
            rejected,
            published,
            end,
            link(start, draft, { fromSide: 'right', toSide: 'left' }),
            link(draft, review, {
                fromSide: 'right',
                toSide: 'left',
                label: 'submit',
            }),
            link(review, approved, {
                fromSide: 'right',
                toSide: 'left',
                label: 'approve',
            }),
            link(review, rejected, { label: 'reject' }),
            link(rejected, draft, {
                fromSide: 'left',
                toSide: 'bottom',
                label: 'revise',
            }),
            link(approved, published, { label: 'publish' }),
            link(published, end),
            text('Document lifecycle', 0, -30),
        ],
        origin,
    );
};

const erDiagram = (origin: Point): BoardElement[] => {
    const customer = card(
        'Customer',
        ['id (PK)', 'name', 'email'],
        0,
        0,
        BLUE,
        '#ffffff',
    );
    const order = card(
        'Order',
        ['id (PK)', 'customer_id (FK)', 'status', 'created_at'],
        330,
        0,
        PURPLE,
        '#ffffff',
    );
    const item = card(
        'Order item',
        ['id (PK)', 'order_id (FK)', 'product_id (FK)', 'quantity'],
        660,
        0,
        AMBER,
        '#ffffff',
    );
    const product = card(
        'Product',
        ['id (PK)', 'name', 'price'],
        660,
        260,
        GREEN,
        '#ffffff',
    );
    return centerOn(
        [
            customer,
            order,
            item,
            product,
            link(customer, order, {
                fromSide: 'header-right',
                toSide: 'header-left',
                label: '1 : N',
                fixed: true,
            }),
            link(order, item, {
                fromSide: 'header-right',
                toSide: 'header-left',
                label: '1 : N',
                fixed: true,
            }),
            link(product, item, {
                fromSide: 'top',
                toSide: 'bottom',
                label: '1 : N',
            }),
            text('Entity relationships', 0, -30),
        ],
        origin,
    );
};

const dbSchema = (origin: Point): BoardElement[] => {
    const font: FontFamily = 'Plus Jakarta Sans';
    const users = card(
        'users',
        ['id  uuid  PK', 'email  text', 'created_at  timestamptz'],
        0,
        0,
        BLUE,
        '#ffffff',
        font,
    );
    const posts = card(
        'posts',
        [
            'id  uuid  PK',
            'author_id  uuid  FK',
            'title  text',
            'published  bool',
        ],
        380,
        0,
        PURPLE,
        '#ffffff',
        font,
    );
    const comments = card(
        'comments',
        [
            'id  uuid  PK',
            'post_id  uuid  FK',
            'author_id  uuid  FK',
            'body  text',
        ],
        380,
        240,
        AMBER,
        '#ffffff',
        font,
    );
    return centerOn(
        [
            users,
            posts,
            comments,
            // foreign key row -> primary key row
            link(posts, users, {
                fromSide: 'line-1-left',
                toSide: 'line-0-right',
                fixed: true,
            }),
            link(comments, posts, {
                fromSide: 'line-1-right',
                toSide: 'line-0-right',
                fixed: true,
            }),
            link(comments, users, {
                fromSide: 'line-2-left',
                toSide: 'line-0-left',
                fixed: true,
            }),
            text('Database schema', 0, -30),
        ],
        origin,
    );
};

const umlClass = (origin: Point): BoardElement[] => {
    const font: FontFamily = 'Plus Jakarta Sans';
    const animal = card(
        'Animal',
        [
            '- name: string',
            '- age: int',
            '---',
            '+ speak(): void',
            '+ move(): void',
        ],
        260,
        0,
        BLUE,
        '#ffffff',
        font,
    );
    const dog = card(
        'Dog',
        ['- breed: string', '---', '+ fetch(): void'],
        80,
        300,
        PURPLE,
        '#ffffff',
        font,
    );
    const cat = card(
        'Cat',
        ['- indoor: bool', '---', '+ purr(): void'],
        440,
        300,
        PURPLE,
        '#ffffff',
        font,
    );
    const owner = card(
        'Owner',
        ['- name: string', '---', '+ adopt(a: Animal)'],
        680,
        0,
        GREEN,
        '#ffffff',
        font,
    );
    return centerOn(
        [
            animal,
            dog,
            cat,
            owner,
            link(dog, animal, {
                fromSide: 'top',
                toSide: 'bottom',
                label: 'extends',
            }),
            link(cat, animal, {
                fromSide: 'top',
                toSide: 'bottom',
                label: 'extends',
            }),
            link(owner, animal, {
                fromSide: 'left',
                toSide: 'right',
                label: '1 owns *',
                dashed: true,
            }),
            text('Class diagram', 0, -30),
        ],
        origin,
    );
};

const deployment = (origin: Point): BoardElement[] => {
    const internet = shape('cloud', 'Internet', 0, 180, 160, 100, SLATE);
    const vpc = lane('Production VPC', 220, 0, 860, 470, TINT.slate);
    const pub = lane('Public subnet', 250, 50, 230, 390, TINT.blue);
    const priv = lane('Private subnet', 510, 50, 540, 390, TINT.purple);
    const lb = shape('hexagon', 'Load balancer\n:443', 285, 190, 160, 80, BLUE);
    const app1 = shape(
        'rect',
        'app (replica 1)\n:8080',
        545,
        110,
        170,
        70,
        PURPLE,
    );
    const app2 = shape(
        'rect',
        'app (replica 2)\n:8080',
        545,
        280,
        170,
        70,
        PURPLE,
    );
    const primary = shape(
        'cylinder',
        'Postgres\nprimary',
        800,
        90,
        130,
        110,
        GREEN,
    );
    const replica = shape(
        'cylinder',
        'Postgres\nreplica',
        800,
        270,
        130,
        110,
        GREEN,
    );
    return centerOn(
        [
            vpc,
            pub,
            priv,
            internet,
            lb,
            app1,
            app2,
            primary,
            replica,
            link(internet, lb, { fromSide: 'right', toSide: 'left' }),
            link(lb, app1, { fromSide: 'right', toSide: 'left' }),
            link(lb, app2, { fromSide: 'right', toSide: 'left' }),
            link(app1, primary, { fromSide: 'right', toSide: 'left' }),
            link(app2, primary, { fromSide: 'right', toSide: 'left' }),
            link(primary, replica, { label: 'replication', dashed: true }),
            text('Deployment', 0, -30),
        ],
        origin,
    );
};

const dependencyGraph = (origin: Point): BoardElement[] => {
    const node = (t: string, x: number, y: number, color = INK) =>
        shape('rounded-rect', t, x, y, 150, 56, color);
    const app = node('app', 255, 0, BLUE);
    const ui = node('ui', 0, 150, PURPLE);
    const client = node('api-client', 255, 150, PURPLE);
    const auth = node('auth', 510, 150, PURPLE);
    const tokens = node('design-tokens', 0, 300, SLATE);
    const http = node('http', 255, 300, SLATE);
    const crypto = node('crypto', 510, 300, SLATE);
    return centerOn(
        [
            app,
            ui,
            client,
            auth,
            tokens,
            http,
            crypto,
            link(app, ui),
            link(app, client),
            link(app, auth),
            link(ui, tokens),
            link(client, http),
            link(client, auth, { fromSide: 'right', toSide: 'left' }),
            link(auth, http),
            link(auth, crypto),
            label('arrow = depends on', 0, 420, SLATE, 18),
            text('Dependency graph', 0, -30),
        ],
        origin,
    );
};

const layerStack = (origin: Point): BoardElement[] => {
    const layers: [string, boolean][] = [
        ['Presentation (UI)', false],
        ['Application (use cases)', false],
        ['Domain (business rules)', true],
        ['Infrastructure (DB, queues, APIs)', false],
    ];
    const out: BoardElement[] = layers.map(([t, hi], i) =>
        shape(
            'rect',
            t,
            0,
            i * 78,
            520,
            64,
            hi ? BLUE : SLATE,
            hi ? 'rgba(219, 234, 254, 0.9)' : '#ffffff',
        ),
    );
    out.push(
        line(
            { x: 560, y: 10 },
            { x: 560, y: 290 },
            { label: 'depends on', color: SLATE },
        ),
    );
    out.push(text('Layered architecture', 0, -30));
    return centerOn(out, origin);
};

// ---- Data ----

const dataPipeline = (origin: Point): BoardElement[] => {
    const appDb = shape('cylinder', 'App DB', 0, 0, 130, 100, SLATE);
    const saas = shape('cloud', 'SaaS APIs', -15, 140, 160, 100, SLATE);
    const files = shape('document', 'CSV files', -10, 290, 150, 90, SLATE);
    const ingest = shape('hexagon', 'Ingest', 240, 150, 150, 80, BLUE);
    const transform = shape(
        'subprocess',
        'Transform',
        450,
        150,
        160,
        80,
        PURPLE,
    );
    const warehouse = shape('cylinder', 'Warehouse', 680, 135, 140, 110, GREEN);
    const bi = shape('document', 'Dashboards', 890, 145, 150, 90, AMBER);
    return centerOn(
        [
            appDb,
            saas,
            files,
            ingest,
            transform,
            warehouse,
            bi,
            link(appDb, ingest, { fromSide: 'right', toSide: 'left' }),
            link(saas, ingest, { fromSide: 'right', toSide: 'left' }),
            link(files, ingest, { fromSide: 'right', toSide: 'left' }),
            link(ingest, transform, { fromSide: 'right', toSide: 'left' }),
            link(transform, warehouse, { fromSide: 'right', toSide: 'left' }),
            link(warehouse, bi, { fromSide: 'right', toSide: 'left' }),
            label('Data engineer', 250, 275, SLATE, 18),
            label('Analytics engineer', 445, 275, SLATE, 18),
            label('Analyst', 920, 275, SLATE, 18),
            text('Data pipeline', 0, -40),
        ],
        origin,
    );
};

const medallion = (origin: Point): BoardElement[] => {
    const colW = 260,
        colH = 380,
        gap = 30;
    const tiers: [string, string, string, string[]][] = [
        ['Bronze (raw)', AMBER, TINT.amber, ['raw_orders', 'raw_events']],
        ['Silver (clean)', SLATE, TINT.slate, ['orders', 'events']],
        [
            'Gold (business)',
            '#ca8a04',
            'rgba(254, 249, 195, 0.7)',
            ['daily_revenue'],
        ],
    ];
    const out: BoardElement[] = [];
    const cols: ShapeElement[][] = [];
    tiers.forEach(([name, color, fill, tables], i) => {
        const x = i * (colW + gap);
        out.push(lane(name, x, 0, colW, colH, fill));
        const shapes = tables.map((t, j) =>
            shape('cylinder', t, x + 60, 70 + j * 150, 140, 100, color),
        );
        cols.push(shapes);
        out.push(...shapes);
    });
    out.push(
        link(cols[0][0], cols[1][0], { fromSide: 'right', toSide: 'left' }),
    );
    out.push(
        link(cols[0][1], cols[1][1], { fromSide: 'right', toSide: 'left' }),
    );
    out.push(
        link(cols[1][0], cols[2][0], { fromSide: 'right', toSide: 'left' }),
    );
    out.push(
        link(cols[1][1], cols[2][0], { fromSide: 'right', toSide: 'left' }),
    );
    out.push(text('Medallion architecture', 0, -30));
    return centerOn(out, origin);
};

// ---- Planning ----

const timeline = (origin: Point): BoardElement[] => {
    const events: [string, string, string][] = [
        ['Jan', 'Kick-off', BLUE],
        ['Mar', 'Prototype', PURPLE],
        ['Jun', 'Beta', AMBER],
        ['Sep', 'Launch', GREEN],
        ['Dec', 'Scale up', CYAN],
    ];
    const out: BoardElement[] = [
        line({ x: 0, y: 200 }, { x: 1080, y: 200 }, { color: SLATE, width: 3 }),
    ];
    events.forEach(([when, what, color], i) => {
        const x = 80 + i * 220;
        const up = i % 2 === 0;
        out.push(
            line(
                { x, y: up ? 120 : 280 },
                { x, y: 200 },
                { head: false, color, width: 2 },
            ),
        );
        out.push(shape('circle', '', x - 12, 188, 24, 24, color, color));
        out.push(label(when, x - 20, up ? 70 : 320, SLATE, 18));
        out.push(label(what, x - 40, up ? 100 : 350, color, 24));
    });
    out.push(text('Project timeline', 0, -10));
    return centerOn(out, origin);
};

const gantt = (origin: Point): BoardElement[] => {
    const weeks = 8,
        colW = 90,
        rowH = 56,
        left = 180;
    const tasks: [string, number, number, string][] = [
        ['Research', 0, 2, BLUE],
        ['Design', 1, 3, PURPLE],
        ['Build', 3, 4, AMBER],
        ['Test', 5, 2, CYAN],
        ['Launch prep', 6, 2, GREEN],
    ];
    const out: BoardElement[] = [
        lane(
            'Project plan',
            -20,
            -70,
            left + weeks * colW + 40,
            tasks.length * rowH + 150,
            TINT.slate,
        ),
    ];
    for (let w = 0; w < weeks; w++)
        out.push(label(`W${w + 1}`, left + w * colW + 30, -10, SLATE, 18));
    const bars: ShapeElement[] = [];
    tasks.forEach(([name, start, len, color], i) => {
        const y = 10 + i * rowH;
        out.push(label(name, 0, y + 28, INK, 22));
        const bar = shape(
            'rounded-rect',
            `${len}w`,
            left + start * colW,
            y,
            len * colW - 6,
            36,
            color,
            color === BLUE ? 'rgba(219, 234, 254, 0.9)' : '#ffffff',
        );
        bars.push(bar);
    });
    out.push(...bars);
    out.push(
        shape(
            'diamond',
            'Launch',
            left + 8 * colW - 50,
            10 + tasks.length * rowH - 4,
            100,
            44,
            RED,
            '#ffffff',
        ),
    );
    out.push(
        link(bars[1], bars[2], {
            fromSide: 'bottom',
            toSide: 'left',
            color: SLATE,
        }),
    );
    out.push(
        link(bars[2], bars[3], {
            fromSide: 'bottom',
            toSide: 'left',
            color: SLATE,
        }),
    );
    out.push(text('Gantt chart', 0, -90));
    return centerOn(out, origin);
};

const storyMap = (origin: Point): BoardElement[] => {
    const colW = 240;
    const activities: [string, string[], string[], string[]][] = [
        // activity, steps, release 1 stories, release 2 stories
        ['Sign up', ['Create account'], ['Email sign-up'], ['Social login']],
        ['Browse', ['Search', 'Filter'], ['Keyword search'], ['Saved filters']],
        ['Purchase', ['Checkout'], ['Card payment'], ['Wallets']],
        ['Track order', ['Order status'], ['Status page'], ['Push alerts']],
    ];
    const out: BoardElement[] = [];
    activities.forEach(([act, steps, r1, r2], i) => {
        const x = i * colW;
        out.push(card(act, [], x, 0, BLUE, 'rgba(219, 234, 254, 0.9)'));
        steps.forEach((st, j) =>
            out.push(card(st, [], x, 110 + j * 80, AMBER, '#ffffff')),
        );
        r1.forEach((st, j) =>
            out.push(card(st, [], x, 330 + j * 80, GREEN, '#ffffff')),
        );
        r2.forEach((st, j) =>
            out.push(card(st, [], x, 490 + j * 80, PURPLE, '#ffffff')),
        );
    });
    const W = activities.length * colW;
    out.push(
        line(
            { x: -20, y: 290 },
            { x: W, y: 290 },
            {
                dashed: true,
                head: false,
                color: GREEN,
                label: 'Release 1 (MVP)',
            },
        ),
    );
    out.push(
        line(
            { x: -20, y: 450 },
            { x: W, y: 450 },
            { dashed: true, head: false, color: PURPLE, label: 'Release 2' },
        ),
    );
    out.push(text('Story map', 0, -30));
    return centerOn(out, origin);
};

// ---- Strategy ----

const quadrant = (origin: Point): BoardElement[] => {
    const S = 300;
    const out: BoardElement[] = [
        lane('Quick wins', 0, 0, S, S, TINT.green),
        lane('Big bets', S, 0, S, S, TINT.blue),
        lane('Fill-ins', 0, S, S, S, TINT.slate),
        lane('Money pits', S, S, S, S, TINT.red),
    ];
    out.push(
        line(
            { x: -20, y: 2 * S + 20 },
            { x: -20, y: -10 },
            { color: SLATE, label: 'Impact' },
        ),
    );
    out.push(
        line(
            { x: -20, y: 2 * S + 20 },
            { x: 2 * S + 10, y: 2 * S + 20 },
            { color: SLATE, label: 'Effort' },
        ),
    );
    const items: [string, number, number, string][] = [
        ['Onboarding tips', 60, 120, GREEN],
        ['Dark mode', 150, 200, GREEN],
        ['New pricing', 380, 90, BLUE],
        ['Mobile app', 430, 190, BLUE],
        ['Logo refresh', 80, 420, SLATE],
        ['Rewrite backend', 390, 440, RED],
    ];
    items.forEach(([t, x, y, c]) =>
        out.push(shape('pill', t, x, y, 150, 44, c, '#ffffff')),
    );
    out.push(text('Priority matrix', 0, -40));
    return centerOn(out, origin);
};

const venn = (origin: Point): BoardElement[] => {
    const D = 300;
    return centerOn(
        [
            shape('circle', '', 0, 0, D, D, BLUE, 'rgba(37, 99, 235, 0.14)'),
            shape('circle', '', 190, 0, D, D, GREEN, 'rgba(5, 150, 105, 0.14)'),
            shape(
                'circle',
                '',
                95,
                165,
                D,
                D,
                AMBER,
                'rgba(217, 119, 6, 0.14)',
            ),
            label('Desirable', 50, 110, BLUE, 26),
            label('Viable', 350, 110, GREEN, 26),
            label('Feasible', 200, 400, AMBER, 26),
            label('Sweet spot', 185, 225, INK, 22),
            text('Innovation sweet spot', 70, -30),
        ],
        origin,
    );
};

const pyramid = (origin: Point): BoardElement[] => {
    // equal heights + the tier shape's fixed slope: each tier is 2 * h/2 narrower than the one below
    const h = 70;
    const tiers: [string, string][] = [
        ['Data', SLATE],
        ['Information', BLUE],
        ['Knowledge', PURPLE],
        ['Wisdom', GREEN],
    ];
    const out: BoardElement[] = tiers.map(([t, c], i) => {
        const w = 520 - i * h;
        return shape('trapezoid', t, -w / 2, -i * h, w, h, c, '#ffffff');
    });
    out.push(text('Knowledge pyramid', -110, -tiers.length * h - 10));
    return centerOn(out, origin);
};

const funnel = (origin: Point): BoardElement[] => {
    const h = 70;
    const stages: [string, string][] = [
        ['Visitors  10,000', BLUE],
        ['Sign-ups  2,400', CYAN],
        ['Activated  1,100', PURPLE],
        ['Paying  320', AMBER],
        ['Retained  210', GREEN],
    ];
    const out: BoardElement[] = stages.map(([t, c], i) => {
        const w = 600 - i * h;
        return shape(
            'inverted-trapezoid',
            t,
            -w / 2,
            i * h,
            w,
            h,
            c,
            '#ffffff',
        );
    });
    out.push(text('Conversion funnel', -110, -20));
    return centerOn(out, origin);
};

const fishbone = (origin: Point): BoardElement[] => {
    const spineY = 230;
    const head = shape(
        'rect',
        'Late deliveries',
        940,
        spineY - 45,
        190,
        90,
        RED,
        'rgba(254, 226, 226, 0.8)',
    );
    const out: BoardElement[] = [
        head,
        line({ x: 0, y: spineY }, { x: 935, y: spineY }, { width: 3.5 }),
    ];
    const bones: [string, string[], boolean][] = [
        ['People', ['Short staffed', 'New drivers'], true],
        ['Process', ['Manual routing', 'Late cut-off'], true],
        ['Tools', ['Old scanners', 'No live GPS'], true],
        ['Suppliers', ['Stock delays'], false],
        ['Environment', ['Traffic', 'Weather'], false],
        ['Measurement', ['No SLA alerts'], false],
    ];
    bones.forEach(([cat, causes, top], i) => {
        const x = 120 + (i % 3) * 280;
        const endY = top ? 40 : 420;
        out.push(
            line(
                { x, y: endY },
                { x: x + 150, y: spineY },
                { head: false, width: 2.5 },
            ),
        );
        out.push(label(cat, x - 40, top ? endY - 12 : endY + 30, BLUE, 24));
        causes.forEach((c, j) => {
            const t = (j + 1) / (causes.length + 1);
            out.push(
                label(
                    c,
                    x + 150 * t - 130 + 10,
                    endY + (spineY - endY) * t + 6,
                    SLATE,
                    18,
                ),
            );
        });
    });
    out.push(text('Cause and effect', 0, -40));
    return centerOn(out, origin);
};

const orgChart = (origin: Point): BoardElement[] => {
    const box = (t: string, x: number, y: number, color: string) =>
        shape('rounded-rect', t, x, y, 170, 66, color, '#ffffff');
    const ceo = box('Sam Lee\nCEO', 360, 0, BLUE);
    const cto = box('Ana Ruiz\nCTO', 120, 140, PURPLE);
    const cfo = box('Jo Park\nCFO', 360, 140, PURPLE);
    const coo = box('Max Chen\nCOO', 600, 140, PURPLE);
    const eng = box('Engineering', 0, 280, SLATE);
    const design = box('Design', 230, 280, SLATE);
    const ops = box('Operations', 600, 280, SLATE);
    return centerOn(
        [
            ceo,
            cto,
            cfo,
            coo,
            eng,
            design,
            ops,
            link(ceo, cto),
            link(ceo, cfo),
            link(ceo, coo),
            link(cto, eng),
            link(cto, design),
            link(coo, ops),
            text('Org chart', 0, -30),
        ],
        origin,
    );
};

const nested = (origin: Point): BoardElement[] =>
    centerOn(
        [
            lane('Organization', 0, 0, 700, 460, TINT.slate),
            lane('Department', 40, 60, 620, 360, TINT.blue),
            lane('Team', 80, 120, 300, 260, TINT.purple),
            lane('Team', 410, 120, 210, 260, TINT.purple),
            shape('actor', 'You', 190, 190, 80, 120, INK),
            shape('rounded-rect', 'Project', 440, 220, 150, 60, GREEN),
            text('Scope and containment', 0, -30),
        ],
        origin,
    );

const flywheel = (origin: Point): BoardElement[] => {
    const hub = shape(
        'circle',
        'Growth',
        -80,
        -80,
        160,
        160,
        BLUE,
        'rgba(219, 234, 254, 0.8)',
    );
    const names = ['Attract', 'Engage', 'Delight', 'Refer'];
    const colors = [GREEN, PURPLE, AMBER, CYAN];
    const stations = names.map((n, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / names.length;
        return shape(
            'rounded-rect',
            n,
            Math.cos(a) * 280 - 70,
            Math.sin(a) * 220 - 30,
            140,
            60,
            colors[i],
        );
    });
    const sides: [AnchorSide, AnchorSide][] = [
        ['right', 'top'],
        ['bottom', 'right'],
        ['left', 'bottom'],
        ['top', 'left'],
    ];
    const loop = stations.map((s, i) =>
        link(s, stations[(i + 1) % stations.length], {
            style: 'curved',
            fromSide: sides[i][0],
            toSide: sides[i][1],
            color: colors[i],
        }),
    );
    return centerOn(
        [hub, ...stations, ...loop, text('Flywheel', -50, -300)],
        origin,
    );
};

// ---- Decisions & problem solving

const decisionTree = (origin: Point): BoardElement[] => {
    const q = shape('diamond', 'Build in-house?', 230, 0, 190, 110, AMBER);
    const team = shape(
        'diamond',
        'Team has\ncapacity?',
        0,
        190,
        170,
        110,
        AMBER,
    );
    const vendor = shape(
        'diamond',
        'Budget\napproved?',
        480,
        190,
        170,
        110,
        AMBER,
    );
    const out = (t: string, x: number, c: string) =>
        shape('pill', t, x, 380, 150, 60, c);
    const a = out('Build it', -110, GREEN),
        b = out('Hire / delay', 100, RED),
        c = out('Buy vendor', 370, GREEN),
        d = out('Revisit next Q', 580, RED);
    return centerOn(
        [
            q,
            team,
            vendor,
            a,
            b,
            c,
            d,
            link(q, team, { label: 'Yes', fromSide: 'left', toSide: 'top' }),
            link(q, vendor, { label: 'No', fromSide: 'right', toSide: 'top' }),
            link(team, a, { label: 'Yes' }),
            link(team, b, { label: 'No' }),
            link(vendor, c, { label: 'Yes' }),
            link(vendor, d, { label: 'No' }),
            text('Decision tree', 0, -40),
        ],
        origin,
    );
};

const prosCons = (origin: Point): BoardElement[] => {
    const out: BoardElement[] = [
        lane('Pros', 0, 0, 340, 380, TINT.green),
        lane('Cons', 370, 0, 340, 380, TINT.red),
    ];
    ['Faster delivery', 'Lower cost', 'Team wants it'].forEach((t, i) =>
        out.push(
            shape(
                'sticky-note',
                t,
                30 + (i % 2) * 150,
                60 + Math.floor(i / 2) * 150,
                130,
                120,
                GREEN,
                '#ecfdf5',
            ),
        ),
    );
    ['Vendor lock-in', 'Learning curve'].forEach((t, i) =>
        out.push(
            shape(
                'sticky-note',
                t,
                400 + i * 150,
                60,
                130,
                120,
                RED,
                '#fef2f2',
            ),
        ),
    );
    out.push(
        shape(
            'callout',
            'Verdict: go, with an exit plan',
            170,
            410,
            370,
            110,
            BLUE,
            '#ffffff',
        ),
    );
    out.push(text('Should we switch?', 0, -40));
    return centerOn(out, origin);
};

const swot = (origin: Point): BoardElement[] => {
    const S = 300;
    const out: BoardElement[] = [
        lane('Strengths', 0, 0, S, S, TINT.green),
        lane('Weaknesses', S + 20, 0, S, S, TINT.red),
        lane('Opportunities', 0, S + 20, S, S, TINT.blue),
        lane('Threats', S + 20, S + 20, S, S, TINT.amber),
    ];
    const items: [string, number, number, string][] = [
        ['Loyal users', 30, 70, GREEN],
        ['Fast team', 30, 160, GREEN],
        ['Small budget', S + 50, 70, RED],
        ['Few integrations', S + 50, 160, RED],
        ['New market', 30, S + 90, BLUE],
        ['Partnerships', 30, S + 180, BLUE],
        ['Big competitor', S + 50, S + 90, AMBER],
        ['Regulation', S + 50, S + 180, AMBER],
    ];
    items.forEach(([t, x, y, c]) =>
        out.push(shape('rounded-rect', t, x, y, 220, 60, c, '#ffffff')),
    );
    out.push(
        label('Helpful', S / 2 - 30, -16, SLATE),
        label('Harmful', S + 20 + S / 2 - 30, -16, SLATE),
    );
    out.push(
        label('Internal', -90, S / 2, SLATE),
        label('External', -90, S + 20 + S / 2, SLATE),
    );
    out.push(text('SWOT analysis', 0, -60));
    return centerOn(out, origin);
};

const fiveWhys = (origin: Point): BoardElement[] => {
    const problem = shape(
        'rect',
        'Problem: checkout errors spiked',
        0,
        0,
        300,
        70,
        RED,
        TINT.red,
    );
    const answers = [
        'Payment API timed out',
        'Retries piled up',
        'No backoff in client',
        'Library default changed',
        'Upgrade skipped review',
    ];
    const nodes = answers.map((a, i) =>
        shape(
            i === answers.length - 1 ? 'octagon' : 'rounded-rect',
            i === answers.length - 1 ? `Root cause:\n${a}` : a,
            i === answers.length - 1 ? 50 : 25,
            130 + i * 120,
            i === answers.length - 1 ? 200 : 250,
            i === answers.length - 1 ? 130 : 64,
            i === answers.length - 1 ? PURPLE : INK,
            '#ffffff',
        ),
    );
    const chain = [problem, ...nodes];
    return centerOn(
        [
            ...chain,
            ...nodes.map((n, i) =>
                link(chain[i], n, {
                    label: `Why? ${i + 1}`,
                    style: 'straight',
                }),
            ),
            text('5 Whys', 0, -40),
        ],
        origin,
    );
};

// ---- Ops & engineering

const incidentResponse = (origin: Point): BoardElement[] => {
    const W = 1100,
        H = 160;
    const out: BoardElement[] = [
        lane('On-call', 0, 0, W, H, TINT.red),
        lane('Incident lead', 0, H, W, H, TINT.amber),
        lane('Comms', 0, 2 * H, W, H, TINT.blue),
    ];
    const alert = shape('pin', 'Alert', 40, 25, 80, 110, RED);
    const ack = shape('rect', 'Acknowledge', 170, 45, 150, 70, RED);
    const sev = shape('diamond', 'Severity?', 370, H + 30, 150, 100, AMBER);
    const mitigate = shape('rect', 'Mitigate', 570, 45, 150, 70, RED);
    const status = shape(
        'rect',
        'Post status\nupdate',
        570,
        2 * H + 45,
        150,
        70,
        BLUE,
    );
    const resolved = shape('pill', 'Resolved', 770, H + 50, 140, 60, GREEN);
    const pm = shape('document', 'Postmortem', 950, H + 40, 130, 80, PURPLE);
    out.push(
        alert,
        ack,
        sev,
        mitigate,
        status,
        resolved,
        pm,
        link(alert, ack, { fromSide: 'right', toSide: 'left' }),
        link(ack, sev, { fromSide: 'right', toSide: 'top' }),
        link(sev, mitigate, {
            label: 'SEV1/2',
            fromSide: 'top',
            toSide: 'left',
        }),
        link(sev, status, {
            label: 'notify',
            fromSide: 'bottom',
            toSide: 'left',
            dashed: true,
        }),
        link(mitigate, resolved, { fromSide: 'right', toSide: 'top' }),
        link(resolved, pm, { fromSide: 'right', toSide: 'left' }),
        text('Incident response', 0, -40),
    );
    return centerOn(out, origin);
};

const cicd = (origin: Point): BoardElement[] => {
    const steps = ['Commit', 'Build', 'Test', 'Staging'];
    const colors = [SLATE, BLUE, PURPLE, AMBER];
    const out: BoardElement[] = steps.map((t, i) =>
        shape(
            i === 0 ? 'step-arrow' : 'chevron',
            t,
            i * 175,
            0,
            180,
            70,
            colors[i],
            '#ffffff',
        ),
    );
    const gate = shape('diamond', 'Approve?', 720, -15, 140, 100, AMBER);
    const prod = shape('pill', 'Production', 920, 5, 150, 60, GREEN);
    const rollback = shape('rounded-rect', 'Rollback', 920, 150, 150, 60, RED);
    out.push(
        gate,
        prod,
        rollback,
        link(out[3], gate, {
            fromSide: 'right',
            toSide: 'left',
            style: 'straight',
        }),
        link(gate, prod, {
            label: 'Yes',
            fromSide: 'right',
            toSide: 'left',
            style: 'straight',
        }),
        link(prod, rollback, { label: 'alarms', dashed: true, color: RED }),
        link(rollback, out[3], {
            label: 'fix & redeploy',
            fromSide: 'left',
            toSide: 'bottom',
            dashed: true,
            color: SLATE,
        }),
        text('CI/CD pipeline', 0, -60),
    );
    return centerOn(out, origin);
};

const requestLifecycle = (origin: Point): BoardElement[] => {
    const user = shape('laptop', 'Browser', 0, 20, 140, 100, BLUE);
    const cdn = shape('cloud', 'CDN / Edge', 200, 20, 160, 100, CYAN);
    const lb = shape('rect', 'Load balancer', 420, 35, 150, 70, INK);
    const api = shape('hexagon', 'API', 630, 35, 140, 70, PURPLE);
    const cache = shape('cylinder', 'Cache', 840, -90, 120, 90, AMBER);
    const db = shape('cylinder', 'Database', 840, 120, 120, 100, GREEN);
    return centerOn(
        [
            user,
            cdn,
            lb,
            api,
            cache,
            db,
            link(user, cdn, {
                label: '1 request',
                fromSide: 'right',
                toSide: 'left',
                look: { startHead: 'none', endHead: 'arrow' },
            }),
            link(cdn, lb, {
                label: '2 miss',
                fromSide: 'right',
                toSide: 'left',
            }),
            link(lb, api, { label: '3', fromSide: 'right', toSide: 'left' }),
            link(api, cache, {
                label: '4 lookup',
                fromSide: 'top',
                toSide: 'left',
                look: { startHead: 'arrow', endHead: 'arrow' },
            }),
            link(api, db, {
                label: '5 query',
                fromSide: 'bottom',
                toSide: 'left',
                look: { startHead: 'arrow', endHead: 'arrow' },
            }),
            text('Request lifecycle', 0, -120),
        ],
        origin,
    );
};

const microservices = (origin: Point): BoardElement[] => {
    const gw = shape('rect', 'API gateway', 300, 0, 180, 64, INK);
    const names = ['Users', 'Orders', 'Payments', 'Inventory'];
    const colors = [BLUE, PURPLE, GREEN, AMBER];
    const svcs = names.map((n, i) =>
        shape('hexagon', n, i * 200, 150, 160, 70, colors[i]),
    );
    const dbs = names.map((n, i) =>
        shape('cylinder', `${n} DB`, i * 200 + 25, 290, 110, 90, colors[i]),
    );
    const bus = shape('queue', 'Event bus', 200, 450, 380, 64, CYAN);
    const notify = shape('hexagon', 'Notifications', 640, 450, 170, 70, RED);
    return centerOn(
        [
            gw,
            ...svcs,
            ...dbs,
            bus,
            notify,
            ...svcs.map((s) => link(gw, s)),
            ...svcs.map((s, i) => link(s, dbs[i])),
            link(dbs[1], bus, {
                label: 'OrderPlaced',
                dashed: true,
                color: CYAN,
            }),
            link(bus, notify, {
                fromSide: 'right',
                toSide: 'left',
                dashed: true,
                color: CYAN,
            }),
            text('Microservices', 0, -40),
        ],
        origin,
    );
};

const oauthFlow = (origin: Point): BoardElement[] => {
    const names = ['User', 'App', 'Auth server', 'API'];
    const W = 140,
        gap = 230,
        H = 520;
    const lifelines = names.map((n, i) =>
        shape('lifeline', n, i * gap, 0, W, H, i === 2 ? PURPLE : INK),
    );
    const cx = (i: number) => i * gap + W / 2;
    const msgs: [number, number, string, boolean][] = [
        [0, 1, 'Sign in', false],
        [1, 2, 'redirect /authorize', false],
        [2, 0, 'login + consent', true],
        [0, 2, 'approve', false],
        [2, 1, 'auth code', true],
        [1, 2, 'POST /token (code)', false],
        [2, 1, 'access token', true],
        [1, 3, 'GET /me (Bearer)', false],
        [3, 1, 'profile', true],
    ];
    const lines = msgs.map(([from, to, t, reply], i) =>
        line(
            { x: cx(from), y: 90 + i * 46 },
            { x: cx(to), y: 90 + i * 46 },
            {
                label: t,
                color: reply ? SLATE : INK,
                look: reply
                    ? { linePattern: 'dashed', endHead: 'arrow' }
                    : { endHead: 'filled' },
            },
        ),
    );
    return centerOn(
        [...lifelines, ...lines, text('OAuth 2.0 code flow', 0, -30)],
        origin,
    );
};

const gitBranching = (origin: Point): BoardElement[] => {
    const rows: [string, number, string][] = [
        ['main', 0, BLUE],
        ['develop', 110, PURPLE],
        ['feature/login', 220, GREEN],
    ];
    const out: BoardElement[] = [];
    rows.forEach(([n, y, c]) => {
        out.push(label(n, -150, y + 6, c, 22));
        out.push(
            line(
                { x: -20, y },
                { x: 900, y },
                { color: c, head: false, width: 2 },
            ),
        );
    });
    const commit = (x: number, y: number, c: string, t = '') =>
        shape('circle', t, x - 16, y - 16, 32, 32, c, '#ffffff');
    const m1 = commit(40, 0, BLUE, ''),
        m2 = commit(780, 0, BLUE, '');
    const d1 = commit(140, 110, PURPLE),
        d2 = commit(560, 110, PURPLE),
        d3 = commit(680, 110, PURPLE);
    const f1 = commit(260, 220, GREEN),
        f2 = commit(380, 220, GREEN),
        f3 = commit(480, 220, GREEN);
    out.push(
        m1,
        m2,
        d1,
        d2,
        d3,
        f1,
        f2,
        f3,
        link(m1, d1, {
            style: 'curved',
            fromSide: 'bottom',
            toSide: 'left',
            color: PURPLE,
            label: 'branch',
        }),
        link(d1, f1, {
            style: 'curved',
            fromSide: 'bottom',
            toSide: 'left',
            color: GREEN,
            label: 'branch',
        }),
        link(f3, d2, {
            style: 'curved',
            fromSide: 'top',
            toSide: 'left',
            color: GREEN,
            label: 'merge PR',
        }),
        link(d3, m2, {
            style: 'curved',
            fromSide: 'top',
            toSide: 'left',
            color: PURPLE,
            label: 'release',
        }),
        shape('tag', 'v1.2.0', 820, -70, 110, 40, BLUE, '#ffffff'),
        text('Git branching', -150, -60),
    );
    return centerOn(out, origin);
};

// ---- Product & UX

const webWireframe = (origin: Point): BoardElement[] => {
    const g = '#94a3b8';
    return centerOn(
        [
            shape('browser', '', 0, 0, 760, 520, INK),
            shape('rect', 'Logo', 20, 40, 100, 36, g),
            shape('rect', 'Home   Pricing   Docs', 380, 40, 260, 36, g),
            shape('pill', 'Sign in', 655, 40, 85, 36, BLUE),
            shape(
                'rect',
                'Hero headline + subtitle',
                20,
                100,
                720,
                150,
                g,
                TINT.slate,
            ),
            shape('pill', 'Get started', 300, 210, 160, 40, BLUE, '#ffffff'),
            ...[0, 1, 2].map((i) =>
                shape(
                    'rect',
                    `Feature ${i + 1}`,
                    20 + i * 245,
                    275,
                    230,
                    150,
                    g,
                ),
            ),
            shape('rect', 'Footer', 20, 445, 720, 55, g, TINT.slate),
            text('Landing page wireframe', 0, -40),
        ],
        origin,
    );
};

const mobileScreens = (origin: Point): BoardElement[] => {
    const g = '#94a3b8';
    const screen = (x: number, title: string, body: string, cta: string) => {
        const phone = shape('mobile-phone', '', x, 0, 200, 380, INK);
        return [
            phone,
            shape('rect', title, x + 24, 50, 152, 34, g),
            shape('rect', body, x + 24, 100, 152, 150, g, TINT.slate),
            shape('pill', cta, x + 30, 275, 140, 40, BLUE, '#ffffff'),
        ];
    };
    const a = screen(0, 'Welcome', 'Illustration', 'Continue');
    const b = screen(300, 'Sign up', 'Email\nPassword', 'Create account');
    const c = screen(600, 'Home', 'Feed', 'New post');
    return centerOn(
        [
            ...a,
            ...b,
            ...c,
            link(a[3], b[0], {
                fromSide: 'right',
                toSide: 'left',
                color: BLUE,
                style: 'curved',
            }),
            link(b[3], c[0], {
                fromSide: 'right',
                toSide: 'left',
                color: BLUE,
                style: 'curved',
            }),
            text('Onboarding screens', 0, -40),
        ],
        origin,
    );
};

const sitemap = (origin: Point): BoardElement[] => {
    const page = (t: string, x: number, y: number, c = INK) =>
        shape('browser', t, x, y, 150, 100, c);
    const home = page('Home', 330, 0, BLUE);
    const products = page('Products', 60, 170),
        about = page('About', 330, 170),
        blog = page('Blog', 600, 170);
    const detail = page('Product detail', -60, 340),
        cart = page('Cart', 160, 340),
        post = page('Post', 600, 340);
    const checkout = page('Checkout', 160, 500, GREEN);
    return centerOn(
        [
            home,
            products,
            about,
            blog,
            detail,
            cart,
            post,
            checkout,
            link(home, products),
            link(home, about),
            link(home, blog),
            link(products, detail),
            link(products, cart),
            link(blog, post),
            link(cart, checkout),
            text('Sitemap', 0, -40),
        ],
        origin,
    );
};

const leanCanvas = (origin: Point): BoardElement[] => {
    const C = 200,
        R = 170;
    const box = (
        name: string,
        col: number,
        row: number,
        w: number,
        h: number,
        fill: string,
        note: string,
    ) => [
        lane(name, col * C, row * R, w * C - 10, h * R - 10, fill),
        shape(
            'sticky-note',
            note,
            col * C + 20,
            row * R + 50,
            140,
            90,
            INK,
            '#fefce8',
        ),
    ];
    return centerOn(
        [
            ...box('Problem', 0, 0, 1, 2, TINT.red, 'Teams lose\ntime on X'),
            ...box('Solution', 1, 0, 1, 1, TINT.green, 'One-click Y'),
            ...box(
                'Key metrics',
                1,
                1,
                1,
                1,
                TINT.blue,
                'Weekly\nactive teams',
            ),
            ...box(
                'Unique value',
                2,
                0,
                1,
                2,
                TINT.purple,
                'X in half\nthe time',
            ),
            ...box(
                'Unfair advantage',
                3,
                0,
                1,
                1,
                TINT.amber,
                'Exclusive\ndata',
            ),
            ...box('Channels', 3, 1, 1, 1, TINT.blue, 'Content,\npartners'),
            ...box('Customers', 4, 0, 1, 2, TINT.green, 'Small\nagencies'),
            ...box('Cost structure', 0, 2, 2.5, 1, TINT.slate, 'Hosting, team'),
            ...box(
                'Revenue streams',
                2.5,
                2,
                2.5,
                1,
                TINT.slate,
                'Monthly plans',
            ),
            text('Lean canvas', 0, -40),
        ],
        origin,
    );
};

// ---- Planning

const roadmap = (origin: Point): BoardElement[] => {
    const cols: [string, string[], string, string][] = [
        ['Now', ['Faster search', 'SSO login'], GREEN, TINT.green],
        ['Next', ['Mobile app', 'Team billing'], BLUE, TINT.blue],
        ['Later', ['AI assistant', 'Marketplace'], PURPLE, TINT.purple],
    ];
    const out: BoardElement[] = [];
    cols.forEach(([n, items, c, fill], i) => {
        out.push(lane(n, i * 290, 0, 270, 360, fill));
        items.forEach((t, j) =>
            out.push(
                card(
                    t,
                    ['- goal, owner'],
                    i * 290 + 35,
                    60 + j * 130,
                    c,
                    '#ffffff',
                ),
            ),
        );
    });
    out.push(line({ x: 0, y: 420 }, { x: 850, y: 420 }, { color: SLATE }));
    [
        ['Beta', 120],
        ['Launch', 410],
        ['v2', 700],
    ].forEach(([t, x]) =>
        out.push(
            shape(
                'milestone',
                t as string,
                (x as number) - 40,
                395,
                80,
                80,
                AMBER,
                '#ffffff',
            ),
        ),
    );
    out.push(text('Product roadmap', 0, -40));
    return centerOn(out, origin);
};

// ---- Team & business

const raci = (origin: Point): BoardElement[] => {
    const roles = ['Product', 'Design', 'Engineering', 'Marketing'];
    const tasks: [string, string[]][] = [
        ['Define scope', ['A', 'C', 'C', 'I']],
        ['Design flows', ['C', 'R', 'C', 'I']],
        ['Build feature', ['I', 'C', 'R', 'I']],
        ['Launch plan', ['A', 'I', 'C', 'R']],
    ];
    const colorOf: Record<string, string> = {
        R: GREEN,
        A: RED,
        C: BLUE,
        I: SLATE,
    };
    const out: BoardElement[] = [];
    const TW = 200,
        CW = 140,
        RH = 56;
    roles.forEach((r, i) =>
        out.push(shape('rect', r, TW + i * CW, 0, CW, RH, INK, TINT.slate)),
    );
    tasks.forEach(([t, cells], j) => {
        out.push(shape('rect', t, 0, RH + j * RH, TW, RH, INK, '#ffffff'));
        cells.forEach((v, i) =>
            out.push(
                shape(
                    'rect',
                    v,
                    TW + i * CW,
                    RH + j * RH,
                    CW,
                    RH,
                    colorOf[v],
                    '#ffffff',
                ),
            ),
        );
    });
    out.push(
        label(
            'R responsible · A accountable · C consulted · I informed',
            0,
            RH * 5 + 40,
            SLATE,
            18,
        ),
    );
    out.push(text('RACI matrix', 0, -30));
    return centerOn(out, origin);
};

const meetingNotes = (origin: Point): BoardElement[] => {
    const out: BoardElement[] = [
        lane('Agenda', 0, 0, 280, 420, TINT.blue),
        lane('Notes', 300, 0, 320, 420, TINT.slate),
        lane('Action items', 640, 0, 300, 420, TINT.green),
    ];
    ['1. Wins', '2. Blockers', '3. Next steps'].forEach((t, i) =>
        out.push(
            shape(
                'rounded-rect',
                t,
                30,
                60 + i * 100,
                220,
                60,
                BLUE,
                '#ffffff',
            ),
        ),
    );
    ['Release went\nout Tue', 'Need design\nreview', 'Hiring\nupdate'].forEach(
        (t, i) =>
            out.push(
                shape(
                    'sticky-note',
                    t,
                    330 + (i % 2) * 140,
                    60 + Math.floor(i / 2) * 150,
                    125,
                    125,
                    INK,
                    '#fefce8',
                ),
            ),
    );
    ['Alex: draft spec · Fri', 'Kim: book review · Wed'].forEach((t, i) =>
        out.push(card(t, ['- [ ] done'], 690, 60 + i * 130, GREEN, '#ffffff')),
    );
    out.push(text('Weekly sync · Mon 10:00', 0, -40));
    return centerOn(out, origin);
};

const okrTree = (origin: Point): BoardElement[] => {
    const obj = shape(
        'pill',
        'Objective: delight new users',
        230,
        0,
        320,
        70,
        PURPLE,
        TINT.purple,
    );
    const krs = [
        'KR1: activation 40% → 60%',
        'KR2: time-to-value < 5 min',
        'KR3: NPS ≥ 45',
    ].map((t, i) =>
        shape('rounded-rect', t, i * 270, 150, 240, 70, BLUE, '#ffffff'),
    );
    const inits = [
        ['Guided tour', 0],
        ['Templates', 1],
        ['Faster import', 1],
        ['Feedback loop', 2],
    ] as const;
    const iNodes = inits.map(([t], i) =>
        shape('rect', t, i * 200 - 10, 300, 170, 60, GREEN, '#ffffff'),
    );
    return centerOn(
        [
            obj,
            ...krs,
            ...iNodes,
            ...krs.map((k) => link(obj, k)),
            ...iNodes.map((n, i) =>
                link(krs[inits[i][1]], n, { dashed: true }),
            ),
            label('Initiatives', -150, 340, SLATE),
            label('Key results', -150, 190, SLATE),
            text('OKRs', 0, -40),
        ],
        origin,
    );
};

const salesPipeline = (origin: Point): BoardElement[] => {
    const stages: [string, string, string][] = [
        ['Lead', '120', SLATE],
        ['Qualified', '64', BLUE],
        ['Proposal', '28', PURPLE],
        ['Negotiation', '12', AMBER],
        ['Won', '7', GREEN],
    ];
    const out: BoardElement[] = stages.map(([t], i) =>
        shape(
            i === 0 ? 'step-arrow' : 'chevron',
            t,
            i * 185,
            0,
            190,
            70,
            stages[i][2],
            '#ffffff',
        ),
    );
    stages.forEach(([, n, c], i) =>
        out.push(label(`${n} deals`, i * 185 + 50, 110, c, 20)),
    );
    out.push(label('Win rate 6%  ·  avg deal $8k', 0, 160, SLATE, 18));
    out.push(text('Sales pipeline', 0, -40));
    return centerOn(out, origin);
};

const stakeholderMap = (origin: Point): BoardElement[] => {
    const S = 300;
    const out: BoardElement[] = [
        lane('Keep satisfied', 0, 0, S, S, TINT.amber),
        lane('Manage closely', S, 0, S, S, TINT.red),
        lane('Monitor', 0, S, S, S, TINT.slate),
        lane('Keep informed', S, S, S, S, TINT.blue),
    ];
    out.push(
        line(
            { x: -20, y: 2 * S + 20 },
            { x: -20, y: -10 },
            { color: SLATE, label: 'Power' },
        ),
    );
    out.push(
        line(
            { x: -20, y: 2 * S + 20 },
            { x: 2 * S + 10, y: 2 * S + 20 },
            { color: SLATE, label: 'Interest' },
        ),
    );
    const people: [string, number, number, string][] = [
        ['CFO', 90, 70, AMBER],
        ['CEO', 350, 50, RED],
        ['Eng lead', 470, 130, RED],
        ['Legal', 60, 370, SLATE],
        ['Users', 400, 370, BLUE],
    ];
    people.forEach(([t, x, y, c]) =>
        out.push(shape('user-avatar', t, x, y, 90, 130, c, '#ffffff')),
    );
    out.push(text('Stakeholder map', 0, -40));
    return centerOn(out, origin);
};

// ---- Learning

const conceptMap = (origin: Point): BoardElement[] => {
    const node = (t: string, x: number, y: number, c: string) =>
        shape('ellipse', t, x, y, 160, 80, c, '#ffffff');
    const plants = node('Plants', 640, 400, GREEN);
    const sun = node('Sunlight', 0, 180, AMBER),
        water = node('Water', 300, 220, BLUE),
        co2 = node('CO₂', 600, 180, SLATE);
    const ps = node('Photosynthesis', 300, 400, PURPLE);
    const sugar = node('Glucose', 120, 580, GREEN),
        o2 = node('Oxygen', 480, 580, CYAN);
    return centerOn(
        [
            plants,
            sun,
            water,
            co2,
            ps,
            sugar,
            o2,
            link(plants, ps, {
                label: 'perform',
                style: 'straight',
                fromSide: 'left',
                toSide: 'right',
            }),
            link(sun, ps, { label: 'powers' }),
            link(water, ps, { label: 'feeds' }),
            link(co2, ps, { label: 'feeds' }),
            link(ps, sugar, { label: 'makes' }),
            link(ps, o2, { label: 'releases' }),
            text('Concept map', 0, -40),
        ],
        origin,
    );
};

const comparison = (origin: Point): BoardElement[] => {
    const options = ['Option A', 'Option B', 'Option C'];
    const rows: [string, string[]][] = [
        ['Price', ['$', '$$', '$$$']],
        ['Setup time', ['1 day', '1 week', '1 month']],
        ['Integrations', ['✓', '✓', '✗']],
        ['Support', ['✗', '✓', '✓']],
    ];
    const LW = 180,
        CW = 160,
        RH = 56;
    const out: BoardElement[] = options.map((o, i) =>
        shape(
            'rect',
            o,
            LW + i * CW,
            0,
            CW,
            RH,
            i === 1 ? BLUE : INK,
            i === 1 ? TINT.blue : TINT.slate,
        ),
    );
    rows.forEach(([r, vals], j) => {
        out.push(shape('rect', r, 0, RH + j * RH, LW, RH, INK, '#ffffff'));
        vals.forEach((v, i) =>
            out.push(
                shape(
                    'rect',
                    v,
                    LW + i * CW,
                    RH + j * RH,
                    CW,
                    RH,
                    v === '✗' ? RED : v === '✓' ? GREEN : INK,
                    '#ffffff',
                ),
            ),
        );
    });
    out.push(
        shape(
            'callout',
            'Pick B: best balance',
            LW + CW,
            RH * 5 + 30,
            200,
            90,
            BLUE,
            '#ffffff',
        ),
    );
    out.push(text('Comparison', 0, -30));
    return centerOn(out, origin);
};

const cycle = (origin: Point): BoardElement[] => {
    const names = ['Plan', 'Do', 'Check', 'Act'];
    const colors = [BLUE, GREEN, AMBER, PURPLE];
    const nodes = names.map((n, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / names.length;
        return shape(
            'circle',
            n,
            Math.cos(a) * 220 - 60,
            Math.sin(a) * 200 - 60,
            120,
            120,
            colors[i],
            '#ffffff',
        );
    });
    const sides: [AnchorSide, AnchorSide][] = [
        ['right', 'top'],
        ['bottom', 'right'],
        ['left', 'bottom'],
        ['top', 'left'],
    ];
    return centerOn(
        [
            ...nodes,
            ...nodes.map((s, i) =>
                link(s, nodes[(i + 1) % nodes.length], {
                    style: 'curved',
                    fromSide: sides[i][0],
                    toSide: sides[i][1],
                    color: colors[i],
                }),
            ),
            label('continuous\nimprovement', -55, 0, SLATE),
            text('PDCA cycle', -60, -300),
        ],
        origin,
    );
};

export const TEMPLATES: BoardTemplate[] = [
    {
        id: 'flowchart',
        category: 'Process',
        name: 'Basic flowchart',
        description: 'Start, process, decision with yes/no, end',
        build: basicFlowchart,
    },
    {
        id: 'swimlane',
        category: 'Process',
        name: 'Swimlane process',
        description: 'Three lanes with hand-offs',
        build: swimlane,
    },
    {
        id: 'blueprint',
        category: 'Process',
        name: 'Service blueprint',
        description:
            'Customer, frontstage and backstage rows with a visibility line',
        build: serviceBlueprint,
    },
    {
        id: 'journey',
        category: 'Process',
        name: 'User journey',
        description: 'Stages, actions, touchpoints and a feeling curve',
        build: userJourney,
    },

    {
        id: 'architecture',
        category: 'Software',
        name: 'Architecture',
        description: 'Users, gateway, services, database, queue, external API',
        build: architecture,
    },
    {
        id: 'cloud-infra',
        category: 'Software',
        name: 'Cloud infrastructure',
        description:
            'Users, DNS, CDN, WAF, load balancer, apps, cache, database, queue, storage',
        build: cloudInfra,
    },
    {
        id: 'sequence',
        category: 'Software',
        name: 'Sequence diagram',
        description: 'Participants with time-ordered calls and replies',
        build: sequence,
    },
    {
        id: 'state',
        category: 'Software',
        name: 'State machine',
        description: 'States with labeled transitions, start and end',
        build: stateMachine,
    },
    {
        id: 'er',
        category: 'Software',
        name: 'ER diagram',
        description: 'Entities with fields and 1 : N relationships',
        build: erDiagram,
    },
    {
        id: 'schema',
        category: 'Software',
        name: 'Database schema',
        description: 'Tables with typed columns and foreign-key links',
        build: dbSchema,
    },
    {
        id: 'uml-class',
        category: 'Software',
        name: 'UML class diagram',
        description: 'Classes with fields, methods and inheritance',
        build: umlClass,
    },
    {
        id: 'deployment',
        category: 'Software',
        name: 'Deployment',
        description: 'Network zones with hosts, replicas and ports',
        build: deployment,
    },
    {
        id: 'dependencies',
        category: 'Software',
        name: 'Dependency graph',
        description: 'Modules with directed depends-on edges',
        build: dependencyGraph,
    },
    {
        id: 'layers',
        category: 'Software',
        name: 'Layer stack',
        description: 'Stacked abstraction layers, one highlighted',
        build: layerStack,
    },

    {
        id: 'pipeline',
        category: 'Data',
        name: 'Data pipeline',
        description: 'Sources, ingest, transform, warehouse, dashboards',
        build: dataPipeline,
    },
    {
        id: 'medallion',
        category: 'Data',
        name: 'Medallion',
        description: 'Bronze, silver and gold data tiers',
        build: medallion,
    },

    {
        id: 'timeline',
        category: 'Planning',
        name: 'Timeline',
        description: 'Milestones along a time axis',
        build: timeline,
    },
    {
        id: 'gantt',
        category: 'Planning',
        name: 'Gantt chart',
        description: 'Task bars across weeks with dependencies',
        build: gantt,
    },
    {
        id: 'kanban',
        category: 'Planning',
        name: 'Kanban',
        description: 'To do, Doing, Done columns with cards',
        build: kanban,
    },
    {
        id: 'story-map',
        category: 'Planning',
        name: 'Story map',
        description: 'Activities, steps and release slices',
        build: storyMap,
    },
    {
        id: 'retro',
        category: 'Planning',
        name: 'Retro',
        description: 'Went well, To improve, Actions',
        build: retro,
    },

    {
        id: 'quadrant',
        category: 'Strategy',
        name: 'Quadrant (2x2)',
        description: 'Impact vs effort matrix with items',
        build: quadrant,
    },
    {
        id: 'venn',
        category: 'Strategy',
        name: 'Venn diagram',
        description: 'Three overlapping sets with the intersection labeled',
        build: venn,
    },
    {
        id: 'pyramid',
        category: 'Strategy',
        name: 'Pyramid',
        description: 'Ranked tiers from base to top',
        build: pyramid,
    },
    {
        id: 'funnel',
        category: 'Strategy',
        name: 'Funnel',
        description: 'Narrowing conversion stages with counts',
        build: funnel,
    },
    {
        id: 'fishbone',
        category: 'Strategy',
        name: 'Fishbone',
        description: 'One effect with cause categories as branches',
        build: fishbone,
    },
    {
        id: 'mindmap',
        category: 'Strategy',
        name: 'Mind map',
        description: 'Central idea with six branches',
        build: mindMap,
    },
    {
        id: 'org',
        category: 'Strategy',
        name: 'Org chart',
        description: 'Reporting lines from the top down',
        build: orgChart,
    },
    {
        id: 'nested',
        category: 'Strategy',
        name: 'Nested scopes',
        description: 'Containment boxes showing hierarchy',
        build: nested,
    },
    {
        id: 'flywheel',
        category: 'Strategy',
        name: 'Flywheel',
        description: 'Stations in a cycle around a hub',
        build: flywheel,
    },
    {
        id: 'decision-tree',
        category: 'Strategy',
        name: 'Decision tree',
        description: 'A question splits into yes/no branches down to outcomes',
        build: decisionTree,
    },
    {
        id: 'pros-cons',
        category: 'Strategy',
        name: 'Pros / cons',
        description: 'Two columns of sticky notes and a verdict',
        build: prosCons,
    },
    {
        id: 'swot',
        category: 'Strategy',
        name: 'SWOT',
        description: 'Strengths, weaknesses, opportunities, threats',
        build: swot,
    },
    {
        id: 'five-whys',
        category: 'Strategy',
        name: '5 Whys',
        description: 'Ask why five times to reach the root cause',
        build: fiveWhys,
    },
    {
        id: 'sales-pipeline',
        category: 'Team & business',
        name: 'Sales pipeline',
        description: 'Deal stages as chevrons with counts',
        build: salesPipeline,
    },

    {
        id: 'incident',
        category: 'Software',
        name: 'Incident response',
        description:
            'Alert, triage, mitigate, communicate, postmortem in lanes',
        build: incidentResponse,
    },
    {
        id: 'cicd',
        category: 'Software',
        name: 'CI/CD pipeline',
        description: 'Commit to production with an approval gate and rollback',
        build: cicd,
    },
    {
        id: 'request',
        category: 'Software',
        name: 'Request lifecycle',
        description:
            'Browser, CDN, load balancer, API, cache and database, numbered',
        build: requestLifecycle,
    },
    {
        id: 'microservices',
        category: 'Software',
        name: 'Microservices',
        description: 'Gateway, services with their own databases, event bus',
        build: microservices,
    },
    {
        id: 'oauth',
        category: 'Software',
        name: 'OAuth flow',
        description: 'Authorization code flow as a sequence diagram',
        build: oauthFlow,
    },
    {
        id: 'git',
        category: 'Software',
        name: 'Git branching',
        description: 'main, develop and a feature branch with merges',
        build: gitBranching,
    },

    {
        id: 'wireframe-web',
        category: 'Product & UX',
        name: 'Web page wireframe',
        description: 'Browser frame with nav, hero, features, footer',
        build: webWireframe,
    },
    {
        id: 'wireframe-mobile',
        category: 'Product & UX',
        name: 'Mobile screens',
        description: 'Three phone screens linked as a flow',
        build: mobileScreens,
    },
    {
        id: 'sitemap',
        category: 'Product & UX',
        name: 'Sitemap / user flow',
        description: 'Pages as browser frames in a tree',
        build: sitemap,
    },
    {
        id: 'lean-canvas',
        category: 'Product & UX',
        name: 'Lean canvas',
        description: 'Problem, solution, value, customers, costs, revenue',
        build: leanCanvas,
    },

    {
        id: 'roadmap',
        category: 'Planning',
        name: 'Product roadmap',
        description: 'Now, Next, Later with milestones',
        build: roadmap,
    },

    {
        id: 'raci',
        category: 'Team & business',
        name: 'RACI matrix',
        description: 'Who is responsible, accountable, consulted, informed',
        build: raci,
    },
    {
        id: 'meeting',
        category: 'Team & business',
        name: 'Meeting notes',
        description: 'Agenda, notes and action items',
        build: meetingNotes,
    },
    {
        id: 'okr',
        category: 'Team & business',
        name: 'OKR tree',
        description: 'Objective, key results and initiatives',
        build: okrTree,
    },
    {
        id: 'stakeholders',
        category: 'Team & business',
        name: 'Stakeholder map',
        description: 'Power vs interest with people placed',
        build: stakeholderMap,
    },

    {
        id: 'concept-map',
        category: 'Learning',
        name: 'Concept map',
        description: 'Ideas linked by labeled relationships',
        build: conceptMap,
    },
    {
        id: 'comparison',
        category: 'Learning',
        name: 'Comparison table',
        description: 'Options against criteria with a pick',
        build: comparison,
    },
    {
        id: 'cycle',
        category: 'Learning',
        name: 'Cycle (PDCA)',
        description: 'Steps in a loop',
        build: cycle,
    },
];

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
    'Process',
    'Software',
    'Data',
    'Product & UX',
    'Planning',
    'Team & business',
    'Strategy',
    'Learning',
];
