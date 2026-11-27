import { describe, it, expect } from 'vitest';
import portrait from './portrait.json';
import { decodePath } from './path.js';

/**
 * The committed one-line portrait (generated once, offline, from a photo).
 * These are the properties the phone site leans on: a regenerated file that
 * breaks one fails here, not on someone's phone.
 */
describe('portrait.json', () => {
    const path = decodePath(portrait);

    it('decodes, with a believable number of points', () => {
        expect(path.count, 'enough dots to read as a face, few enough to ship').toBeGreaterThanOrEqual(3000);
        expect(path.count).toBeLessThanOrEqual(20000);
        expect(path.aspect, 'a portrait frame (taller than wide)').toBeGreaterThan(1);
        expect(path.aspect).toBeLessThan(1.6);
    });

    it('stays inside its frame', () => {
        for (let i = 0; i < path.count; i += 1) {
            const x = path.xy[i * 2];
            const y = path.xy[i * 2 + 1];
            if (!(x >= 0 && x <= 1 && y >= 0 && y <= path.aspect)) {
                expect.fail(`point ${i} (${x}, ${y}) is outside the 1 × ${path.aspect} frame`);
            }
        }
    });

    it('has no zero-length steps and no long jumps', () => {
        let longest = 0;
        for (let i = 1; i < path.count; i += 1) {
            const step = path.cum[i] - path.cum[i - 1];
            if (!(step > 0)) expect.fail(`step ${i} has length ${step}`);
            longest = Math.max(longest, step);
        }
        // A jump across the frame would read as a stray stroke through the face.
        expect(longest, 'longest single step, in frame-widths').toBeLessThan(0.2);
    });

    it('is a line the scroll can carry', () => {
        expect(Number.isFinite(path.length), 'finite length').toBe(true);
        expect(path.length, 'total length, in frame-widths').toBeGreaterThan(15);
        expect(path.length).toBeLessThan(120);
    });
});
