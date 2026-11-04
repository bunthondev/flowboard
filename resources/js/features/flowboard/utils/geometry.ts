import { fontStack, isHandFont } from './fonts';
import type {
    Point,
    BoardElement,
    FlowCardElement,
    TextElement,
    ShapeElement,
    ImageElement,
    ArtboardElement,
    ConnectorElement,
    FontFamily,
    AnchorSide,
    ConnectorAttachment,
} from '../types/board';

/**
 * Convert raw freehand points into a smooth SVG path string using quadratic bezier curves
 */
export function pointsToSvgPath(points: Point[]): string {
    if (points.length === 0) return '';
    if (points.length === 1) {
        return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.1} ${points[0].y + 0.1}`;
    }

    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length - 1; i++) {
        const xc = (points[i].x + points[i + 1].x) / 2;
        const yc = (points[i].y + points[i + 1].y) / 2;
        d += ` Q ${points[i].x} ${points[i].y}, ${xc} ${yc}`;
    }
    const last = points[points.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
}

const ROUTE_STUB = 22; // how far a connector runs straight out of a side before turning

/** Outward unit direction of an anchor side */
function sideDirection(side: AnchorSide): Point {
    if (side === 'top') return { x: 0, y: -1 };
    if (side === 'bottom') return { x: 0, y: 1 };
    if (side === 'left' || side.endsWith('-left')) return { x: -1, y: 0 };
    return { x: 1, y: 0 };
}

/** Drop repeated points and points in the middle of a straight run */
function simplifyRoute(points: Point[]): Point[] {
    const out: Point[] = [];
    for (const p of points) {
        const last = out[out.length - 1];
        if (
            last &&
            Math.abs(last.x - p.x) < 0.5 &&
            Math.abs(last.y - p.y) < 0.5
        )
            continue;
        out.push(p);
    }
    for (let i = out.length - 2; i > 0; i--) {
        const a = out[i - 1],
            b = out[i],
            c = out[i + 1];
        const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
        const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
        if (sameX || sameY) out.splice(i, 1);
    }
    return out;
}

/**
 * Orthogonal route from `start` leaving along `ds` to `end` entered against its outward side direction `de`.
 * Recomputed from scratch on every move, so turns follow the elements instead of keeping a stale shape.
 */
function routeBetweenSides(
    start: Point,
    ds: Point,
    end: Point,
    de: Point,
): Point[] {
    const s1 = {
        x: start.x + ds.x * ROUTE_STUB,
        y: start.y + ds.y * ROUTE_STUB,
    };
    const e1 = { x: end.x + de.x * ROUTE_STUB, y: end.y + de.y * ROUTE_STUB };
    const startVertical = ds.y !== 0;
    const endVertical = de.y !== 0;
    let pts: Point[];

    if (startVertical && endVertical) {
        if (ds.y === -de.y && (end.y - start.y) * ds.y > 0) {
            // Facing each other (e.g. bottom -> top below): Z with the jog half way
            const midY = (start.y + end.y) / 2;
            pts = [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
        } else if (ds.y === de.y) {
            // Same side (e.g. both bottoms): run out past the further one, across, back in
            const y = ds.y > 0 ? Math.max(s1.y, e1.y) : Math.min(s1.y, e1.y);
            pts = [start, { x: start.x, y }, { x: end.x, y }, end];
        } else {
            // Pointing away from each other: step out, go round half way across
            const midX = (start.x + end.x) / 2;
            pts = [
                start,
                s1,
                { x: midX, y: s1.y },
                { x: midX, y: e1.y },
                e1,
                end,
            ];
        }
    } else if (!startVertical && !endVertical) {
        if (ds.x === -de.x && (end.x - start.x) * ds.x > 0) {
            const midX = (start.x + end.x) / 2;
            pts = [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
        } else if (ds.x === de.x) {
            const x = ds.x > 0 ? Math.max(s1.x, e1.x) : Math.min(s1.x, e1.x);
            pts = [start, { x, y: start.y }, { x, y: end.y }, end];
        } else {
            const midY = (start.y + end.y) / 2;
            pts = [
                start,
                s1,
                { x: s1.x, y: midY },
                { x: e1.x, y: midY },
                e1,
                end,
            ];
        }
    } else if (startVertical) {
        // Out vertically, in horizontally: a single L when the corner lies ahead of both ends
        const direct =
            (end.y - start.y) * ds.y > 0 && (start.x - end.x) * de.x > 0;
        pts = direct
            ? [start, { x: start.x, y: end.y }, end]
            : [start, s1, { x: e1.x, y: s1.y }, e1, end];
    } else {
        const direct =
            (end.x - start.x) * ds.x > 0 && (start.y - end.y) * de.y > 0;
        pts = direct
            ? [start, { x: end.x, y: start.y }, end]
            : [start, s1, { x: s1.x, y: e1.y }, e1, end];
    }
    return simplifyRoute(pts);
}

/**
 * A dragged corner on a side-routed connector slides its middle segment (keeps every turn square).
 * `dragged` is the stored corner list where one corner was moved by the user.
 */
function shiftMiddleSegment(route: Point[], dragged?: Point[]): Point[] {
    const corners = route.slice(1, -1);
    if (
        !dragged?.length ||
        dragged.length !== corners.length ||
        (corners.length !== 2 && corners.length !== 4)
    )
        return route;
    const i = corners.length === 2 ? 0 : 1; // middle segment runs corners[i] -> corners[i + 1]
    const a = corners[i],
        b = corners[i + 1];
    const dist = (k: number) =>
        Math.hypot(dragged[k].x - corners[k].x, dragged[k].y - corners[k].y);
    const moved = dragged[dist(i) >= dist(i + 1) ? i : i + 1];
    const horizontal = Math.abs(a.y - b.y) < 0.5;
    const next = [...route];
    next[i + 1] = horizontal ? { x: a.x, y: moved.y } : { x: moved.x, y: a.y };
    next[i + 2] = horizontal ? { x: b.x, y: moved.y } : { x: moved.x, y: b.y };
    return next;
}

/** Path for a stored connector, routing around its attached sides when it has them */
export function connectorPath(conn: ConnectorElement) {
    return generateArrowPath(
        conn.startPoint,
        conn.endPoint,
        conn.style,
        conn.cornerMode,
        conn.cornerWaypoint,
        conn.cornerCount,
        conn.cornerWaypoints,
        conn.startAttachment?.side,
        conn.endAttachment?.side,
    );
}

/**
 * Generate SVG path and arrowhead for an arrow, supporting straight, curved, and corner (elbow) styles.
 */
export function generateArrowPath(
    start: Point,
    end: Point,
    style: ConnectorElement['style'] = 'straight',
    cornerMode:
        | 'auto'
        | 'horizontal-first'
        | 'vertical-first'
        | 'stepped' = 'auto',
    cornerWaypoint?: Point,
    cornerCount: 'auto' | 1 | 2 | 3 = 'auto',
    cornerWaypoints?: Point[],
    startSide?: AnchorSide,
    endSide?: AnchorSide,
): {
    linePath: string;
    headPath: string;
    cornerPoint?: Point;
    cornerPoints: Point[];
    waypoints: Point[];
} {
    let linePath = '';
    let angle = Math.atan2(end.y - start.y, end.x - start.x);
    let waypoints: Point[] = [start, end];
    let cornerPoints: Point[] = [];

    if (style === 'straight') {
        linePath = `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
    } else if (
        style === 'curved' &&
        startSide &&
        endSide &&
        !cornerWaypoints?.length &&
        !cornerWaypoint
    ) {
        // Attached curve: leave and enter perpendicular to each side, smooth S-curve in between
        const ds = sideDirection(startSide);
        const de = sideDirection(endSide);
        const reach = Math.min(
            180,
            Math.max(36, Math.hypot(end.x - start.x, end.y - start.y) * 0.45),
        );
        const c1 = { x: start.x + ds.x * reach, y: start.y + ds.y * reach };
        const c2 = { x: end.x + de.x * reach, y: end.y + de.y * reach };
        linePath = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;
        angle = Math.atan2(end.y - c2.y, end.x - c2.x);
        const at = (t: number): Point => {
            const u = 1 - t;
            return {
                x:
                    u * u * u * start.x +
                    3 * u * u * t * c1.x +
                    3 * u * t * t * c2.x +
                    t * t * t * end.x,
                y:
                    u * u * u * start.y +
                    3 * u * u * t * c1.y +
                    3 * u * t * t * c2.y +
                    t * t * t * end.y,
            };
        };
        cornerPoints = [at(0.5)]; // bend handle sits on the curve
        waypoints = Array.from({ length: 13 }, (_, i) => at(i / 12)); // sampled for hit-testing
    } else if (style === 'curved') {
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const cx =
            cornerWaypoints?.[0]?.x ??
            cornerWaypoint?.x ??
            start.x + dx * 0.5 - dy * 0.15;
        const cy =
            cornerWaypoints?.[0]?.y ??
            cornerWaypoint?.y ??
            start.y + dy * 0.5 + dx * 0.15;
        linePath = `M ${start.x} ${start.y} Q ${cx} ${cy}, ${end.x} ${end.y}`;
        angle = Math.atan2(end.y - cy, end.x - cx);
        cornerPoints = [{ x: cx, y: cy }];
        waypoints = [start, cornerPoints[0], end];
    } else {
        // Orthogonal / Corner (elbow) routing with 1, 2, or 3 corners
        const dx = end.x - start.x;
        const dy = end.y - start.y;

        // Attached on both ends with automatic corners: leave and enter perpendicular to each side
        const sideRoute =
            startSide && endSide && cornerCount === 'auto'
                ? shiftMiddleSegment(
                      routeBetweenSides(
                          start,
                          sideDirection(startSide),
                          end,
                          sideDirection(endSide),
                      ),
                      cornerWaypoints,
                  )
                : null;

        // 1. Determine effective corner count (1, 2, or 3)
        let effectiveCount: 1 | 2 | 3 = 2;
        if (cornerCount === 1 || cornerCount === 2 || cornerCount === 3) {
            effectiveCount = cornerCount;
        } else {
            // 'auto' mode:
            if (Math.abs(dx) < 10 || Math.abs(dy) < 10) {
                effectiveCount = 1;
            } else if (dx < -30) {
                // Target is behind start: route around with 3 corners
                effectiveCount = 3;
            } else if (Math.abs(dx) < 70 || Math.abs(dy) < 70) {
                effectiveCount = 1;
            } else {
                effectiveCount = 2;
            }
        }

        // 2. Generate waypoints based on effective corner count
        if (sideRoute) {
            waypoints = sideRoute;
            cornerPoints = sideRoute.slice(1, -1);
        } else if (effectiveCount === 1) {
            // 1 Corner (L-shape: 1 turn, 2 segments)
            let c1: Point;
            if (cornerWaypoints && cornerWaypoints[0]) {
                c1 = cornerWaypoints[0];
            } else if (cornerWaypoint) {
                c1 = cornerWaypoint;
            } else if (cornerMode === 'vertical-first') {
                c1 = { x: start.x, y: end.y };
            } else {
                c1 = { x: end.x, y: start.y };
            }
            cornerPoints = [c1];
            waypoints = [start, c1, end];
        } else if (effectiveCount === 2) {
            // 2 Corners (Z-shape: 2 turns, 3 segments)
            if (cornerMode === 'vertical-first') {
                const midY =
                    cornerWaypoints?.[0]?.y ??
                    cornerWaypoint?.y ??
                    start.y + dy * 0.5;
                const c1: Point = { x: start.x, y: midY };
                const c2: Point = { x: end.x, y: midY };
                cornerPoints = [c1, c2];
                waypoints = [start, c1, c2, end];
            } else {
                const midX =
                    cornerWaypoints?.[0]?.x ??
                    cornerWaypoint?.x ??
                    start.x + dx * 0.5;
                const c1: Point = { x: midX, y: start.y };
                const c2: Point = { x: midX, y: end.y };
                cornerPoints = [c1, c2];
                waypoints = [start, c1, c2, end];
            }
        } else {
            // 3 Corners (Wrap/Multi-turn: 3 turns, 4 segments)
            if (dx < 0) {
                // Backward loop around
                const offsetOut = Math.max(35, Math.abs(dx) * 0.25);
                const loopX = cornerWaypoints?.[0]?.x ?? start.x + offsetOut;
                const loopY =
                    cornerWaypoints?.[1]?.y ?? Math.min(start.y, end.y) - 50;
                const c1: Point = { x: loopX, y: start.y };
                const c2: Point = { x: loopX, y: loopY };
                const c3: Point = { x: end.x, y: loopY };
                cornerPoints = [c1, c2, c3];
                waypoints = [start, c1, c2, c3, end];
            } else {
                // Forward 3-turn stepped routing
                const x1 = cornerWaypoints?.[0]?.x ?? start.x + dx * 0.35;
                const y1 = cornerWaypoints?.[1]?.y ?? start.y + dy * 0.55;
                const c1: Point = { x: x1, y: start.y };
                const c2: Point = { x: x1, y: y1 };
                const c3: Point = { x: end.x, y: y1 };
                cornerPoints = [c1, c2, c3];
                waypoints = [start, c1, c2, c3, end];
            }
        }

        // 3. Build smooth rounded corners at every bend
        const radius = 14;
        linePath = `M ${waypoints[0].x} ${waypoints[0].y}`;

        for (let i = 1; i < waypoints.length - 1; i++) {
            const prev = waypoints[i - 1];
            const curr = waypoints[i];
            const next = waypoints[i + 1];

            const lenPrev = Math.hypot(curr.x - prev.x, curr.y - prev.y);
            const lenNext = Math.hypot(next.x - curr.x, next.y - curr.y);
            const r = Math.min(radius, lenPrev / 2, lenNext / 2);

            if (r > 1) {
                const u1x = (prev.x - curr.x) / lenPrev;
                const u1y = (prev.y - curr.y) / lenPrev;
                const u2x = (next.x - curr.x) / lenNext;
                const u2y = (next.y - curr.y) / lenNext;

                const startCurve = { x: curr.x + r * u1x, y: curr.y + r * u1y };
                const endCurve = { x: curr.x + r * u2x, y: curr.y + r * u2y };

                linePath += ` L ${startCurve.x} ${startCurve.y} Q ${curr.x} ${curr.y}, ${endCurve.x} ${endCurve.y}`;
            } else {
                linePath += ` L ${curr.x} ${curr.y}`;
            }
        }

        const last = waypoints[waypoints.length - 1];
        const secondLast = waypoints[waypoints.length - 2];
        linePath += ` L ${last.x} ${last.y}`;
        angle = Math.atan2(last.y - secondLast.y, last.x - secondLast.x);
    }

    // Draw arrowhead
    const arrowLength = 12;
    const arrowAngle = Math.PI / 6; // 30 degrees
    const x1 = end.x - arrowLength * Math.cos(angle - arrowAngle);
    const y1 = end.y - arrowLength * Math.sin(angle - arrowAngle);
    const x2 = end.x - arrowLength * Math.cos(angle + arrowAngle);
    const y2 = end.y - arrowLength * Math.sin(angle + arrowAngle);

    const headPath = `M ${x1} ${y1} L ${end.x} ${end.y} L ${x2} ${y2}`;

    return {
        linePath,
        headPath,
        cornerPoint: cornerPoints[0],
        cornerPoints,
        waypoints,
    };
}

