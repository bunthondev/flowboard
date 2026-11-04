import { useEffect } from 'react';
import type { BoardElement, ToolType } from '../../types/board';
import {
    bringToFront,
    sendToBack,
    bringForward,
    sendBackward,
} from '../../utils/order';

interface UseCanvasShortcutsArgs {
    elements: BoardElement[];
    onElementsChange: (newElements: BoardElement[]) => void;
    selectedIds: string[];
    updateSelected: (
        idsOrUpdater: string[] | ((prev: string[]) => string[]),
    ) => void;
    setActiveTool: (tool: ToolType) => void;
}

export const useCanvasShortcuts = ({
    elements,
    onElementsChange,
    selectedIds,
    updateSelected,
    setActiveTool,
}: UseCanvasShortcutsArgs) => {
    // Keyboard shortcut listener for spacebar pan & delete
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (
                e.target instanceof HTMLInputElement ||
                e.target instanceof HTMLTextAreaElement
            )
                return;

            if (e.key === 'Delete' || e.key === 'Backspace') {
                // locked elements stay (and stay selected); unlock with Cmd+Shift+K first
                const removable = new Set(
                    elements
                        .filter(
                            (el) => selectedIds.includes(el.id) && !el.locked,
                        )
                        .map((el) => el.id),
                );
                if (removable.size > 0) {
                    onElementsChange(
                        elements.filter((el) => !removable.has(el.id)),
                    );
                    updateSelected(
                        selectedIds.filter((id) => !removable.has(id)),
                    );
                }
                return;
            }

            if (e.key === 'Escape') {
                updateSelected([]);
                setActiveTool('select');
                return;
            }

            // Cmd+A / Ctrl+A: Select all elements
            if ((e.metaKey || e.ctrlKey) && (e.key === 'a' || e.key === 'A')) {
                e.preventDefault();
                updateSelected(elements.map((el) => el.id));
                return;
            }

            // Layer ordering shortcuts: Cmd+] / Cmd+[ and single ] / [
            if ((e.metaKey || e.ctrlKey) && (e.key === ']' || e.key === '}')) {
                e.preventDefault();
                onElementsChange(bringToFront(elements, selectedIds));
                return;
            }
            if ((e.metaKey || e.ctrlKey) && (e.key === '[' || e.key === '{')) {
                e.preventDefault();
                onElementsChange(sendToBack(elements, selectedIds));
                return;
            }
            if (
                !e.metaKey &&
                !e.ctrlKey &&
                !e.altKey &&
                (e.key === ']' || e.key === '}')
            ) {
                e.preventDefault();
                onElementsChange(bringForward(elements, selectedIds));
                return;
            }
            if (
                !e.metaKey &&
                !e.ctrlKey &&
                !e.altKey &&
                (e.key === '[' || e.key === '{')
            ) {
                e.preventDefault();
                onElementsChange(sendBackward(elements, selectedIds));
                return;
            }

            // Ignore single-letter tool switching when modifier keys (Cmd/Ctrl/Alt) are pressed
            if (e.metaKey || e.ctrlKey || e.altKey) return;

            if (e.key === 'v' || e.key === 'V') {
                setActiveTool('select');
            } else if (e.key === 'h' || e.key === 'H' || e.code === 'Space') {
                setActiveTool('pan');
            } else if (e.key === 'p' || e.key === 'P') {
                setActiveTool('pen');
            } else if (e.key === 'm' || e.key === 'M') {
                setActiveTool('highlighter');
            } else if (e.key === 'e' || e.key === 'E') {
                setActiveTool('eraser');
            } else if (e.key === 'c' || e.key === 'C') {
                setActiveTool('card');
            } else if (e.key === 'd' || e.key === 'D') {
                setActiveTool('shape');
            } else if (e.key === 's' || e.key === 'S') {
                setActiveTool('step');
            } else if (e.key === 'a' || e.key === 'A') {
                setActiveTool('arrow');
            } else if (e.key === 'b' || e.key === 'B') {
                setActiveTool('branch');
            } else if (e.key === 't' || e.key === 'T') {
                setActiveTool('text');
            } else if (e.key === 'w' || e.key === 'W') {
                setActiveTool('flowtext');
            } else if (e.key === 'f' || e.key === 'F') {
                setActiveTool('artboard');
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
        elements,
        selectedIds,
        onElementsChange,
        updateSelected,
        setActiveTool,
    ]);
};
