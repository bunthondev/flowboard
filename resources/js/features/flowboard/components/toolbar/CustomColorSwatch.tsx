import React from 'react';
import { MARKER_COLORS } from '../../utils/constants';
import { Pipette } from 'lucide-react';

interface CustomColorSwatchProps {
    activeColor: string;
    setActiveColor: (color: string) => void;
}

// Native color wheel swatch; shows the current color when it is not one of the presets
export const CustomColorSwatch: React.FC<CustomColorSwatchProps> = ({
    activeColor,
    setActiveColor,
}) => {
    const isCustom = !MARKER_COLORS.some(
        (c) => c.hex.toLowerCase() === activeColor.toLowerCase(),
    );
    return (
        <div
            className="custom-toolbar-color-picker"
            title="Pick any custom color via color wheel"
        >
            <input
                type="color"
                value={
                    activeColor.startsWith('#') && activeColor.length === 7
                        ? activeColor
                        : '#2563eb'
                }
                onChange={(e) => setActiveColor(e.target.value)}
                className="native-color-picker-hidden"
            />
            <div
                className={`color-swatch-btn custom-color-swatch ${isCustom ? 'active' : ''}`}
                style={{
                    background: isCustom
                        ? activeColor
                        : 'conic-gradient(from 180deg at 50% 50%, #f43f5e 0deg, #eab308 60deg, #10b981 120deg, #06b6d4 180deg, #3b82f6 240deg, #a855f7 300deg, #f43f5e 360deg)',
                }}
            >
                <Pipette
                    size={10}
                    style={{ color: isCustom ? '#ffffff' : '#0f172a' }}
                />
            </div>
        </div>
    );
};
