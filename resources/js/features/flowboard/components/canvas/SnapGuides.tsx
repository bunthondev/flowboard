import React from 'react';
import type { BoardElement, ViewTransform } from '../../types/board';
import { getSelectionBounds } from '../../utils/alignment';
import type { AlignmentGuide } from '../../utils/alignment';
import type { ArrowShiftAngle, MovingElementsStart } from './types';

interface SnapGuidesProps {
    elements: BoardElement[];
    viewTransform: ViewTransform;
    activeGuides: AlignmentGuide[];
    movementAxisLock: 'x' | 'y' | null;
    movingElementsStart: MovingElementsStart | null;
    arrowShiftAngle: ArrowShiftAngle | null;
}

export const SnapGuides: React.FC<SnapGuidesProps> = ({
    elements,
    viewTransform,
    activeGuides,
    movementAxisLock,
    movingElementsStart,
    arrowShiftAngle,
}) => {
    return (
        <>
            {/* Dynamic Smart Alignment Guides (Horizontal & Vertical Magnetic Guidelines) */}
            {activeGuides.length > 0 && (
                <g
                    className="alignment-guides"
                    data-selection-ui="true"
                    pointerEvents="none"
                >
                    {activeGuides.map((g, idx) => (
                        <g key={`guide-${idx}`}>
                            {g.type === 'vertical' ? (
                                <>
                                    {/* Shadow / Glow line */}
                                    <line
                                        x1={g.position}
                                        y1={g.start}
                                        x2={g.position}
                                        y2={g.end}
                                        stroke="rgba(255, 255, 255, 0.9)"
                                        strokeWidth={3 / viewTransform.scale}
                                    />
                                    {/* Active alignment guide line */}
                                    <line
                                        x1={g.position}
                                        y1={g.start}
                                        x2={g.position}
                                        y2={g.end}
                                        stroke="#0284c7"
                                        strokeWidth={1.5 / viewTransform.scale}
                                        strokeDasharray={`${5 / viewTransform.scale} ${3 / viewTransform.scale}`}
                                    />
                                    {/* Guide snap endpoints */}
                                    <circle
                                        cx={g.position}
                                        cy={g.start}
                                        r={3 / viewTransform.scale}
                                        fill="#0284c7"
                                    />
                                    <circle
                                        cx={g.position}
                                        cy={g.end}
                                        r={3 / viewTransform.scale}
                                        fill="#0284c7"
                                    />
                                </>
                            ) : (
                                <>
                                    {/* Shadow / Glow line */}
                                    <line
                                        x1={g.start}
                                        y1={g.position}
                                        x2={g.end}
                                        y2={g.position}
                                        stroke="rgba(255, 255, 255, 0.9)"
                                        strokeWidth={3 / viewTransform.scale}
                                    />
                                    {/* Active alignment guide line */}
                                    <line
                                        x1={g.start}
                                        y1={g.position}
                                        x2={g.end}
                                        y2={g.position}
                                        stroke="#0284c7"
                                        strokeWidth={1.5 / viewTransform.scale}
                                        strokeDasharray={`${5 / viewTransform.scale} ${3 / viewTransform.scale}`}
                                    />
                                    {/* Guide snap endpoints */}
                                    <circle
                                        cx={g.start}
                                        cy={g.position}
                                        r={3 / viewTransform.scale}
                                        fill="#0284c7"
                                    />
                                    <circle
                                        cx={g.end}
                                        cy={g.position}
                                        r={3 / viewTransform.scale}
                                        fill="#0284c7"
                                    />
                                </>
                            )}
                        </g>
                    ))}
                </g>
            )}

            {/* Shift Axis Lock Indicator badge while moving elements */}
            {movementAxisLock &&
                movingElementsStart &&
                (() => {
                    const movingEls = elements.filter((el) =>
                        movingElementsStart.snapshot.has(el.id),
                    );
                    const bounds = getSelectionBounds(movingEls);
                    if (!bounds) return null;
                    return (
                        <g
                            className="axis-lock-badge"
                            transform={`translate(${bounds.centerX}, ${bounds.minY - 18 / viewTransform.scale})`}
                            pointerEvents="none"
                        >
                            <rect
                                x={-46 / viewTransform.scale}
                                y={-10 / viewTransform.scale}
                                width={92 / viewTransform.scale}
                                height={20 / viewTransform.scale}
                                rx={10 / viewTransform.scale}
                                fill="#0f172a"
                                opacity={0.88}
                            />
                            <text
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill="#ffffff"
                                fontSize={10 / viewTransform.scale}
                                fontWeight="700"
                                fontFamily="Plus Jakarta Sans"
                            >
                                {movementAxisLock === 'x'
                                    ? '⟷ X-Axis Lock'
                                    : '↕ Y-Axis Lock'}
                            </text>
                        </g>
                    );
                })()}

            {/* Arrow Shift Angle Snapping Indicator Badge */}
            {arrowShiftAngle && (
                <g
                    className="arrow-angle-badge"
                    transform={`translate(${arrowShiftAngle.point.x + 14 / viewTransform.scale}, ${arrowShiftAngle.point.y - 14 / viewTransform.scale})`}
                    pointerEvents="none"
                >
                    <rect
                        x={-6 / viewTransform.scale}
                        y={-9 / viewTransform.scale}
                        width={42 / viewTransform.scale}
                        height={18 / viewTransform.scale}
                        rx={9 / viewTransform.scale}
                        fill="#0284c7"
                        stroke="#ffffff"
                        strokeWidth={1.5 / viewTransform.scale}
                    />
                    <text
                        x={15 / viewTransform.scale}
                        y={0}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        fontSize={10 / viewTransform.scale}
                        fontWeight="800"
                        fontFamily="Plus Jakarta Sans"
                    >
                        {arrowShiftAngle.label}
                    </text>
                </g>
            )}
        </>
    );
};
