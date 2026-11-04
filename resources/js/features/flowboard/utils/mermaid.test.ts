import { describe, expect, it } from 'vite-plus/test';
import type {
    BoardElement,
    ConnectorElement,
    FlowCardElement,
    ShapeElement,
} from '../types/board';
import {
    detectMermaid,
    detectTextFlow,
    looksLikeFlowPaste,
    MermaidError,
    parseDiagramText,
    parseMermaid,
} from './mermaid';

const shapes = (els: BoardElement[]) =>
    els.filter((e): e is ShapeElement => e.type === 'shape');
const arrows = (els: BoardElement[]) =>
    els.filter((e): e is ConnectorElement => e.type === 'arrow');
const cards = (els: BoardElement[]) =>
    els.filter((e): e is FlowCardElement => e.type === 'card');
const labelOf = (els: BoardElement[], id?: string) =>
    shapes(els).find((s) => s.id === id)?.label;

describe('detectMermaid', () => {
    it('recognises supported diagrams, also inside a ```mermaid fence', () => {
        expect(detectMermaid('flowchart LR\n A-->B')).toBe('flowchart');
        expect(detectMermaid('```mermaid\ngraph TD\nA-->B\n```')).toBe(
            'flowchart',
        );
        expect(detectMermaid('%% comment\nsequenceDiagram\nA->>B: hi')).toBe(
            'sequence',
        );
        expect(detectMermaid('stateDiagram-v2\n[*] --> A')).toBe('state');
        expect(detectMermaid('hello world')).toBeNull();
        expect(detectMermaid('pie title Pets\n"Dogs": 3')).toBeNull();
    });
});

describe('flowchart', () => {
    const src = `flowchart TD
    A([Start]) --> B{Logged in?}
    B -- Yes --> C[Pay]
    B -->|No| D[Login]
    D -.-> C
    C ==> E[(Orders DB)]
    C --- F
    subgraph Backend [Checkout service]
      C
      E
    end
    classDef big fill:#f00`;
    const { elements, skipped } = parseMermaid(src, 'Caveat');

    it('creates nodes with the right shapes and labels', () => {
        const byLabel = Object.fromEntries(
            shapes(elements).map((s) => [s.label, s.shapeType]),
        );
        expect(byLabel).toMatchObject({
            Start: 'pill',
            'Logged in?': 'diamond',
            Pay: 'rect',
            Login: 'rect',
            'Orders DB': 'cylinder',
            F: 'rect',
        });
    });

    it('creates glued arrows with labels and line styles', () => {
        const a = arrows(elements);
        expect(a).toHaveLength(6);
        const by = (from: string, to: string) =>
            a.find(
                (x) =>
                    labelOf(elements, x.startAttachment?.elementId) === from &&
                    labelOf(elements, x.endAttachment?.elementId) === to,
            )!;
        expect(by('Logged in?', 'Pay').label).toBe('Yes');
        expect(by('Logged in?', 'Login').label).toBe('No');
        expect(by('Login', 'Pay').dashed).toBe(true);
        expect(by('Pay', 'Orders DB').strokeWidth).toBeGreaterThan(3);
        expect(by('Pay', 'F').showArrowheads).toBe(false);
    });

    it('turns a subgraph into a group and skips styling lines', () => {
        const grouped = shapes(elements)
            .filter((s) => s.groupLabel === 'Checkout service')
            .map((s) => s.label);
        expect(
            grouped.sort((a, b) => String(a).localeCompare(String(b))),
        ).toEqual(['Orders DB', 'Pay']);
        expect(skipped).toBe(1);
    });

    it('lays nodes out top-down without overlaps', () => {
        const s = shapes(elements);
        const top = (l: string) => s.find((x) => x.label === l)!.y;
        expect(top('Start')).toBeLessThan(top('Logged in?'));
        for (const a of s)
            for (const b of s) {
                if (a === b) continue;
                const overlap =
                    a.x < b.x + b.width &&
                    a.x + a.width > b.x &&
                    a.y < b.y + b.height &&
                    a.y + a.height > b.y;
                expect(overlap).toBe(false);
            }
    });

    it('supports chains and & groups', () => {
        const r = parseMermaid('graph LR\nA & B --> C --> D', 'Inter');
        expect(shapes(r.elements)).toHaveLength(4);
        expect(arrows(r.elements)).toHaveLength(3);
    });
});