/**
 * Generate organic, beautiful whiteboard branch paths (fork, brace, or tree)
 * with robust direction-independent geometry and true tangent arrowheads.
 */
export function generateBranchPaths(
    start: Point,
    targets: Point[],
    style: 'branch-split' | 'branch-brace' | 'branch-tree' = 'branch-split',
    showArrowheads: boolean = false,
): { paths: string[]; headPaths: string[] } {
    if (!targets || targets.length === 0) {
        return { paths: [], headPaths: [] };
    }

    const paths: string[] = [];
    const headPaths: string[] = [];

    // Calculate centroid of targets to determine primary branch direction
    let avgX = 0,
        avgY = 0;
    targets.forEach((t) => {
        avgX += t.x;
        avgY += t.y;
    });
    avgX /= targets.length;
    avgY /= targets.length;

    const totalDx = avgX - start.x;
    const totalDy = avgY - start.y;
    const totalDist = Math.hypot(totalDx, totalDy) || 1;
    const dirX = totalDx / totalDist;
    const dirY = totalDy / totalDist;

    // 1. Orthogonal Tree Branch (System / Hierarchy)
    if (style === 'branch-tree') {
        const midX = start.x + totalDx * 0.45;
        paths.push(`M ${start.x} ${start.y} L ${midX} ${start.y}`);

        const minY = Math.min(...targets.map((t) => t.y));
        const maxY = Math.max(...targets.map((t) => t.y));
        paths.push(`M ${midX} ${minY} L ${midX} ${maxY}`);

        targets.forEach((target) => {
            paths.push(`M ${midX} ${target.y} L ${target.x} ${target.y}`);
            if (showArrowheads) {
                const armDx = target.x - midX;
                const armDir = Math.sign(armDx) || 1;
                const arrowLen = 9;
                headPaths.push(
                    `M ${target.x - armDir * arrowLen} ${target.y - 5} L ${target.x} ${target.y} L ${target.x - armDir * arrowLen} ${target.y + 5}`,
                );
            }
        });
        return { paths, headPaths };
    }

    // 2. Whiteboard Curly Brace ({ or })
    if (style === 'branch-brace') {
        const isHorizontal = Math.abs(totalDx) >= Math.abs(totalDy);
        const dir = isHorizontal
            ? Math.sign(totalDx) || 1
            : Math.sign(totalDy) || 1;

        targets.forEach((target) => {
            const dx = target.x - start.x;
            const dy = target.y - start.y;
            const midX = start.x + dx * 0.45;
            const midY = start.y + dy * 0.5;

            if (isHorizontal) {
                const cp1x = start.x + dir * Math.abs(dx) * 0.12;
                const cp1y = start.y + dy * 0.15;
                const cp2x = midX - dir * Math.abs(dx) * 0.1;
                const cp2y = midY - dy * 0.15;

                const cp3x = midX + dir * Math.abs(dx) * 0.1;
                const cp3y = midY + dy * 0.15;
                const cp4x = target.x - dir * Math.abs(dx) * 0.15;
                const cp4y = target.y;

                paths.push(
                    `M ${start.x} ${start.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${midX} ${midY} C ${cp3x} ${cp3y}, ${cp4x} ${cp4y}, ${target.x} ${target.y}`,
                );
            } else {
                const cp1x = start.x + dx * 0.15;
                const cp1y = start.y + dir * Math.abs(dy) * 0.12;
                const cp2x = midX - dx * 0.15;
                const cp2y = midY - dir * Math.abs(dy) * 0.1;

                const cp3x = midX + dx * 0.15;
                const cp3y = midY + dir * Math.abs(dy) * 0.1;
                const cp4x = target.x;
                const cp4y = target.y - dir * Math.abs(dy) * 0.15;

                paths.push(
                    `M ${start.x} ${start.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${midX} ${midY} C ${cp3x} ${cp3y}, ${cp4x} ${cp4y}, ${target.x} ${target.y}`,
                );
            }

            if (showArrowheads) {
                const tangentDx =
                    target.x - (isHorizontal ? target.x - dir * 15 : target.x);
                const tangentDy =
                    target.y - (isHorizontal ? target.y : target.y - dir * 15);
                const angle = Math.atan2(tangentDy, tangentDx);
                const arrowLen = 10;
                const arrowAngle = Math.PI / 6;
                const x1 = target.x - arrowLen * Math.cos(angle - arrowAngle);
                const y1 = target.y - arrowLen * Math.sin(angle - arrowAngle);
                const x2 = target.x - arrowLen * Math.cos(angle + arrowAngle);
                const y2 = target.y - arrowLen * Math.sin(angle + arrowAngle);
                headPaths.push(
                    `M ${x1} ${y1} L ${target.x} ${target.y} L ${x2} ${y2}`,
                );
            }
        });

        return { paths, headPaths };
    }

    // 3. Organic Flow Fork (Default) - Stem + Smooth graceful diverging branches
    const stemLen = Math.min(36, Math.max(16, totalDist * 0.22));
    const stemEnd = {
        x: start.x + dirX * stemLen,
        y: start.y + dirY * stemLen,
    };

    // Common trunk/stem
    paths.push(`M ${start.x} ${start.y} L ${stemEnd.x} ${stemEnd.y}`);

    targets.forEach((target) => {
        const dx = target.x - stemEnd.x;
        const dy = target.y - stemEnd.y;

        // Control point 1 extends outward continuing the stem vector
        const cp1x = stemEnd.x + dirX * Math.abs(dx) * 0.45;
        const cp1y = stemEnd.y + dirY * Math.abs(dy) * 0.45;

        // Control point 2 aligns with the arrival into the target
        const isHorizontal = Math.abs(totalDx) >= Math.abs(totalDy);
        const cp2x = isHorizontal
            ? target.x - Math.sign(dx || 1) * Math.min(45, Math.abs(dx) * 0.4)
            : target.x;
        const cp2y = isHorizontal
            ? target.y
            : target.y - Math.sign(dy || 1) * Math.min(45, Math.abs(dy) * 0.4);

        paths.push(
            `M ${stemEnd.x} ${stemEnd.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${target.x} ${target.y}`,
        );

        if (showArrowheads) {
            // Tangent vector from cp2 to target ensures forward-pointing arrows
            const tangentDx = target.x - cp2x;
            const tangentDy = target.y - cp2y;
            const angle = Math.atan2(tangentDy, tangentDx);
            const arrowLen = 10;
            const arrowAngle = Math.PI / 6;

            const x1 = target.x - arrowLen * Math.cos(angle - arrowAngle);
            const y1 = target.y - arrowLen * Math.sin(angle - arrowAngle);
            const x2 = target.x - arrowLen * Math.cos(angle + arrowAngle);
            const y2 = target.y - arrowLen * Math.sin(angle + arrowAngle);

            headPaths.push(
                `M ${x1} ${y1} L ${target.x} ${target.y} L ${x2} ${y2}`,
            );
        }
    });

    return { paths, headPaths };
}

