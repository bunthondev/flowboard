// Extra outline shapes (flowchart symbols, basic geometry, notes, UML, business, people & devices).
// Each is one SVG outline drawn from its box, so it resizes, fills, recolours and takes arrows like any shape.

export type MoreShapeType =
    | 'manual-input'
    | 'manual-operation'
    | 'preparation'
    | 'delay'
    | 'multi-document'
    | 'off-page'
    | 'merge'
    | 'extract'
    | 'loop-limit'
    | 'display'
    | 'internal-storage'
    | 'triangle'
    | 'ellipse'
    | 'pentagon'
    | 'octagon'
    | 'star'
    | 'cross'
    | 'arrow-right'
    | 'arrow-left'
    | 'double-arrow'
    | 'chevron'
    | 'callout'
    | 'brace'
    | 'sticky-note'
    | 'annotation'
    | 'banner'
    | 'tag'
    | 'note'
    | 'uml-class'
    | 'uml-package'
    | 'component'
    | 'interface'
    | 'use-case'
    | 'er-entity'
    | 'browser'
    | 'mobile-phone'
    | 'folder'
    | 'file'
    | 'lock'
    | 'gear'
    | 'swimlane'
    | 'milestone'
    | 'pin'
    | 'step-arrow'
    | 'kanban'
    | 'venn'
    | 'pie'
    | 'user-avatar'
    | 'user-group'
    | 'laptop'
    | 'desktop'
    | 'printer';

export type MoreShapeGroup =
    | 'Flowchart'
    | 'Basic shapes'
    | 'Notes & callouts'
    | 'Software & data'
    | 'Diagram'
    | 'People & devices';

export interface ShapeOutline {
    mainPath: string;
    innerPaths?: string[];
    innerDashed?: boolean;
    /** Open stroke (brace, bracket): drawn without fill */
    open?: boolean;
    /** See-through fill so overlapping shapes show (Venn) */
    translucent?: boolean;
}

export interface MoreShape {
    id: MoreShapeType;
    group: MoreShapeGroup;
    name: string;
    desc: string;
    width: number;
    height: number;
    label: string;
    outline: (x: number, y: number, w: number, h: number) => ShapeOutline;
    /** Label centre when it isn't the middle of the box */
    labelAt?: (
        x: number,
        y: number,
        w: number,
        h: number,
    ) => { x?: number; y?: number };
}

type Pt = [number, number];
const poly = (pts: Pt[]) =>
    `M ${pts.map((p) => `${p[0]} ${p[1]}`).join(' L ')} Z`;
const ell = (cx: number, cy: number, rx: number, ry: number) =>
    `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
const rrect = (x: number, y: number, w: number, h: number, r: number) => {
    const k = Math.min(r, w / 2, h / 2);
    return (
        `M ${x + k} ${y} H ${x + w - k} Q ${x + w} ${y} ${x + w} ${y + k} V ${y + h - k} Q ${x + w} ${y + h} ${x + w - k} ${y + h} ` +
        `H ${x + k} Q ${x} ${y + h} ${x} ${y + h - k} V ${y + k} Q ${x} ${y} ${x + k} ${y} Z`
    );
};
const docWave = (h: number) => Math.min(h * 0.16, 18);
const doc = (x: number, y: number, w: number, h: number) => {
    const wh = docWave(h);
    return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h - wh} C ${x + w * 0.72} ${y + h - wh * 2.2}, ${x + w * 0.28} ${y + h + wh * 0.4}, ${x} ${y + h - wh * 0.7} Z`;
};
const deg = (d: number) => (d * Math.PI) / 180;

// header band height for class / entity / kanban boxes
const header = (h: number, max: number, f: number) => Math.min(max, h * f);
const fold = (w: number, h: number) => Math.min(w, h) * 0.2;

