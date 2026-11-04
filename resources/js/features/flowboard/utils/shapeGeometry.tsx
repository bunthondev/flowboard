import React from 'react';
import type { FlowShapeType } from '../types/board';
import {
    INFRA_GROUPS,
    INFRA_ICONS,
    isInfraShape,
    type InfraGroup,
} from './infraIcons';
import {
    MORE_SHAPES,
    getMoreShape,
    moreShapeIconPaths,
    type MoreShapeGroup,
    type ShapeOutline,
} from './moreShapes';

export type FlowShapeGroup = MoreShapeGroup | InfraGroup;
export const FLOW_SHAPE_GROUPS: FlowShapeGroup[] = [
    'Flowchart',
    'Basic shapes',
    'Notes & callouts',
    'Software & data',
    'Diagram',
    'People & devices',
    ...INFRA_GROUPS,
];

export interface FlowShapeMeta {
    id: FlowShapeType;
    group: FlowShapeGroup;
    name: string;
    desc: string;
    defaultWidth: number;
    defaultHeight: number;
    defaultLabel: string;
    iconSvg: (color: string) => React.ReactNode;
}

export const FLOW_SHAPES: FlowShapeMeta[] = [
    {
        id: 'diamond',
        group: 'Flowchart',
        name: 'Decision',
        desc: 'Condition / Branch (If / Else)',
        defaultWidth: 150,
        defaultHeight: 95,
        defaultLabel: 'Decision?',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <polygon
                    points="12,2 22,12 12,22 2,12"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                    strokeLinejoin="round"
                />
            </svg>
        ),
    },
    {
        id: 'rect',
        group: 'Flowchart',
        name: 'Process',
        desc: 'Action / Operation',
        defaultWidth: 160,
        defaultHeight: 80,
        defaultLabel: 'Process Step',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <rect
                    x="2.5"
                    y="4.5"
                    width="19"
                    height="15"
                    rx="2"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                />
            </svg>
        ),
    },
    {
        id: 'rounded-rect',
        group: 'Flowchart',
        name: 'Rounded Process',
        desc: 'Alternate Process',
        defaultWidth: 160,
        defaultHeight: 80,
        defaultLabel: 'Process',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <rect
                    x="2.5"
                    y="4.5"
                    width="19"
                    height="15"
                    rx="6"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                />
            </svg>
        ),
    },
    {
        id: 'pill',
        group: 'Flowchart',
        name: 'Terminal',
        desc: 'Start / End / Entry',
        defaultWidth: 150,
        defaultHeight: 70,
        defaultLabel: 'Start / End',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <rect
                    x="2.5"
                    y="5.5"
                    width="19"
                    height="13"
                    rx="6.5"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                />
            </svg>
        ),
    },
    {
        id: 'parallelogram',
        group: 'Flowchart',
        name: 'Data (I/O)',
        desc: 'Input / Output',
        defaultWidth: 160,
        defaultHeight: 80,
        defaultLabel: 'Input / Data',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <polygon
                    points="7,4.5 22,4.5 17,19.5 2,19.5"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                    strokeLinejoin="round"
                />
            </svg>
        ),
    },
    {
        id: 'cylinder',
        group: 'Software & data',
        name: 'Database',
        desc: 'Storage / Data Store',
        defaultWidth: 130,
        defaultHeight: 100,
        defaultLabel: 'Database',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <ellipse
                    cx="12"
                    cy="6"
                    rx="9"
                    ry="3.5"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                />
                <path
                    d="M 3 6 v 12 c 0 1.9 4 3.5 9 3.5 s 9 -1.6 9 -3.5 V 6"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                />
            </svg>
        ),
    },
    {
        id: 'document',
        group: 'Flowchart',
        name: 'Document',
        desc: 'Report / Printout',
        defaultWidth: 150,
        defaultHeight: 90,
        defaultLabel: 'Document',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                    d="M 3 3.5 h 18 v 13.5 c -4 -2.5 -8 2.5 -12 0 c -3 -1.8 -4.5 0.5 -6 1.5 Z"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                    strokeLinejoin="round"
                />
            </svg>
        ),
    },
    {
        id: 'subprocess',
        group: 'Flowchart',
        name: 'Subprocess',
        desc: 'Predefined Process',
        defaultWidth: 160,
        defaultHeight: 80,
        defaultLabel: 'Subroutine',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <rect
                    x="2.5"
                    y="4.5"
                    width="19"
                    height="15"
                    rx="2"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                />
                <line
                    x1="6.5"
                    y1="4.5"
                    x2="6.5"
                    y2="19.5"
                    stroke={color}
                    strokeWidth="1.8"
                />
                <line
                    x1="17.5"
                    y1="4.5"
                    x2="17.5"
                    y2="19.5"
                    stroke={color}
                    strokeWidth="1.8"
                />
            </svg>
        ),
    },
    {
        id: 'hexagon',
        group: 'Software & data',
        name: 'Service',
        desc: 'Component / Microservice',
        defaultWidth: 160,
        defaultHeight: 80,
        defaultLabel: 'Service',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <polygon
                    points="6,4.5 18,4.5 22,12 18,19.5 6,19.5 2,12"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                    strokeLinejoin="round"
                />
            </svg>
        ),
    },
    {
        id: 'cloud',
        group: 'Software & data',
        name: 'Cloud',
        desc: 'External system / Internet',
        defaultWidth: 170,
        defaultHeight: 100,
        defaultLabel: 'Cloud',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                    d="M 7 18.5 C 3.5 18.5 2.5 13.5 6 12.5 C 5.5 8 11 6 13 9.5 C 15 6.5 20.5 8 19.5 12.5 C 22.5 13 22 18.5 18.5 18.5 Z"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                    strokeLinejoin="round"
                />
            </svg>
        ),
    },
    {
        id: 'queue',
        group: 'Software & data',
        name: 'Queue',
        desc: 'Message queue / Stream',
        defaultWidth: 170,
        defaultHeight: 70,
        defaultLabel: 'Queue',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                    d="M 6 6 A 3 6 0 0 0 6 18 L 18 18 A 3 6 0 0 0 18 6 Z"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                    strokeLinejoin="round"
                />
                <path
                    d="M 18 6 A 3 6 0 0 0 18 18"
                    stroke={color}
                    strokeWidth="1.8"
                    fill="none"
                />
            </svg>
        ),
    },
    {
        id: 'actor',
        group: 'Software & data',
        name: 'Actor',
        desc: 'Person / User / Role',
        defaultWidth: 80,
        defaultHeight: 120,
        defaultLabel: 'User',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="5" r="3" stroke={color} strokeWidth="2" />
                <path
                    d="M 12 8 V 15 M 6 11 H 18 M 7 21 L 12 15 L 17 21"
                    stroke={color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </svg>
        ),
    },
    {
        id: 'lifeline',
        group: 'Software & data',
        name: 'Lifeline',
        desc: 'Sequence participant',
        defaultWidth: 140,
        defaultHeight: 380,
        defaultLabel: 'Participant',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <rect
                    x="4"
                    y="2.5"
                    width="16"
                    height="7"
                    rx="1.5"
                    stroke={color}
                    strokeWidth="2"
                />
                <path
                    d="M 12 9.5 V 22"
                    stroke={color}
                    strokeWidth="2"
                    strokeDasharray="2.5 2.5"
                />
            </svg>
        ),
    },
    {
        id: 'trapezoid',
        group: 'Diagram',
        name: 'Tier',
        desc: 'Pyramid level (narrow top)',
        defaultWidth: 220,
        defaultHeight: 70,
        defaultLabel: 'Tier',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <polygon
                    points="7,6 17,6 22,18 2,18"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                    strokeLinejoin="round"
                />
            </svg>
        ),
    },
    {
        id: 'inverted-trapezoid',
        group: 'Diagram',
        name: 'Funnel Stage',
        desc: 'Funnel step (narrow bottom)',
        defaultWidth: 220,
        defaultHeight: 70,
        defaultLabel: 'Stage',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <polygon
                    points="2,6 22,6 17,18 7,18"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                    strokeLinejoin="round"
                />
            </svg>
        ),
    },
    {
        id: 'circle',
        group: 'Flowchart',
        name: 'Circle',
        desc: 'Connector / Junction',
        defaultWidth: 90,
        defaultHeight: 90,
        defaultLabel: 'State',
        iconSvg: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <circle
                    cx="12"
                    cy="12"
                    r="9"
                    stroke={color}
                    strokeWidth="2"
                    fill="none"
                />
            </svg>
        ),
    },
];