describe('sequence', () => {
    it('creates lifelines in order with messages and dashed replies', () => {
        const r = parseMermaid(
            `sequenceDiagram
      participant B as Browser
      actor U as User
      U->>B: open
      B->>API: GET /me
      API-->>B: 200 OK
      Note over B: cached
      loop retry
      end`,
            'Inter',
        );
        expect(shapes(r.elements).map((s) => [s.shapeType, s.label])).toEqual([
            ['lifeline', 'Browser'],
            ['lifeline', 'User'],
            ['lifeline', 'API'],
        ]);
        const msgs = arrows(r.elements);
        expect(msgs.map((m) => m.label)).toEqual(['open', 'GET /me', '200 OK']);
        expect(msgs[2].dashed).toBe(true);
        expect(r.skipped).toBe(3);
    });
});

describe('state', () => {
    it('maps [*] to start/end dots and labels transitions', () => {
        const r = parseMermaid(
            `stateDiagram-v2
      [*] --> Draft
      Draft --> Review : submit
      state "In review" as Review
      Review --> [*]`,
            'Inter',
        );
        const s = shapes(r.elements);
        expect(s.filter((x) => x.shapeType === 'circle')).toHaveLength(2);
        expect(s.find((x) => x.label === 'In review')).toBeTruthy();
        expect(arrows(r.elements).map((a) => a.label)).toContain('submit');
    });
});

describe('er', () => {
    it('creates entity cards with fields and cardinality labels', () => {
        const r = parseMermaid(
            `erDiagram
      CUSTOMER ||--o{ ORDER : places
      ORDER {
        string id PK
        string customer_id FK
      }`,
            'Inter',
        );
        const order = cards(r.elements).find((c) => c.title === 'ORDER')!;
        expect(order.bullets).toEqual([
            'id  string  PK',
            'customer_id  string  FK',
        ]);
        expect(arrows(r.elements)[0].label).toBe('places (1 : 0..N)');
    });
});

describe('class', () => {
    it('creates class cards (fields, divider, methods) with parents above children', () => {
        const r = parseMermaid(
            `classDiagram
      class Animal {
        +String name
        +speak() void
      }
      Animal <|-- Dog
      Dog : +fetch()`,
            'Inter',
        );
        const animal = cards(r.elements).find((c) => c.title === 'Animal')!;
        const dog = cards(r.elements).find((c) => c.title === 'Dog')!;
        expect(animal.bullets).toEqual([
            '+String name',
            '---',
            '+speak() void',
        ]);
        expect(animal.y).toBeLessThan(dog.y);
        const ext = arrows(r.elements)[0];
        expect(ext.startAttachment?.elementId).toBe(dog.id);
        expect(ext.endAttachment?.elementId).toBe(animal.id);
        expect(ext.label).toBe('extends');
    });
});

describe('mindmap', () => {
    it('builds a tree from indentation', () => {
        const r = parseMermaid(
            `mindmap
  root((Launch))
    Marketing
      Ads
    Product
      Beta
      Docs`,
            'Caveat',
        );
        expect(shapes(r.elements).map((s) => s.label)).toEqual([
            'Launch',
            'Marketing',
            'Ads',
            'Product',
            'Beta',
            'Docs',
        ]);
        expect(arrows(r.elements)).toHaveLength(5);
    });
});

it('rejects text that is not a supported diagram', () => {
    expect(() => parseMermaid('just some text', 'Inter')).toThrow(MermaidError);
});

