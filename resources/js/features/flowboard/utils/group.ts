import type { BoardElement, Point } from '../types/board';
import { getElementBox } from './geometry';

export interface GroupContainerInfo {
    groupId: string;
    label: string;
    bgFill: string;
    color: string;
    borderStyle: 'solid' | 'dashed' | 'none';
    x: number;
    y: number;
    width: number;
    height: number;
    elementIds: string[];
}

export interface GroupThemePreset {
    id: string;
    name: string;
    bgFill: string;
    color: string;
}

export const GROUP_THEME_PRESETS: GroupThemePreset[] = [
    {
        id: 'indigo',
        name: 'Lavender',
        bgFill: 'rgba(99, 102, 241, 0.08)',
        color: '#6366f1',
    },
    {
        id: 'sky',
        name: 'Sky Blue',
        bgFill: 'rgba(14, 165, 233, 0.08)',
        color: '#0284c7',
    },
    {
        id: 'emerald',
        name: 'Emerald',
        bgFill: 'rgba(16, 185, 129, 0.08)',
        color: '#059669',
    },
    {
        id: 'amber',
        name: 'Warm Amber',
        bgFill: 'rgba(245, 158, 11, 0.09)',
        color: '#d97706',
    },
    {
        id: 'rose',
        name: 'Rose',
        bgFill: 'rgba(244, 63, 94, 0.08)',
        color: '#e11d48',
    },
    {
        id: 'slate',
        name: 'Slate',
        bgFill: 'rgba(100, 116, 139, 0.09)',
        color: '#64748b',
    },
    { id: 'white', name: 'White Card', bgFill: '#ffffff', color: '#cbd5e1' },
    {
        id: 'none',
        name: 'Transparent',
        bgFill: 'transparent',
        color: '#94a3b8',
    },
];

/**
 * Calculates bounding boxes and metadata for all active groups in elements list
 */
/** Group name tag geometry (world units), shared by the renderer and hit testing */
export const GROUP_HEADER = { left: 14, top: 10, height: 22 };
export const groupHeaderWidth = (label: string) =>
    Math.max(76, label.length * 8.2 + 34);

export function getGroupContainers(
    elements: BoardElement[],
    paddingX = 20,
    // room for the name tag with the same gap below it as above it
    paddingTop = GROUP_HEADER.top * 2 + GROUP_HEADER.height,
    paddingBottom = 20,
): GroupContainerInfo[] {
    const groupsMap = new Map<string, BoardElement[]>();

    elements.forEach((el) => {
        if (el.groupId && el.type !== 'artboard') {
            const list = groupsMap.get(el.groupId) || [];
            list.push(el);
            groupsMap.set(el.groupId, list);
        }
    });

    const containers: GroupContainerInfo[] = [];

    groupsMap.forEach((members, groupId) => {
        if (members.length === 0) return;

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        members.forEach((el) => {
            const box = getElementBox(el);
            if (box) {
                minX = Math.min(minX, box.x);
                minY = Math.min(minY, box.y);
                maxX = Math.max(maxX, box.x + box.width);
                maxY = Math.max(maxY, box.y + box.height);
            }
        });

        if (minX === Infinity) return;

        // First member that has styling metadata sets the group appearance
        const rep =
            members.find(
                (m) => m.groupLabel || m.groupBgFill || m.groupColor,
            ) || members[0];
        const label = rep.groupLabel || 'Group';
        const bgFill = rep.groupBgFill || 'rgba(99, 102, 241, 0.08)';
        const color = rep.groupColor || '#6366f1';
        const borderStyle = rep.groupBorderStyle || 'dashed';

        containers.push({
            groupId,
            label,
            bgFill,
            color,
            borderStyle,
            x: minX - paddingX,
            y: minY - paddingTop,
            width: maxX - minX + paddingX * 2,
            height: maxY - minY + paddingTop + paddingBottom,
            elementIds: members.map((m) => m.id),
        });
    });

    return containers;
}

/**
 * Checks if a world point is inside a group container body or its header tab
 */
export function isPointInGroupContainer(
    pt: Point,
    container: GroupContainerInfo,
): boolean {
    const inBody =
        pt.x >= container.x &&
        pt.x <= container.x + container.width &&
        pt.y >= container.y &&
        pt.y <= container.y + container.height;

    if (inBody) return true;

    return isPointInGroupHeader(pt, container);
}

/**
 * Checks if a point hits the group header label tab specifically
 */
export function isPointInGroupHeader(
    pt: Point,
    container: GroupContainerInfo,
): boolean {
    const headerX = container.x + GROUP_HEADER.left;
    const headerY = container.y + GROUP_HEADER.top;
    return (
        pt.x >= headerX &&
        pt.x <= headerX + groupHeaderWidth(container.label) &&
        pt.y >= headerY &&
        pt.y <= headerY + GROUP_HEADER.height
    );
}
