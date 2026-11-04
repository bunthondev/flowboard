import { describe, expect, it } from 'vite-plus/test';
import {
    getInfraIcon,
    INFRA_GROUPS,
    INFRA_ICONS,
    isInfraShape,
} from './infraIcons';
import {
    FLOW_SHAPES,
    getFlowShapeMeta,
    getShapeLabelCenterY,
} from './shapeGeometry';

describe('infrastructure icon shapes', () => {
    it('has unique ids, every icon in a known group and registered as a shape', () => {
        expect(new Set(INFRA_ICONS.map((i) => i.id)).size).toBe(
            INFRA_ICONS.length,
        );
        expect(INFRA_ICONS.every((i) => INFRA_GROUPS.includes(i.group))).toBe(
            true,
        );
        for (const i of INFRA_ICONS)
            expect(FLOW_SHAPES.some((s) => s.id === `icon:${i.id}`)).toBe(true);
    });

    it('resolves icon shape types (unknown ids fall back to Server)', () => {
        expect(isInfraShape('icon:database')).toBe(true);
        expect(isInfraShape('rect')).toBe(false);
        expect(getInfraIcon('icon:firewall').name).toBe('Firewall');
        expect(getInfraIcon('icon:nope').name).toBe('Server');
        expect(getFlowShapeMeta('icon:load-balancer')).toMatchObject({
            name: 'Load balancer',
            defaultWidth: 120,
            defaultHeight: 100,
        });
    });

    it('puts the label under the icon', () => {
        expect(getShapeLabelCenterY('icon:server', 0, 100)).toBe(84);
        expect(getShapeLabelCenterY('rect', 0, 100)).toBe(50);
    });
});
