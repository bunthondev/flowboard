import React from 'react';
import { Workflow, ChevronDown, ArrowDown, ArrowRight } from 'lucide-react';
import type { LayoutDirection } from '../utils/autoLayout';

interface LayoutMenuProps {
    onLayout: (dir: LayoutDirection) => void;
}

export const LayoutMenu: React.FC<LayoutMenuProps> = ({ onLayout }) => {
    const [open, setOpen] = React.useState(false);
    const ref = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node))
                setOpen(false);
        };
        window.addEventListener('mousedown', onDown);
        return () => window.removeEventListener('mousedown', onDown);
    }, [open]);

    const pick = (dir: LayoutDirection) => {
        onLayout(dir);
        setOpen(false);
    };

    return (
        <div className="order-dropdown-container" ref={ref}>
            <button
                type="button"
                className="island-action-btn"
                onClick={() => setOpen((o) => !o)}
                title="Auto-layout connected nodes (Shift+L)"
            >
                <Workflow size={14} className="island-btn-icon" />
                <span>Layout</span>
                <ChevronDown size={11} />
            </button>
            {open && (
                <div className="order-popover-menu">
                    <button
                        type="button"
                        className="order-popover-item"
                        onClick={() => pick('TB')}
                    >
                        <span
                            style={{
                                display: 'inline-flex',
                                gap: 8,
                                alignItems: 'center',
                            }}
                        >
                            <ArrowDown size={13} /> Top to bottom
                        </span>
                        <span className="order-item-shortcut">Shift+L</span>
                    </button>
                    <button
                        type="button"
                        className="order-popover-item"
                        onClick={() => pick('LR')}
                    >
                        <span
                            style={{
                                display: 'inline-flex',
                                gap: 8,
                                alignItems: 'center',
                            }}
                        >
                            <ArrowRight size={13} /> Left to right
                        </span>
                    </button>
                </div>
            )}
        </div>
    );
};
