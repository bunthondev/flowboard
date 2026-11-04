import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { TEMPLATE_CATEGORIES, TEMPLATES } from './templates';
import { cleanElements } from './ops';
import { mergeAccountData, type AccountData } from './accountData';
import {
    buildMyTemplate,
    deleteMyTemplate,
    readMyTemplates,
    renameMyTemplate,
    saveMyTemplate,
} from './myTemplates';

describe('built-in templates', () => {
    it('have unique ids and known categories', () => {
        expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
        for (const t of TEMPLATES)
            expect(TEMPLATE_CATEGORIES).toContain(t.category);
    });

    it('build valid elements whose arrows point at elements in the template', () => {
        for (const t of TEMPLATES) {
            const els = t.build({ x: 500, y: 300 });
            expect(els.length, t.id).toBeGreaterThan(0);
            expect(
                cleanElements(els).length,
                `${t.id}: elements the server would drop`,
            ).toBe(els.length);
            const ids = new Set(els.map((e) => e.id));
            expect(ids.size, `${t.id}: duplicate ids`).toBe(els.length);
            for (const el of els) {
                if (el.type !== 'arrow') continue;
                for (const att of [el.startAttachment, el.endAttachment])
                    if (att)
                        expect(
                            ids.has(att.elementId),
                            `${t.id}: dangling arrow`,
                        ).toBe(true);
                for (const p of [el.startPoint, el.endPoint])
                    expect(
                        Number.isFinite(p.x) && Number.isFinite(p.y),
                        t.id,
                    ).toBe(true);
            }
        }
    });
});

// tests run in node: a minimal in-memory localStorage
const mem = new Map<string, string>();
const memStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() {
        return mem.size;
    },
} as Storage;
Object.defineProperty(globalThis, 'localStorage', {
    value: memStorage,
    configurable: true,
});

describe('my templates', () => {
    beforeEach(() => localStorage.clear());

    const els = TEMPLATES.find((t) => t.id === 'flowchart')!.build({
        x: 1000,
        y: 1000,
    });

    it('saves centred on the origin and builds fresh, still-glued copies', () => {
        const saved = saveMyTemplate('  Release flow ', els)!;
        expect(saved.name).toBe('Release flow');
        expect(readMyTemplates().templates).toHaveLength(1);
        const a = buildMyTemplate(saved, { x: 0, y: 0 });
        const b = buildMyTemplate(saved, { x: 0, y: 0 });
        expect(a.map((e) => e.id)).not.toEqual(b.map((e) => e.id));
        const ids = new Set(a.map((e) => e.id));
        for (const el of a)
            if (el.type === 'arrow' && el.startAttachment)
                expect(ids.has(el.startAttachment.elementId)).toBe(true);
    });

    it('renames and deletes with a tombstone', () => {
        const saved = saveMyTemplate('A', els)!;
        renameMyTemplate(saved.id, 'B');
        expect(readMyTemplates().templates[0].name).toBe('B');
        deleteMyTemplate(saved.id);
        expect(readMyTemplates().templates).toHaveLength(0);
        expect(readMyTemplates().deleted[saved.id]).toBeGreaterThan(0);
    });

    it('merges across devices: newest wins, deleted stays deleted', () => {
        const base = (extra: Partial<AccountData>): AccountData => ({
            boards: [{ id: 'b1', name: 'B', elements: [], updatedAt: 1 }],
            deleted: {},
            prefs: null,
            prefsUpdatedAt: 0,
            ownerKeys: {},
            ...extra,
        });
        const t = (id: string, name: string, updatedAt: number) => ({
            id,
            name,
            elements: [],
            updatedAt,
        });
        const merged = mergeAccountData(
            base({ templates: [t('tpl-1', 'old', 1), t('tpl-2', 'gone', 1)] }),
            base({
                templates: [t('tpl-1', 'new', 2), t('tpl-3', 'local only', 1)],
                deleted: { 'tpl-2': 5 },
            }),
        );
        expect(merged.templates?.map((x) => x.name)).toEqual([
            'new',
            'local only',
        ]);
    });
});
