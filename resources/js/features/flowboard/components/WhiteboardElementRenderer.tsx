import React from 'react';
import type {
    BoardElement,
    FreehandStroke,
    ConnectorElement,
    TextElement,
    StepBadgeElement,
    FlowCardElement,
    ShapeElement,
    ImageElement,
    ArrowHead,
    FontFamily,
} from '../types/board';
import {
    pointsToSvgPath,
    connectorPath,
    generateBranchPaths,
    getConnectorMidpoint,
    getCardDimensions,
    getFontFamilyCss,
    getTextWidth,
} from '../utils/geometry';
import { getShapeLabelCenter, getShapeSvgPath } from '../utils/shapeGeometry';
import {
    endAngles,
    endLabelPoint,
    headShape,
    patternDash,
    resolveHeads,
    resolvePattern,
    roundedPolyline,
    type HeadShape,
} from '../utils/arrowStyle';
import { getInfraIcon, isInfraShape } from '../utils/infraIcons';
import { CRISP_MONO, useStyleSpec } from '../utils/diagramStyle';
import { isHandFont } from '../utils/fonts';

/** Arrowhead outline "M a L tip L b" -> closed triangle shrunk toward the tip by `k`, for a filled head. */
function filledHead(headPath: string, k: number): string {
    const n = headPath.match(/-?\d+(\.\d+)?(e-?\d+)?/g)?.map(Number) ?? [];
    if (n.length < 6) return headPath;
    const [ax, ay, tx, ty, bx, by] = n;
    const s = (x: number, y: number) =>
        `${tx + (x - tx) * k} ${ty + (y - ty) * k}`;
    return `M ${s(ax, ay)} L ${tx} ${ty} L ${s(bx, by)} Z`;
}

interface WhiteboardElementRendererProps {
    element: BoardElement;
    isSelected: boolean;
    isHighlighted: boolean;
    fontsVersion?: number; // only busts the memo so text is re-measured after web fonts load
}

