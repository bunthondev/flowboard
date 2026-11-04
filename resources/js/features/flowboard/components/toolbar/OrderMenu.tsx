import React from 'react';
import {
    ChevronDown,
    Layers,
    BringToFront,
    SendToBack,
    ArrowUp,
    ArrowDown,
} from 'lucide-react';

interface OrderMenuProps {
    onBringToFront?: () => void;
    onSendToBack?: () => void;
    onBringForward?: () => void;
    onSendBackward?: () => void;
}

export const OrderMenu: React.FC<OrderMenuProps> = ({
    onBringToFront,
    onSendToBack,
    onBringForward,
    onSendBackward,
}) => {
    const [showOrderMenu, setShowOrderMenu] = React.useState(false);
    const orderMenuRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (
                orderMenuRef.current &&
                !orderMenuRef.current.contains(e.target as Node)
            ) {
                setShowOrderMenu(false);
            }
        };
        if (showOrderMenu) {
            window.addEventListener('mousedown', handleClickOutside);
        }
        return () =>
            window.removeEventListener('mousedown', handleClickOutside);
    }, [showOrderMenu]);

    if (!onBringToFront && !onSendToBack) return null;
    return (
        <div className="order-dropdown-container" ref={orderMenuRef}>
            <button
                type="button"
                className={`action-pill-btn btn-secondary-pill order-menu-btn ${showOrderMenu ? 'active' : ''}`}
                onClick={() => setShowOrderMenu((prev) => !prev)}
                title="Layer Ordering (Bring to Front, Send to Back)"
            >
                <Layers size={13} />
                <span>Order</span>
                <ChevronDown size={11} />
            </button>
            {showOrderMenu && (
                <div className="order-popover-menu">
                    {onBringToFront && (
                        <button
                            type="button"
                            className="order-popover-item"
                            onClick={() => {
                                onBringToFront();
                                setShowOrderMenu(false);
                            }}
                        >
                            <div className="order-item-left">
                                <BringToFront size={14} />
                                <span>Bring to Front</span>
                            </div>
                            <kbd className="order-item-shortcut">⌘ ]</kbd>
                        </button>
                    )}
                    {onBringForward && (
                        <button
                            type="button"
                            className="order-popover-item"
                            onClick={() => {
                                onBringForward();
                                setShowOrderMenu(false);
                            }}
                        >
                            <div className="order-item-left">
                                <ArrowUp size={14} />
                                <span>Bring Forward</span>
                            </div>
                            <kbd className="order-item-shortcut">]</kbd>
                        </button>
                    )}
                    {onSendBackward && (
                        <button
                            type="button"
                            className="order-popover-item"
                            onClick={() => {
                                onSendBackward();
                                setShowOrderMenu(false);
                            }}
                        >
                            <div className="order-item-left">
                                <ArrowDown size={14} />
                                <span>Send Backward</span>
                            </div>
                            <kbd className="order-item-shortcut">[</kbd>
                        </button>
                    )}
                    {onSendToBack && (
                        <button
                            type="button"
                            className="order-popover-item"
                            onClick={() => {
                                onSendToBack();
                                setShowOrderMenu(false);
                            }}
                        >
                            <div className="order-item-left">
                                <SendToBack size={14} />
                                <span>Send to Back</span>
                            </div>
                            <kbd className="order-item-shortcut">⌘ [</kbd>
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};
