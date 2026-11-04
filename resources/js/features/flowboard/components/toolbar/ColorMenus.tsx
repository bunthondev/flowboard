import React from 'react';
import { Pipette } from 'lucide-react';
import { MARKER_COLORS } from '../../utils/constants';
import { CustomColorSwatch } from './CustomColorSwatch';
import { ToolbarMenu } from './ToolbarMenu';

/** Ink color: one tile with the current color, opening the marker palette and the custom picker. */
export const ColorMenu: React.FC<{
    activeColor: string;
    setActiveColor: (color: string) => void;
}> = ({ activeColor, setActiveColor }) => {
    const name = MARKER_COLORS.find((c) => c.hex === activeColor)?.name;
    return (
        <ToolbarMenu
            icon={
                <span
                    className="bar-color-dot"
                    style={{ background: activeColor }}
                />
            }
            label="Color"
            title={`Color: ${name ?? activeColor}`}
            width={196}
        >
            {(close) => (
                <>
                    <div className="bar-menu-swatches">
                        {MARKER_COLORS.map((c) => (
                            <button
                                key={c.id}
                                type="button"
                                className={`color-swatch-btn ${activeColor === c.hex ? 'active' : ''}`}
                                style={{ backgroundColor: c.hex }}
                                onClick={() => {
                                    setActiveColor(c.hex);
                                    close();
                                }}
                                title={c.name}
                            />
                        ))}
                        <CustomColorSwatch
                            activeColor={activeColor}
                            setActiveColor={setActiveColor}
                        />
                    </div>
                    <div className="bar-menu-caption">
                        {name ?? 'Custom color'}
                    </div>
                </>
            )}
        </ToolbarMenu>
    );
};

/** Background fill of a card or shape: presets (one tinted with the ink color) plus a custom picker. */
export const FillMenu: React.FC<{
    fill?: string;
    inkColor: string;
    onPick: (fill: string) => void;
}> = ({ fill, inkColor, onPick }) => {
    const presets = [
        { fill: '#ffffff', border: '#cbd5e1', name: 'White' },
        { fill: `${inkColor}18`, border: `${inkColor}40`, name: 'Ink tint' },
        { fill: '#fefce8', border: '#fef08a', name: 'Yellow' },
        { fill: '#eff6ff', border: '#bfdbfe', name: 'Blue' },
        { fill: '#f0fdf4', border: '#bbf7d0', name: 'Green' },
    ];
    const current = fill ?? '#ffffff';
    const currentName =
        presets.find((p) => p.fill.toLowerCase() === current.toLowerCase())
            ?.name ?? 'Custom';
    const hex = /^#[0-9a-f]{6}$/i.test(current) ? current : '#ffffff';
    return (
        <ToolbarMenu
            icon={
                <span
                    className="bar-fill-swatch"
                    style={{ background: current }}
                />
            }
            label="Fill"
            title={`Background fill: ${currentName}`}
            width={196}
        >
            {(close) => (
                <>
                    <div className="bar-menu-swatches">
                        {presets.map((p) => (
                            <button
                                key={p.name}
                                type="button"
                                className={`color-swatch-btn bg-swatch-btn ${p.fill.toLowerCase() === current.toLowerCase() ? 'active' : ''}`}
                                style={{
                                    background: p.fill,
                                    border: `1px solid ${p.border}`,
                                }}
                                onClick={() => {
                                    onPick(p.fill);
                                    close();
                                }}
                                title={`${p.name} background`}
                            />
                        ))}
                        <label
                            className="custom-toolbar-color-picker"
                            title="Pick a custom background color"
                        >
                            <input
                                type="color"
                                value={hex}
                                onChange={(e) => onPick(e.target.value)}
                                className="native-color-picker-hidden"
                            />
                            <span className="color-swatch-btn bg-swatch-btn custom-bg-swatch">
                                <Pipette
                                    size={10}
                                    style={{ color: '#475569' }}
                                />
                            </span>
                        </label>
                    </div>
                    <div className="bar-menu-caption">{currentName}</div>
                </>
            )}
        </ToolbarMenu>
    );
};