const lifelineHeaderHeight = (height: number) => Math.min(52, height * 0.3);

/** Vertical centre of a shape's label: most shapes centre it, the actor puts it below the figure, the lifeline in its header. */
export function getShapeLabelCenterY(
    shapeType: FlowShapeType,
    y: number,
    height: number,
): number {
    if (shapeType === 'actor') return y + height * 0.9;
    if (shapeType === 'lifeline') return y + lifelineHeaderHeight(height) / 2;
    if (isInfraShape(shapeType)) return y + height - 16;
    return y + height / 2;
}

/** Centre of a shape's label; the extra shapes may move it off the middle (headers, label below a figure...). */
export function getShapeLabelCenter(
    shapeType: FlowShapeType,
    x: number,
    y: number,
    width: number,
    height: number,
): { x: number; y: number } {
    const at = getMoreShape(shapeType)?.labelAt?.(x, y, width, height);
    return {
        x: at?.x ?? x + width / 2,
        y: at?.y ?? getShapeLabelCenterY(shapeType, y, height),
    };
}

// Infrastructure icon tiles: one shape per icon, drawn as a rounded tile with the icon above the label
FLOW_SHAPES.push(
    ...INFRA_ICONS.map((i): FlowShapeMeta => ({
        id: `icon:${i.id}`,
        group: i.group,
        name: i.name,
        desc: i.group,
        defaultWidth: 120,
        defaultHeight: 100,
        defaultLabel: i.name,
        iconSvg: (color) =>
            React.createElement(i.Icon, { size: 20, color, strokeWidth: 1.8 }),
    })),
);

