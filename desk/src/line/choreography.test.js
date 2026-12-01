import { describe, it, expect } from 'vitest';
import portrait from './portrait.json';
import { decodePath, encodePath, withLeadIn, pointAt } from './path.js';
import { createChoreography, toScreen, SHOT } from './choreography.js';

const VIEWPORT = { width: 390, height: 844 };
const H = VIEWPORT.height;
const END_HEIGHT = 230;
const OPENING = { x: 318, y: 330, until: 345 }; // where the name's last "a" ends; the scroll by which the whole name has gone

/** A page like main.js builds: the opening screen, then cards with 0.9 vh of paper between them, then the reveal. */
function pageLayout(heights) {
    const cards = [];
    let top = 0;
    heights.forEach((height, i) => {
        cards.push({ top, height });
        top += height + (i === 0 ? 0.3 : 0.9) * H;
    });
    const last = cards[cards.length - 1];
    const start = last.top + last.height - 0.3 * H;
    return { cards, reveal: { start, end: start + 1.8 * H }, endBlock: { height: END_HEIGHT }, inset: { top: 0 }, opening: OPENING };
}

const screenOf = (f, x, y) => toScreen(f.camera, x, y);

describe('choreography (a straight line down the frame)', () => {
    const points = Array.from({ length: 401 }, (_, i) => [0.5, 0.02 + (i * 1.2) / 400]);
    const path = withLeadIn(decodePath(encodePath(points, { aspect: 1.25 })));
    const layout = pageLayout([H, 600, 650, 1400, 620]);
    const chor = createChoreography({ path, layout, viewport: VIEWPORT });
    const { holdEnd, easeEnd } = chor.opening;
    const ys = [];
    for (let y = 0; y <= layout.reveal.end; y += 7) ys.push(y);
    ys.push(layout.reveal.end);

    it('starts the line on the name, and keeps it there until the whole name has scrolled off the top', () => {
        expect(holdEnd, 'held at least until the name has gone').toBeGreaterThanOrEqual(OPENING.until);
        for (let y = -40; y <= OPENING.until; y += 1) { // from the bounce above the top to the name's last px
            const p = screenOf(chor.frame(y), path.xy[0], path.xy[1]);
            expect(p.x, `y ${y}: on the a, across`).toBeCloseTo(OPENING.x, 6);
            expect(p.y, `y ${y}: and scrolling up with the page`).toBeCloseTo(OPENING.y - y, 6);
        }
    });

    it('says how much line the opening shows: as far as the pen has got when the name has gone', () => {
        expect(chor.opening.sHold).toBeCloseTo(chor.frame(holdEnd).s, 9);
    });

    it('starts the pen below the screen with the toolbars hidden, too', () => {
        const large = H + 90;
        const tall = createChoreography({ path, layout, viewport: { ...VIEWPORT, large } });
        const f = tall.frame(0);
        expect(screenOf(f, f.pen.x, f.pen.y).y, 'below the large viewport').toBeGreaterThan(large);
    });

    it('holds for at least SHOT.opening.hold screens, even when the name is gone sooner', () => {
        const early = createChoreography({ path, layout: { ...layout, opening: { ...OPENING, until: 40 } }, viewport: VIEWPORT });
        expect(early.opening.holdEnd).toBeCloseTo(SHOT.opening.hold * H, 9);
    });

    it('runs off the bottom of the first screen, the pen out of sight below it', () => {
        const f = chor.frame(0);
        const pen = screenOf(f, f.pen.x, f.pen.y);
        expect(pen.y, 'the pen is below the bottom edge').toBeGreaterThan(H);
        expect(f.s, 'still inside the lead-in').toBeLessThan(path.leadIn);
    });

    it('draws one px of line per px scrolled while pinned, then eases over to following the pen', () => {
        const zoom = VIEWPORT.width / SHOT.span;
        expect((chor.frame(100).s - chor.frame(0).s) * zoom, 'px of line for 100 px of scroll').toBeCloseTo(100, 6);
        const f = chor.frame(easeEnd);
        const at = screenOf(f, f.camera.x, f.camera.y);
        expect(at.x, 'centred across').toBeCloseTo(SHOT.penX * VIEWPORT.width, 6);
        expect(at.y, 'and down').toBeCloseTo(SHOT.penY * H, 6);
    });

    it('draws forward as you scroll, and ends with all of it', () => {
        let previous = -Infinity;
        for (const y of ys) {
            const { s } = chor.frame(y);
            expect(s, `s never goes back (y ${y})`).toBeGreaterThanOrEqual(previous - 1e-12);
            previous = s;
        }
        expect(chor.frame(layout.reveal.end).s, 'the whole line at the bottom').toBeCloseTo(path.length, 9);
    });

    it('draws at an even pace while reading: the same scroll, the same amount of line', () => {
        const a = chor.frame(2000).s - chor.frame(1900).s;
        const b = chor.frame(3500).s - chor.frame(3400).s;
        expect(a, 'early and late in the journey').toBeCloseTo(b, 9);
    });

    it('knows which story is being read, and gives each its own stretch of line', () => {
        for (let i = 0; i < layout.cards.length; i += 1) {
            expect(chor.storyAt(chor.scrollFor(i)), `story ${i}`).toBe(i);
            const [from, to] = chor.stretches[i];
            expect(chor.stops[i].s, `story ${i}'s stop lies in its stretch`).toBeGreaterThanOrEqual(from - 1e-9);
            expect(chor.stops[i].s).toBeLessThanOrEqual(to + 1e-9);
            if (i > 0) expect(from, 'stretches meet end to end').toBeCloseTo(chor.stretches[i - 1][1], 9);
        }
        expect(chor.stretches.at(-1)[1], 'the last ends where the journey does').toBeCloseTo(chor.journeyEnd, 9);
        expect(chor.storyAt(layout.reveal.end), 'the reveal comes after the stories').toBe(layout.cards.length);
    });

    it('opens a card taller than the screen at its top; centres the rest', () => {
        expect(layout.cards[3].top - chor.scrollFor(3), 'tall card: top just below the edge').toBeCloseTo(SHOT.margin, 6);
        const centre = layout.cards[1].top + layout.cards[1].height / 2 - chor.scrollFor(1);
        expect(centre, 'short card: centred').toBeCloseTo(H / 2, 6);
    });

    it('never turns', () => {
        for (const y of ys) expect(chor.frame(y).camera.angle, `y ${y}`).toBe(0);
    });

    it('pulls back to fit the whole portrait above the closing block', () => {
        const end = chor.frame(layout.reveal.end);
        expect(end.reveal).toBe(1);
        for (const [x, y] of [[0, 0], [1, 0], [0, path.aspect], [1, path.aspect]]) {
            const p = screenOf(end, x, y);
            expect(p.x, `corner (${x}, ${y}) left`).toBeGreaterThanOrEqual(SHOT.margin - 0.5);
            expect(p.x, 'right').toBeLessThanOrEqual(VIEWPORT.width - SHOT.margin + 0.5);
            expect(p.y, 'top').toBeGreaterThanOrEqual(SHOT.margin - 0.5);
            expect(p.y, 'bottom').toBeLessThanOrEqual(VIEWPORT.height - END_HEIGHT - SHOT.margin + 0.5);
        }
        expect(end.lineWidth).toBeCloseTo(SHOT.lineWidth.reveal, 9);
    });
});