describe('text flow (plain arrows and outlines)', () => {
    const byLabel = (els: BoardElement[], l: string) =>
        shapes(els).find((s) => s.label === l)!;
    const linked = (els: BoardElement[], a: string, b: string) =>
        arrows(els).find(
            (x) =>
                x.startAttachment?.elementId === byLabel(els, a).id &&
                x.endAttachment?.elementId === byLabel(els, b).id,
        );

    it('turns "A -> B -> C" into a laid-out chain, keeping "(vendor)" in the name', () => {
        expect(
            detectTextFlow(
                'Accounting -> Expend -> Accounting system (vendor)',
            ),
        ).toBe(true);
        const { kind, elements } = parseDiagramText(
            'Accounting -> Expend -> Accounting system (vendor)',
            'Inter',
        );
        expect(kind).toBe('text');
        expect(shapes(elements).map((s) => s.label)).toEqual([
            'Accounting',
            'Expend',
            'Accounting system (vendor)',
        ]);
        expect(linked(elements, 'Accounting', 'Expend')).toBeTruthy();
        expect(
            linked(elements, 'Expend', 'Accounting system (vendor)'),
        ).toBeTruthy();
        // left to right by default for chains
        expect(byLabel(elements, 'Expend').x).toBeGreaterThan(
            byLabel(elements, 'Accounting').x,
        );
    });

    it('merges repeated names, reads arrow labels, decisions, dashed and two-way arrows', () => {
        const { elements } = parseDiagramText(
            'Accounting -> Expend\naccounting -> Payroll\nExpend -> Approved? -yes-> Pay vendor\nPay vendor ..> Archive\nClient <-> Server',
            'Inter',
        );
        expect(
            shapes(elements).filter(
                (s) => s.label?.toLowerCase() === 'accounting',
            ),
        ).toHaveLength(1);
        expect(byLabel(elements, 'Approved?').shapeType).toBe('diamond');
        expect(linked(elements, 'Approved?', 'Pay vendor')?.label).toBe('yes');
        expect(linked(elements, 'Pay vendor', 'Archive')?.dashed).toBe(true);
        expect(linked(elements, 'Client', 'Server')?.startHead).toBe('arrow');
    });

    it('builds a tree from headings and nested bullets, top to bottom', () => {
        const text =
            '# Accounting\n## Expend\n- Accounting system (vendor)\n  - Vendor portal\n## Payroll\n- Bank transfer';
        expect(detectTextFlow(text)).toBe(true);
        const { elements } = parseDiagramText(text, 'Inter');
        expect(linked(elements, 'Accounting', 'Expend')).toBeTruthy();
        expect(
            linked(elements, 'Expend', 'Accounting system (vendor)'),
        ).toBeTruthy();
        expect(
            linked(elements, 'Accounting system (vendor)', 'Vendor portal'),
        ).toBeTruthy();
        expect(linked(elements, 'Accounting', 'Payroll')).toBeTruthy();
        expect(linked(elements, 'Payroll', 'Bank transfer')).toBeTruthy();
        expect(byLabel(elements, 'Expend').y).toBeGreaterThan(
            byLabel(elements, 'Accounting').y,
        );
    });

    it('fans out and in with commas; quotes and brackets keep their commas', () => {
        const { elements } = parseDiagramText(
            'Order -> Email, Invoice, Ship\nEmail, SMS -> Done\n"Smith, John" -> Vendor (EU, US)',
            'Inter',
        );
        for (const t of ['Email', 'Invoice', 'Ship'])
            expect(linked(elements, 'Order', t), t).toBeTruthy();
        expect(linked(elements, 'Email', 'Done')).toBeTruthy();
        expect(linked(elements, 'SMS', 'Done')).toBeTruthy();
        expect(linked(elements, 'Smith, John', 'Vendor (EU, US)')).toBeTruthy();
        // a split in the middle of a chain: every branch continues
        const mid = parseDiagramText('A -> B, C -> D', 'Inter').elements;
        expect(
            [
                linked(mid, 'A', 'B'),
                linked(mid, 'A', 'C'),
                linked(mid, 'B', 'D'),
                linked(mid, 'C', 'D'),
            ].every(Boolean),
        ).toBe(true);
        // outline items can split too
        const out = parseDiagramText(
            '# Plan\n- Design, Build',
            'Inter',
        ).elements;
        expect(
            linked(out, 'Plan', 'Design') && linked(out, 'Plan', 'Build'),
        ).toBeTruthy();
    });

    it('honours shape wrappers and direction, and leaves plain text alone', () => {
        const { elements } = parseDiagramText(
            'direction TB\n(Start) -> [(Orders DB)] -> [[Sync]]',
            'Inter',
        );
        expect(shapes(elements).map((s) => [s.label, s.shapeType])).toEqual([
            ['Start', 'pill'],
            ['Orders DB', 'cylinder'],
            ['Sync', 'subprocess'],
        ]);
        expect(byLabel(elements, 'Orders DB').y).toBeGreaterThan(
            byLabel(elements, 'Start').y,
        );
        expect(detectTextFlow('Just a note about e-mail')).toBe(false);
        expect(looksLikeFlowPaste('A -> B\nC -> D')).toBe(true);
        expect(looksLikeFlowPaste('Shopping list\n- milk\n- eggs')).toBe(false);
        expect(looksLikeFlowPaste('flowchart LR\n A --> B')).toBe(false); // Mermaid goes its own way
    });
});