export const MORE_SHAPES: MoreShape[] = [
    // ---- Flowchart (standard symbols)
    {
        id: 'manual-input',
        group: 'Flowchart',
        name: 'Manual Input',
        desc: 'Data typed in by hand',
        width: 160,
        height: 80,
        label: 'Enter data',
        outline: (x, y, w, h) => {
            const s = Math.min(h * 0.3, 26);
            return {
                mainPath: poly([
                    [x, y + s],
                    [x + w, y],
                    [x + w, y + h],
                    [x, y + h],
                ]),
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + (Math.min(h * 0.3, 26) + h) / 2 }),
    },
    {
        id: 'manual-operation',
        group: 'Flowchart',
        name: 'Manual Operation',
        desc: 'Step done by a person',
        width: 170,
        height: 75,
        label: 'Manual step',
        outline: (x, y, w, h) => {
            const s = Math.min(w * 0.12, h * 0.5);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w, y],
                    [x + w - s, y + h],
                    [x + s, y + h],
                ]),
            };
        },
    },
    {
        id: 'preparation',
        group: 'Flowchart',
        name: 'Preparation',
        desc: 'Setup / initialise',
        width: 170,
        height: 75,
        label: 'Prepare',
        outline: (x, y, w, h) => {
            const s = Math.min(w * 0.12, h * 0.5);
            return {
                mainPath: poly([
                    [x + s, y],
                    [x + w - s, y],
                    [x + w, y + h / 2],
                    [x + w - s, y + h],
                    [x + s, y + h],
                    [x, y + h / 2],
                ]),
            };
        },
    },
    {
        id: 'delay',
        group: 'Flowchart',
        name: 'Delay',
        desc: 'Wait / timer',
        width: 150,
        height: 75,
        label: 'Wait',
        outline: (x, y, w, h) => {
            const r = Math.min(h / 2, w / 2);
            return {
                mainPath: `M ${x} ${y} L ${x + w - r} ${y} A ${r} ${h / 2} 0 0 1 ${x + w - r} ${y + h} L ${x} ${y + h} Z`,
            };
        },
    },
    {
        id: 'multi-document',
        group: 'Flowchart',
        name: 'Multiple Documents',
        desc: 'Several reports',
        width: 160,
        height: 100,
        label: 'Documents',
        outline: (x, y, w, h) => {
            const d = Math.min(8, w * 0.06, h * 0.08);
            const back = docWave(h - 2 * d);
            return {
                mainPath: doc(x, y + 2 * d, w - 2 * d, h - 2 * d),
                innerPaths: [
                    `M ${x + d} ${y + 2 * d} V ${y + d} H ${x + w - d} V ${y + h - back - d} H ${x + w - 2 * d}`,
                    `M ${x + 2 * d} ${y + d} V ${y} H ${x + w} V ${y + h - back - 2 * d} H ${x + w - d}`,
                ],
            };
        },
        labelAt: (x, y, w, h) => {
            const d = Math.min(8, w * 0.06, h * 0.08);
            return {
                x: x + (w - 2 * d) / 2,
                y: y + 2 * d + (h - 2 * d) / 2 - docWave(h) / 3,
            };
        },
    },
    {
        id: 'off-page',
        group: 'Flowchart',
        name: 'Off-page Connector',
        desc: 'Continues on another page',
        width: 90,
        height: 90,
        label: 'A',
        outline: (x, y, w, h) => ({
            mainPath: poly([
                [x, y],
                [x + w, y],
                [x + w, y + h * 0.62],
                [x + w / 2, y + h],
                [x, y + h * 0.62],
            ]),
        }),
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.38 }),
    },
    {
        id: 'merge',
        group: 'Flowchart',
        name: 'Merge',
        desc: 'Combine flows',
        width: 110,
        height: 90,
        label: 'Merge',
        outline: (x, y, w, h) => ({
            mainPath: poly([
                [x, y],
                [x + w, y],
                [x + w / 2, y + h],
            ]),
        }),
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.32 }),
    },
    {
        id: 'extract',
        group: 'Flowchart',
        name: 'Extract',
        desc: 'Split / sort out',
        width: 110,
        height: 90,
        label: 'Extract',
        outline: (x, y, w, h) => ({
            mainPath: poly([
                [x + w / 2, y],
                [x + w, y + h],
                [x, y + h],
            ]),
        }),
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.68 }),
    },
    {
        id: 'loop-limit',
        group: 'Flowchart',
        name: 'Loop Limit',
        desc: 'Start / end of a loop',
        width: 160,
        height: 75,
        label: 'Loop',
        outline: (x, y, w, h) => {
            const c = Math.min(w * 0.15, h * 0.4, 20);
            return {
                mainPath: poly([
                    [x + c, y],
                    [x + w - c, y],
                    [x + w, y + c],
                    [x + w, y + h],
                    [x, y + h],
                    [x, y + c],
                ]),
            };
        },
    },
    {
        id: 'display',
        group: 'Flowchart',
        name: 'Display',
        desc: 'Shown on a screen',
        width: 160,
        height: 80,
        label: 'Display',
        outline: (x, y, w, h) => {
            const s = Math.min(w * 0.15, h / 2);
            return {
                mainPath: `M ${x} ${y + h / 2} L ${x + s} ${y} L ${x + w - s} ${y} A ${s} ${h / 2} 0 0 1 ${x + w - s} ${y + h} L ${x + s} ${y + h} Z`,
            };
        },
    },
    {
        id: 'internal-storage',
        group: 'Flowchart',
        name: 'Internal Storage',
        desc: 'Memory / variables',
        width: 140,
        height: 100,
        label: 'Storage',
        outline: (x, y, w, h) => {
            const d = Math.min(Math.min(w, h) * 0.16, 18);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w, y],
                    [x + w, y + h],
                    [x, y + h],
                ]),
                innerPaths: [
                    `M ${x + d} ${y} V ${y + h}`,
                    `M ${x} ${y + d} H ${x + w}`,
                ],
            };
        },
        labelAt: (x, y, w, h) => {
            const d = Math.min(Math.min(w, h) * 0.16, 18);
            return { x: x + d + (w - d) / 2, y: y + d + (h - d) / 2 };
        },
    },

    // ---- Basic shapes
    {
        id: 'triangle',
        group: 'Basic shapes',
        name: 'Triangle',
        desc: 'Pointing up',
        width: 130,
        height: 110,
        label: 'Triangle',
        outline: (x, y, w, h) => ({
            mainPath: poly([
                [x + w / 2, y],
                [x + w, y + h],
                [x, y + h],
            ]),
        }),
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.66 }),
    },
    {
        id: 'ellipse',
        group: 'Basic shapes',
        name: 'Ellipse',
        desc: 'Wide oval',
        width: 170,
        height: 100,
        label: 'Ellipse',
        outline: (x, y, w, h) => ({
            mainPath: ell(x + w / 2, y + h / 2, w / 2, h / 2),
        }),
    },
    {
        id: 'pentagon',
        group: 'Basic shapes',
        name: 'Pentagon',
        desc: 'Five sides',
        width: 130,
        height: 120,
        label: 'Pentagon',
        outline: (x, y, w, h) => ({
            mainPath: poly([
                [x + w / 2, y],
                [x + w, y + h * 0.38],
                [x + w * 0.81, y + h],
                [x + w * 0.19, y + h],
                [x, y + h * 0.38],
            ]),
        }),
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.58 }),
    },
    {
        id: 'octagon',
        group: 'Basic shapes',
        name: 'Octagon',
        desc: 'Stop sign',
        width: 120,
        height: 120,
        label: 'Stop',
        outline: (x, y, w, h) => {
            const c = Math.min(w, h) * 0.29;
            return {
                mainPath: poly([
                    [x + c, y],
                    [x + w - c, y],
                    [x + w, y + c],
                    [x + w, y + h - c],
                    [x + w - c, y + h],
                    [x + c, y + h],
                    [x, y + h - c],
                    [x, y + c],
                ]),
            };
        },
    },
    {
        id: 'star',
        group: 'Basic shapes',
        name: 'Star',
        desc: 'Five points',
        width: 130,
        height: 125,
        label: 'Star',
        outline: (x, y, w, h) => {
            const pts: Pt[] = [];
            for (let i = 0; i < 10; i++) {
                const a = deg(-90 + i * 36);
                const r = i % 2 ? 0.42 : 1;
                // unit star spans x -0.951..0.951, y -1..0.809
                pts.push([
                    x + w * ((r * Math.cos(a) + 0.951) / 1.902),
                    y + h * ((r * Math.sin(a) + 1) / 1.809),
                ]);
            }
            return { mainPath: poly(pts) };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.58 }),
    },
    {
        id: 'cross',
        group: 'Basic shapes',
        name: 'Cross',
        desc: 'Plus sign',
        width: 110,
        height: 110,
        label: '',
        outline: (x, y, w, h) => {
            const t = Math.min(w, h) * 0.34;
            const a = (w - t) / 2,
                b = (h - t) / 2;
            return {
                mainPath: poly([
                    [x + a, y],
                    [x + a + t, y],
                    [x + a + t, y + b],
                    [x + w, y + b],
                    [x + w, y + b + t],
                    [x + a + t, y + b + t],
                    [x + a + t, y + h],
                    [x + a, y + h],
                    [x + a, y + b + t],
                    [x, y + b + t],
                    [x, y + b],
                    [x + a, y + b],
                ]),
            };
        },
    },
    {
        id: 'arrow-right',
        group: 'Basic shapes',
        name: 'Block Arrow Right',
        desc: 'Thick arrow →',
        width: 170,
        height: 80,
        label: 'Next',
        outline: (x, y, w, h) => {
            const hl = Math.min(w * 0.38, h * 0.7);
            return {
                mainPath: poly([
                    [x, y + h * 0.27],
                    [x + w - hl, y + h * 0.27],
                    [x + w - hl, y],
                    [x + w, y + h / 2],
                    [x + w - hl, y + h],
                    [x + w - hl, y + h * 0.73],
                    [x, y + h * 0.73],
                ]),
            };
        },
        labelAt: (x, _y, w, h) => ({
            x: x + (w - Math.min(w * 0.38, h * 0.7) / 2) / 2,
        }),
    },
    {
        id: 'arrow-left',
        group: 'Basic shapes',
        name: 'Block Arrow Left',
        desc: 'Thick arrow ←',
        width: 170,
        height: 80,
        label: 'Back',
        outline: (x, y, w, h) => {
            const hl = Math.min(w * 0.38, h * 0.7);
            return {
                mainPath: poly([
                    [x + w, y + h * 0.27],
                    [x + hl, y + h * 0.27],
                    [x + hl, y],
                    [x, y + h / 2],
                    [x + hl, y + h],
                    [x + hl, y + h * 0.73],
                    [x + w, y + h * 0.73],
                ]),
            };
        },
        labelAt: (x, _y, w, h) => ({
            x: x + w - (w - Math.min(w * 0.38, h * 0.7) / 2) / 2,
        }),
    },
    {
        id: 'double-arrow',
        group: 'Basic shapes',
        name: 'Double Arrow',
        desc: 'Thick arrow ↔',
        width: 180,
        height: 80,
        label: 'Both ways',
        outline: (x, y, w, h) => {
            const hl = Math.min(w * 0.25, h * 0.7);
            return {
                mainPath: poly([
                    [x, y + h / 2],
                    [x + hl, y],
                    [x + hl, y + h * 0.27],
                    [x + w - hl, y + h * 0.27],
                    [x + w - hl, y],
                    [x + w, y + h / 2],
                    [x + w - hl, y + h],
                    [x + w - hl, y + h * 0.73],
                    [x + hl, y + h * 0.73],
                    [x + hl, y + h],
                ]),
            };
        },
    },
    {
        id: 'chevron',
        group: 'Basic shapes',
        name: 'Chevron',
        desc: 'Process step ribbon',
        width: 170,
        height: 70,
        label: 'Step',
        outline: (x, y, w, h) => {
            const p = Math.min(w * 0.25, h * 0.5);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w - p, y],
                    [x + w, y + h / 2],
                    [x + w - p, y + h],
                    [x, y + h],
                    [x + p, y + h / 2],
                ]),
            };
        },
    },
    {
        id: 'callout',
        group: 'Basic shapes',
        name: 'Callout',
        desc: 'Speech bubble',
        width: 180,
        height: 110,
        label: 'Say something',
        outline: (x, y, w, h) => {
            const bh = h * 0.78;
            const r = Math.min(12, bh / 4, w / 4);
            return {
                mainPath:
                    `M ${x + r} ${y} H ${x + w - r} Q ${x + w} ${y} ${x + w} ${y + r} V ${y + bh - r} Q ${x + w} ${y + bh} ${x + w - r} ${y + bh} ` +
                    `H ${x + w * 0.4} L ${x + w * 0.18} ${y + h} L ${x + w * 0.24} ${y + bh} H ${x + r} Q ${x} ${y + bh} ${x} ${y + bh - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`,
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.39 }),
    },
    {
        id: 'brace',
        group: 'Basic shapes',
        name: 'Brace',
        desc: 'Curly bracket { to group items',
        width: 150,
        height: 150,
        label: 'Group label',
        outline: (x, y, w, h) => {
            const bw = Math.min(w * 0.18, 28);
            const q = Math.min(bw, h * 0.12);
            const m = x + bw / 2;
            return {
                open: true,
                mainPath:
                    `M ${x + bw} ${y} Q ${m} ${y} ${m} ${y + q} V ${y + h / 2 - q} Q ${m} ${y + h / 2} ${x} ${y + h / 2} ` +
                    `Q ${m} ${y + h / 2} ${m} ${y + h / 2 + q} V ${y + h - q} Q ${m} ${y + h} ${x + bw} ${y + h}`,
            };
        },
        labelAt: (x, _y, w) => {
            const bw = Math.min(w * 0.18, 28);
            return { x: x + bw + (w - bw) / 2 };
        },
    },

    // ---- Notes & callouts
    {
        id: 'sticky-note',
        group: 'Notes & callouts',
        name: 'Sticky Note',
        desc: 'Note with a folded corner',
        width: 150,
        height: 150,
        label: 'Note',
        outline: (x, y, w, h) => {
            const f = Math.min(w, h) * 0.18;
            return {
                mainPath: poly([
                    [x, y],
                    [x + w, y],
                    [x + w, y + h - f],
                    [x + w - f, y + h],
                    [x, y + h],
                ]),
                innerPaths: [
                    `M ${x + w} ${y + h - f} H ${x + w - f} V ${y + h}`,
                ],
            };
        },
    },
    {
        id: 'note',
        group: 'Notes & callouts',
        name: 'Page Note',
        desc: 'UML note / remark (dog-ear)',
        width: 170,
        height: 100,
        label: 'Remark',
        outline: (x, y, w, h) => {
            const f = fold(w, h);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w - f, y],
                    [x + w, y + f],
                    [x + w, y + h],
                    [x, y + h],
                ]),
                innerPaths: [`M ${x + w - f} ${y} V ${y + f} H ${x + w}`],
            };
        },
    },
    {
        id: 'annotation',
        group: 'Notes & callouts',
        name: 'Annotation',
        desc: 'Comment bracket [ (open)',
        width: 170,
        height: 90,
        label: 'Comment',
        outline: (x, y, w, h) => {
            const bw = Math.min(16, w * 0.15);
            return {
                open: true,
                mainPath: `M ${x + bw} ${y} H ${x} V ${y + h} H ${x + bw}`,
            };
        },
        labelAt: (x, _y, w) => {
            const bw = Math.min(16, w * 0.15);
            return { x: x + bw + (w - bw) / 2 };
        },
    },
    {
        id: 'banner',
        group: 'Notes & callouts',
        name: 'Banner',
        desc: 'Ribbon with notched ends',
        width: 200,
        height: 70,
        label: 'Banner',
        outline: (x, y, w, h) => {
            const n = Math.min(w * 0.08, h * 0.4);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w, y],
                    [x + w - n, y + h / 2],
                    [x + w, y + h],
                    [x, y + h],
                    [x + n, y + h / 2],
                ]),
            };
        },
    },
    {
        id: 'tag',
        group: 'Notes & callouts',
        name: 'Tag',
        desc: 'Label with a pointed end',
        width: 150,
        height: 60,
        label: 'Tag',
        outline: (x, y, w, h) => {
            const p = Math.min(w * 0.22, h * 0.5);
            const r = Math.min(5, h * 0.08);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w - p, y],
                    [x + w, y + h / 2],
                    [x + w - p, y + h],
                    [x, y + h],
                ]),
                innerPaths: [ell(x + w - p * 0.6, y + h / 2, r, r)],
            };
        },
        labelAt: (x, _y, w, h) => ({
            x: x + (w - Math.min(w * 0.22, h * 0.5)) / 2 + 4,
        }),
    },

    // ---- Software & UML
    {
        id: 'uml-class',
        group: 'Software & data',
        name: 'Class',
        desc: 'UML class: name, fields, methods',
        width: 180,
        height: 150,
        label: 'ClassName',
        outline: (x, y, w, h) => {
            const hh = header(h, 34, 0.3);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w, y],
                    [x + w, y + h],
                    [x, y + h],
                ]),
                innerPaths: [
                    `M ${x} ${y + hh} H ${x + w}`,
                    `M ${x} ${y + hh + (h - hh) / 2} H ${x + w}`,
                ],
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + header(h, 34, 0.3) / 2 }),
    },
    {
        id: 'er-entity',
        group: 'Software & data',
        name: 'Entity Table',
        desc: 'ER table with rows',
        width: 180,
        height: 150,
        label: 'ENTITY',
        outline: (x, y, w, h) => {
            const hh = header(h, 32, 0.28);
            const row = (h - hh) / 3;
            return {
                mainPath: rrect(x, y, w, h, 6),
                innerPaths: [
                    `M ${x} ${y + hh} H ${x + w}`,
                    `M ${x} ${y + hh + row} H ${x + w}`,
                    `M ${x} ${y + hh + row * 2} H ${x + w}`,
                ],
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + header(h, 32, 0.28) / 2 }),
    },
    {
        id: 'uml-package',
        group: 'Software & data',
        name: 'Package',
        desc: 'UML package / module',
        width: 180,
        height: 120,
        label: 'package',
        outline: (x, y, w, h) => {
            const tw = Math.min(w * 0.4, 90),
                th = Math.min(18, h * 0.22);
            return {
                mainPath: poly([
                    [x, y],
                    [x + tw, y],
                    [x + tw, y + th],
                    [x + w, y + th],
                    [x + w, y + h],
                    [x, y + h],
                ]),
                innerPaths: [`M ${x} ${y + th} H ${x + tw}`],
            };
        },
        labelAt: (_x, y, _w, h) => {
            const th = Math.min(18, h * 0.22);
            return { y: y + th + (h - th) / 2 };
        },
    },
    {
        id: 'component',
        group: 'Software & data',
        name: 'Component',
        desc: 'UML component with tabs',
        width: 170,
        height: 90,
        label: 'Component',
        outline: (x, y, w, h) => {
            const th = Math.min(12, h * 0.18),
                tw = Math.min(20, w * 0.14);
            const tab = (cy: number) =>
                poly([
                    [x, cy - th / 2],
                    [x + tw, cy - th / 2],
                    [x + tw, cy + th / 2],
                    [x, cy + th / 2],
                ]);
            return {
                mainPath: poly([
                    [x + tw / 2, y],
                    [x + w, y],
                    [x + w, y + h],
                    [x + tw / 2, y + h],
                ]),
                innerPaths: [tab(y + h * 0.3), tab(y + h * 0.66)],
            };
        },
        labelAt: (x, _y, w) => {
            const tw = Math.min(20, w * 0.14);
            return { x: x + tw + (w - tw) / 2 };
        },
    },
    {
        id: 'interface',
        group: 'Software & data',
        name: 'Interface',
        desc: 'Provided interface (lollipop)',
        width: 90,
        height: 110,
        label: 'IService',
        outline: (x, y, w, h) => {
            const r = Math.min(w / 2, h * 0.24);
            const cx = x + w / 2;
            return {
                mainPath: ell(cx, y + r + 1, r, r),
                innerPaths: [`M ${cx} ${y + 2 * r + 1} V ${y + h * 0.72}`],
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.87 }),
    },
    {
        id: 'use-case',
        group: 'Software & data',
        name: 'Use Case',
        desc: 'UML use case (oval)',
        width: 180,
        height: 90,
        label: 'Use case',
        outline: (x, y, w, h) => ({
            mainPath: ell(x + w / 2, y + h / 2, w / 2, h / 2),
        }),
    },
    {
        id: 'browser',
        group: 'Software & data',
        name: 'Browser Window',
        desc: 'Web page frame',
        width: 220,
        height: 150,
        label: 'Web page',
        outline: (x, y, w, h) => {
            const bar = Math.min(24, h * 0.2);
            const r = Math.min(3, bar * 0.15);
            return {
                mainPath: rrect(x, y, w, h, 6),
                innerPaths: [
                    `M ${x} ${y + bar} H ${x + w}`,
                    ...[0, 1, 2].map((i) =>
                        ell(x + 12 + i * 10, y + bar / 2, r, r),
                    ),
                ],
            };
        },
        labelAt: (_x, y, _w, h) => {
            const bar = Math.min(24, h * 0.2);
            return { y: y + bar + (h - bar) / 2 };
        },
    },
    {
        id: 'mobile-phone',
        group: 'Software & data',
        name: 'Mobile Phone',
        desc: 'Phone / app screen frame',
        width: 110,
        height: 190,
        label: 'App',
        outline: (x, y, w, h) => {
            const cx = x + w / 2;
            const r = Math.min(5, w * 0.05);
            return {
                mainPath: rrect(x, y, w, h, Math.min(w * 0.16, 22)),
                innerPaths: [
                    `M ${cx - w * 0.12} ${y + h * 0.05} H ${cx + w * 0.12}`,
                    poly([
                        [x + w * 0.07, y + h * 0.1],
                        [x + w * 0.93, y + h * 0.1],
                        [x + w * 0.93, y + h * 0.88],
                        [x + w * 0.07, y + h * 0.88],
                    ]),
                    ell(cx, y + h * 0.94, r, r),
                ],
            };
        },
    },
    {
        id: 'folder',
        group: 'Software & data',
        name: 'Folder',
        desc: 'Directory',
        width: 150,
        height: 110,
        label: 'Folder',
        outline: (x, y, w, h) => {
            const tw = Math.min(w * 0.38, 80),
                th = Math.min(14, h * 0.2);
            return {
                mainPath: poly([
                    [x, y],
                    [x + tw, y],
                    [x + tw + th, y + th],
                    [x + w, y + th],
                    [x + w, y + h],
                    [x, y + h],
                ]),
                innerPaths: [`M ${x} ${y + th} H ${x + tw + th}`],
            };
        },
        labelAt: (_x, y, _w, h) => {
            const th = Math.min(14, h * 0.2);
            return { y: y + th + (h - th) / 2 };
        },
    },
    {
        id: 'file',
        group: 'Software & data',
        name: 'File',
        desc: 'Source / data file',
        width: 110,
        height: 140,
        label: 'file.ts',
        outline: (x, y, w, h) => {
            const f = fold(w, h);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w - f, y],
                    [x + w, y + f],
                    [x + w, y + h],
                    [x, y + h],
                ]),
                innerPaths: [
                    `M ${x + w - f} ${y} V ${y + f} H ${x + w}`,
                    `M ${x + w * 0.15} ${y + h * 0.2} H ${x + w * 0.5}`,
                    `M ${x + w * 0.15} ${y + h * 0.3} H ${x + w * 0.6}`,
                ],
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.6 }),
    },
    {
        id: 'lock',
        group: 'Software & data',
        name: 'Lock',
        desc: 'Secure / private',
        width: 110,
        height: 120,
        label: 'Secure',
        outline: (x, y, w, h) => {
            const bt = h * 0.4;
            return {
                mainPath: rrect(x, y + bt, w, h - bt, 8),
                innerPaths: [
                    `M ${x + w * 0.25} ${y + bt} V ${y + h * 0.2} A ${w * 0.25} ${h * 0.2} 0 0 1 ${x + w * 0.75} ${y + h * 0.2} V ${y + bt}`,
                ],
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.7 }),
    },
    {
        id: 'gear',
        group: 'Software & data',
        name: 'Gear',
        desc: 'Settings / engine',
        width: 120,
        height: 120,
        label: 'Config',
        outline: (x, y, w, h) => {
            const pts: Pt[] = [];
            const at = (a: number, r: number): Pt => [
                x + w / 2 + (w / 2) * r * Math.cos(deg(a)),
                y + h / 2 + (h / 2) * r * Math.sin(deg(a)),
            ];
            for (let i = 0; i < 8; i++) {
                const a = i * 45;
                pts.push(
                    at(a - 13, 0.8),
                    at(a - 8, 1),
                    at(a + 8, 1),
                    at(a + 13, 0.8),
                );
            }
            return { mainPath: poly(pts) };
        },
    },

    // ---- Diagram / business
    {
        id: 'swimlane',
        group: 'Diagram',
        name: 'Swimlane',
        desc: 'Lane with a title strip',
        width: 640,
        height: 170,
        label: 'Team',
        outline: (x, y, w, h) => {
            const hw = Math.min(130, w * 0.28);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w, y],
                    [x + w, y + h],
                    [x, y + h],
                ]),
                innerPaths: [`M ${x + hw} ${y} V ${y + h}`],
            };
        },
        labelAt: (x, _y, w) => ({ x: x + Math.min(130, w * 0.28) / 2 }),
    },
    {
        id: 'kanban',
        group: 'Diagram',
        name: 'Kanban Column',
        desc: 'Column with a header',
        width: 220,
        height: 320,
        label: 'To do',
        outline: (x, y, w, h) => {
            const hh = header(h, 40, 0.15);
            return {
                mainPath: rrect(x, y, w, h, 8),
                innerPaths: [`M ${x} ${y + hh} H ${x + w}`],
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + header(h, 40, 0.15) / 2 }),
    },
    {
        id: 'milestone',
        group: 'Diagram',
        name: 'Milestone',
        desc: 'Key date (diamond, label below)',
        width: 110,
        height: 100,
        label: 'Launch',
        outline: (x, y, w, h) => {
            const d = Math.min(w, h * 0.62);
            const cx = x + w / 2;
            return {
                mainPath: poly([
                    [cx, y],
                    [cx + d / 2, y + d / 2],
                    [cx, y + d],
                    [cx - d / 2, y + d / 2],
                ]),
            };
        },
        labelAt: (_x, y, w, h) => {
            const d = Math.min(w, h * 0.62);
            return { y: y + d + (h - d) / 2 };
        },
    },
    {
        id: 'pin',
        group: 'Diagram',
        name: 'Timeline Pin',
        desc: 'Map / timeline marker',
        width: 90,
        height: 120,
        label: 'Q1',
        outline: (x, y, w, h) => {
            const r = Math.min(w / 2, h * 0.38);
            const cx = x + w / 2;
            return {
                mainPath:
                    `M ${cx} ${y + h} C ${cx - r * 0.6} ${y + r * 1.9} ${cx - r} ${y + r * 1.4} ${cx - r} ${y + r} ` +
                    `A ${r} ${r} 0 1 1 ${cx + r} ${y + r} C ${cx + r} ${y + r * 1.4} ${cx + r * 0.6} ${y + r * 1.9} ${cx} ${y + h} Z`,
            };
        },
        labelAt: (_x, y, w, h) => ({ y: y + Math.min(w / 2, h * 0.38) }),
    },
    {
        id: 'step-arrow',
        group: 'Diagram',
        name: 'Process Arrow',
        desc: 'First step of a chevron chain',
        width: 170,
        height: 70,
        label: 'Phase 1',
        outline: (x, y, w, h) => {
            const p = Math.min(w * 0.25, h * 0.5);
            return {
                mainPath: poly([
                    [x, y],
                    [x + w - p, y],
                    [x + w, y + h / 2],
                    [x + w - p, y + h],
                    [x, y + h],
                ]),
            };
        },
        labelAt: (x, _y, w, h) => ({
            x: x + (w - Math.min(w * 0.25, h * 0.5) / 2) / 2,
        }),
    },
    {
        id: 'venn',
        group: 'Diagram',
        name: 'Venn Circle',
        desc: 'See-through, overlap several',
        width: 180,
        height: 180,
        label: 'Set A',
        outline: (x, y, w, h) => ({
            mainPath: ell(x + w / 2, y + h / 2, w / 2, h / 2),
            translucent: true,
        }),
    },
    {
        id: 'pie',
        group: 'Diagram',
        name: 'Pie',
        desc: 'Pie chart (label below)',
        width: 140,
        height: 160,
        label: 'Share',
        outline: (x, y, w, h) => {
            const r = Math.min(w / 2, h * 0.4);
            const cx = x + w / 2,
                cy = y + r;
            const spoke = (a: number) =>
                `M ${cx} ${cy} L ${cx + r * Math.cos(deg(a))} ${cy + r * Math.sin(deg(a))}`;
            return {
                mainPath: ell(cx, cy, r, r),
                innerPaths: [spoke(-90), spoke(54), spoke(180)],
            };
        },
        labelAt: (_x, y, w, h) => {
            const r = Math.min(w / 2, h * 0.4);
            return { y: y + 2 * r + (h - 2 * r) / 2 };
        },
    },

    // ---- People & devices
    {
        id: 'user-avatar',
        group: 'People & devices',
        name: 'User',
        desc: 'Person avatar (label below)',
        width: 110,
        height: 130,
        label: 'User',
        outline: (x, y, w, h) => {
            const r = Math.min(w / 2, h * 0.38);
            const cx = x + w / 2,
                cy = y + r;
            return {
                mainPath: ell(cx, cy, r, r),
                innerPaths: [
                    ell(cx, cy - r * 0.2, r * 0.3, r * 0.3),
                    `M ${cx - r * 0.62} ${cy + r * 0.72} C ${cx - r * 0.5} ${cy + r * 0.2}, ${cx + r * 0.5} ${cy + r * 0.2}, ${cx + r * 0.62} ${cy + r * 0.72}`,
                ],
            };
        },
        labelAt: (_x, y, w, h) => {
            const r = Math.min(w / 2, h * 0.38);
            return { y: y + 2 * r + (h - 2 * r) / 2 };
        },
    },
    {
        id: 'user-group',
        group: 'People & devices',
        name: 'Users',
        desc: 'Group of people (label below)',
        width: 140,
        height: 120,
        label: 'Team',
        outline: (x, y, w, h) => {
            const person = (cx: number) => {
                const r = Math.min(w, h) * 0.12;
                const bw = w * 0.2,
                    by = y + h * 0.7;
                return `${ell(cx, y + h * 0.2, r, r)} M ${cx - bw} ${by} C ${cx - bw} ${y + h * 0.4}, ${cx + bw} ${y + h * 0.4}, ${cx + bw} ${by} Z`;
            };
            return {
                mainPath: `${person(x + w * 0.27)} ${person(x + w * 0.73)}`,
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.87 }),
    },
    {
        id: 'laptop',
        group: 'People & devices',
        name: 'Laptop',
        desc: 'Laptop outline',
        width: 150,
        height: 110,
        label: 'Laptop',
        outline: (x, y, w, h) => ({
            mainPath: `${rrect(x + w * 0.1, y, w * 0.8, h * 0.8, 6)} ${poly([
                [x + w * 0.06, y + h * 0.86],
                [x + w * 0.94, y + h * 0.86],
                [x + w, y + h],
                [x, y + h],
            ])}`,
        }),
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.4 }),
    },
    {
        id: 'desktop',
        group: 'People & devices',
        name: 'Desktop',
        desc: 'Monitor on a stand',
        width: 150,
        height: 130,
        label: 'Desktop',
        outline: (x, y, w, h) => {
            const cx = x + w / 2;
            return {
                mainPath: `${rrect(x, y, w, h * 0.72, 6)} ${poly([
                    [cx - w * 0.06, y + h * 0.72],
                    [cx + w * 0.06, y + h * 0.72],
                    [cx + w * 0.08, y + h * 0.92],
                    [cx + w * 0.22, y + h * 0.92],
                    [cx + w * 0.22, y + h],
                    [cx - w * 0.22, y + h],
                    [cx - w * 0.22, y + h * 0.92],
                    [cx - w * 0.08, y + h * 0.92],
                ])}`,
            };
        },
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.36 }),
    },
    {
        id: 'printer',
        group: 'People & devices',
        name: 'Printer / Device',
        desc: 'Printer or IoT device',
        width: 130,
        height: 120,
        label: 'Printer',
        outline: (x, y, w, h) => ({
            // paper in, body, paper out (only the part below the body, so no line crosses it)
            mainPath:
                `${poly([
                    [x + w * 0.22, y],
                    [x + w * 0.78, y],
                    [x + w * 0.78, y + h * 0.3],
                    [x + w * 0.22, y + h * 0.3],
                ])} ${rrect(x, y + h * 0.3, w, h * 0.48, 8)} ` +
                poly([
                    [x + w * 0.22, y + h * 0.78],
                    [x + w * 0.78, y + h * 0.78],
                    [x + w * 0.78, y + h],
                    [x + w * 0.22, y + h],
                ]),
            innerPaths: [`M ${x + w * 0.22} ${y + h * 0.68} H ${x + w * 0.78}`],
        }),
        labelAt: (_x, y, _w, h) => ({ y: y + h * 0.5 }),
    },
];

const BY_ID = new Map<string, MoreShape>(MORE_SHAPES.map((s) => [s.id, s]));
export const getMoreShape = (id: string | undefined): MoreShape | undefined =>
    id ? BY_ID.get(id) : undefined;

/** Menu icon: the shape's own outline fitted (keeping its proportions) into a 24×24 box */
export function moreShapeIconPaths(s: MoreShape): ShapeOutline {
    const k = 20 / Math.max(s.width, s.height);
    // flat or tall shapes keep at least 12px on the short side so they stay readable
    const w = Math.max(12, s.width * k),
        h = Math.max(12, s.height * k);
    return s.outline(12 - w / 2, 12 - h / 2, w, h);
}