/**
 * Calculate the exact midpoint along any connector (arrow or branch)
 * for placing connection text labels cleanly in the middle.
 */
export function getConnectorMidpoint(conn: ConnectorElement): Point {
    if (
        conn.type === 'branch' &&
        conn.branchTargets &&
        conn.branchTargets.length > 0
    ) {
        let avgX = 0,
            avgY = 0;
        conn.branchTargets.forEach((t) => {
            avgX += t.x;
            avgY += t.y;
        });
        avgX /= conn.branchTargets.length;
        avgY /= conn.branchTargets.length;
        return {
            x: conn.startPoint.x + (avgX - conn.startPoint.x) * 0.35,
            y: conn.startPoint.y + (avgY - conn.startPoint.y) * 0.35,
        };
    }

    const { waypoints } = connectorPath(conn);
    const style = conn.style ?? 'straight';

    if (style === 'straight' || !waypoints || waypoints.length <= 2) {
        return {
            x: (conn.startPoint.x + conn.endPoint.x) / 2,
            y: (conn.startPoint.y + conn.endPoint.y) / 2,
        };
    }

    if (style === 'curved' && waypoints.length === 3) {
        // unattached curve is a single quadratic bezier; attached curves are sampled and use the arc-length midpoint below
        const dx = conn.endPoint.x - conn.startPoint.x;
        const dy = conn.endPoint.y - conn.startPoint.y;
        const cx =
            conn.cornerWaypoints?.[0]?.x ??
            conn.cornerWaypoint?.x ??
            conn.startPoint.x + dx * 0.5 - dy * 0.15;
        const cy =
            conn.cornerWaypoints?.[0]?.y ??
            conn.cornerWaypoint?.y ??
            conn.startPoint.y + dy * 0.5 + dx * 0.15;
        return {
            x: 0.25 * conn.startPoint.x + 0.5 * cx + 0.25 * conn.endPoint.x,
            y: 0.25 * conn.startPoint.y + 0.5 * cy + 0.25 * conn.endPoint.y,
        };
    }

    // Orthogonal style: calculate point at 50% of the total polyline length
    let totalLength = 0;
    const segLengths: number[] = [];
    for (let i = 0; i < waypoints.length - 1; i++) {
        const dist = Math.hypot(
            waypoints[i + 1].x - waypoints[i].x,
            waypoints[i + 1].y - waypoints[i].y,
        );
        segLengths.push(dist);
        totalLength += dist;
    }

    if (totalLength === 0) {
        return conn.startPoint;
    }

    const targetDist = totalLength / 2;
    let accum = 0;
    for (let i = 0; i < segLengths.length; i++) {
        if (accum + segLengths[i] >= targetDist) {
            const segT = (targetDist - accum) / (segLengths[i] || 1);
            return {
                x:
                    waypoints[i].x +
                    (waypoints[i + 1].x - waypoints[i].x) * segT,
                y:
                    waypoints[i].y +
                    (waypoints[i + 1].y - waypoints[i].y) * segT,
            };
        }
        accum += segLengths[i];
    }

    return {
        x: (conn.startPoint.x + conn.endPoint.x) / 2,
        y: (conn.startPoint.y + conn.endPoint.y) / 2,
    };
}

