export interface MarkerColorOption {
    id: string;
    name: string;
    hex: string;
    bgHex: string;
}

export const MARKER_COLORS: MarkerColorOption[] = [
    {
        id: 'red',
        name: 'Whiteboard Red',
        hex: '#d92626',
        bgHex: 'rgba(254, 242, 242, 0.7)',
    },
    {
        id: 'green',
        name: 'Marker Green',
        hex: '#059669',
        bgHex: 'rgba(240, 253, 244, 0.7)',
    },
    {
        id: 'blue',
        name: 'Marker Blue',
        hex: '#2563eb',
        bgHex: 'rgba(239, 246, 255, 0.7)',
    },
    {
        id: 'black',
        name: 'Board Black',
        hex: '#1e293b',
        bgHex: 'rgba(241, 245, 249, 0.7)',
    },
    {
        id: 'orange',
        name: 'Warning Orange',
        hex: '#ea580c',
        bgHex: 'rgba(255, 247, 237, 0.7)',
    },
    {
        id: 'purple',
        name: 'Note Violet',
        hex: '#7c3aed',
        bgHex: 'rgba(250, 245, 255, 0.7)',
    },
    {
        id: 'cyan',
        name: 'Highlighter Cyan',
        hex: '#0284c7',
        bgHex: 'rgba(224, 242, 254, 0.7)',
    },
];

export const BRUSH_SIZES = [
    { label: 'Fine', size: 2.5 },
    { label: 'Marker', size: 4.5 },
    { label: 'Bold', size: 8 },
];

export const HIGHLIGHTER_COLOR = 'rgba(250, 204, 21, 0.4)'; // soft translucent yellow