describe('choreography (the real portrait, 12 stories)', () => {
    const path = withLeadIn(decodePath(portrait));
    const heights = [H, ...Array.from({ length: 12 }, (_, i) => 420 + ((i * 137) % 420))];
    const layout = pageLayout(heights);
    const chor = createChoreography({ path, layout, viewport: VIEWPORT });
    const zoomRead = VIEWPORT.width / SHOT.span;
    const { easeEnd } = chor.opening;

    it('draws no more than 2 px of line per px scrolled while reading', () => {
        const speed = ((chor.frame(chor.revealStart).s - chor.frame(easeEnd).s) * zoomRead) / (chor.revealStart - easeEnd);
        expect(speed, 'px of line per px of scroll').toBeLessThanOrEqual(2);
        expect(speed, 'but it does draw').toBeGreaterThan(0.5);
    });

    it('keeps the pen on screen nearly all the way once reading', () => {
        let inside = 0;
        let total = 0;
        for (let y = easeEnd; y <= chor.revealStart; y += 10) {
            const f = chor.frame(y);
            const p = screenOf(f, f.pen.x, f.pen.y);
            total += 1;
            if (p.x >= 0 && p.x <= VIEWPORT.width && p.y >= 0 && p.y <= VIEWPORT.height) inside += 1;
        }
        expect(inside / total, 'share of the journey with the pen in view').toBeGreaterThanOrEqual(0.9);
    });

    it('lets the drawing drift slower than the page scrolls — and never faster than 2× while it lets go of the name', () => {
        const speedAt = (y) => {
            const f0 = chor.frame(y);
            const f1 = chor.frame(y + 4);
            const p = screenOf(f1, f0.camera.x, f0.camera.y);
            return Math.hypot(p.x - f0.camera.ax, p.y - f0.camera.ay) / 4;
        };
        const reading = [];
        for (let y = easeEnd; y + 4 <= chor.revealStart; y += 16) reading.push(speedAt(y));
        reading.sort((a, b) => a - b);
        expect(reading[Math.floor(reading.length / 2)], 'median screen speed per px scrolled').toBeLessThan(1);
        expect(reading[Math.floor(reading.length * 0.95)], '95th percentile').toBeLessThan(1.5);
        for (let y = 0; y + 4 <= easeEnd; y += 8) expect(speedAt(y), `opening, y ${y}`).toBeLessThan(2);
    });

    it('draws nothing you could see by drawing the opening ahead of the pen (main.js draws it once)', () => {
        const large = H + 90;
        const opening = createChoreography({ path, layout, viewport: { ...VIEWPORT, large } });
        const { holdEnd, sHold } = opening.opening;
        const p = {};
        for (let y = -40; y <= holdEnd; y += 4) {
            const f = opening.frame(y);
            for (let s = f.s; s <= sHold; s += 0.002) {
                const at = screenOf(f, ...(({ x, y: py }) => [x, py])(pointAt(path, s, p)));
                expect(at.y, `scroll ${y}: line ahead of the pen (s ${s.toFixed(3)}) stays below the screen`).toBeGreaterThan(large);
            }
        }
    });

    it('ends on the whole portrait', () => {
        const end = chor.frame(layout.reveal.end);
        expect(end.s).toBeCloseTo(path.length, 9);
        expect(end.reveal).toBe(1);
    });
});
