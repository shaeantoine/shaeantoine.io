/**
 * THE LINE, DRAWN: one frame of the choreography onto the canvas (Canvas 2D).
 *
 *   - the line from its start (the end of Shae's name, on the first screen) to
 *     the pen, in ink, with the pen's nib where it's got to;
 *   - Shae's name itself, while it's on screen, so the name and the line come
 *     from the same frame. The page scrolls on its own, ahead of the canvas, so
 *     a name left to the page would pull away from the line mid-scroll;
 *   - on the final screen, one story's stretch re-drawn in red (`highlight`),
 *     when the visitor picks it on the thread below the portrait.
 *
 * WHAT IT COSTS. The line is kept in chunks of CHUNK vertices with bounding
 * boxes, and anything off screen is skipped. Close up, segments are drawn as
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

function buildChunks(path) {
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
    return chunks;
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
    const chunks = buildChunks(path);
    const meanSegment = path.length / Math.max(1, path.count - 1);
    const { xy } = path;
    let width = 0;
    let height = 0;
    let dpr = 1;
    const screen = {};
    const p0 = {};
    const p1 = {};
    const mid = (i, axis) => (xy[i * 2 + axis] + xy[i * 2 + 2 + axis]) / 2;

    function resize(w, h, deviceRatio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1) {
        dpr = Math.min(dprCap, Math.max(1, deviceRatio));
        width = w;
        height = h;
        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
    }

    /**
     * Adds the line between arc lengths sFrom and sTo to the current path,
     * skipping chunks outside `view`. Curves pass through segment midpoints with
     * each vertex as the control; a stretch that starts mid-segment starts exactly there.
     */
    function trace(sFrom, sTo, view, curves) {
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

    /**
     * @param {ReturnType<ReturnType<import('./choreography.js').createChoreography>['frame']>} frame
     * @param {{ highlight?: [number, number] | null, name?: { text: string, font: string, x: number, y: number } | null }} [extras]
     *        highlight: an arc-length stretch to draw in red. name: Shae's name in screen CSS px, x where
     *        it ends (the end of its "a", where the line starts) and y its baseline.
     * @returns {boolean} whether it could draw at all (false without a 2D context)
     */
    function draw(frame, { highlight = null, name = null } = {}) {
        if (!g) return false;
        const { camera, s, reveal } = frame;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, canvas.width, canvas.height);

        // World → device px: dpr · ((p − camera) · zoom + anchor).
        const z = camera.zoom * dpr;
        g.setTransform(z, 0, 0, z, dpr * camera.ax - z * camera.x, dpr * camera.ay - z * camera.y);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        const curves = meanSegment * camera.zoom > CURVE_ABOVE;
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
        if (reveal < 1) {
            const pen = pointAt(path, s);
            toScreen(camera, pen.x, pen.y, screen);
            g.globalAlpha = 1 - reveal;
            g.beginPath();
            g.arc(screen.x, screen.y, 2.6, 0, Math.PI * 2);
            g.fill();
            g.globalAlpha = 1;
        }

        // The name: right-aligned, so its "a" ends exactly where the page measured it, whatever kerning
        // the canvas applies.
        if (name) {
            g.font = name.font;
            g.textAlign = 'right';
            g.textBaseline = 'alphabetic';
            g.fillStyle = INK;
            g.fillText(name.text, name.x, name.y);
        }
        return true;
    }

    return { resize, draw, get context() { return g; } };
}
