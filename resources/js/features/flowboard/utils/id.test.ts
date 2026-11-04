import { describe, expect, it } from 'vite-plus/test';
import { newId } from './id';

describe('newId', () => {
    it('prefixes the id', () => {
        expect(newId('card')).toMatch(/^card-[0-9a-f-]{36}$/);
    });

    it('is unique per call', () => {
        expect(newId('x')).not.toBe(newId('x'));
    });
});
