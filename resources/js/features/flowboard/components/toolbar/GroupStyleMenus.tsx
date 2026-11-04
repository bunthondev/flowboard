import React from 'react';
import { GROUP_THEME_PRESETS } from '../../utils/group';
import { MenuItem, ToolbarMenu } from './ToolbarMenu';

type BorderStyle = 'solid' | 'dashed' | 'none';

const DEFAULT_BG = 'rgba(99, 102, 241, 0.08)';
const CHECKER =
    'repeating-conic-gradient(#e2e8f0 0% 25%, #ffffff 0% 50%) 50% / 6px 6px';

const swatchStyle = (bgFill: string, color: string): React.CSSProperties => ({
    background: bgFill === 'transparent' ? CHECKER : bgFill,
    borderColor: color,
});

/** Group container color: one tile that opens the palette, instead of eight swatches in the bar. */
export const GroupColorMenu: React.FC<{
    bgFill?: string;
    onPick: (bgFill: string, color: string) => void;
}> = ({ bgFill = DEFAULT_BG, onPick }) => {
    const current =
        GROUP_THEME_PRESETS.find((p) => p.bgFill === bgFill) ??
        GROUP_THEME_PRESETS[0];
    return (
        <ToolbarMenu
            icon={
                <span
                    className="group-swatch"
                    style={swatchStyle(current.bgFill, current.color)}
                />
            }
            label="Group color"
            title={`Group color: ${current.name}`}
            width={180}
        >
            {(close) =>
                GROUP_THEME_PRESETS.map((p) => (
                    <MenuItem
                        key={p.id}
                        icon={
                            <span
                                className="group-swatch"
                                style={swatchStyle(p.bgFill, p.color)}
                            />
                        }
                        label={p.name}
                        active={p.id === current.id}
                        onSelect={() => {
                            onPick(p.bgFill, p.color);
                            close();
                        }}
                    />
                ))
            }
        </ToolbarMenu>
    );
};

const BORDER_OPTIONS: { value: BorderStyle; label: string }[] = [
    { value: 'dashed', label: 'Dashed' },
    { value: 'solid', label: 'Solid' },
    { value: 'none', label: 'None' },
];

const BorderPreview: React.FC<{ value: BorderStyle; size?: number }> = ({
    value,
    size = 13,
}) => (
    <svg
        width={size * 1.6}
        height={size}
        viewBox="0 0 21 13"
        aria-hidden="true"
    >
        {value === 'none' ? (
            <rect
                x="1.5"
                y="1.5"
                width="18"
                height="10"
                rx="2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="1 2.5"
                opacity="0.45"
            />
        ) : (
            <rect
                x="1.5"
                y="1.5"
                width="18"
                height="10"
                rx="2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray={value === 'dashed' ? '3 2' : undefined}
            />
        )}
    </svg>
);

/** Group container border: one tile with the current style, opening Dashed / Solid / None. */
export const GroupBorderMenu: React.FC<{
    value?: BorderStyle;
    onPick: (value: BorderStyle) => void;
}> = ({ value = 'dashed', onPick }) => (
    <ToolbarMenu
        icon={<BorderPreview value={value} />}
        label="Border"
        title={`Group border: ${BORDER_OPTIONS.find((o) => o.value === value)?.label}`}
        width={170}
    >
        {(close) =>
            BORDER_OPTIONS.map((o) => (
                <MenuItem
                    key={o.value}
                    icon={<BorderPreview value={o.value} size={14} />}
                    label={o.label}
                    active={o.value === value}
                    onSelect={() => {
                        onPick(o.value);
                        close();
                    }}
                />
            ))
        }
    </ToolbarMenu>
);
