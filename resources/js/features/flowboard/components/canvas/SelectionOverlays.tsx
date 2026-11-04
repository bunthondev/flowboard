import React from 'react';
import type { BoardElement, ToolType, ViewTransform } from '../../types/board';
import { getAnchorPoints } from '../../utils/geometry';
import { getSelectionBounds } from '../../utils/alignment';
import { SELECTION_PAD } from '../../utils/scaleSelection';
import type {
    AnchorHintState,
    DraggingConnectorHandle,
    DragBox,
} from './types';

interface SelectionOverlaysProps {
    elements: BoardElement[];
    selectedIds: string[];
    activeTool: ToolType;
    viewTransform: ViewTransform;
    anchorHint: AnchorHintState | null;
    draggingConnectorHandle: DraggingConnectorHandle | null;
    selectionBox: DragBox | null;
}

export const SelectionOverlays: React.FC<SelectionOverlaysProps> = ({
    elements,
    selectedIds,
    activeTool,
    viewTransform,
    anchorHint,
    draggingConnectorHandle,
    selectionBox,
}) => {
    return (
        <>
            {/* Connection points of the element under the pointer while connecting */}
            {anchorHint &&
                (activeTool === 'arrow' ||
                    activeTool === 'branch' ||
                    draggingConnectorHandle) &&
                (() => {
                    const target = elements.find(
                        (el) => el.id === anchorHint.attachment.elementId,
                    );
                    if (!target) return null;
                    return (
                        <g
                            className="anchor-hint"
                            data-selection-ui="true"
                            pointerEvents="none"
                        >
                            {getAnchorPoints(target).map(({ side, point }) => {
                                const isActive =
                                    side === anchorHint.attachment.side;
                                const isLineItem = side.startsWith('line-');
                                const isHeader = side.startsWith('header-');

                                // Determine dot styling: header dots have special badge/pill, line dots have clean targets
                                let baseRadius = 4;
                                if (isActive) baseRadius = 6.5;
                                else if (isHeader) baseRadius = 4.8;
                                else if (isLineItem) baseRadius = 3.8;

                                const fillColor = isActive
                                    ? '#2563eb'
                                    : isHeader
                                      ? '#eff6ff'
                                      : '#ffffff';
                                const strokeColor = isActive
                                    ? '#1d4ed8'
                                    : isHeader
                                      ? '#2563eb'
                                      : '#3b82f6';

                                return (
                                    <g key={side}>
                                        {/* Pulsing ring on active snap */}
                                        {isActive && (
                                            <circle
                                                cx={point.x}
                                                cy={point.y}
                                                r={10 / viewTransform.scale}
                                                fill="none"
                                                stroke="rgba(37, 99, 235, 0.35)"
                                                strokeWidth={
                                                    2.5 / viewTransform.scale
                                                }
                                            />
                                        )}
                                        <circle
                                            cx={point.x}
                                            cy={point.y}
                                            r={baseRadius / viewTransform.scale}
                                            fill={fillColor}
                                            stroke={strokeColor}
                                            strokeWidth={
                                                1.8 / viewTransform.scale
                                            }
                                        />
                                    </g>
                                );
                            })}
                        </g>
                    );
                })()}

            {/* Multi-Selection Combined Bounding Box with Corner Grips */}
            {selectedIds.length > 1 &&
                (() => {
                    const selectedEls = elements.filter((el) =>
                        selectedIds.includes(el.id),
                    );
                    const bounds = getSelectionBounds(selectedEls);
                    if (!bounds) return null;
                    const { minX, minY, maxX, maxY } = bounds;
                    const pad = SELECTION_PAD;

                    // Check if selection is an entire group
                    const firstGroupId = selectedEls[0]?.groupId;
                    const isEntireGroup =
                        !!firstGroupId &&
                        selectedEls.every((el) => el.groupId === firstGroupId);
                    const badgeColor = isEntireGroup ? '#6366f1' : '#2563eb';
                    const badgeText = isEntireGroup
                        ? `Group (${selectedIds.length})`
                        : `${selectedIds.length} selected`;
                    const badgeWidth = isEntireGroup ? 86 : 80;

                    return (
                        <g
                            className="multi-selection-group"
                            data-selection-ui="true"
                            pointerEvents="none"
                        >
                            <rect
                                x={minX - pad}
                                y={minY - pad}
                                width={maxX - minX + pad * 2}
                                height={maxY - minY + pad * 2}
                                fill="none"
                                stroke={badgeColor}
                                strokeWidth={isEntireGroup ? 1.8 : 1.5}
                                strokeDasharray={isEntireGroup ? '6 4' : '4 4'}
                                rx={6}
                            />
                            <rect
                                x={minX - pad - 4}
                                y={minY - pad - 4}
                                width={8}
                                height={8}
                                fill="#ffffff"
                                stroke={badgeColor}
                                strokeWidth={2}
                                rx={2}
                            />
                            <rect
                                x={maxX + pad - 4}
                                y={minY - pad - 4}
                                width={8}
                                height={8}
                                fill="#ffffff"
                                stroke={badgeColor}
                                strokeWidth={2}
                                rx={2}
                            />
                            <rect
                                x={minX - pad - 4}
                                y={maxY + pad - 4}
                                width={8}
                                height={8}
                                fill="#ffffff"
                                stroke={badgeColor}
                                strokeWidth={2}
                                rx={2}
                            />
                            <rect
                                x={maxX + pad - 4}
                                y={maxY + pad - 4}
                                width={8}
                                height={8}
                                fill="#ffffff"
                                stroke={badgeColor}
                                strokeWidth={2}
                                rx={2}
                            />
                            {/* Multi-selection or Group count badge */}
                            <g
                                transform={`translate(${minX - pad}, ${minY - pad - 24})`}
                            >
                                <rect
                                    width={badgeWidth}
                                    height={20}
                                    rx={4}
                                    fill={badgeColor}
                                />
                                <text
                                    x={badgeWidth / 2}
                                    y={14}
                                    textAnchor="middle"
                                    fill="#ffffff"
                                    fontSize={10.5}
                                    fontWeight={700}
                                    fontFamily="Plus Jakarta Sans"
                                >
                                    {badgeText}
                                </text>
                            </g>
                        </g>
                    );
                })()}

            {/* Dragging Marquee Selection Rectangle */}
            {selectionBox &&
                (() => {
                    const x = Math.min(
                        selectionBox.start.x,
                        selectionBox.current.x,
                    );
                    const y = Math.min(
                        selectionBox.start.y,
                        selectionBox.current.y,
                    );
                    const w = Math.abs(
                        selectionBox.current.x - selectionBox.start.x,
                    );
                    const h = Math.abs(
                        selectionBox.current.y - selectionBox.start.y,
                    );
                    return (
                        <rect
                            data-selection-ui="true"
                            className="selection-indicator"
                            x={x}
                            y={y}
                            width={w}
                            height={h}
                            fill="rgba(37, 99, 235, 0.08)"
                            stroke="#2563eb"
                            strokeWidth={1.5}
                            strokeDasharray="4 4"
                            pointerEvents="none"
                        />
                    );
                })()}
        </>
    );
};
