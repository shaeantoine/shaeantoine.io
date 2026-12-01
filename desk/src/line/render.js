/**
 * THE LINE, DRAWN: one frame of the choreography onto the canvas (Canvas 2D).
 *
 *   - the line from its start (the end of Shae's name, on the first screen) to
 *     the pen, in ink, with the pen's nib where it's got to;
 *   - on the final screen, one story's stretch re-drawn in red (`highlight`),
 *     when the visitor picks it on the thread below the portrait.
 *
 * main.js has two: one for the fixed canvas behind the stories, redrawn as you
 * scroll, and one used once, for the opening (from the name to below the
 * screen), on a canvas that is part of the page and scrolls with it.
 *
 * WHAT IT COSTS. The line is kept in chunks of CHUNK vertices with bounding
 * boxes (createTracer), and anything off screen is skipped. Close up, segments are drawn as
 * curves through their midpoints (straight segments look like a polygon at
 * that size); pulled back they're a couple of px, and straight lineTo is both
 * cheaper and crisper. The canvas carries only ink (the paper is the page's own
 * background), at the phone's DPR capped at 2.
 */

import { indexAt, pointAt } from './path.js';
import { toScreen } from './choreography.js';

export const INK = '#24211d';
export const RED = '#b8412e';
const CHUNK = 64;
/** Screen px per segment above which the line is drawn as curves. */
const CURVE_ABOVE = 4;

/**
 * The line, ready to trace onto any 2D context: kept in chunks of CHUNK vertices with
 * bounding boxes, so a stretch can skip everything outside a view. world.js traces its
 * tiles with it too, so the line comes out the same on both.
 */
export function createTracer(path) {
    const { xy, count } = path;
    const chunks = [];
    for (let start = 0; start < count - 1; start += CHUNK) {
        const end = Math.min(count - 1, start + CHUNK); // inclusive: chunks share their boundary vertex
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let i = start; i <= end; i += 1) {
            minX = Math.min(minX, xy[i * 2]);
            maxX = Math.max(maxX, xy[i * 2]);
            minY = Math.min(minY, xy[i * 2 + 1]);
            maxY = Math.max(maxY, xy[i * 2 + 1]);
        }
        chunks.push({ start, end, minX, minY, maxX, maxY });
    }
    const meanSegment = path.length / Math.max(1, count - 1);
    const p0 = {};
    const p1 = {};
    const mid = (i, axis) => (xy[i * 2 + axis] + xy[i * 2 + 2 + axis]) / 2;

    /**
     * Adds the line between arc lengths sFrom and sTo to g's current path,
     * skipping chunks outside `view`. Curves pass through segment midpoints with
     * each vertex as the control; a stretch that starts mid-segment starts exactly there.
     */
    function trace(g, sFrom, sTo, view, curves) {
        if (!(sTo > sFrom)) return;
        const a = indexAt(path, sFrom);
        const b = indexAt(path, sTo);
        pointAt(path, sFrom, p0);
        pointAt(path, sTo, p1);
        let open = false;
        for (const chunk of chunks) {
            if (chunk.end <= a) continue; // all of this chunk's segments are before the stretch
            if (chunk.start > b) break;
            const visible = chunk.maxX >= view.minX && chunk.minX <= view.maxX && chunk.maxY >= view.minY && chunk.minY <= view.maxY;
            if (!visible) {
                open = false;
                continue;
            }
            const from = Math.max(chunk.start, a);
            const to = Math.min(chunk.end, b);
            let first;
            if (open) {
                first = from + 1;
            } else if (from === a) {
                g.moveTo(p0.x, p0.y);
                first = a + 1;
            } else if (curves) {
                g.moveTo(mid(from - 1, 0), mid(from - 1, 1));
                first = from;
            } else {
                g.moveTo(xy[from * 2], xy[from * 2 + 1]);
                first = from + 1;
            }
            open = true;
            for (let i = first; i <= to; i += 1) {
                if (!curves) g.lineTo(xy[i * 2], xy[i * 2 + 1]);
                else if (i === b) g.quadraticCurveTo(xy[i * 2], xy[i * 2 + 1], p1.x, p1.y);
                else g.quadraticCurveTo(xy[i * 2], xy[i * 2 + 1], mid(i, 0), mid(i, 1));
            }
            if (b <= chunk.end) {
                if (!curves || first > b) g.lineTo(p1.x, p1.y);
                break;
            }
        }
    }

    return {
        chunks,
        trace,
        /** Whether, at this zoom (CSS px per world unit), segments are long enough to draw as curves. */
        curvesAt: (zoom) => meanSegment * zoom > CURVE_ABOVE
    };
}

