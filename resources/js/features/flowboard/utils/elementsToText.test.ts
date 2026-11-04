import { describe, expect, it } from 'vite-plus/test';
import type {
    BoardElement,
    ConnectorElement,
    ShapeElement,
} from '../types/board';
import { elementsToFlowText, layoutElementsToText } from './elementsToText';
import { parseDiagramText } from './mermaid';
import { parseTextDiagram } from './textDiagrams';

const shape = (
    id: string,
    label: string,
    x: number,
    y: number,
    shapeType: ShapeElement['shapeType'] = 'rect',
): ShapeElement => ({
    id,
    type: 'shape',
    shapeType,
    x,
    y,
    width: 120,
    height: 60,
    color: '#334155',
    strokeWidth: 2,
    label,
});
const arrow = (
    id: string,
    a: string,
    b: string,
    extra: Partial<ConnectorElement> = {},
): ConnectorElement => ({
    id,
    type: 'arrow',
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 0, y: 0 },
    color: '#334155',
    strokeWidth: 2,
    style: 'straight',
    startAttachment: { elementId: a, side: 'right' },
    endAttachment: { elementId: b, side: 'left' },
    ...extra,
});

describe('elementsToFlowText', () => {
    const els: BoardElement[] = [
        shape('s', 'Start', 0, 0, 'pill'),
        shape('q', 'Paid?', 200, 0, 'diamond'),
        shape('d', 'Orders DB', 400, 0, 'cylinder'),
        shape('r', 'Retry', 200, 120),
        shape('x', 'Same', 600, 0),
        shape('y', 'Same', 600, 120),
        arrow('a1', 's', 'q'),
        arrow('a2', 'q', 'd', { label: 'yes' }),
        arrow('a3', 'q', 'r', { dashed: true }),
        arrow('a4', 'x', 'y', { startHead: 'arrow' }),
    ];

    it('writes shapes, arrows, labels and line styles as flow text', () => {
        const text = elementsToFlowText(els)!;
        expect(text.split('\n')).toEqual([
            'direction LR',
            '(Start) -> Paid?',
            'Paid? -yes-> [(Orders DB)]',
            'Paid? ..> Retry',
            'Same <-> Same 2',
        ]);
    });

    it('round-trips: the text draws the same nodes and links', () => {
        const back = parseDiagramText(
            elementsToFlowText(els)!,
            'Inter',
        ).elements;
        const shapes = back.filter(
            (e): e is ShapeElement => e.type === 'shape',
        );
        const byText = (a: unknown, b: unknown) =>
            String(a).localeCompare(String(b));
        expect(shapes.map((s) => [s.label, s.shapeType]).sort(byText)).toEqual(
            [
                ['Orders DB', 'cylinder'],
                ['Paid?', 'diamond'],
                ['Retry', 'rounded-rect'],
                ['Same', 'rounded-rect'],
                ['Same 2', 'rounded-rect'],
                ['Start', 'pill'],
            ].sort(byText),
        );
        expect(back.filter((e) => e.type === 'arrow')).toHaveLength(4);
    });

    it('returns null when nothing is linked', () => {
        expect(
            elementsToFlowText([
                shape('a', 'A', 0, 0),
                shape('b', 'B', 200, 0),
            ]),
        ).toBeNull();
    });
});

describe('layoutElementsToText', () => {
    const roundTrip = (text: string, mode: 'layout' | 'mobile') =>
        layoutElementsToText(parseTextDiagramFor(text, mode))!;

    it('reads a web layout back to the text it was drawn from', () => {
        const text =
            'Header (sticky): Logo, Products, Pricing, Search, Sign in, Profile\nSidebar (left): Dashboard, Orders, Customers\nContent\n  Stats: Revenue, Orders, Users\n  Chart: Sales\n  Table: Order, Customer, Status, Date\n  Map: Deliveries\n  Form: Name, Email, Save\nFooter: Help, Privacy, © 2026';
        expect(roundTrip(text, 'layout')).toEqual({ mode: 'layout', text });
    });

    it('reads a phone screen back, with top bar, FAB and tabs', () => {
        const text =
            'Top bar: Back, Orders, Search\nSearch\nTabs: All, Active, Done\nList: Order 1, Order 2\nMap: Courier\nFAB\nTabs (bottom): Home, Orders, Profile';
        expect(roundTrip(text, 'mobile')).toEqual({ mode: 'mobile', text });
    });

    it('recognises the other blocks', () => {
        const blocks = [
            'Breadcrumb: Home, Shop',
            'Alert: Free shipping',
            'Features: Fast, Secure',
            'Product: Sneaker',
            'Pricing: Basic, Pro',
            'Line chart: Visitors',
            'Pie: Direct, Search',
            'Steps: Cart, Pay',
            'Kanban: To do, Done',
            'FAQ: How?, Why?',
            'Login',
            'Cart: Shoe, Sock',
            'Timeline: A, B',
            'Settings: Dark mode, Alerts',
            'Checklist: X, Y',
            'Chat: Hi, Hello',
            'Comments: Sam',
            'Team: Ana, Ben',
            'Calendar',
            'Upload',
            'Empty: Nothing yet, Create',
            'Modal: Delete it?, Delete',
            'Chips: All, New',
            'Buttons: Save, Cancel',
            'Tabs: One, Two',
            'Image: Cover',
            'Video: Intro',
            'Text: About',
            'Pagination',
            'Cards: A, B',
            'Profile: Alex, Designer',
            'Select: Country',
        ];
        const text = `Header: Logo, Search\nContent\n${blocks.map((b) => `  ${b}`).join('\n')}\nFooter: Help`;
        expect(roundTrip(text, 'layout').text).toBe(text);
    });

    it('is null for things that are not layouts', () => {
        expect(layoutElementsToText([shape('a', 'A', 0, 0)])).toBeNull();
    });
});

function parseTextDiagramFor(text: string, mode: 'layout' | 'mobile') {
    return parseTextDiagram(text, 'Inter', mode).elements;
}