/**
 * Find the next unused step number on the board
 */
export function getNextStepNumber(elements: BoardElement[]): number {
    let max = 0;
    for (const el of elements) {
        if (el.type === 'step') {
            if (el.stepNumber > max) max = el.stepNumber;
        } else if (el.type === 'card' && el.stepNumber) {
            if (el.stepNumber > max) max = el.stepNumber;
        }
    }
    return max + 1;
}

/**
 * Check if a point is close to a line segment
 */
export function distanceToSegment(p: Point, v: Point, w: Point): number {
    const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
    if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
    let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(
        p.x - (v.x + t * (w.x - v.x)),
        p.y - (v.y + t * (w.y - v.y)),
    );
}

let measurementCanvas: HTMLCanvasElement | null = null;
let measurementCtx: CanvasRenderingContext2D | null = null;

/**
 * Accurately measure the rendered width of a text string using an offscreen canvas
 */
export function measureTextWidth(text: string, font: string): number {
    if (typeof document !== 'undefined') {
        if (!measurementCanvas) {
            measurementCanvas = document.createElement('canvas');
            measurementCtx = measurementCanvas.getContext('2d');
        }
        if (measurementCtx) {
            measurementCtx.font = font;
            return measurementCtx.measureText(text).width;
        }
    }
    // Safe heuristic fallback
    return text.length * 8.5;
}

/**
 * Rendered width of a text element, measured with the same font it is drawn in
 */
