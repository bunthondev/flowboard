import React, { useEffect } from 'react';
import { X, Keyboard } from 'lucide-react';

const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl';
const ALT = isMac ? '⌥' : 'Alt';

const SECTIONS: [string, [string, string][]][] = [
    [
        'Tools',
        [
            ['V', 'Select and move'],
            ['H / Space', 'Pan'],
            ['P', 'Pen'],
            ['M', 'Highlighter'],
            ['E', 'Eraser'],
            ['C', 'Flow card'],
            ['D', 'Shape'],
            ['S', 'Step badge'],
            ['A', 'Arrow'],
            ['B', 'Branch split'],
            ['T', 'Text'],
            ['W', 'Text diagram (flow, mind map, tables, notes, layout)'],
            ['F', 'Frame'],
            ['I', 'Insert image'],
        ],
    ],
    [
        'Edit',
        [
            ['Enter', 'Edit selected element'],
            ['Arrows', 'Nudge 1px'],
            ['Shift + Arrows', 'Nudge 10px'],
            [`${MOD} + Arrows`, 'Add connected node (quick connect)'],
            [`${ALT} + drag`, 'Duplicate while dragging'],
            [`${MOD} + D`, 'Duplicate'],
            [`${MOD} + C / X / V`, 'Copy / cut / paste (images and SVG too)'],
            ['Delete', 'Delete selection'],
            [`${MOD} + Shift + K`, 'Lock / unlock'],
            [`${MOD} + G`, 'Group'],
            [`${MOD} + Shift + G`, 'Ungroup'],
            [`${MOD} + Z`, 'Undo'],
            [`${MOD} + Shift + Z`, 'Redo'],
            ['] / [', 'Bring forward / send backward'],
            [`${MOD} + ] / [`, 'Bring to front / send to back'],
            ['Shift + L', 'Auto-layout'],
            [`${MOD} + A`, 'Select all'],
            ['Esc', 'Clear selection'],
        ],
    ],
    [
        'View',
        [
            [`${MOD} + = / −`, 'Zoom in / out'],
            [`${MOD} + 0`, 'Zoom to 100%'],
            ['Shift + 1', 'Fit everything'],
            ['Shift + 2', 'Zoom to selection'],
            ['?', 'This list'],
        ],
    ],
];

export const ShortcutsDialog: React.FC<{ onClose: () => void }> = ({
    onClose,
}) => {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' || e.key === '?') {
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [onClose]);

    return (
        <div className="editor-modal-backdrop" onClick={onClose}>
            <div
                className="editor-modal-card shortcuts-card"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-label="Keyboard shortcuts"
            >
                <div className="modal-header">
                    <div className="modal-title">
                        <Keyboard size={18} color="#2563eb" />
                        <span
                            style={{
                                fontWeight: 700,
                                fontSize: '15px',
                                color: '#0f172a',
                            }}
                        >
                            Keyboard shortcuts
                        </span>
                    </div>
                    <button
                        type="button"
                        className="modal-close-btn"
                        onClick={onClose}
                        title="Close"
                    >
                        <X size={16} />
                    </button>
                </div>
                <div className="shortcuts-body">
                    {SECTIONS.map(([title, rows]) => (
                        <section key={title} className="shortcuts-section">
                            <div className="rooms-label">{title}</div>
                            {rows.map(([keys, label]) => (
                                <div
                                    key={keys + label}
                                    className="shortcuts-row"
                                >
                                    <span>{label}</span>
                                    <kbd>{keys}</kbd>
                                </div>
                            ))}
                        </section>
                    ))}
                </div>
            </div>
        </div>
    );
};
