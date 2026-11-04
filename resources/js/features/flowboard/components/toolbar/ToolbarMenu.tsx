import React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useDropdown } from './useDropdown';

interface ToolbarMenuProps {
    /** Small glyph showing the current value (color dot, line preview, "Aa"...) */
    icon: React.ReactNode;
    label: string;
    title: string;
    width?: number;
    /** Menu body; call `close` after a pick */
    children: (close: () => void) => React.ReactNode;
}

/** A compact tile (icon over label, corner chevron) that opens a popover menu. */
export const ToolbarMenu: React.FC<ToolbarMenuProps> = ({
    icon,
    label,
    title,
    width = 190,
    children,
}) => {
    const { open, setOpen, ref } = useDropdown();
    return (
        <div className="order-dropdown-container" ref={ref}>
            <button
                type="button"
                className={`action-pill-btn bar-menu-btn ${open ? 'active' : ''}`}
                onClick={() => setOpen((o) => !o)}
                title={title}
                aria-haspopup="menu"
                aria-expanded={open}
            >
                <span className="bar-menu-icon">{icon}</span>
                <span className="bar-menu-label">{label}</span>
                <ChevronDown size={11} className="bar-menu-chevron" />
            </button>
            {open && (
                <div
                    className="order-popover-menu bar-menu-popover"
                    style={{ width }}
                    role="menu"
                >
                    {children(() => setOpen(false))}
                </div>
            )}
        </div>
    );
};

/** One row of a ToolbarMenu: preview + label, check mark when it's the current value. */
export const MenuItem: React.FC<{
    icon?: React.ReactNode;
    label: React.ReactNode;
    active?: boolean;
    hint?: string;
    onSelect: () => void;
}> = ({ icon, label, active, hint, onSelect }) => (
    <button
        type="button"
        role="menuitemradio"
        aria-checked={!!active}
        className="order-popover-item"
        onClick={onSelect}
    >
        <div className="order-item-left">
            {icon}
            <span>{label}</span>
        </div>
        {active ? (
            <Check size={13} className="bar-menu-check" />
        ) : hint ? (
            <kbd className="order-item-shortcut">{hint}</kbd>
        ) : null}
    </button>
);

export const MenuSection: React.FC<{ title: string }> = ({ title }) => (
    <div className="bar-menu-section">{title}</div>
);
