import { describe, expect, it } from 'vite-plus/test';
import type {
    BoardElement,
    ConnectorElement,
    FlowCardElement,
    ShapeElement,
    TextElement,
} from '../types/board';
import { LAYOUT_BLOCKS, parseTextDiagram } from './textDiagrams';
import { getElementBox } from './geometry';

const shapes = (els: BoardElement[]) =>
    els.filter((e): e is ShapeElement => e.type === 'shape');
const arrows = (els: BoardElement[]) =>
    els.filter((e): e is ConnectorElement => e.type === 'arrow');
const cards = (els: BoardElement[]) =>
    els.filter((e): e is FlowCardElement => e.type === 'card');
const texts = (els: BoardElement[]) =>
    els.filter((e): e is TextElement => e.type === 'text');

describe('text diagram modes', () => {
    it('mind map: first line is the centre, indentation nests, commas make siblings', () => {
        const els = parseTextDiagram(
            'Launch\n  Marketing\n    Ads, Social\n  Product',
            'Inter',
            'mindmap',
        ).elements;
        const byLabel = (l: string) => shapes(els).find((s) => s.label === l)!;
        expect(byLabel('Launch').shapeType).toBe('circle');
        const parentOf = (l: string) =>
            shapes(els).find(
                (s) =>
                    s.id ===
                    arrows(els).find(
                        (a) => a.endAttachment?.elementId === byLabel(l).id,
                    )?.startAttachment?.elementId,
            )?.label;
        expect([
            parentOf('Marketing'),
            parentOf('Ads'),
            parentOf('Social'),
            parentOf('Product'),
        ]).toEqual(['Launch', 'Marketing', 'Marketing', 'Launch']);
    });

    it('tables: one-line and indented fields, relations with ends and labels', () => {
        const els = parseTextDiagram(
            'User: id, name\nOrder\n  id\n  total\nUser 1-* Order: places\nOrder *-1 Shop',
            'Inter',
            'tables',
        ).elements;
        const t = (title: string) => cards(els).find((c) => c.title === title)!;
        expect(t('User').bullets).toEqual(['- id', '- name']);
        expect(t('Order').bullets).toEqual(['- id', '- total']);
        expect(t('Shop').bullets).toEqual(['(no fields)']); // only mentioned in a relation
        const rel = arrows(els).find(
            (a) => a.startAttachment?.elementId === t('User').id,
        )!;
        expect([
            rel.label,
            rel.startLabel,
            rel.endLabel,
            rel.endAttachment?.elementId,
        ]).toEqual(['places', '1', '*', t('Order').id]);
    });

    it('notes: a sticky per line, "# Group" starts a coloured column', () => {
        const els = parseTextDiagram(
            '# Ideas\nFaster checkout\n- Dark mode\n# Risks\nScope creep',
            'Inter',
            'notes',
        ).elements;
        expect(shapes(els).every((s) => s.shapeType === 'sticky-note')).toBe(
            true,
        );
        expect(shapes(els).map((s) => s.label)).toEqual([
            'Faster checkout',
            'Dark mode',
            'Scope creep',
        ]);
        expect(texts(els).map((t) => t.text)).toEqual(['Ideas', 'Risks']);
        const [a, , c] = shapes(els);
        expect(c.x).toBeGreaterThan(a.x); // second group to the right
        expect(c.fillColor).not.toBe(a.fillColor);
    });

    it('web layout: browser page with header, sidebar, content blocks and footer', () => {
        const els = parseTextDiagram(
            'Header (sticky): Logo, Pricing, Search, Sign in, Profile\nSidebar (left): Dashboard, Orders\nContent\n  Map\n  Table: Name, Status\n  Form: Email, Submit\nFooter: Help, Privacy',
            'Caveat',
            'layout',
        ).elements;
        const words = texts(els).map((t) => t.text);
        expect(shapes(els)[0].shapeType).toBe('browser');
        for (const w of [
            'Brand',
            'Pricing',
            'Sign in',
            'Search…',
            'Dashboard',
            'Orders',
            'NAME',
            'STATUS',
            'Email',
            'Submit',
            'Help    ·    Privacy',
        ])
            expect(words, w).toContain(w);
        expect(shapes(els).some((s) => s.shapeType === 'pin')).toBe(true); // the map
        expect(shapes(els).some((s) => s.label === 'sticky')).toBe(true);
        expect(shapes(els).some((s) => s.label === 'Active')).toBe(true); // status badge in the table
        // wireframes use a clean sans face whatever the board font
        expect(texts(els).every((t) => t.fontFamily === 'Inter')).toBe(true);
        // the sidebar is on the left, content to its right
        const dash = texts(els).find((t) => t.text === 'Dashboard')!;
        const email = texts(els).find((t) => t.text === 'Email')!;
        expect(email.x).toBeGreaterThan(dash.x + 150);
    });

    it('mobile layout: phone with status bar, top bar, content, FAB and bottom tabs', () => {
        const els = parseTextDiagram(
            'Top bar: Back, Orders, Search\nList: Order #1, Order #2\nFAB\nTabs (bottom): Home, Orders, Profile',
            'Inter',
            'mobile',
        ).elements;
        const phone = shapes(els)[0];
        expect(phone.shapeType).toBe('mobile-phone');
        const words = texts(els).map((t) => t.text);
        for (const w of [
            '9:41',
            '‹',
            'Orders',
            'Order #1',
            'Order #2',
            '+',
            'Home',
            'Profile',
        ])
            expect(words, w).toContain(w);
        // everything sits inside the phone
        for (const t of texts(els)) {
            expect(t.x, t.text).toBeGreaterThan(phone.x);
            expect(t.x, t.text).toBeLessThan(phone.x + phone.width);
            expect(t.y, t.text).toBeLessThan(phone.y + phone.height);
        }
        // tabs sit below the list
        const home = texts(els).find((t) => t.text === 'Home')!,
            row = texts(els).find((t) => t.text === 'Order #2')!;
        expect(home.y).toBeGreaterThan(row.y);
    });

    it('every layout block draws on web and on a phone, inside the frame', () => {
        for (const mode of ['layout', 'mobile'] as const) {
            for (const b of LAYOUT_BLOCKS) {
                const els = parseTextDiagram(
                    `Content\n  ${b.line}`,
                    'Inter',
                    mode,
                ).elements;
                expect(els.length, `${mode} ${b.name}`).toBeGreaterThan(1);
                const frame = getElementBox(els[0])!;
                for (const el of els.slice(1)) {
                    const bx = getElementBox(el);
                    if (!bx) continue;
                    expect(
                        [bx.x, bx.y, bx.width, bx.height].every(
                            Number.isFinite,
                        ),
                        `${mode} ${b.name}`,
                    ).toBe(true);
                    expect(
                        bx.x,
                        `${mode} ${b.name} left`,
                    ).toBeGreaterThanOrEqual(frame.x - 1);
                    expect(
                        bx.x + bx.width,
                        `${mode} ${b.name} right`,
                    ).toBeLessThanOrEqual(frame.x + frame.width + 1);
                    expect(
                        bx.y + bx.height,
                        `${mode} ${b.name} bottom`,
                    ).toBeLessThanOrEqual(frame.y + frame.height + 1);
                }
            }
        }
    });

    it('picks the right block from similar names', () => {
        const words = (line: string) =>
            texts(parseTextDiagram(line, 'Inter', 'layout').elements).map(
                (t) => t.text,
            );
        expect(words('Product: Sneaker')).toContain('$89.00'); // product detail
        expect(words('Products: A, B')).toContain('$24.00'); // product cards
        expect(words('Login')).toContain('Forgot password?');
        expect(words('Pricing: Basic, Pro')).toContain('/ month');
        expect(words('Line chart: Visits')).not.toContain('Mon'); // a line chart, not the bar chart
    });

    it('flow mode still reads arrows and Mermaid', () => {
        expect(
            arrows(parseTextDiagram('A -> B', 'Inter', 'flow').elements),
        ).toHaveLength(1);
        expect(
            parseTextDiagram('flowchart LR\n A --> B', 'Inter', 'flow').kind,
        ).toBe('flowchart');
    });
});
