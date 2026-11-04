import React, { useCallback } from 'react';
import type { Point, ViewTransform } from '../../types/board';

export const usePanZoom = (
    containerRef: React.RefObject<HTMLDivElement | null>,
    viewTransform: ViewTransform,
    setViewTransform: React.Dispatch<React.SetStateAction<ViewTransform>>,
) => {
    // Convert screen coordinates to world canvas coordinates
    const screenToWorld = useCallback(
        (screenX: number, screenY: number): Point => {
            if (!containerRef.current) return { x: screenX, y: screenY };
            const rect = containerRef.current.getBoundingClientRect();
            const rawX = screenX - rect.left;
            const rawY = screenY - rect.top;
            return {
                x: (rawX - viewTransform.x) / viewTransform.scale,
                y: (rawY - viewTransform.y) / viewTransform.scale,
            };
        },
        [containerRef, viewTransform],
    );

    // Wheel zoom handling (the browser default is stopped by a native listener in WhiteboardCanvas:
    // React's wheel listener is passive, so preventDefault here would be ignored)
    const handleWheel = (e: React.WheelEvent) => {
        if (!containerRef.current) return;

        if (e.ctrlKey || e.metaKey || e.altKey) {
            // Zoom
            const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
            const newScale = Math.max(
                0.2,
                Math.min(3.5, viewTransform.scale * zoomFactor),
            );

            const rect = containerRef.current.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            const newX =
                mouseX -
                (mouseX - viewTransform.x) * (newScale / viewTransform.scale);
            const newY =
                mouseY -
                (mouseY - viewTransform.y) * (newScale / viewTransform.scale);

            setViewTransform({ x: newX, y: newY, scale: newScale });
        } else {
            // Pan
            setViewTransform((prev) => ({
                ...prev,
                x: prev.x - e.deltaX,
                y: prev.y - e.deltaY,
            }));
        }
    };

    return { screenToWorld, handleWheel };
};