// Extra outline shapes; their menu icon is the outline itself
FLOW_SHAPES.push(
    ...MORE_SHAPES.map((m): FlowShapeMeta => ({
        id: m.id,
        group: m.group,
        name: m.name,
        desc: m.desc,
        defaultWidth: m.width,
        defaultHeight: m.height,
        defaultLabel: m.label,
        iconSvg: (color) => {
            const o = moreShapeIconPaths(m);
            return (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                    <path
                        d={o.mainPath}
                        stroke={color}
                        strokeWidth="1.7"
                        strokeLinejoin="round"
                        fill="none"
                    />
                    {o.innerPaths?.map((d, i) => (
                        <path
                            key={i}
                            d={d}
                            stroke={color}
                            strokeWidth="1.3"
                            strokeDasharray={o.innerDashed ? '2 2' : undefined}
                            fill="none"
                        />
                    ))}
                </svg>
            );
        },
    })),
);

export function getFlowShapeMeta(shapeType: FlowShapeType): FlowShapeMeta {
    return FLOW_SHAPES.find((s) => s.id === shapeType) || FLOW_SHAPES[0];
}

/**
 * Returns SVG path / geometry descriptions for each flowchart shape type
 */
export function getShapeSvgPath(
    shapeType: FlowShapeType,
    x: number,
    y: number,
    width: number,
    height: number,
): ShapeOutline {
    const more = getMoreShape(shapeType);
    if (more) return more.outline(x, y, width, height);
    switch (shapeType) {
        case 'hexagon': {
            const s = Math.min(width * 0.18, height * 0.5, 30);
            const cy = y + height / 2;
            return {
                mainPath: `M ${x + s} ${y} L ${x + width - s} ${y} L ${x + width} ${cy} L ${x + width - s} ${y + height} L ${x + s} ${y + height} L ${x} ${cy} Z`,
            };
        }

        case 'cloud': {
            const px = (f: number) => x + width * f;
            const py = (f: number) => y + height * f;
            return {
                mainPath:
                    `M ${px(0.25)} ${py(0.92)} C ${px(0.02)} ${py(0.92)}, ${px(0)} ${py(0.5)}, ${px(0.2)} ${py(0.48)} ` +
                    `C ${px(0.16)} ${py(0.14)}, ${px(0.48)} ${py(0.02)}, ${px(0.56)} ${py(0.3)} ` +
                    `C ${px(0.66)} ${py(0.08)}, ${px(0.94)} ${py(0.18)}, ${px(0.84)} ${py(0.48)} ` +
                    `C ${px(1)} ${py(0.5)}, ${px(1)} ${py(0.92)}, ${px(0.76)} ${py(0.92)} Z`,
            };
        }

        case 'queue': {
            const rx = Math.min(width * 0.1, height * 0.3, 18);
            const ry = height / 2;
            return {
                mainPath: `M ${x + rx} ${y} A ${rx} ${ry} 0 0 0 ${x + rx} ${y + height} L ${x + width - rx} ${y + height} A ${rx} ${ry} 0 0 0 ${x + width - rx} ${y} Z`,
                innerPaths: [
                    `M ${x + width - rx} ${y} A ${rx} ${ry} 0 0 0 ${x + width - rx} ${y + height}`,
                ],
            };
        }

        case 'actor': {
            const cx = x + width / 2;
            const r = Math.min(width, height) * 0.14;
            const headCy = y + r + 2;
            const neck = headCy + r;
            const hip = y + height * 0.56;
            const feet = y + height * 0.78;
            return {
                mainPath: `M ${cx - r} ${headCy} A ${r} ${r} 0 1 0 ${cx + r} ${headCy} A ${r} ${r} 0 1 0 ${cx - r} ${headCy} Z`,
                innerPaths: [
                    `M ${cx} ${neck} L ${cx} ${hip}`,
                    `M ${cx - width * 0.32} ${y + height * 0.34} L ${cx + width * 0.32} ${y + height * 0.34}`,
                    `M ${cx - width * 0.26} ${feet} L ${cx} ${hip} L ${cx + width * 0.26} ${feet}`,
                ],
            };
        }

        case 'lifeline': {
            const hh = lifelineHeaderHeight(height);
            const cx = x + width / 2;
            return {
                mainPath: `M ${x} ${y} L ${x + width} ${y} L ${x + width} ${y + hh} L ${x} ${y + hh} Z`,
                innerPaths: [`M ${cx} ${y + hh} L ${cx} ${y + height}`],
                innerDashed: true,
            };
        }

        case 'trapezoid':
        case 'inverted-trapezoid': {
            // slope fixed by height, so tiers of equal height stack into a clean pyramid / funnel
            const s = Math.min(height * 0.5, width / 2 - 2);
            return {
                mainPath:
                    shapeType === 'trapezoid'
                        ? `M ${x + s} ${y} L ${x + width - s} ${y} L ${x + width} ${y + height} L ${x} ${y + height} Z`
                        : `M ${x} ${y} L ${x + width} ${y} L ${x + width - s} ${y + height} L ${x + s} ${y + height} Z`,
            };
        }

        case 'diamond': {
            const cx = x + width / 2;
            const cy = y + height / 2;
            return {
                mainPath: `M ${cx} ${y} L ${x + width} ${cy} L ${cx} ${y + height} L ${x} ${cy} Z`,
            };
        }

        case 'parallelogram': {
            const s = Math.min(width * 0.22, 32);
            return {
                mainPath: `M ${x + s} ${y} L ${x + width} ${y} L ${x + width - s} ${y + height} L ${x} ${y + height} Z`,
            };
        }

        case 'cylinder': {
            const dh = Math.min(height * 0.2, 22);
            const rx = width / 2;
            const ry = dh;
            // Body path
            const mainPath = `M ${x} ${y + dh} A ${rx} ${ry} 0 0 1 ${x + width} ${y + dh} L ${x + width} ${y + height - dh} A ${rx} ${ry} 0 0 1 ${x} ${y + height - dh} Z`;
            // Top rim curve
            const innerPaths = [
                `M ${x} ${y + dh} A ${rx} ${ry} 0 0 0 ${x + width} ${y + dh}`,
            ];
            return { mainPath, innerPaths };
        }

        case 'document': {
            const wh = Math.min(height * 0.16, 18);
            // Rect top + wavy bottom
            const mainPath = `M ${x} ${y} L ${x + width} ${y} L ${x + width} ${y + height - wh} C ${x + width * 0.72} ${y + height - wh * 2.2}, ${x + width * 0.28} ${y + height + wh * 0.4}, ${x} ${y + height - wh * 0.7} Z`;
            return { mainPath };
        }

        case 'subprocess': {
            const d = Math.min(width * 0.14, 18);
            const mainPath = `M ${x} ${y} L ${x + width} ${y} L ${x + width} ${y + height} L ${x} ${y + height} Z`;
            const innerPaths = [
                `M ${x + d} ${y} L ${x + d} ${y + height}`,
                `M ${x + width - d} ${y} L ${x + width - d} ${y + height}`,
            ];
            return { mainPath, innerPaths };
        }

        case 'pill':
        case 'rounded-rect':
        case 'rect':
        case 'circle':
        default:
            return {
                mainPath: `M ${x} ${y} L ${x + width} ${y} L ${x + width} ${y + height} L ${x} ${y + height} Z`,
            };
    }
}
