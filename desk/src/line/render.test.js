import { describe, it, expect } from 'vitest';
import { decodePath, encodePath, pointAt, indexAt } from './path.js';
import { createLineRenderer, RED, INK } from './render.js';

/** A canvas whose 2D context records path and text calls, and each stroke's style and dash. */
function recordingCanvas() {
    const calls = [];
    const strokes = [];
    let style = null;
    let dash = [];
    const text = {};
    const record = (name) => (...args) => calls.push([name, ...args]);
    const context = {
        setTransform: () => {}, clearRect: () => {}, fill: () => {}, arc: () => {},
        beginPath: () => calls.push(['beginPath']),
        stroke: () => { calls.push(['stroke']); strokes.push({ style, dash: [...dash], at: calls.length }); },
        setLineDash: (d) => { dash = d; },
        moveTo: record('moveTo'), lineTo: record('lineTo'), quadraticCurveTo: record('quadraticCurveTo'),
        fillText: (...args) => calls.push(['fillText', ...args, { ...text }]),
        set strokeStyle(v) { style = v; }, set lineWidth(v) {}, set lineCap(v) {}, set lineJoin(v) {}, set globalAlpha(v) {},
        set fillStyle(v) { text.fillStyle = v; }, set font(v) { text.font = v; }, set textAlign(v) { text.textAlign = v; }, set textBaseline(v) { text.textBaseline = v; }
    };
    return { canvas: { width: 0, height: 0, getContext: () => context }, calls, strokes };
}

// A gentle zigzag down the frame: 300 vertices, so several chunks of 64.
const points = Array.from({ length: 300 }, (_, i) => [0.5 + (i % 2 ? 0.01 : -0.01), (i * 1.2) / 299]);
const path = decodePath(encodePath(points, { aspect: 1.25 }));
const pathCalls = (calls) => calls.filter(([name]) => name === 'moveTo' || name === 'lineTo' || name === 'quadraticCurveTo');
/** The path calls of the stroke drawn in `style` (between its beginPath and its stroke). */
function callsOfStroke(calls, strokes, style) {
    const stroke = strokes.find((s) => s.style === style && s.dash.length === 0);
    const end = stroke.at - 1;
    let begin = end;
    while (begin > 0 && calls[begin - 1][0] !== 'beginPath') begin -= 1;
    return pathCalls(calls.slice(begin, end));
}

function frameAt(s, camera, extra = {}) {
    return { s, reveal: 0, lineWidth: 1.5, camera: { angle: 0, ax: 195, ay: 422, ...camera }, ...extra };
}

