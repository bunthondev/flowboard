import React from 'react';
import type {
    Point,
    ToolType,
    BranchStyle,
    FlowShapeType,
    LineStyle,
} from '../../types/board';
import { getShapeSvgPath, getFlowShapeMeta } from '../../utils/shapeGeometry';
import {
    pointsToSvgPath,
    generateArrowPath,
    generateBranchPaths,
} from '../../utils/geometry';
import { HIGHLIGHTER_COLOR } from '../../utils/constants';
import type { ArrowDraft, BranchDraft, DragBox } from './types';

interface DraftPreviewsProps {
    activeTool: ToolType;
    activeShape: FlowShapeType;
    activeColor: string;
    brushSize: number;
    arrowStyle: 'straight' | 'orthogonal' | 'curved';
    cornerCount: 'auto' | 1 | 2 | 3;
    branchStyle: BranchStyle;
    branchArrowheads: boolean;
    lineStyle: LineStyle;
    isShiftDown: boolean;
    currentStroke: Point[];
    arrowDraft: ArrowDraft | null;
    branchDraft: BranchDraft | null;
    shapeDraft: DragBox | null;
}

export const DraftPreviews: React.FC<DraftPreviewsProps> = ({
    activeTool,
    activeShape,
    activeColor,
    brushSize,
    arrowStyle,
    cornerCount,
    branchStyle,
    branchArrowheads,
    lineStyle,
    isShiftDown,
    currentStroke,
    arrowDraft,
    branchDraft,
    shapeDraft,
}) => {
    return (
        <>
            {/* 2. Live Freehand Stroke Drawing Preview */}
            {currentStroke.length > 0 && (
                <path
                    d={pointsToSvgPath(currentStroke)}
                    stroke={
                        activeTool === 'highlighter'
                            ? HIGHLIGHTER_COLOR
                            : activeColor
                    }
                    strokeWidth={activeTool === 'highlighter' ? 18 : brushSize}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                    opacity={activeTool === 'highlighter' ? 0.45 : 0.95}
                />
            )}

            {/* Live Arrow Draft Preview */}
            {arrowDraft && (
                <g className="draft-arrow">
                    {(() => {
                        const { linePath, headPath } = generateArrowPath(
                            arrowDraft.start,
                            arrowDraft.current,
                            arrowStyle,
                            'auto',
                            undefined,
                            cornerCount,
                        );
                        return (
                            <>
                                <path
                                    d={linePath}
                                    stroke={activeColor}
                                    strokeWidth={brushSize}
                                    fill="none"
                                    strokeDasharray="4 4"
                                />
                                {lineStyle.arrowheads && (
                                    <path
                                        d={headPath}
                                        stroke={activeColor}
                                        strokeWidth={brushSize}
                                        fill="none"
                                    />
                                )}
                            </>
                        );
                    })()}
                </g>
            )}

            {/* Live Branch Draft Preview */}
            {branchDraft && (
                <g className="draft-branch" data-selection-ui="true">
                    {(() => {
                        const dx = branchDraft.current.x - branchDraft.start.x;
                        const dy = branchDraft.current.y - branchDraft.start.y;
                        const dist = Math.hypot(dx, dy);
                        const isHorizontal = Math.abs(dx) >= Math.abs(dy);
                        const branchGap = Math.max(
                            35,
                            Math.abs(isHorizontal ? dy : dx) ||
                                Math.min(80, dist * 0.4),
                        );
                        let targets: Point[];
                        if (isHorizontal) {
                            targets = [
                                {
                                    x: branchDraft.current.x,
                                    y: branchDraft.start.y - branchGap,
                                },
                                {
                                    x: branchDraft.current.x,
                                    y: branchDraft.start.y + branchGap,
                                },
                            ];
                        } else {
                            targets = [
                                {
                                    x: branchDraft.start.x - branchGap,
                                    y: branchDraft.current.y,
                                },
                                {
                                    x: branchDraft.start.x + branchGap,
                                    y: branchDraft.current.y,
                                },
                            ];
                        }
                        const { paths, headPaths } = generateBranchPaths(
                            branchDraft.start,
                            targets,
                            branchStyle,
                            branchArrowheads,
                        );
                        return (
                            <>
                                {paths.map((p, i) => (
                                    <path
                                        key={`dp-${i}`}
                                        d={p}
                                        stroke={activeColor}
                                        strokeWidth={brushSize}
                                        fill="none"
                                        strokeDasharray="4 4"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                ))}
                                {headPaths.map((hp, i) => (
                                    <path
                                        key={`dhp-${i}`}
                                        d={hp}
                                        stroke={activeColor}
                                        strokeWidth={brushSize}
                                        fill="none"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                ))}
                            </>
                        );
                    })()}
                </g>
            )}

            {/* Draft preview for shape creation */}
            {activeTool === 'shape' &&
                shapeDraft &&
                (() => {
                    const dx = shapeDraft.current.x - shapeDraft.start.x;
                    const dy = shapeDraft.current.y - shapeDraft.start.y;
                    const isClick = Math.abs(dx) < 8 && Math.abs(dy) < 8;
                    const meta = getFlowShapeMeta(activeShape);
                    let w = isClick
                        ? meta.defaultWidth
                        : Math.max(30, Math.abs(dx));
                    let h = isClick
                        ? meta.defaultHeight
                        : Math.max(30, Math.abs(dy));
                    if (!isClick && isShiftDown) {
                        const maxDim = Math.max(w, h);
                        w = maxDim;
                        h = maxDim;
                    }
                    const x = isClick
                        ? shapeDraft.start.x - meta.defaultWidth / 2
                        : dx < 0
                          ? shapeDraft.start.x - w
                          : shapeDraft.start.x;
                    const y = isClick
                        ? shapeDraft.start.y - meta.defaultHeight / 2
                        : dy < 0
                          ? shapeDraft.start.y - h
                          : shapeDraft.start.y;
                    const svgInfo = getShapeSvgPath(activeShape, x, y, w, h);

                    return (
                        <g className="shape-draft-preview" pointerEvents="none">
                            {activeShape === 'rect' ||
                            activeShape === 'rounded-rect' ||
                            activeShape === 'pill' ? (
                                <rect
                                    x={x}
                                    y={y}
                                    width={w}
                                    height={h}
                                    rx={
                                        activeShape === 'pill'
                                            ? Math.min(w, h) / 2
                                            : activeShape === 'rounded-rect'
                                              ? 16
                                              : 4
                                    }
                                    fill="rgba(37, 99, 235, 0.08)"
                                    stroke={activeColor}
                                    strokeWidth={2}
                                    strokeDasharray="4 4"
                                />
                            ) : activeShape === 'circle' ? (
                                <ellipse
                                    cx={x + w / 2}
                                    cy={y + h / 2}
                                    rx={w / 2}
                                    ry={h / 2}
                                    fill="rgba(37, 99, 235, 0.08)"
                                    stroke={activeColor}
                                    strokeWidth={2}
                                    strokeDasharray="4 4"
                                />
                            ) : (
                                <path
                                    d={svgInfo.mainPath}
                                    fill="rgba(37, 99, 235, 0.08)"
                                    stroke={activeColor}
                                    strokeWidth={2}
                                    strokeDasharray="4 4"
                                />
                            )}
                        </g>
                    );
                })()}
        </>
    );
};
