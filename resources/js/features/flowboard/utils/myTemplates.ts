// "My templates": diagrams the user saved for reuse. Kept in localStorage (synced to the account with the
// boards, see useAccountSync) and read by the template gallery through useMyTemplates.
import { useSyncExternalStore } from 'react';
import type { BoardElement, Point } from '../types/board';
import type { SavedTemplate } from './accountData';
import { relocateWithFreshIds } from './clipboard';
import { getElementBox, syncConnectorAttachments } from './geometry';
import { randomUUID } from './id';

export const MY_TEMPLATES_KEY = 'flowboard_my_templates_v1';
export const MAX_MY_TEMPLATES = 200;

interface Stored {
    templates: SavedTemplate[];
    /** template id -> when it was deleted (merged into the account's tombstones) */
    deleted: Record<string, number>;
}

const EMPTY: Stored = { templates: [], deleted: {} };
let cacheRaw: string | null = null;
let cache: Stored = EMPTY;
const listeners = new Set<() => void>();

export function readMyTemplates(): Stored {
    let raw: string | null = null;
    try {
        raw = localStorage.getItem(MY_TEMPLATES_KEY);
    } catch {
        /* storage blocked */
    }
    if (raw === cacheRaw) return cache;
    cacheRaw = raw;
    try {
        const parsed = raw ? JSON.parse(raw) : null;
        cache = {
            templates: Array.isArray(parsed?.templates) ? parsed.templates : [],
            deleted:
                parsed?.deleted && typeof parsed.deleted === 'object'
                    ? parsed.deleted
                    : {},
        };
    } catch {
        cache = EMPTY;
    }
    return cache;
}

/** Replace the stored templates (also used by account sync after a pull) and tell the gallery */
export function writeMyTemplates(next: Stored) {
    try {
        localStorage.setItem(MY_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
        /* quota / blocked */
    }
    listeners.forEach((fn) => fn());
}

export function subscribeMyTemplates(fn: () => void) {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
}

const getTemplates = () => readMyTemplates().templates;
export const useMyTemplates = (): SavedTemplate[] =>
    useSyncExternalStore(subscribeMyTemplates, getTemplates, getTemplates);

/** Save elements as a template, stored centred on (0, 0) so it can be dropped anywhere */
export function saveMyTemplate(
    name: string,
    elements: BoardElement[],
): SavedTemplate | null {
    const s = readMyTemplates();
    if (!elements.length || s.templates.length >= MAX_MY_TEMPLATES) return null;
    let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
    for (const el of elements) {
        const b = getElementBox(el);
        if (!b) continue;
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.width);
        maxY = Math.max(maxY, b.y + b.height);
    }
    const cx = minX === Infinity ? 0 : (minX + maxX) / 2,
        cy = minY === Infinity ? 0 : (minY + maxY) / 2;
    const tpl: SavedTemplate = {
        id: `tpl-${randomUUID()}`,
        name: name.trim().slice(0, 80) || 'My template',
        elements: relocateWithFreshIds(
            elements.map(
                (el) => ({ ...el, locked: undefined }) as BoardElement,
            ),
            -Math.round(cx),
            -Math.round(cy),
        ),
        updatedAt: Date.now(),
    };
    writeMyTemplates({ ...s, templates: [tpl, ...s.templates] });
    return tpl;
}

export function renameMyTemplate(id: string, name: string) {
    const s = readMyTemplates();
    writeMyTemplates({
        ...s,
        templates: s.templates.map((t) =>
            t.id === id
                ? {
                      ...t,
                      name: name.trim().slice(0, 80) || t.name,
                      updatedAt: Date.now(),
                  }
                : t,
        ),
    });
}

export function deleteMyTemplate(id: string) {
    const s = readMyTemplates();
    writeMyTemplates({
        templates: s.templates.filter((t) => t.id !== id),
        deleted: { ...s.deleted, [id]: Date.now() },
    });
}

/** Fresh copy of a saved template centred on `origin` (new ids, arrows still glued) */
export const buildMyTemplate = (
    t: SavedTemplate,
    origin: Point,
): BoardElement[] =>
    syncConnectorAttachments(
        relocateWithFreshIds(
            t.elements,
            Math.round(origin.x),
            Math.round(origin.y),
        ),
    );