export function getTextWidth(el: TextElement): number {
    return measureTextWidth(
        el.text,
        `${el.isHeading ? 700 : 600} ${el.fontSize}px ${getFontFamilyCss(el.fontFamily)}`,
    );
}

/**
 * Return a robust CSS font-family stack that guarantees consistent Khmer rendering
 * with harmonious Latin and Khmer script pairing.
 * Whiteboard Hand pairs Caveat (Latin marker) with Fasthand (Khmer handwriting).
 */
export function getFontFamilyCss(fontFamily?: string): string {
    return fontStack(fontFamily);
}

/**
 * Automatically calculate optimal card width and height based on title and bullet contents
 */
export function calculateCardDimensions(
    title: string,
    bullets: string[],
    fontFamily: FontFamily = 'Caveat',
    stepNumber?: number,
): { width: number; height: number } {
    const isHandwriting = isHandFont(fontFamily);
    const fontStack = getFontFamilyCss(fontFamily);

    const titleFont = isHandwriting
        ? `bold 22px ${fontStack}`
        : `bold 16px ${fontStack}`;
    const bulletFont = isHandwriting
        ? `600 18px ${fontStack}`
        : `500 14px ${fontStack}`;

    const isDivider = (line: string) =>
        /^-{3,}$|^={3,}$|^_{3,}$/.test(line.trim());
    const isSectionHeader = (line: string) =>
        /^#{1,3}\s+|^§\s+/.test(line.trim());

    const sectionFont = isHandwriting
        ? `bold 19px ${fontStack}`
        : `bold 15px ${fontStack}`;

    // 1. Measure title width
    const titleTextWidth = measureTextWidth(title || '', titleFont);
    const titleStartX = stepNumber ? 42 : 18;
    const minTitleRequiredWidth = titleStartX + titleTextWidth + 24;

    // 2. Measure bullets & sections max width
    let maxBulletWidth = 0;
    bullets.forEach((bullet) => {
        const trimmed = bullet.trim();
        if (!trimmed || isDivider(trimmed)) return;
        const fontToUse = isSectionHeader(trimmed) ? sectionFont : bulletFont;
        let cleanText = isSectionHeader(trimmed)
            ? trimmed.replace(/^#{1,3}\s+|^§\s+/, '')
            : trimmed;
        // Strip highlight markdown ==text== and color prefix [color], [ink:...], [color:...]
        cleanText = cleanText
            .replace(/==([^=]+)==/g, '$1')
            .replace(
                /^\[(?:color|ink|text):([a-zA-Z]+|#[0-9a-fA-F]{3,8})\]\s*/i,
                '',
            )
            .replace(
                /^\[(?:bg|highlight):([a-zA-Z]+|#[0-9a-fA-F]{3,8})\]\s*/i,
                '',
            )
            .replace(
                /^\[(yellow|green|blue|pink|orange|purple|red|black|gray|cyan|#[0-9a-fA-F]{3,8})\]\s*/i,
                '',
            );
        const w = measureTextWidth(cleanText, fontToUse);
        if (w > maxBulletWidth) {
            maxBulletWidth = w;
        }
    });

    const bulletStartX = 16;
    const minBulletRequiredWidth =
        maxBulletWidth > 0 ? bulletStartX + maxBulletWidth + 24 : 0;

    // Optimal width with a minimum of 190px
    const autoWidth = Math.max(
        190,
        Math.ceil(minTitleRequiredWidth),
        Math.ceil(minBulletRequiredWidth),
    );

    // 3. Measure height dynamically based on line types (headers, dividers, bullets)
    const headerHeight = 44;
    const lineGap = isHandwriting ? 25 : 23;
    let contentHeight = 0;
    let hasItems = false;

    bullets.forEach((b) => {
        const trimmed = b.trim();
        if (!trimmed) {
            // Empty line adds subtle spacing
            contentHeight += 10;
            return;
        }
        hasItems = true;
        if (isDivider(trimmed)) {
            // Divider line adds 18px of vertical rhythm
            contentHeight += 18;
        } else if (isSectionHeader(trimmed)) {
            // Section subheading adds 28px
            contentHeight += isHandwriting ? 30 : 28;
        } else {
            contentHeight += lineGap;
        }
    });

    let autoHeight = headerHeight + 14;
    if (hasItems) {
        autoHeight = headerHeight + contentHeight + 14;
    }

    autoHeight = Math.max(80, Math.ceil(autoHeight));

    return {
        width: autoWidth,
        height: autoHeight,
    };
}

/**
 * Helper to get auto-calculated dimensions for any card element
 */
export function getCardDimensions(card: {
    title: string;
    bullets: string[];
    fontFamily?: FontFamily;
    stepNumber?: number;
    width?: number;
    height?: number;
}): { width: number; height: number } {
    return calculateCardDimensions(
        card.title,
        card.bullets || [],
        card.fontFamily || 'Caveat',
        card.stepNumber,
    );
}

/**
 * Check if a board element intersects or is enclosed by a rectangular bounding box
 */
export function isElementInRect(
    el: BoardElement,
    rect: { x: number; y: number; width: number; height: number },
): boolean {
    const rLeft = rect.x;
    const rRight = rect.x + rect.width;
    const rTop = rect.y;
    const rBottom = rect.y + rect.height;

    if (el.type === 'card') {
        const { width, height } = getCardDimensions(el as FlowCardElement);
        const eLeft = el.x;
        const eRight = el.x + width;
        const eTop = el.y;
        const eBottom = el.y + height;
        return !(
            eRight < rLeft ||
            eLeft > rRight ||
            eBottom < rTop ||
            eTop > rBottom
        );
    }

    if (el.type === 'step') {
        const eLeft = el.x - el.radius;
        const eRight = el.x + el.radius;
        const eTop = el.y - el.radius;
        const eBottom = el.y + el.radius;
        return !(
            eRight < rLeft ||
            eLeft > rRight ||
            eBottom < rTop ||
            eTop > rBottom
        );
    }

    if (el.type === 'text') {
        const textWidth = getTextWidth(el);
        const eLeft = el.x - 5;
        const eRight = el.x + textWidth + 5;
        const eTop = el.y - el.fontSize;
        const eBottom = el.y + 5;
        return !(
            eRight < rLeft ||
            eLeft > rRight ||
            eBottom < rTop ||
            eTop > rBottom
        );
    }

    if (el.type === 'arrow' || el.type === 'branch') {
        const conn = el as ConnectorElement;
        const startIn =
            conn.startPoint.x >= rLeft &&
            conn.startPoint.x <= rRight &&
            conn.startPoint.y >= rTop &&
            conn.startPoint.y <= rBottom;
        const endIn =
            conn.endPoint.x >= rLeft &&
            conn.endPoint.x <= rRight &&
            conn.endPoint.y >= rTop &&
            conn.endPoint.y <= rBottom;
        if (startIn || endIn) return true;

        const { waypoints } = connectorPath(conn);
        return waypoints.some(
            (pt) =>
                pt.x >= rLeft &&
                pt.x <= rRight &&
                pt.y >= rTop &&
                pt.y <= rBottom,
        );
    }

    if (el.type === 'stroke') {
        return el.points.some(
            (p) =>
                p.x >= rLeft && p.x <= rRight && p.y >= rTop && p.y <= rBottom,
        );
    }

    if (
        el.type === 'shape' ||
        el.type === 'image' ||
        (el as any).type === 'rect' ||
        (el as any).type === 'circle'
    ) {
        const s = el as ShapeElement | ImageElement;
        const eLeft = s.x;
        const eRight = s.x + s.width;
        const eTop = s.y;
        const eBottom = s.y + s.height;
        return !(
            eRight < rLeft ||
            eLeft > rRight ||
            eBottom < rTop ||
            eTop > rBottom
        );
    }

    if (el.type === 'artboard') {
        const ab = el as ArtboardElement;
        // Artboards are only marquee-selected when fully enclosed, so dragging inside one still selects its contents
        return (
            ab.x >= rLeft &&
            ab.x + ab.width <= rRight &&
            ab.y >= rTop &&
            ab.y + ab.height <= rBottom
        );
    }

    return false;
}

const ANCHOR_SIDES: AnchorSide[] = ['top', 'right', 'bottom', 'left'];
const ANCHOR_GAP = 4; // keep arrow tips just off the element border

/**
 * Bounding box of an element that connectors can attach to (strokes and connectors have none)
 */
export function getAnchorableBounds(
    el: BoardElement,
): { x: number; y: number; width: number; height: number } | null {
    if (el.type === 'card') {
        const { width, height } = getCardDimensions(el as FlowCardElement);
        return { x: el.x, y: el.y, width, height };
    }
    if (el.type === 'step') {
        return {
            x: el.x - el.radius,
            y: el.y - el.radius,
            width: el.radius * 2,
            height: el.radius * 2,
        };
    }
    if (el.type === 'text') {
        return {
            x: el.x - 6,
            y: el.y - el.fontSize,
            width: getTextWidth(el) + 12,
            height: el.fontSize + 10,
        };
    }
    if (
        el.type === 'shape' ||
        el.type === 'image' ||
        (el as any).type === 'rect' ||
        (el as any).type === 'circle'
    ) {
        const s = el as ShapeElement | ImageElement;
        return { x: s.x, y: s.y, width: s.width, height: s.height };
    }
    if (el.type === 'artboard') {
        const ab = el as ArtboardElement;
        return { x: ab.x, y: ab.y, width: ab.width, height: ab.height };
    }
    return null;
}

/**
 * Bounding box of any element, including strokes and connectors (from their points)
 */
export function getElementBox(
    el: BoardElement,
): { x: number; y: number; width: number; height: number } | null {
    const anchorable = getAnchorableBounds(el);
    if (anchorable) return anchorable;
    let points: Point[] = [];
    if (el.type === 'stroke') {
        points = el.points;
    } else if (el.type === 'arrow' || el.type === 'branch') {
        points = [
            el.startPoint,
            ...(el.type === 'branch' && el.branchTargets?.length
                ? el.branchTargets
                : [el.endPoint]),
            ...(el.cornerWaypoints || []),
        ];
    }
    if (points.length === 0) return null;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return {
        x: minX,
        y: minY,
        width: Math.max(...xs) - minX,
        height: Math.max(...ys) - minY,
    };
}

/**
 * Compute the y-coordinate of a line item or header inside a card
 */
export function getCardLineY(
    card: FlowCardElement,
    lineIdx: number | 'header',
): number {
    if (lineIdx === 'header') {
        // Center of card header
        return card.y + 24;
    }
    const isHand = isHandFont(card.fontFamily);
    const lineGap = isHand ? 25 : 23;
    let curY = card.y + 58;

    for (let i = 0; i < (card.bullets || []).length; i++) {
        const trimmed = (card.bullets[i] || '').trim();
        if (i === lineIdx) {
            if (/^#{1,3}\s+|^§\s+/.test(trimmed)) {
                return curY + 4;
            }
            return curY;
        }
        if (!trimmed) {
            curY += 10;
        } else if (/^-{3,}$|^={3,}$|^_{3,}$/.test(trimmed)) {
            curY += 18;
        } else if (/^#{1,3}\s+|^§\s+/.test(trimmed)) {
            curY += isHand ? 30 : 28;
        } else {
            curY += lineGap;
        }
    }
    return curY;
}

/**
 * Connection point at the middle of one side or specific line/header of an element
 */
export function getAnchorPoint(
    el: BoardElement,
    side: AnchorSide,
): Point | null {
    const b = getAnchorableBounds(el);
    if (!b) return null;

    // 1. Specific Card Header connection point (left or right)
    if (
        el.type === 'card' &&
        (side === 'header-left' || side === 'header-right')
    ) {
        const card = el as FlowCardElement;
        const headerY = getCardLineY(card, 'header');
        return {
            x:
                side === 'header-left'
                    ? b.x - ANCHOR_GAP
                    : b.x + b.width + ANCHOR_GAP,
            y: headerY,
        };
    }

    // 2. Specific Card Item Line connection point (e.g. line-2-left, line-2-right)
    if (el.type === 'card' && side.startsWith('line-')) {
        const parts = side.split('-');
        const lineIdx = parseInt(parts[1], 10);
        const align = parts[2] as 'left' | 'right';
        const card = el as FlowCardElement;
        const lineY = getCardLineY(card, lineIdx);
        return {
            x: align === 'left' ? b.x - ANCHOR_GAP : b.x + b.width + ANCHOR_GAP,
            y: lineY,
        };
    }

    // 3. Standard boundary midpoints
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    if (side === 'top') return { x: cx, y: b.y - ANCHOR_GAP };
    if (side === 'bottom') return { x: cx, y: b.y + b.height + ANCHOR_GAP };
    if (side === 'left') return { x: b.x - ANCHOR_GAP, y: cy };
    if (side === 'right') return { x: b.x + b.width + ANCHOR_GAP, y: cy };
    return null;
}

/**
 * Side of an element that faces a given point
 */
/**
 * Attached ends keep their side while it still faces `towards`, so routes don't flip on every small
 * move; once the side points away (even a pinned one) they switch to the facing side.
 */
function stickySide(
    el: BoardElement,
    current: AnchorSide,
    towards: Point,
): AnchorSide {
    const p = getAnchorPoint(el, current);
    const dir = sideDirection(current);
    if (p && (towards.x - p.x) * dir.x + (towards.y - p.y) * dir.y > 0)
        return current;
    return getFacingSide(el, towards);
}

export function getFacingSide(el: BoardElement, towards: Point): AnchorSide {
    const b = getAnchorableBounds(el);
    if (!b) return 'right';
    const dx = (towards.x - (b.x + b.width / 2)) / Math.max(1, b.width);
    const dy = (towards.y - (b.y + b.height / 2)) / Math.max(1, b.height);
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
    return dy >= 0 ? 'bottom' : 'top';
}

function getElementCenter(el: BoardElement): Point | null {
    const b = getAnchorableBounds(el);
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
}

export function getAnchorPoints(
    el: BoardElement,
): { side: AnchorSide; point: Point }[] {
    // Basic perimeter anchor points
    const points: { side: AnchorSide; point: Point }[] = ANCHOR_SIDES.flatMap(
        (side) => {
            const point = getAnchorPoint(el, side);
            return point ? [{ side, point }] : [];
        },
    );

    // For Flow Cards, also provide header and bullet item connection points on left & right
    if (el.type === 'card') {
        const card = el as FlowCardElement;

        // Header left and right
        const hl = getAnchorPoint(card, 'header-left');
        const hr = getAnchorPoint(card, 'header-right');
        if (hl) points.push({ side: 'header-left', point: hl });
        if (hr) points.push({ side: 'header-right', point: hr });

        // Each non-empty bullet item left and right
        (card.bullets || []).forEach((b, idx) => {
            const trimmed = b.trim();
            // Skip empty lines and divider lines
            if (!trimmed || /^-{3,}$|^={3,}$|^_{3,}$/.test(trimmed)) return;

            const sideL: AnchorSide = `line-${idx}-left`;
            const sideR: AnchorSide = `line-${idx}-right`;
            const pL = getAnchorPoint(card, sideL);
            const pR = getAnchorPoint(card, sideR);
            if (pL) points.push({ side: sideL, point: pL });
            if (pR) points.push({ side: sideR, point: pR });
        });
    }

    return points;
}

/**
 * Find the connection point a connector end should snap to: any anchor dot within `threshold` (pins that side),
 * otherwise an auto attachment to the topmost element under the point, on the side facing `towards`
 * (artboards only snap via their dots).
 */
export function findSnapAnchor(
    elements: BoardElement[],
    pt: Point,
    threshold: number,
    towards?: Point,
): { attachment: ConnectorAttachment; point: Point } | null {
    let best: { attachment: ConnectorAttachment; point: Point } | null = null;
    let bestDist = threshold;
    for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        for (const { side, point } of getAnchorPoints(el)) {
            const d = Math.hypot(pt.x - point.x, pt.y - point.y);
            if (d < bestDist) {
                bestDist = d;
                best = { attachment: { elementId: el.id, side }, point };
            }
        }
    }
    if (best) return best;

    for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (el.type === 'artboard') continue;
        const b = getAnchorableBounds(el);
        if (
            !b ||
            pt.x < b.x ||
            pt.x > b.x + b.width ||
            pt.y < b.y ||
            pt.y > b.y + b.height
        )
            continue;
        if (towards) {
            const side = getFacingSide(el, towards);
            const point = getAnchorPoint(el, side);
            if (point)
                return {
                    attachment: { elementId: el.id, side, auto: true },
                    point,
                };
        }
        let nearest: { attachment: ConnectorAttachment; point: Point } | null =
            null;
        let nearestDist = Infinity;
        for (const { side, point } of getAnchorPoints(el)) {
            const d = Math.hypot(pt.x - point.x, pt.y - point.y);
            if (d < nearestDist) {
                nearestDist = d;
                nearest = {
                    attachment: { elementId: el.id, side, auto: true },
                    point,
                };
            }
        }
        return nearest;
    }
    return null;
}

/**
 * Re-position attached connector ends onto their elements' anchors.
 * Attachments to deleted elements are dropped and the end stays where it was.
 */
type Box = { x: number; y: number; width: number; height: number };

/** Does segment a-b pass through the inside of box (shrunk slightly so touching edges is fine)? */
function segmentHitsBox(a: Point, b: Point, box: Box): boolean {
    const pad = 3;
    const minX = box.x + pad,
        maxX = box.x + box.width - pad,
        minY = box.y + pad,
        maxY = box.y + box.height - pad;
    if (minX >= maxX || minY >= maxY) return false;
    // Liang-Barsky clip
    let t0 = 0,
        t1 = 1;
    const dx = b.x - a.x,
        dy = b.y - a.y;
    const edges: [number, number][] = [
        [-dx, a.x - minX],
        [dx, maxX - a.x],
        [-dy, a.y - minY],
        [dy, maxY - a.y],
    ];
    for (const [p, q] of edges) {
        if (p === 0) {
            if (q < 0) return false;
            continue;
        }
        const r = q / p;
        if (p < 0) {
            if (r > t1) return false;
            if (r > t0) t0 = r;
        } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
        }
    }
    return t0 < t1;
}

const BASIC_SIDES: AnchorSide[] = ['top', 'right', 'bottom', 'left'];

type Segment = [Point, Point];

/** Proper crossing of two segments (touching at an end does not count) */
function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
    const cross = (o: Point, p: Point, q: Point) =>
        (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
    const d1 = cross(c, d, a),
        d2 = cross(c, d, b),
        d3 = cross(a, b, c),
        d4 = cross(a, b, d);
    return (
        ((d1 > 0.5 && d2 < -0.5) || (d1 < -0.5 && d2 > 0.5)) &&
        ((d3 > 0.5 && d4 < -0.5) || (d3 < -0.5 && d4 > 0.5))
    );
}

/** Cost of routing between two sides: length, plus heavy penalties for crossing boxes or leaving backwards */
function routeCost(
    start: Point,
    startSide: AnchorSide,
    end: Point,
    endSide: AnchorSide,
    obstacles: Box[],
    ownBoxes: Box[],
    lines: Segment[],
): number {
    const route = routeBetweenSides(
        start,
        sideDirection(startSide),
        end,
        sideDirection(endSide),
    );
    let cost = 0;
    for (let i = 0; i < route.length - 1; i++) {
        const a = route[i],
            b = route[i + 1];
        cost += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
        for (const box of obstacles)
            if (segmentHitsBox(a, b, box)) cost += 2000;
        for (const [c, d] of lines) if (segmentsCross(a, b, c, d)) cost += 400;
        // skip the stub segments touching the anchors when checking the connected boxes themselves
        if (i > 0 && i < route.length - 2)
            for (const box of ownBoxes)
                if (segmentHitsBox(a, b, box)) cost += 1500;
    }
    return cost + (route.length - 2) * 30; // fewer turns reads better
}

/**
 * Pick sides for an arrow attached at both ends. Keeps the current pair while it faces the other end and its
 * route is clear; otherwise tries every side pair and takes the cheapest (shortest, no boxes crossed).
 */
function chooseSides(
    startEl: BoardElement,
    startSide: AnchorSide,
    endEl: BoardElement,
    endSide: AnchorSide,
    obstacles: Box[],
    lines: Segment[],
): [AnchorSide, AnchorSide] {
    const sb = getAnchorableBounds(startEl),
        eb = getAnchorableBounds(endEl);
    if (!sb || !eb) return [startSide, endSide];
    const own = [sb, eb];
    const costOf = (s: AnchorSide, e: AnchorSide) => {
        const a = getAnchorPoint(startEl, s),
            b = getAnchorPoint(endEl, e);
        return a && b ? routeCost(a, s, b, e, obstacles, own, lines) : Infinity;
    };
    let best: [AnchorSide, AnchorSide] = [startSide, endSide];
    let bestCost = Infinity;
    for (const s of BASIC_SIDES) {
        for (const e of BASIC_SIDES) {
            const c = costOf(s, e);
            if (c < bestCost) {
                bestCost = c;
                best = [s, e];
            }
        }
    }
    // Hysteresis: keep the current pair unless another is clearly better, so routes don't flicker while dragging
    const current = costOf(startSide, endSide);
    return current <= bestCost * 1.3 + 60 ? [startSide, endSide] : best;
}

// `prev` (the elements before this change) enables a fast path for drags: connectors whose own
// element and attached elements are unchanged keep their route instead of being re-chosen
export function syncConnectorAttachments(
    elements: BoardElement[],
    prev?: BoardElement[],
): BoardElement[] {
    const byId = new Map(elements.map((el) => [el.id, el]));
    const prevById = prev && new Map(prev.map((el) => [el.id, el]));
    const isUnchanged = (el: BoardElement | undefined) =>
        !!el && prevById?.get(el.id) === el;
    const attachmentUnchanged = (att: ConnectorAttachment | null | undefined) =>
        !att || isUnchanged(byId.get(att.elementId));
    // Where the opposite end is heading: its attached element's center, or its free point
    const reference = (
        att: ConnectorAttachment | null | undefined,
        fallback: Point,
    ) => {
        const target = att && byId.get(att.elementId);
        return (target && getElementCenter(target)) || fallback;
    };
    const resolve = (
        att: ConnectorAttachment | null | undefined,
        towards: Point,
        forcedSide?: AnchorSide,
    ): { att: ConnectorAttachment; point: Point } | null => {
        if (!att) return null;
        const target = byId.get(att.elementId);
        if (!target) return null;
        const side = forcedSide ?? stickySide(target, att.side, towards);
        const point = getAnchorPoint(target, side);
        return point
            ? { att: side === att.side ? att : { ...att, side }, point }
            : null;
    };
    const samePoint = (a: Point, b: Point) =>
        Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;

    let changed = false;
    const next = elements.map((el) => {
        if (el.type !== 'arrow' && el.type !== 'branch') return el;
        if (
            !el.startAttachment &&
            !el.endAttachment &&
            !el.branchTargetAttachments?.some(Boolean)
        )
            return el;
        if (
            prevById &&
            isUnchanged(el) &&
            attachmentUnchanged(el.startAttachment) &&
            attachmentUnchanged(el.endAttachment) &&
            (el.branchTargetAttachments || []).every(attachmentUnchanged)
        )
            return el;

        const isBranch = el.type === 'branch' && !!el.branchTargets?.length;
        const targetRefs = (el.branchTargets || []).map((t, i) =>
            reference(el.branchTargetAttachments?.[i], t),
        );
        const startTowards = isBranch
            ? {
                  x:
                      targetRefs.reduce((sum, p) => sum + p.x, 0) /
                      targetRefs.length,
                  y:
                      targetRefs.reduce((sum, p) => sum + p.y, 0) /
                      targetRefs.length,
              }
            : reference(el.endAttachment, el.endPoint);
        const startRef = reference(el.startAttachment, el.startPoint);

        // Both ends on elements: pick the side pair together, steering around boxes in the way
        let forced: [AnchorSide, AnchorSide] | undefined;
        const startEl =
            !isBranch && el.startAttachment
                ? byId.get(el.startAttachment.elementId)
                : undefined;
        const endEl =
            !isBranch && el.endAttachment
                ? byId.get(el.endAttachment.elementId)
                : undefined;
        if (startEl && endEl && startEl !== endEl && el.style !== 'straight') {
            const obstacles: Box[] = [];
            for (const other of elements) {
                if (
                    other === startEl ||
                    other === endEl ||
                    other.type === 'artboard'
                )
                    continue;
                const b = getAnchorableBounds(other);
                if (b) obstacles.push(b);
            }
            const lines: Segment[] = [];
            for (const other of elements) {
                if (
                    other === el ||
                    (other.type !== 'arrow' && other.type !== 'branch') ||
                    other.branchTargets?.length
                )
                    continue;
                const pts = connectorPath(other).waypoints;
                for (let i = 0; i < pts.length - 1; i++)
                    lines.push([pts[i], pts[i + 1]]);
            }
            forced = chooseSides(
                startEl,
                el.startAttachment!.side,
                endEl,
                el.endAttachment!.side,
                obstacles,
                lines,
            );
        }

        const start = resolve(el.startAttachment, startTowards, forced?.[0]);
        const end = resolve(el.endAttachment, startRef, forced?.[1]);
        const targets = el.branchTargetAttachments?.map((att) =>
            resolve(att, startRef),
        );

        const conn: ConnectorElement = {
            ...el,
            startPoint: start?.point ?? el.startPoint,
            endPoint: end?.point ?? el.endPoint,
            startAttachment: start?.att,
            endAttachment: end?.att,
            branchTargets: el.branchTargets?.map(
                (t, i) => targets?.[i]?.point ?? t,
            ),
            branchTargetAttachments: el.branchTargetAttachments?.map(
                (_, i) => targets?.[i]?.att ?? null,
            ),
        };

        const endsMoved =
            !samePoint(conn.startPoint, el.startPoint) ||
            !samePoint(conn.endPoint, el.endPoint);
        const targetsMoved = (conn.branchTargets || []).some(
            (t, i) => !samePoint(t, el.branchTargets![i]),
        );
        const attachmentsDropped =
            conn.startAttachment !== el.startAttachment ||
            conn.endAttachment !== el.endAttachment ||
            (el.branchTargetAttachments || []).some(
                (att, i) => att !== conn.branchTargetAttachments![i],
            );
        if (!endsMoved && !targetsMoved && !attachmentsDropped) return el;

        changed = true;
        if (endsMoved) {
            // Manually dragged corners no longer fit once an attached end moves; fall back to auto routing
            conn.cornerWaypoints = undefined;
            conn.cornerWaypoint = undefined;
        }
        return conn;
    });
    return changed ? next : elements;
}