describe('the renderer', () => {
    it('draws every segment up to the pen when everything is in view (straight, pulled back)', () => {
        const { canvas, calls, strokes } = recordingCanvas();
        const renderer = createLineRenderer(canvas, path);
        renderer.resize(390, 844, 2);
        const s = path.length * 0.7;
        renderer.draw(frameAt(s, { x: 0.5, y: 0.625, zoom: 100 })); // ~2 px per segment: straight
        const drawn = callsOfStroke(calls, strokes, INK);
        const last = indexAt(path, s);
        expect(drawn.filter(([n]) => n === 'moveTo').length, 'one continuous run').toBe(1);
        expect(drawn.filter(([n]) => n === 'lineTo').length, 'vertices 1…last and the stretch to the pen').toBe(last + 1);
        const pen = pointAt(path, s);
        expect(drawn.at(-1).slice(1), 'ends exactly at the pen').toEqual([pen.x, pen.y]);
    });

    it('draws curves through midpoints up close, with no piece twice across chunk boundaries', () => {
        const { canvas, calls, strokes } = recordingCanvas();
        const renderer = createLineRenderer(canvas, path);
        renderer.resize(100000, 100000, 1); // nothing culled
        const s = path.cum[128]; // the pen exactly on a chunk boundary
        renderer.draw(frameAt(s, { x: 0.5, y: 0.6, zoom: 4000, ax: 50000, ay: 50000 }));
        const curves = callsOfStroke(calls, strokes, INK).filter(([n]) => n === 'quadraticCurveTo');
        expect(curves.length, 'one piece per vertex up to the pen').toBe(indexAt(path, s));
    });

    it('skips what is off screen up close, and still ends at the pen', () => {
        const { canvas, calls, strokes } = recordingCanvas();
        const renderer = createLineRenderer(canvas, path);
        renderer.resize(390, 844, 2);
        const s = path.length * 0.8;
        const pen = pointAt(path, s);
        renderer.draw(frameAt(s, { x: pen.x, y: pen.y, zoom: 4000 }));
        const drawn = callsOfStroke(calls, strokes, INK);
        expect(drawn.length, 'far fewer calls than the whole line').toBeLessThan(indexAt(path, s) / 2);
        expect(drawn.at(-1).slice(-2), 'the visible run ends at the pen').toEqual([pen.x, pen.y]);
    });

    it('redraws a story\'s stretch in red, from exactly where it starts', () => {
        const { canvas, calls, strokes } = recordingCanvas();
        const renderer = createLineRenderer(canvas, path);
        renderer.resize(390, 844, 2);
        const from = path.length * 0.3;
        const to = path.length * 0.45;
        renderer.draw(frameAt(path.length, { x: 0.5, y: 0.625, zoom: 100 }, { reveal: 1 }), { highlight: [from, to] });
        const red = callsOfStroke(calls, strokes, RED);
        const start = pointAt(path, from);
        const end = pointAt(path, to);
        expect(red[0], 'starts at the stretch\'s start').toEqual(['moveTo', start.x, start.y]);
        expect(red.at(-1).slice(1), 'ends at its end').toEqual([end.x, end.y]);
        expect(red.length, 'covers the vertices in between').toBe(indexAt(path, to) - indexAt(path, from) + 2);
    });

    it('never draws a dotted line', () => {
        const { canvas, strokes } = recordingCanvas();
        const renderer = createLineRenderer(canvas, path);
        renderer.resize(390, 844, 2);
        renderer.draw(frameAt(0.2, { x: 0.5, y: 0.1, zoom: 1200 }));
        renderer.draw(frameAt(path.length, { x: 0.5, y: 0.625, zoom: 100 }, { reveal: 1 }), { highlight: [0.1, 0.4] });
        expect(strokes.length, 'it drew').toBeGreaterThan(0);
        expect(strokes.every((s) => s.dash.length === 0), 'all solid').toBe(true);
    });

    it('draws the name in the same frame as the line, ending where the line starts', () => {
        const { canvas, calls } = recordingCanvas();
        const renderer = createLineRenderer(canvas, path);
        renderer.resize(390, 844, 2);
        const name = { text: 'Shae McKenna', font: 'normal 400 48px "Shae Hand"', x: 330.5, y: 310 };
        expect(renderer.draw(frameAt(0.2, { x: 0.5, y: 0.1, zoom: 1200 }), { name }), 'it drew').toBe(true);
        const texts = calls.filter(([n]) => n === 'fillText');
        expect(texts.length, 'once').toBe(1);
        const [, text, x, y, state] = texts[0];
        expect([text, x, y], 'the end of its "a" on the given point').toEqual([name.text, name.x, name.y]);
        expect(state, 'right-aligned on its baseline, in its own face and the line\'s ink').toEqual({ font: name.font, textAlign: 'right', textBaseline: 'alphabetic', fillStyle: INK });
        renderer.draw(frameAt(0.2, { x: 0.5, y: 0.1, zoom: 1200 }));
        expect(calls.filter(([n]) => n === 'fillText').length, 'and no name once it is off screen').toBe(1);
    });

    it('does nothing (and does not throw) without a 2D context', () => {
        const renderer = createLineRenderer({ width: 0, height: 0, getContext: () => null }, path);
        renderer.resize(390, 844, 2);
        let drew;
        expect(() => { drew = renderer.draw(frameAt(1, { x: 0.5, y: 0.5, zoom: 300 })); }).not.toThrow();
        expect(drew, 'and says so: main.js leaves the page\'s own name showing').toBe(false);
    });
});
