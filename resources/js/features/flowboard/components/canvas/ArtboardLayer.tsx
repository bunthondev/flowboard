import React from 'react';
import type {
    ArtboardElement,
    BoardElement,
    ViewTransform,
} from '../../types/board';
import { ARTBOARD_HANDLE_SIZE } from './hitTest';
import { useStyleSpec } from '../../utils/diagramStyle';
import type { DragBox } from './types';

interface ArtboardLayerProps {
    elements: BoardElement[];
    selectedIds: string[];
    viewTransform: ViewTransform;
    artboardDraft: DragBox | null;
}

export const ArtboardLayer: React.FC<ArtboardLayerProps> = ({
    elements,
    selectedIds,
    viewTransform,
    artboardDraft,
}) => {
    const st = useStyleSpec();
    return (
        <>
            {/* 0. Artboards (bottom layer; border, label & handle are editor-only chrome) */}
            {elements
                .filter((el) => el.type === 'artboard')
                .map((el) => {
                    const board = el as ArtboardElement;
                    const isSelected = selectedIds.includes(board.id);
                    return (
                        <g
                            key={board.id}
                            className={`artboard-node ${isSelected ? 'selected' : ''}`}
                            data-element-id={board.id}
                        >
                            <rect
                                x={board.x}
                                y={board.y}
                                width={board.width}
                                height={board.height}
                                fill={
                                    st.canvas && board.fill
                                        ? st.paint(board.fill, '#94a3b8')
                                        : board.fill
                                }
                            />
                            <rect
                                data-artboard-chrome="true"
                                x={board.x}
                                y={board.y}
                                width={board.width}
                                height={board.height}
                                fill="none"
                                stroke={isSelected ? '#2563eb' : '#94a3b8'}
                                strokeWidth={
                                    (isSelected ? 2 : 1) / viewTransform.scale
                                }
                            />
                            <text
                                data-artboard-chrome="true"
                                x={board.x}
                                y={board.y - 8}
                                fill={
                                    isSelected ? '#2563eb' : st.ink('#64748b')
                                }
                                fontSize={13}
                                fontWeight={600}
                                fontFamily={st.font ?? 'Plus Jakarta Sans'}
                                style={{ userSelect: 'none', cursor: 'grab' }}
                            >
                                {board.name}
                            </text>
                            {isSelected && (
                                <rect
                                    data-selection-ui="true"
                                    className="selection-indicator"
                                    x={
                                        board.x +
                                        board.width -
                                        ARTBOARD_HANDLE_SIZE / 2
                                    }
                                    y={
                                        board.y +
                                        board.height -
                                        ARTBOARD_HANDLE_SIZE / 2
                                    }
                                    width={ARTBOARD_HANDLE_SIZE}
                                    height={ARTBOARD_HANDLE_SIZE}
                                    fill="#ffffff"
                                    stroke="#2563eb"
                                    strokeWidth={2}
                                    style={{ cursor: 'nwse-resize' }}
                                >
                                    <title>Drag to resize artboard</title>
                                </rect>
                            )}
                        </g>
                    );
                })}

            {/* Live Artboard Draft Preview */}
            {artboardDraft && (
                <rect
                    data-selection-ui="true"
                    x={Math.min(artboardDraft.start.x, artboardDraft.current.x)}
                    y={Math.min(artboardDraft.start.y, artboardDraft.current.y)}
                    width={Math.abs(
                        artboardDraft.current.x - artboardDraft.start.x,
                    )}
                    height={Math.abs(
                        artboardDraft.current.y - artboardDraft.start.y,
                    )}
                    fill="rgba(255, 255, 255, 0.6)"
                    stroke="#2563eb"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    pointerEvents="none"
                />
            )}
        </>
    );
};
