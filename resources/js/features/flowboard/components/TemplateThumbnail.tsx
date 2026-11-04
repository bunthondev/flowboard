import React from 'react';
import type { BoardTemplate } from '../utils/templates';
import { getElementBox } from '../utils/geometry';
import { WhiteboardElementRenderer } from './WhiteboardElementRenderer';
import { ArtboardLayer } from './canvas/ArtboardLayer';

const PAD = 24;
const IDENTITY = { x: 0, y: 0, scale: 1 };

/**
 * Live miniature of a template: builds it once and draws it with the canvas renderers,
 * scaled to fit the card, so the preview always matches what gets inserted.
 */
export const TemplateThumbnail = React.memo(function TemplateThumbnail({
    template,
}: {
    template: BoardTemplate;
}) {
    const elements = React.useMemo(
        () => template.build({ x: 0, y: 0 }),
        [template],
    );
    const viewBox = React.useMemo(() => {
        let minX = Infinity,
            minY = Infinity,
            maxX = -Infinity,
            maxY = -Infinity;
        for (const el of elements) {
            const b = getElementBox(el);
            if (!b) continue;
            minX = Math.min(minX, b.x);
            minY = Math.min(minY, b.y);
            maxX = Math.max(maxX, b.x + b.width);
            maxY = Math.max(maxY, b.y + b.height);
        }
        if (minX === Infinity) return '0 0 100 60';
        return `${minX - PAD} ${minY - PAD} ${maxX - minX + PAD * 2} ${maxY - minY + PAD * 2}`;
    }, [elements]);

    return (
        <svg
            className="template-thumb"
            viewBox={viewBox}
            preserveAspectRatio="xMidYMid meet"
            aria-hidden="true"
        >
            <ArtboardLayer
                elements={elements}
                selectedIds={[]}
                viewTransform={IDENTITY}
                artboardDraft={null}
            />
            {elements
                .filter((el) => el.type !== 'artboard')
                .map((el) => (
                    <WhiteboardElementRenderer
                        key={el.id}
                        element={el}
                        isSelected={false}
                        isHighlighted={false}
                    />
                ))}
        </svg>
    );
});
