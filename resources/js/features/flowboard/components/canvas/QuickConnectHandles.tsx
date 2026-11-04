import React from 'react';
import type { BoardElement } from '../../types/board';
import { getAnchorableBounds } from '../../utils/geometry';
import type { QuickDir } from '../../utils/quickConnect';

interface QuickConnectHandlesProps {
    element: BoardElement;
    scale: number;
    onPick: (dir: QuickDir) => void;
}

/** "+" buttons on the four sides of the selected node: click to add a connected node there (also Cmd+Arrow). */
export const QuickConnectHandles: React.FC<QuickConnectHandlesProps> = ({
    element,
    scale,
    onPick,
}) => {
    const b = getAnchorableBounds(element);
    if (!b) return null;
    // constant on-screen size whatever the zoom
    const r = 10 / scale;
    const off = 26 / scale;
    const arm = 4.5 / scale;
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    const spots: [QuickDir, number, number][] = [
        ['up', cx, b.y - off],
        ['right', b.x + b.width + off, cy],
        ['down', cx, b.y + b.height + off],
        ['left', b.x - off, cy],
    ];

    return (
        <g data-selection-ui="true" className="quick-connect-handles">
            {spots.map(([dir, x, y]) => (
                <g
                    key={dir}
                    className="quick-connect-handle"
                    transform={`translate(${x}, ${y})`}
                    // keep the canvas from starting a drag / marquee under the button
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                    }}
                    onClick={(e) => {
                        e.stopPropagation();
                        onPick(dir);
                    }}
                    style={{ cursor: 'pointer' }}
                >
                    <circle
                        r={r}
                        fill="#ffffff"
                        stroke="#2563eb"
                        strokeWidth={1.5 / scale}
                    />
                    <path
                        d={`M ${-arm} 0 H ${arm} M 0 ${-arm} V ${arm}`}
                        stroke="#2563eb"
                        strokeWidth={1.8 / scale}
                        strokeLinecap="round"
                    />
                    <title>{`Add connected node ${dir} (Cmd+${dir === 'up' ? '↑' : dir === 'down' ? '↓' : dir === 'left' ? '←' : '→'})`}</title>
                </g>
            ))}
        </g>
    );
};
