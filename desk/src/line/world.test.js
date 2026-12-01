import { describe, it, expect } from 'vitest';
import portrait from './portrait.json';
import { decodePath, encodePath, withLeadIn, pointAt } from './path.js';
import { createChoreography, toScreen } from './choreography.js';
import { cameraTrack, cameraCss, canRunCamera, createLineWorld, TILE, PAD } from './world.js';

const VIEWPORT = { width: 390, height: 844, large: 934 };
const H = VIEWPORT.height;

/** A page like main.js builds: the opening screen, then cards with 0.9 vh of paper between them. */
function pageLayout(heights) {
    const cards = [];
    let top = 0;
    heights.forEach((height, i) => {
        cards.push({ top, height });
        top += height + (i === 0 ? 0.3 : 0.9) * H;
    });
    const last = cards[cards.length - 1];
    const start = last.top + last.height - 0.3 * H;
    return { cards, reveal: { start, end: start + 1.8 * H }, endBlock: { height: 230 }, inset: { top: 0 }, opening: { x: 318, y: 330, until: 345 } };
}

/** Where a linearly interpolated track puts the container at scroll y. */
function trackAt(track, y) {
    let i = 0;
    while (i < track.length - 2 && track[i + 1].y < y) i += 1;
    const a = track[i];
    const b = track[i + 1];
    const t = (y - a.y) / (b.y - a.y);
    return { tx: a.tx + (b.tx - a.tx) * t, ty: a.ty + (b.ty - a.ty) * t };
}

