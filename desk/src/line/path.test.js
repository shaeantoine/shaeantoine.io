import { describe, it, expect } from 'vitest';
import { QUANT, encodePath, decodePath, pointAt, indexAt, smoothTrack, trackAt, trackHeading, withLeadIn } from './path.js';

const SQUARE = [[0, 0], [1, 0], [1, 1], [0, 1]];

describe('encodePath / decodePath', () => {
    it('round-trips within one quantisation step', () => {
        const points = [[0.1234, 0.5678], [0.9, 1.1], [0.333333, 0.25], [0.5, 1.24]];
        const data = encodePath(points, { aspect: 1.25, source: 'test' });
        expect(data.version, 'format version').toBe(1);
        expect(data.count, 'point count').toBe(4);
        expect(JSON.parse(JSON.stringify(data)), 'survives JSON').toEqual(data);
        const path = decodePath(data);
        expect(path.aspect, 'aspect is kept').toBe(1.25);
        points.forEach(([x, y], i) => {
            expect(Math.abs(path.xy[i * 2] - x), `x of point ${i}`).toBeLessThanOrEqual(0.5 / QUANT + 1e-9);
            expect(Math.abs(path.xy[i * 2 + 1] - y), `y of point ${i}`).toBeLessThanOrEqual(0.5 / QUANT + 1e-9);
        });
    });

    it('stores deltas, so a tour of near neighbours stays small', () => {
        const data = encodePath([[0.5, 0.5], [0.501, 0.5], [0.502, 0.501]], { aspect: 1 });
        expect(data.d.slice(2).every((v) => Math.abs(v) < 10), 'deltas after the first point are small integers').toBe(true);
    });

    it('rejects what it cannot encode or decode', () => {
        expect(() => encodePath([[0, 0]], { aspect: 1 }), 'one point is not a line').toThrow();
        expect(() => encodePath(SQUARE, {}), 'the aspect is required').toThrow();
        expect(() => decodePath({ version: 99 }), 'unknown versions are refused').toThrow();
    });
});

describe('arc length', () => {
    const path = decodePath(encodePath(SQUARE, { aspect: 1 }));

    it('accumulates segment lengths', () => {
        expect(path.length, 'three unit sides').toBeCloseTo(3, 6);
        expect([...path.cum].map((v) => +v.toFixed(6)), 'cumulative lengths').toEqual([0, 1, 2, 3]);
    });

    it('finds the point at an arc length', () => {
        const p = pointAt(path, 1.5);
        expect(p.x, 'x halfway down the second side').toBeCloseTo(1, 6);
        expect(p.y, 'y halfway down the second side').toBeCloseTo(0.5, 6);
        expect(p.index, 'segment index').toBe(1);
        expect(p.t, 'fraction along the segment').toBeCloseTo(0.5, 6);
        expect(indexAt(path, 1.5), 'indexAt agrees').toBe(1);
    });

    it('clamps outside the line', () => {
        expect(pointAt(path, -1), 'before the start').toMatchObject({ x: 0, y: 0, index: 0, t: 0 });
        const end = pointAt(path, 99);
        expect([end.x, end.y], 'after the end').toEqual([0, 1]);
        expect(indexAt(path, 99), 'last segment').toBe(2);
    });
});

describe('smoothTrack', () => {
    it('keeps a straight line straight', () => {
        const line = decodePath(encodePath([[0, 0.5], [0.25, 0.5], [0.5, 0.5], [0.75, 0.5], [1, 0.5]], { aspect: 1 }));
        const track = smoothTrack(line, { sigma: 0.1, step: 0.01 });
        for (let k = 0; k < track.count; k += 1) {
            expect(Math.abs(track.y[k] - 0.5), `sample ${k} stays on the line`).toBeLessThan(1e-6);
        }
        const mid = trackAt(track, 0.5);
        expect(mid.x, 'arc length 0.5 is halfway along').toBeCloseTo(0.5, 2);
    });

    it('pulls a zigzag towards its centre line', () => {
        const zig = [];
        for (let i = 0; i <= 40; i += 1) zig.push([i * 0.025, i % 2 ? 0.6 : 0.4]);
        const path = decodePath(encodePath(zig, { aspect: 1 }));
        const track = smoothTrack(path, { sigma: 0.15, step: 0.005 });
        const middle = Math.floor(track.count / 2);
        expect(Math.abs(track.y[middle] - 0.5), 'the smoothed middle sits near y = 0.5').toBeLessThan(0.02);
    });

    it('measures headings in image axes (y down)', () => {
        const right = decodePath(encodePath([[0, 0], [1, 0]], { aspect: 1 }));
        const down = decodePath(encodePath([[0, 0], [0, 1]], { aspect: 1 }));
        expect(trackHeading(smoothTrack(right, { sigma: 0.02, step: 0.01 }), 0.5, 0.1), 'along +x').toBeCloseTo(0, 6);
        expect(trackHeading(smoothTrack(down, { sigma: 0.02, step: 0.01 }), 0.5, 0.1), 'along +y').toBeCloseTo(Math.PI / 2, 6);
    });
});

describe('withLeadIn', () => {
    const tour = decodePath(encodePath([[0.4, 0.1], [0.45, 0.12], [0.5, 0.2], [0.6, 0.25]], { aspect: 1.25 }));
    const led = withLeadIn(tour, { rise: 1, shift: 0.1 });

    it('starts above and right of the tour, and joins it exactly where it began', () => {
        expect(led.xy[0], 'shifted right').toBeCloseTo(tour.xy[0] + 0.1, 9);
        expect(led.xy[1], 'risen above').toBeCloseTo(tour.xy[1] - 1, 9);
        const join = led.count - tour.count;
        expect([led.xy[join * 2], led.xy[join * 2 + 1]], 'then the tour, unchanged').toEqual([tour.xy[0], tour.xy[1]]);
        expect(led.leadIn, 'the lead-in\'s length is where the tour starts').toBeCloseTo(led.cum[join], 9);
        expect(led.length, 'lengths add up').toBeCloseTo(led.leadIn + tour.length, 9);
        expect(led.aspect).toBe(tour.aspect);
    });

    it('sets off along the exit stroke (rightwards, like the tail of the a), then only ever descends', () => {
        expect(led.xy[2] - led.xy[0], 'first step goes right').toBeGreaterThan(0);
        expect(Math.abs(led.xy[3] - led.xy[1]), 'and barely drops').toBeLessThan(Math.abs(led.xy[2] - led.xy[0]));
        const join = led.count - tour.count;
        for (let i = 1; i <= join; i += 1) {
            expect(led.xy[i * 2 + 1], `point ${i} is no higher than the one before`).toBeGreaterThanOrEqual(led.xy[i * 2 - 1] - 1e-12);
        }
    });
});