export const WhiteboardElementRenderer = React.memo(
    function WhiteboardElementRenderer({
        element,
        isSelected,
        isHighlighted,
    }: WhiteboardElementRendererProps) {
        const st = useStyleSpec();
        const texture = st.texture;
        // a label face the style may override (blueprint: mono shape / arrow labels; cards and text keep theirs, they're sized in it)
        const face = (font?: FontFamily) => st.font ?? getFontFamilyCss(font);
        // body under shapes and cards: whiteboard smudge / hard block offset (soft styles blur via bodyFilter)
        const shadowBox =
            st.shadow === 'hard'
                ? { d: 5, fill: '#0f172a' }
                : st.shadow === 'marker'
                  ? { d: 3, fill: 'rgba(0,0,0,0.05)' }
                  : null;
        const bodyFilter =
            st.shadow === 'soft'
                ? 'drop-shadow(0 4px 10px rgba(15, 23, 42, 0.12))'
                : texture;

        // 1. Freehand Stroke (Pen & Highlighter)
        if (element.type === 'stroke') {
            const stroke = element as FreehandStroke;
            return (
                <g key={stroke.id}>
                    {isSelected && (
                        <path
                            data-selection-ui="true"
                            className="selection-indicator"
                            d={pointsToSvgPath(stroke.points)}
                            stroke="#2563eb"
                            strokeWidth={stroke.width + 6}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                            opacity={0.35}
                        />
                    )}
                    <path
                        d={pointsToSvgPath(stroke.points)}
                        stroke={st.wire(stroke.color)}
                        strokeWidth={stroke.width}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                        opacity={stroke.isHighlighter ? 0.45 : 0.95}
                        filter={
                            stroke.isHighlighter || !st.lineTexture
                                ? undefined
                                : texture
                        }
                        style={{
                            mixBlendMode: stroke.isHighlighter
                                ? st.highlightBlend
                                : 'normal',
                        }}
                    />
                </g>
            );
        }

        // 2. Connectors (Arrows & Branches)
        if (element.type === 'arrow' || element.type === 'branch') {
            const conn = element as ConnectorElement;
            const hasLabel = !!(conn.label && conn.label.trim().length > 0);
            const mid = getConnectorMidpoint(conn);
            // mono labels (crisp, blueprint): small tracked mono caps on a plain mask
            const mono = st.monoLabels;
            const fSize = mono ? 11 : conn.fontSize || 13;
            const fFamily = mono
                ? CRISP_MONO
                : face(conn.fontFamily || 'Plus Jakarta Sans');
            const wire = st.wire(conn.color);
            const lines = hasLabel ? conn.label!.trim().split('\n') : [];
            const maxChars =
                lines.length > 0 ? Math.max(...lines.map((l) => l.length)) : 0;
            const pillWidth = mono
                ? Math.round(maxChars * fSize * 0.68 + 12)
                : Math.max(34, Math.round(maxChars * (fSize * 0.65) + 18));
            const pillHeight = mono
                ? Math.round(lines.length * fSize * 1.32 + 6)
                : Math.max(22, Math.round(lines.length * (fSize * 1.32) + 8));
            const lineWidth = st.stroke(conn.strokeWidth);

            const renderConnectionLabel = () => (
                <>
                    {hasLabel && (
                        <g
                            className="connector-label-node"
                            transform={`translate(${mid.x}, ${mid.y})`}
                            style={{ cursor: 'pointer' }}
                        >
                            <rect
                                x={-pillWidth / 2}
                                y={-pillHeight / 2}
                                width={pillWidth}
                                height={pillHeight}
                                rx={mono ? 2 : 6}
                                ry={mono ? 2 : 6}
                                fill={st.labelBg ?? (conn.labelBg || '#ffffff')}
                                stroke={wire}
                                strokeWidth={mono ? 1 : 1.4}
                                filter={
                                    st.shadow === 'marker' ||
                                    st.shadow === 'soft'
                                        ? 'drop-shadow(0 1px 3px rgba(0,0,0,0.12))'
                                        : undefined
                                }
                                className="connector-label-pill"
                            />
                            {lines.map((line, lIdx) => {
                                const lineY =
                                    lines.length === 1
                                        ? 0
                                        : (-(lines.length - 1) *
                                              (fSize * 1.32)) /
                                              2 +
                                          lIdx * (fSize * 1.32);
                                return (
                                    <text
                                        key={`cl-${lIdx}`}
                                        x={0}
                                        y={lineY}
                                        textAnchor="middle"
                                        dominantBaseline="central"
                                        fill={wire}
                                        fontFamily={fFamily}
                                        fontSize={fSize}
                                        fontWeight={mono ? 500 : 600}
                                        letterSpacing={
                                            mono ? '0.06em' : undefined
                                        }
                                        style={{
                                            userSelect: 'none',
                                            textTransform: mono
                                                ? 'uppercase'
                                                : undefined,
                                        }}
                                    >
                                        {line}
                                    </text>
                                );
                            })}
                        </g>
                    )}
                    {isSelected && !hasLabel && (
                        <g
                            className="connector-label-placeholder"
                            transform={`translate(${mid.x}, ${mid.y})`}
                            data-selection-ui="true"
                            style={{ cursor: 'pointer' }}
                        >
                            <rect
                                x={-28}
                                y={-11}
                                width={56}
                                height={22}
                                rx={11}
                                ry={11}
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth={1.5}
                                strokeDasharray="3 3"
                                filter="drop-shadow(0 1px 2px rgba(0,0,0,0.08))"
                            />
                            <text
                                x={0}
                                y={0}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill="#2563eb"
                                fontSize={11}
                                fontWeight={600}
                                style={{ userSelect: 'none' }}
                            >
                                + Text
                            </text>
                            <title>
                                Double-click arrow to add connection text
                            </title>
                        </g>
                    )}
                </>
            );

            if (
                conn.type === 'branch' &&
                conn.branchTargets &&
                conn.branchTargets.length > 0
            ) {
                const bStyle = (conn.branchStyle ||
                    (conn.style === 'branch-brace'
                        ? 'branch-brace'
                        : conn.style === 'branch-tree'
                          ? 'branch-tree'
                          : 'branch-split')) as
                    | 'branch-split'
                    | 'branch-brace'
                    | 'branch-tree';
                const { paths, headPaths } = generateBranchPaths(
                    conn.startPoint,
                    conn.branchTargets,
                    bStyle,
                    conn.showArrowheads ?? false,
                );
                return (
                    <g
                        key={conn.id}
                        className={`connector-group ${isSelected ? 'selected' : ''}`}
                    >
                        {/* Selection glow highlight */}
                        {isSelected &&
                            paths.map((p, idx) => (
                                <path
                                    key={`sel-bp-${idx}`}
                                    data-selection-ui="true"
                                    className="selection-indicator"
                                    d={p}
                                    stroke="#2563eb"
                                    strokeWidth={conn.strokeWidth + 8}
                                    fill="none"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    opacity={0.3}
                                />
                            ))}
                        {/* textured styles filter the lines with their heads: a lone straight line has a zero-height filter box */}
                        <g filter={st.lineTexture ? texture : undefined}>
                            {paths.map((p, idx) => (
                                <path
                                    key={`p-${idx}`}
                                    d={p}
                                    stroke={wire}
                                    strokeWidth={lineWidth}
                                    fill="none"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            ))}
                            {headPaths.map((hp, idx) => (
                                <path
                                    key={`hp-${idx}`}
                                    d={
                                        st.filledHeads
                                            ? filledHead(hp, 0.75)
                                            : hp
                                    }
                                    stroke={wire}
                                    strokeWidth={st.filledHeads ? 1 : lineWidth}
                                    fill={st.filledHeads ? wire : 'none'}
                                    strokeLinecap="round"
                                    strokeLinejoin={
                                        st.filledHeads ? 'miter' : 'round'
                                    }
                                />
                            ))}
                        </g>

                        {/* Connection text label (middle of arrow) */}
                        {renderConnectionLabel()}

                        {/* Handles when selected for Branch */}
                        {isSelected && (
                            <g
                                data-selection-ui="true"
                                className="selection-indicator"
                            >
                                {/* Start origin handle */}
                                <circle
                                    cx={conn.startPoint.x}
                                    cy={conn.startPoint.y}
                                    r={6}
                                    fill="#ffffff"
                                    stroke="#2563eb"
                                    strokeWidth={2}
                                    style={{ cursor: 'move' }}
                                >
                                    <title>Drag branch origin</title>
                                </circle>

                                {/* Target branch tip handles */}
                                {conn.branchTargets.map((target, idx) => (
                                    <g
                                        key={`bt-handle-${idx}`}
                                        transform={`translate(${target.x}, ${target.y})`}
                                        style={{ cursor: 'crosshair' }}
                                    >
                                        <circle
                                            r={6}
                                            fill="#ffffff"
                                            stroke="#2563eb"
                                            strokeWidth={2}
                                        />
                                        <title>{`Drag branch tip #${idx + 1}`}</title>
                                    </g>
                                ))}
                            </g>
                        )}
                    </g>
                );
            }

            const {
                linePath: routePath,
                cornerPoints,
                waypoints,
            } = connectorPath(conn);
            const linePath =
                conn.sharpCorners && conn.style === 'orthogonal'
                    ? roundedPolyline(waypoints, 0)
                    : routePath;
            const pattern = resolvePattern(conn);
            const heads = resolveHeads(conn);
            const angles = endAngles(waypoints);
            const headSize = (kind: ArrowHead) =>
                kind === 'arrow' ? 12 : 11 + conn.strokeWidth * 1.4;
            const startHead = headShape(
                heads.start,
                conn.startPoint,
                angles.start,
                headSize(heads.start),
                st.filledHeads,
            );
            const endHead = headShape(
                heads.end,
                conn.endPoint,
                angles.end,
                headSize(heads.end),
                st.filledHeads,
            );
            // closed heads hide the line underneath (so hollow triangles / diamonds / circles stay empty)
            const closedHeads = [startHead, endHead].filter(
                (h): h is HeadShape => !!h?.closed,
            );
            const maskId = closedHeads.length
                ? `arrow-mask-${conn.id.replace(/[^\w-]/g, '')}`
                : null;
            const box = maskId
                ? waypoints.reduce(
                      (b, p) => ({
                          x1: Math.min(b.x1, p.x),
                          y1: Math.min(b.y1, p.y),
                          x2: Math.max(b.x2, p.x),
                          y2: Math.max(b.y2, p.y),
                      }),
                      {
                          x1: Infinity,
                          y1: Infinity,
                          x2: -Infinity,
                          y2: -Infinity,
                      },
                  )
                : null;
            const endLabels = [
                conn.startLabel?.trim() && {
                    text: conn.startLabel.trim(),
                    at: endLabelPoint(
                        conn.startPoint,
                        angles.start,
                        headSize(heads.start) + 10,
                    ),
                },
                conn.endLabel?.trim() && {
                    text: conn.endLabel.trim(),
                    at: endLabelPoint(
                        conn.endPoint,
                        angles.end,
                        headSize(heads.end) + 10,
                    ),
                },
            ].filter(
                (l): l is { text: string; at: { x: number; y: number } } => !!l,
            );
            return (
                <g
                    key={conn.id}
                    className={`connector-group ${isSelected ? 'selected' : ''}`}
                >
                    {maskId && box && (
                        <defs>
                            <mask
                                id={maskId}
                                maskUnits="userSpaceOnUse"
                                x={box.x1 - 60}
                                y={box.y1 - 60}
                                width={box.x2 - box.x1 + 120}
                                height={box.y2 - box.y1 + 120}
                            >
                                <rect
                                    x={box.x1 - 60}
                                    y={box.y1 - 60}
                                    width={box.x2 - box.x1 + 120}
                                    height={box.y2 - box.y1 + 120}
                                    fill="white"
                                />
                                {closedHeads.map((h, i) => (
                                    <path
                                        key={i}
                                        d={h.d}
                                        fill="black"
                                        stroke="black"
                                        strokeWidth={1}
                                    />
                                ))}
                            </mask>
                        </defs>
                    )}
                    {/* Selection glow highlight */}
                    {isSelected && (
                        <path
                            data-selection-ui="true"
                            className="selection-indicator"
                            d={linePath}
                            stroke="#2563eb"
                            strokeWidth={conn.strokeWidth + 8}
                            fill="none"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity={0.3}
                        />
                    )}
                    <g filter={st.lineTexture ? texture : undefined}>
                        <path
                            d={linePath}
                            stroke={wire}
                            strokeWidth={lineWidth}
                            strokeDasharray={patternDash(
                                pattern,
                                conn.strokeWidth,
                                st.thin,
                            )}
                            fill="none"
                            strokeLinecap={
                                st.thin &&
                                pattern !== 'dotted' &&
                                pattern !== 'dash-dot'
                                    ? 'butt'
                                    : 'round'
                            }
                            strokeLinejoin="round"
                            mask={maskId ? `url(#${maskId})` : undefined}
                        />
                        {[startHead, endHead].map(
                            (h, i) =>
                                h && (
                                    <path
                                        key={`head-${i}`}
                                        d={h.d}
                                        stroke={wire}
                                        strokeWidth={
                                            st.filledHeads
                                                ? h.filled
                                                    ? 1
                                                    : lineWidth
                                                : lineWidth
                                        }
                                        fill={h.filled ? wire : 'none'}
                                        strokeLinecap="round"
                                        strokeLinejoin={
                                            st.filledHeads ? 'miter' : 'round'
                                        }
                                    />
                                ),
                        )}
                    </g>
                    {endLabels.map((l, i) => (
                        <text
                            key={`end-label-${i}`}
                            x={l.at.x}
                            y={l.at.y}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={wire}
                            stroke={
                                st.labelBg ??
                                (conn.labelBg && conn.labelBg !== 'transparent'
                                    ? conn.labelBg
                                    : '#ffffff')
                            }
                            strokeWidth={3}
                            paintOrder="stroke"
                            fontFamily={fFamily}
                            fontSize={fSize - 1}
                            fontWeight={600}
                            style={{
                                userSelect: 'none',
                                pointerEvents: 'none',
                            }}
                        >
                            {l.text}
                        </text>
                    ))}

                    {/* Connection text label (middle of arrow) */}
                    {renderConnectionLabel()}

                    {/* Handles when selected */}
                    {isSelected && (
                        <g
                            data-selection-ui="true"
                            className="selection-indicator"
                        >
                            <circle
                                cx={conn.startPoint.x}
                                cy={conn.startPoint.y}
                                r={5}
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth={2}
                                style={{ cursor: 'crosshair' }}
                            />
                            <circle
                                cx={conn.endPoint.x}
                                cy={conn.endPoint.y}
                                r={5}
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth={2}
                                style={{ cursor: 'crosshair' }}
                            />
                            {cornerPoints &&
                                cornerPoints.map((cp, idx) => (
                                    <g
                                        key={`cp-${idx}`}
                                        transform={`translate(${cp.x}, ${cp.y})`}
                                        style={{ cursor: 'move' }}
                                    >
                                        <circle
                                            r={8}
                                            fill="#2563eb"
                                            stroke="#ffffff"
                                            strokeWidth={2}
                                        />
                                        {cornerPoints.length > 1 && (
                                            <text
                                                textAnchor="middle"
                                                dy="3"
                                                fill="#ffffff"
                                                fontSize="9"
                                                fontWeight="bold"
                                                pointerEvents="none"
                                            >
                                                {idx + 1}
                                            </text>
                                        )}
                                        <title>
                                            {conn.style === 'curved'
                                                ? 'Drag to bend curve'
                                                : `Drag to reposition corner #${idx + 1}`}
                                        </title>
                                    </g>
                                ))}
                        </g>
                    )}
                </g>
            );
        }

        // 3. Text Elements
        if (element.type === 'text') {
            const txt = element as TextElement;

            return (
                <g
                    key={txt.id}
                    className={`canvas-text-node ${isSelected ? 'selected' : ''} ${isHighlighted ? 'highlighted' : ''}`}
                >
                    <text
                        x={txt.x}
                        y={txt.y}
                        fill={st.ink(txt.color)}
                        fontSize={txt.fontSize}
                        fontFamily={getFontFamilyCss(txt.fontFamily)}
                        fontWeight={txt.isHeading ? 700 : 600}
                        textDecoration={txt.isUnderlined ? 'underline' : 'none'}
                        style={{ userSelect: 'none', cursor: 'grab' }}
                    >
                        {txt.text}
                    </text>
                    {isSelected && (
                        <rect
                            data-selection-ui="true"
                            className="selection-indicator"
                            x={txt.x - 6}
                            y={txt.y - txt.fontSize}
                            width={getTextWidth(txt) + 12}
                            height={txt.fontSize + 10}
                            fill="rgba(37, 99, 235, 0.08)"
                            stroke="#2563eb"
                            strokeWidth="2"
                            strokeDasharray="4 4"
                            rx="4"
                        />
                    )}
                </g>
            );
        }

        // 4. Circled Step Badges
        if (element.type === 'step') {
            const stp = element as StepBadgeElement;

            return (
                <g
                    key={stp.id}
                    className={`step-badge-node ${isSelected ? 'selected' : ''} ${isHighlighted ? 'highlighted' : ''}`}
                >
                    {/* Glow if highlighted */}
                    {isHighlighted && (
                        <circle
                            cx={stp.x}
                            cy={stp.y}
                            r={stp.radius + 8}
                            fill="none"
                            stroke="#2563eb"
                            strokeWidth="3"
                            opacity={0.6}
                            className="pulse-glow"
                        />
                    )}
                    <circle
                        cx={stp.x}
                        cy={stp.y}
                        r={stp.radius}
                        fill={st.paint('#ffffff', stp.color)}
                        stroke={st.edge(stp.color)}
                        strokeWidth={st.thin ? 1.5 : st.stroke(2.5)}
                        filter={bodyFilter}
                    />
                    <text
                        x={stp.x}
                        y={stp.y + 6}
                        textAnchor="middle"
                        fill={st.ink(stp.color)}
                        fontSize={18}
                        fontWeight="700"
                        fontFamily={st.font ?? 'Plus Jakarta Sans'}
                        style={{ userSelect: 'none' }}
                    >
                        {stp.stepNumber}
                    </text>
                    {isSelected && (
                        <circle
                            data-selection-ui="true"
                            className="selection-indicator"
                            cx={stp.x}
                            cy={stp.y}
                            r={stp.radius + 6}
                            fill="rgba(37, 99, 235, 0.12)"
                            stroke="#2563eb"
                            strokeWidth="2.5"
                            strokeDasharray="4 4"
                        />
                    )}
                </g>
            );
        }

        // 5. Process Flow Cards
        if (element.type === 'card') {
            const card = element as FlowCardElement;
            const { width: cardWidth, height: cardHeight } =
                getCardDimensions(card);

            return (
                <g
                    key={card.id}
                    className={`flow-card-node ${isSelected ? 'selected' : ''} ${isHighlighted ? 'card-glow' : ''}`}
                    transform={`translate(${card.x}, ${card.y})`}
                    style={{ cursor: 'grab' }}
                >
                    {/* Card shadow (marker smudge or hard block, per style) */}
                    {shadowBox && (
                        <rect
                            x={shadowBox.d}
                            y={shadowBox.d}
                            width={cardWidth}
                            height={cardHeight}
                            rx={st.radius(10)}
                            fill={shadowBox.fill}
                        />
                    )}

                    {/* Card Container Box with dry-erase whiteboard border */}
                    <rect
                        x="0"
                        y="0"
                        width={cardWidth}
                        height={cardHeight}
                        rx={st.radius(10)}
                        fill={st.paint(card.bgFill || '#ffffff', card.color)}
                        stroke={st.edge(card.color)}
                        strokeWidth={st.thin ? 1.2 : st.stroke(2.2)}
                        filter={
                            st.shadow === 'soft'
                                ? bodyFilter
                                : st.rough
                                  ? texture
                                  : undefined
                        }
                    />
                    {st.rough && (
                        <>
                            <rect
                                width={cardWidth}
                                height={cardHeight}
                                rx={st.radius(10)}
                                fill="url(#hand-hatch)"
                            />
                            <rect
                                x="1.6"
                                y="-1.2"
                                width={cardWidth}
                                height={cardHeight}
                                rx={st.radius(10)}
                                fill="none"
                                stroke={st.edge(card.color)}
                                strokeWidth={1}
                                opacity={0.55}
                                filter={texture}
                            />
                        </>
                    )}

                    {/* Optional embedded step number badge */}
                    {card.stepNumber && (
                        <g transform="translate(18, 22)">
                            <circle
                                r="12"
                                fill={
                                    st.dark ? card.color : st.edge(card.color)
                                }
                            />
                            <text
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill="#ffffff"
                                fontSize="12"
                                fontWeight="700"
                                fontFamily={st.font ?? 'Plus Jakarta Sans'}
                            >
                                {card.stepNumber}
                            </text>
                        </g>
                    )}

                    {/* Card Title */}
                    <text
                        x={card.stepNumber ? 38 : 16}
                        y="26"
                        fill={st.ink(card.color)}
                        fontSize={isHandFont(card.fontFamily) ? 22 : 16}
                        fontWeight="700"
                        fontFamily={getFontFamilyCss(card.fontFamily)}
                    >
                        {card.title}
                    </text>

                    {/* Subtle separator line */}
                    <line
                        x1="12"
                        y1="38"
                        x2={cardWidth - 12}
                        y2="38"
                        stroke={st.edge(card.color)}
                        strokeWidth="1"
                        opacity="0.3"
                    />

                    {/* Bullet Steps and Sections */}
                    {(() => {
                        const isHand = isHandFont(card.fontFamily);
                        const lineGap = isHand ? 25 : 23;
                        let curY = 58;

                        return card.bullets.map((bullet, idx) => {
                            const trimmed = bullet.trim();

                            // Empty line
                            if (!trimmed) {
                                curY += 10;
                                return null;
                            }

                            // 1. Horizontal Section Divider: --- or === or ___
                            if (/^-{3,}$|^={3,}$|^_{3,}$/.test(trimmed)) {
                                const dividerY = curY + 2;
                                curY += 18;
                                const isDouble = /^={3,}$/.test(trimmed);
                                return (
                                    <g
                                        key={idx}
                                        className="card-section-divider"
                                    >
                                        <line
                                            x1="12"
                                            y1={dividerY}
                                            x2={cardWidth - 12}
                                            y2={dividerY}
                                            stroke={st.edge(card.color)}
                                            strokeWidth="1.2"
                                            strokeDasharray={
                                                isDouble ? undefined : '3 3'
                                            }
                                            opacity="0.35"
                                        />
                                    </g>
                                );
                            }

                            // 2. Section Subheading: # Subtitle or § Subtitle
                            if (/^#{1,3}\s+|^§\s+/.test(trimmed)) {
                                const cleanTitle = trimmed.replace(
                                    /^#{1,3}\s+|^§\s+/,
                                    '',
                                );
                                const labelY = curY + 4;
                                curY += isHand ? 30 : 28;
                                return (
                                    <g
                                        key={idx}
                                        className="card-section-header"
                                    >
                                        <text
                                            x="16"
                                            y={labelY}
                                            fill={st.ink(card.color)}
                                            fontSize={isHand ? 20 : 15}
                                            fontFamily={getFontFamilyCss(
                                                card.fontFamily,
                                            )}
                                            fontWeight="700"
                                            letterSpacing="0.3px"
                                        >
                                            {cleanTitle}
                                        </text>
                                        {/* Subtle underline accent for section title */}
                                        <line
                                            x1="16"
                                            y1={labelY + 5}
                                            x2={Math.min(
                                                cardWidth - 16,
                                                16 +
                                                    cleanTitle.length *
                                                        (isHand ? 10 : 8),
                                            )}
                                            y2={labelY + 5}
                                            stroke={st.edge(card.color)}
                                            strokeWidth="1.2"
                                            opacity="0.4"
                                        />
                                    </g>
                                );
                            }

                            // 3. Regular Bullet Step line (with customizable text color and optional highlight)
                            const textY = curY;
                            curY += lineGap;

                            let isHighlightedLine = false;
                            let highlightColor = 'rgba(254, 240, 138, 0.55)'; // default soft yellow highlighter
                            let itemTextColor = '#1e293b'; // default board text
                            let displayContent = bullet;

                            // Named highlight background palette
                            const HIGHLIGHT_PALETTE: Record<string, string> = {
                                yellow: 'rgba(254, 240, 138, 0.65)',
                                green: 'rgba(187, 247, 208, 0.65)',
                                blue: 'rgba(191, 219, 254, 0.65)',
                                pink: 'rgba(251, 207, 232, 0.65)',
                                orange: 'rgba(254, 215, 170, 0.65)',
                                purple: 'rgba(233, 213, 255, 0.65)',
                                red: 'rgba(254, 202, 202, 0.65)',
                            };

                            // Named ink text colors
                            const INK_PALETTE: Record<string, string> = {
                                red: '#d92626',
                                green: '#059669',
                                blue: '#2563eb',
                                black: '#1e293b',
                                orange: '#ea580c',
                                purple: '#7c3aed',
                                cyan: '#0284c7',
                                gray: '#64748b',
                            };

                            // A. Check for ==...== wrapping (e.g. ==- Pay Cadastral Service== or ==(green)- Note==)
                            const eqMatch = displayContent.match(
                                /^==(?:\(([a-zA-Z]+|#[0-9a-fA-F]{3,8})\))?([\s\S]+)==$/,
                            );
                            if (eqMatch) {
                                isHighlightedLine = true;
                                if (eqMatch[1]) {
                                    const tag = eqMatch[1].toLowerCase();
                                    highlightColor =
                                        HIGHLIGHT_PALETTE[tag] || eqMatch[1];
                                }
                                displayContent = eqMatch[2].trim();
                            }

                            // B. Explicit ink text color tag: [color:blue] or [ink:red] or [text:green]
                            const inkTagMatch = displayContent.match(
                                /^\[(?:color|ink|text):([a-zA-Z]+|#[0-9a-fA-F]{3,8})\]\s*/i,
                            );
                            if (inkTagMatch) {
                                const tag = inkTagMatch[1].toLowerCase();
                                itemTextColor =
                                    INK_PALETTE[tag] || inkTagMatch[1];
                                displayContent = displayContent.slice(
                                    inkTagMatch[0].length,
                                );
                            }

                            // C. Explicit background highlight tag: [bg:yellow] or [highlight:green]
                            const bgTagMatch = displayContent.match(
                                /^\[(?:bg|highlight):([a-zA-Z]+|#[0-9a-fA-F]{3,8})\]\s*/i,
                            );
                            if (bgTagMatch) {
                                isHighlightedLine = true;
                                const tag = bgTagMatch[1].toLowerCase();
                                highlightColor =
                                    HIGHLIGHT_PALETTE[tag] || bgTagMatch[1];
                                displayContent = displayContent.slice(
                                    bgTagMatch[0].length,
                                );
                            }

                            // D. Standard [color] tag (e.g. [red] sets ink text color; [yellow]/[pink] sets highlight)
                            const simpleTagMatch = displayContent.match(
                                /^\[([a-zA-Z]+|#[0-9a-fA-F]{3,8})\]\s*/i,
                            );
                            if (simpleTagMatch) {
                                const tag = simpleTagMatch[1].toLowerCase();
                                if (tag === 'yellow' || tag === 'pink') {
                                    isHighlightedLine = true;
                                    highlightColor = HIGHLIGHT_PALETTE[tag];
                                } else if (INK_PALETTE[tag]) {
                                    itemTextColor = INK_PALETTE[tag];
                                } else {
                                    // Hex color or custom
                                    itemTextColor = simpleTagMatch[1];
                                }
                                displayContent = displayContent.slice(
                                    simpleTagMatch[0].length,
                                );
                            }

                            // Clean any inline ==marker== for plain display if partial
                            const cleanForWidth = displayContent.replace(
                                /==/g,
                                '',
                            );
                            const itemWidth = Math.min(
                                cardWidth - 28,
                                Math.max(
                                    40,
                                    cleanForWidth.length * (isHand ? 9.5 : 8) +
                                        12,
                                ),
                            );

                            return (
                                <g key={idx} className="card-bullet-item">
                                    {isHighlightedLine && (
                                        <rect
                                            x="12"
                                            y={textY - (isHand ? 16 : 14)}
                                            width={itemWidth}
                                            height={isHand ? 22 : 19}
                                            rx="4"
                                            fill={highlightColor}
                                            opacity={
                                                st.highlightBlend === 'screen'
                                                    ? 0.3
                                                    : 1
                                            }
                                        />
                                    )}
                                    <text
                                        x="16"
                                        y={textY}
                                        fill={st.ink(itemTextColor)}
                                        fontSize={isHand ? 18 : 14}
                                        fontFamily={getFontFamilyCss(
                                            card.fontFamily,
                                        )}
                                        fontWeight={isHand ? 600 : 500}
                                    >
                                        {cleanForWidth}
                                    </text>
                                </g>
                            );
                        });
                    })()}

                    {/* Selection Border & Handles */}
                    {isSelected && (
                        <g
                            data-selection-ui="true"
                            className="selection-indicator"
                        >
                            <rect
                                x="-5"
                                y="-5"
                                width={cardWidth + 10}
                                height={cardHeight + 10}
                                rx="12"
                                fill="rgba(37, 99, 235, 0.05)"
                                stroke="#2563eb"
                                strokeWidth="2.5"
                                strokeDasharray="5 4"
                            />
                            <rect
                                x="-8"
                                y="-8"
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                            <rect
                                x={cardWidth + 2}
                                y="-8"
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                            <rect
                                x="-8"
                                y={cardHeight + 2}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                            <rect
                                x={cardWidth + 2}
                                y={cardHeight + 2}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                        </g>
                    )}
                </g>
            );
        }

        // 5b. Images (PNG / JPEG / WebP / GIF / SVG, embedded as data URLs)
        if (element.type === 'image') {
            const img = element as ImageElement;
            return (
                <g
                    key={img.id}
                    className={`image-node ${isSelected ? 'selected' : ''}`}
                    style={{ cursor: 'grab' }}
                >
                    <image
                        href={img.src}
                        x={img.x}
                        y={img.y}
                        width={img.width}
                        height={img.height}
                        preserveAspectRatio="none"
                        style={{ pointerEvents: 'none' }}
                    >
                        {img.name && <title>{img.name}</title>}
                    </image>
                    {isSelected && (
                        <g
                            data-selection-ui="true"
                            className="selection-indicator"
                        >
                            <rect
                                x={img.x - 4}
                                y={img.y - 4}
                                width={img.width + 8}
                                height={img.height + 8}
                                rx="4"
                                fill="none"
                                stroke="#2563eb"
                                strokeWidth="1.8"
                                strokeDasharray="4 4"
                            />
                            <rect
                                x={img.x - 7}
                                y={img.y - 7}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                            <rect
                                x={img.x + img.width + 1}
                                y={img.y - 7}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                            <rect
                                x={img.x - 7}
                                y={img.y + img.height + 1}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                            <rect
                                x={img.x + img.width + 1}
                                y={img.y + img.height + 1}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                        </g>
                    )}
                </g>
            );
        }

        // 6. Flowchart & Decision Shapes
        if (element.type === 'shape') {
            const shape = element as ShapeElement;
            const svgInfo = getShapeSvgPath(
                shape.shapeType || 'diamond',
                shape.x,
                shape.y,
                shape.width,
                shape.height,
            );
            const shapeStroke = st.stroke(shape.strokeWidth || 2.2);
            const isIcon = isInfraShape(shape.shapeType);
            const edge = st.edge(shape.color);
            const dash = shape.borderStyle === 'dashed' ? '6 4' : 'none';
            const isRect =
                isIcon ||
                shape.shapeType === 'rect' ||
                shape.shapeType === 'rounded-rect' ||
                shape.shapeType === 'pill';
            const rectRx = isIcon
                ? 14
                : shape.shapeType === 'pill'
                  ? Math.min(shape.width, shape.height) / 2
                  : shape.shapeType === 'rounded-rect'
                    ? 16
                    : st.radius(4);
            /** the shape's outline as an SVG element, offset by (dx, dy): used for shadow, body, hatch and the rough second line */
            const geometry = (
                props: React.SVGProps<SVGElement>,
                dx = 0,
                dy = 0,
            ) =>
                isRect ? (
                    <rect
                        x={shape.x + dx}
                        y={shape.y + dy}
                        width={shape.width}
                        height={shape.height}
                        rx={rectRx}
                        {...(props as React.SVGProps<SVGRectElement>)}
                    />
                ) : shape.shapeType === 'circle' ? (
                    <ellipse
                        cx={shape.x + shape.width / 2 + dx}
                        cy={shape.y + shape.height / 2 + dy}
                        rx={shape.width / 2}
                        ry={shape.height / 2}
                        {...(props as React.SVGProps<SVGEllipseElement>)}
                    />
                ) : (
                    <path
                        d={svgInfo.mainPath}
                        transform={
                            dx || dy ? `translate(${dx}, ${dy})` : undefined
                        }
                        {...(props as React.SVGProps<SVGPathElement>)}
                    />
                );

            return (
                <g
                    key={shape.id}
                    className={`flow-shape-node ${isSelected ? 'selected' : ''} ${isHighlighted ? 'shape-glow' : ''}`}
                    style={{ cursor: 'grab' }}
                >
                    {/* Shadow: whiteboard smudge or hard block (per style) */}
                    {shadowBox &&
                        !svgInfo.open &&
                        geometry(
                            { fill: shadowBox.fill },
                            shadowBox.d,
                            shadowBox.d,
                        )}

                    {/* Main Shape Fill & Outline */}
                    {geometry({
                        fill: svgInfo.open
                            ? 'none'
                            : st.paint(
                                  shape.fillColor || '#ffffff',
                                  shape.color,
                              ),
                        fillOpacity: svgInfo.translucent ? 0.45 : undefined,
                        stroke: edge,
                        strokeWidth: shapeStroke,
                        strokeDasharray: dash,
                        filter: bodyFilter,
                    })}

                    {/* Hand-drawn: hatched fill and a second, slightly offset pen line */}
                    {st.rough &&
                        !svgInfo.open &&
                        geometry({ fill: 'url(#hand-hatch)', stroke: 'none' })}
                    {st.rough &&
                        geometry(
                            {
                                fill: 'none',
                                stroke: edge,
                                strokeWidth: 1,
                                opacity: 0.55,
                                filter: texture,
                            },
                            1.6,
                            -1.2,
                        )}

                    {/* Inner detail paths for Database cylinder or Subprocess */}
                    {svgInfo.innerPaths &&
                        svgInfo.innerPaths.map((ip, idx) => (
                            <path
                                key={`inner-${idx}`}
                                d={ip}
                                fill="none"
                                stroke={edge}
                                strokeWidth={shapeStroke}
                                strokeDasharray={
                                    svgInfo.innerDashed
                                        ? '7 6'
                                        : shape.borderStyle === 'dashed'
                                          ? '6 4'
                                          : 'none'
                                }
                            />
                        ))}

                    {/* Infrastructure tile: icon centred in the space above the label */}
                    {isIcon &&
                        (() => {
                            const { Icon } = getInfraIcon(shape.shapeType);
                            const size = Math.max(
                                16,
                                Math.min(
                                    shape.width * 0.42,
                                    (shape.height - 30) * 0.8,
                                    64,
                                ),
                            );
                            return (
                                <Icon
                                    x={shape.x + (shape.width - size) / 2}
                                    y={
                                        shape.y +
                                        Math.max(
                                            6,
                                            (shape.height - 30 - size) / 2 + 4,
                                        )
                                    }
                                    width={size}
                                    height={size}
                                    color={st.ink(shape.color)}
                                    strokeWidth={st.thin ? 1.5 : 1.9}
                                    style={{ pointerEvents: 'none' }}
                                />
                            );
                        })()}

                    {/* Shape Label centered inside the shape */}
                    {shape.label &&
                        (() => {
                            const lines = shape.label.split('\n');
                            // sans styles: handwriting labels switch to the sans face at a matching visual size (labels are centred, nothing is measured from them)
                            const handLabel = isHandFont(shape.fontFamily);
                            const swap = st.sansLabels && handLabel;
                            const baseSize =
                                shape.fontSize ||
                                (shape.shapeType === 'circle' ? 14 : 16);
                            const fontSize = swap
                                ? Math.round(baseSize * 0.72)
                                : baseSize;
                            const fontFam = face(
                                swap
                                    ? 'Plus Jakarta Sans'
                                    : shape.fontFamily || 'Plus Jakarta Sans',
                            );
                            const isHand = handLabel && !swap && !st.font;
                            const lineHeight =
                                fontSize * (isHand ? 1.25 : 1.35);
                            const totalTextHeight = lines.length * lineHeight;
                            const center = getShapeLabelCenter(
                                shape.shapeType,
                                shape.x,
                                shape.y,
                                shape.width,
                                shape.height,
                            );
                            const startY =
                                center.y -
                                totalTextHeight / 2 +
                                fontSize * 0.72;

                            return (
                                <text
                                    textAnchor="middle"
                                    fill={st.ink(shape.color)}
                                    fontSize={fontSize}
                                    fontWeight="600"
                                    fontFamily={fontFam}
                                    style={{
                                        userSelect: 'none',
                                        pointerEvents: 'none',
                                    }}
                                >
                                    {lines.map((line, idx) => (
                                        <tspan
                                            key={idx}
                                            x={center.x}
                                            y={startY + idx * lineHeight}
                                        >
                                            {line}
                                        </tspan>
                                    ))}
                                </text>
                            );
                        })()}

                    {/* Selection Border & Handles */}
                    {isSelected && (
                        <g
                            data-selection-ui="true"
                            className="selection-indicator"
                        >
                            <rect
                                x={shape.x - 4}
                                y={shape.y - 4}
                                width={shape.width + 8}
                                height={shape.height + 8}
                                rx="6"
                                fill="rgba(37, 99, 235, 0.05)"
                                stroke="#2563eb"
                                strokeWidth="1.8"
                                strokeDasharray="4 4"
                            />
                            <rect
                                x={shape.x - 7}
                                y={shape.y - 7}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                            <rect
                                x={shape.x + shape.width + 1}
                                y={shape.y - 7}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                            <rect
                                x={shape.x - 7}
                                y={shape.y + shape.height + 1}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                            <rect
                                x={shape.x + shape.width + 1}
                                y={shape.y + shape.height + 1}
                                width="6"
                                height="6"
                                fill="#ffffff"
                                stroke="#2563eb"
                                strokeWidth="2"
                                rx="1"
                            />
                        </g>
                    )}
                </g>
            );
        }

        return null;
    },
);