/** The world-space bounding box of the screen (plus `pad` CSS px), for an unrotated camera. */
function worldView(camera, width, height, pad) {
    return {
        minX: camera.x + (-pad - camera.ax) / camera.zoom,
        maxX: camera.x + (width + pad - camera.ax) / camera.zoom,
        minY: camera.y + (-pad - camera.ay) / camera.zoom,
        maxY: camera.y + (height + pad - camera.ay) / camera.zoom
    };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {ReturnType<import('./path.js').decodePath>} path
 */
export function createLineRenderer(canvas, path, { dprCap = 2 } = {}) {
    const g = canvas.getContext('2d');
    if (!g) console.warn('[line] No 2D context (out of memory?); the stories will show without the line.');
    const tracer = createTracer(path);
    let width = 0;
    let height = 0;
    let dpr = 1;
    const screen = {};
    function resize(w, h, deviceRatio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1) {
        dpr = Math.min(dprCap, Math.max(1, deviceRatio));
        width = w;
        height = h;
        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
    }

    const trace = (sFrom, sTo, view, curves) => tracer.trace(g, sFrom, sTo, view, curves);

    /**
     * @param {ReturnType<ReturnType<import('./choreography.js').createChoreography>['frame']>} frame
     * @param {{ highlight?: [number, number] | null, nib?: boolean }} [extras] highlight: an arc-length
     *        stretch to draw in red; nib: false leaves out the pen's dot (the opening, drawn ahead of it)
     * @returns {boolean} whether it could draw at all (false without a 2D context)
     */
    function draw(frame, { highlight = null, nib = true } = {}) {
        if (!g) return false;
        const { camera, s, reveal } = frame;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, canvas.width, canvas.height);

        // World → device px: dpr · ((p − camera) · zoom + anchor).
        const z = camera.zoom * dpr;
        g.setTransform(z, 0, 0, z, dpr * camera.ax - z * camera.x, dpr * camera.ay - z * camera.y);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        const curves = tracer.curvesAt(camera.zoom);
        const view = worldView(camera, width, height, 12);

        g.beginPath();
        trace(0, s, view, curves);
        g.lineWidth = frame.lineWidth / camera.zoom;
        g.strokeStyle = INK;
        g.stroke();

        if (highlight && highlight[1] > highlight[0]) {
            g.beginPath();
            trace(Math.max(0, highlight[0]), Math.min(s, highlight[1]), view, curves);
            g.lineWidth = (frame.lineWidth * 2) / camera.zoom;
            g.strokeStyle = RED;
            g.stroke();
        }

        // The pen's nib: constant size whatever the zoom.
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = INK;
        if (nib && reveal < 1) {
            const pen = pointAt(path, s);
            toScreen(camera, pen.x, pen.y, screen);
            g.globalAlpha = 1 - reveal;
            g.beginPath();
            g.arc(screen.x, screen.y, 2.6, 0, Math.PI * 2);
            g.fill();
            g.globalAlpha = 1;
        }
        return true;
    }

    /** Leaves the canvas empty (main.js, while the opening is showing instead). */
    function clear() {
        if (!g) return;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, canvas.width, canvas.height);
    }

    return { resize, draw, clear, get context() { return g; } };
}