describe('the camera Safari runs (the journey)', () => {
    const path = withLeadIn(decodePath(portrait));
    const layout = pageLayout([H, ...Array.from({ length: 12 }, (_, i) => 420 + ((i * 137) % 420))]);
    const chor = createChoreography({ path, layout, viewport: VIEWPORT });
    const from = chor.opening.holdEnd;
    const to = chor.revealStart;
    const track = cameraTrack(chor, { from, to });

    it('puts every point of the line within a quarter px of where the fixed canvas would draw it', () => {
        let worst = 0;
        for (let k = 0; k <= 2000; k += 1) {
            const y = from + ((to - from) * k) / 2000 + 3.7; // between keyframes, not on them
            if (y > to) break;
            const { tx, ty } = trackAt(track, y);
            const { camera, s } = chor.frame(y);
            for (const p of [pointAt(path, s), pointAt(path, Math.max(0, s - 0.3)), { x: 0.5, y: 0.6 }]) {
                const exact = toScreen(camera, p.x, p.y);
                worst = Math.max(worst, Math.hypot(p.x * chor.zoom + tx - exact.x, p.y * chor.zoom + ty - exact.y));
            }
        }
        expect(worst, 'px, at worst').toBeLessThan(0.25);
    });

    it('is a keyframed, scroll-driven animation over absolute scroll positions', () => {
        const css = cameraCss(track);
        const frames = css.match(/%\{transform:translate3d\(/g) ?? [];
        expect(frames.length, 'one keyframe per step').toBe(track.length);
        expect(css.startsWith('@keyframes line-camera{0.0000%{transform:translate3d(')).toBe(true);
        expect(css).toContain('100.0000%{transform:translate3d(');
        expect(css).toContain('.line-world{animation:line-camera auto linear both;animation-timeline:scroll(root);');
        expect(css, 'in px, not a share of the scroll range (which changes with the toolbars)').toContain(`animation-range:${from.toFixed(2)}px ${to.toFixed(2)}px`);
    });

    it('is only used where the browser can run it', () => {
        expect(canRunCamera(), 'no CSS here: the fixed canvas draws the journey').toBe(false);
    });
});

/** A canvas whose context records its calls (and the stroke it makes), with a style and a place in a container. */
function recordingCanvas(container) {
    const calls = [];
    const record = (name) => (...args) => calls.push([name, ...args]);
    const context = {
        setTransform: record('setTransform'), clearRect: record('clearRect'), beginPath: record('beginPath'),
        moveTo: record('moveTo'), lineTo: record('lineTo'), quadraticCurveTo: record('quadraticCurveTo'),
        stroke: record('stroke'), arc: record('arc'), fill: record('fill'),
        set lineWidth(v) {}, set lineCap(v) {}, set lineJoin(v) {}, set strokeStyle(v) {}, set fillStyle(v) {}
    };
    const canvas = { width: 0, height: 0, style: {}, calls, getContext: () => context, remove() { container.children.splice(container.children.indexOf(canvas), 1); } };
    return canvas;
}

describe('the line on tiles', () => {
    // A long wavy line across several tiles at this zoom.
    const points = Array.from({ length: 600 }, (_, i) => [0.1 + 0.8 * (i / 599), 0.3 + 0.2 * Math.sin(i / 40)]);
    const path = decodePath(encodePath(points, { aspect: 1 }));
    const ZOOM = 1200;

    function setUp() {
        const container = { children: [], append(c) { this.children.push(c); } };
        const world = createLineWorld(container, path, { makeCanvas: () => recordingCanvas(container) });
        world.reset(ZOOM, 2);
        return { container, world };
    }
    const paints = (canvas) => canvas.calls.filter(([n]) => n === 'stroke').length;

    it('lays its tiles out in world space, each reaching a little into its neighbours', () => {
        const { container, world } = setUp();
        world.drawTo(path.length * 0.5);
        expect(container.children.length, 'more than one tile').toBeGreaterThan(1);
        for (const [key, tile] of world.tiles) {
            const [i, j] = key.split(',').map(Number);
            expect(tile.canvas.style.left).toBe(`${i * TILE - PAD}px`);
            expect(tile.canvas.style.top).toBe(`${j * TILE - PAD}px`);
            expect(tile.canvas.style.width).toBe(`${TILE + 2 * PAD}px`);
            expect([tile.canvas.width, tile.canvas.height], 'at the screen\'s resolution').toEqual([(TILE + 2 * PAD) * 2, (TILE + 2 * PAD) * 2]);
        }
    });

    it('redraws only the tile or two the pen is in as it moves on, each from scratch', () => {
        const { world } = setUp();
        const s = path.length * 0.5;
        world.drawTo(s);
        const before = new Map([...world.tiles].map(([k, t]) => [k, paints(t.canvas)]));
        const redrawn = world.drawTo(s + 0.004); // a few px of line
        expect(redrawn, 'tiles redrawn').toBeGreaterThan(0);
        expect(redrawn).toBeLessThanOrEqual(2);
        let changed = 0;
        for (const [k, t] of world.tiles) {
            if (paints(t.canvas) === (before.get(k) ?? 0)) continue;
            changed += 1;
            const last = t.canvas.calls.lastIndexOf(t.canvas.calls.findLast(([n]) => n === 'clearRect'));
            expect(t.canvas.calls.slice(last).filter(([n]) => n === 'stroke').length, 'one stroke after clearing').toBe(1);
        }
        expect(changed).toBe(redrawn);
    });

    it('ends the line exactly at the pen, with its dot', () => {
        const { world } = setUp();
        const s = path.length * 0.37;
        world.drawTo(s);
        const pen = pointAt(path, s);
        const withPen = [...world.tiles.values()].filter((t) => t.canvas.calls.some(([n]) => n === 'arc'));
        expect(withPen.length, 'the dot is drawn').toBeGreaterThan(0);
        for (const t of withPen) {
            const calls = t.canvas.calls;
            const end = calls.findLastIndex(([n]) => n === 'stroke');
            const lastPathCall = calls.slice(0, end).findLast(([n]) => n === 'lineTo' || n === 'quadraticCurveTo');
            expect(lastPathCall.slice(-2), 'the line ends at the pen').toEqual([pen.x, pen.y]);
        }
    });

    it('rubs the line back out when you scroll back, in just the tiles it was in', () => {
        const { world } = setUp();
        const s = path.length * 0.5;
        world.drawTo(s);
        const ahead = world.drawTo(s + 0.004);
        const back = world.drawTo(s);
        expect(back, 'the same tiles again').toBe(ahead);
        expect(world.drawn).toBe(s);
        expect(world.drawTo(s), 'nothing to do when nothing changed').toBe(0);
    });

    it('drops its tiles for a new layout', () => {
        const { container, world } = setUp();
        world.drawTo(path.length * 0.8);
        world.reset(ZOOM * 1.2, 2);
        expect(container.children.length).toBe(0);
        expect(world.tiles.size).toBe(0);
        expect(world.drawn).toBe(0);
    });
});
