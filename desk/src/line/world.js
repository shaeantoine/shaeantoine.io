/**
 * THE LINE, MOVED BY SAFARI: the middle of the page.
 *
 * Mid-page the camera follows the pen, so the line moves against the page on
 * every frame. On a phone, anything a page redraws or moves itself every frame
 * stutters while Safari's toolbar slides in or out: the page gets about a
 * quarter of its frames then (traced on an iPhone Air, iOS 27). What the
 * browser animates itself doesn't stutter. So mid-page, Safari moves the line:
 *
 *   - the camera is a CSS scroll-driven animation on a container (cameraTrack,
 *     cameraCss): keyframes every few px of scroll of the transform the
 *     choreography's camera amounts to, which Safari runs itself, in step with
 *     the scroll;
 *   - inside it the line sits still, in world space at the reading zoom, on
 *     small tiles (createLineWorld). As the pen moves, the page redraws only the
 *     tile or two it's in.
 *
 * While the toolbar moves, the tile at the pen may update a few frames late, so
 * the end of the line grows in small steps; everything else glides. The opening
 * (main.js) and the pull-back (render.js) are drawn as before.
 */

import { indexAt, pointAt } from './path.js';
import { createTracer, INK } from './render.js';
import { SHOT } from './choreography.js';

/** Each tile's side, CSS px. */
export const TILE = 256;
/** How far each tile reaches into its neighbours (CSS px), so no seam shows where they meet. */
export const PAD = 2;
/** The pen's dot, CSS px radius (as render.js draws it). */
const NIB = 2.6;

/**
 * Where the camera puts the world, every `step` px of scroll from `from` to `to`: the container's
 * translation (CSS px) for a world point p, laid out at p · zoom inside it, to land where frame(y)
 * draws it, (p − camera) · zoom + anchor. Only while the camera neither zooms nor turns (the journey).
 */
export function cameraTrack(chor, { from, to, step = 16 }) {
    const n = Math.max(1, Math.ceil((to - from) / step));
    const track = [];
    for (let i = 0; i <= n; i += 1) {
        const y = from + ((to - from) * i) / n;
        const { camera } = chor.frame(y);
        track.push({ y, tx: camera.ax - camera.x * camera.zoom, ty: camera.ay - camera.y * camera.zoom });
    }
    return track;
}

/**
 * The track as CSS: its keyframes, and the scroll-driven animation that runs them on `selector`
 * between those two scroll positions. Absolute positions, not a share of the scroll range, which
 * changes as iOS's toolbars come and go.
 */
export function cameraCss(track, { name = 'line-camera', selector = '.line-world' } = {}) {
    const from = track[0].y;
    const to = track[track.length - 1].y;
    const span = Math.max(1e-9, to - from);
    const frames = track.map(({ y, tx, ty }) => `${(((y - from) / span) * 100).toFixed(4)}%{transform:translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0)}`).join('');
    return `@keyframes ${name}{${frames}}\n`
        + `${selector}{animation:${name} auto linear both;animation-timeline:scroll(root);animation-range:${from.toFixed(2)}px ${to.toFixed(2)}px}`;
}

/** Whether this browser can run the camera itself (scroll-driven animations, with ranges in px). */
export function canRunCamera() {
    return typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
        && CSS.supports('animation-timeline', 'scroll()') && CSS.supports('animation-range', '1px 2px');
}

const newCanvas = () => document.createElement('canvas');

/**
 * The line as tiles appended to `container`, in world space at `zoom` CSS px per world unit (the
 * camera moves the container). drawTo(s) shows the line up to arc length s, redrawing only the tiles
 * the change touches, each from scratch (one stroke per tile, so no joins show), with the pen's dot.
 *
 * @param {HTMLElement} container
 * @param {ReturnType<import('./path.js').decodePath>} path
 */
export function createLineWorld(container, path, { dprCap = 2, makeCanvas = newCanvas } = {}) {
    const tracer = createTracer(path);
    const { xy } = path;
    const tiles = new Map(); // "i,j" → { canvas, g, i, j }
    const lineWidth = SHOT.lineWidth.read;
    const grow = PAD + lineWidth;
    const pen = {};
    let zoom = 1;
    let dpr = 1;
    let curves = true;
    let drawn = 0;

    function tilesOver(minX, minY, maxX, maxY, margin, out) {
        const i0 = Math.floor((minX * zoom - margin) / TILE);
        const i1 = Math.floor((maxX * zoom + margin) / TILE);
        const j0 = Math.floor((minY * zoom - margin) / TILE);
        const j1 = Math.floor((maxY * zoom + margin) / TILE);
        for (let i = i0; i <= i1; i += 1) for (let j = j0; j <= j1; j += 1) out.add(`${i},${j}`);
    }

    /** The tiles the line between arc lengths lo and hi passes over: segment by segment when it's short. */
    function tilesFor(lo, hi, out) {
        const a = indexAt(path, lo);
        const b = Math.min(path.count - 1, indexAt(path, hi) + 1);
        if (b - a <= 256) {
            for (let i = a; i < b; i += 1) {
                const x0 = xy[i * 2], y0 = xy[i * 2 + 1], x1 = xy[i * 2 + 2], y1 = xy[i * 2 + 3];
                tilesOver(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), grow, out);
            }
            return;
        }
        for (const c of tracer.chunks) {
            if (c.end < a) continue;
            if (c.start > b) break;
            tilesOver(c.minX, c.minY, c.maxX, c.maxY, grow, out);
        }
    }

    function nibTiles(s, out) {
        if (!(s > 0)) return;
        pointAt(path, s, pen);
        tilesOver(pen.x, pen.y, pen.x, pen.y, PAD + NIB + 1, out);
    }

    function ensureTile(key) {
        let tile = tiles.get(key);
        if (tile) return tile;
        const [i, j] = key.split(',').map(Number);
        const size = TILE + 2 * PAD;
        const canvas = makeCanvas();
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        if (canvas.style) Object.assign(canvas.style, { left: `${i * TILE - PAD}px`, top: `${j * TILE - PAD}px`, width: `${size}px`, height: `${size}px` });
        container.append?.(canvas);
        tile = { canvas, g: canvas.getContext('2d'), i, j };
        tiles.set(key, tile);
        return tile;
    }

    /** One tile, from scratch: the line up to s where it crosses the tile, and the dot if the pen's there. */
    function paint(tile, s) {
        const { g, canvas } = tile;
        if (!g) return;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, canvas.width, canvas.height);
        if (!(s > 0)) return;
        const ox = tile.i * TILE - PAD;
        const oy = tile.j * TILE - PAD;
        const size = TILE + 2 * PAD;
        const k = zoom * dpr;
        g.setTransform(k, 0, 0, k, -ox * dpr, -oy * dpr);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        const view = { minX: (ox - lineWidth) / zoom, minY: (oy - lineWidth) / zoom, maxX: (ox + size + lineWidth) / zoom, maxY: (oy + size + lineWidth) / zoom };
        g.beginPath();
        tracer.trace(g, 0, s, view, curves);
        g.lineWidth = lineWidth / zoom;
        g.strokeStyle = INK;
        g.stroke();
        pointAt(path, s, pen);
        const px = pen.x * zoom;
        const py = pen.y * zoom;
        if (px >= ox - NIB && px <= ox + size + NIB && py >= oy - NIB && py <= oy + size + NIB) {
            g.beginPath();
            g.arc(pen.x, pen.y, NIB / zoom, 0, Math.PI * 2);
            g.fillStyle = INK;
            g.fill();
        }
    }

    return {
        /** Drops every tile, for a new layout: `nextZoom` CSS px per world unit, at the screen's resolution. */
        reset(nextZoom, deviceRatio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1) {
            for (const tile of tiles.values()) tile.canvas.remove?.();
            tiles.clear();
            zoom = nextZoom;
            dpr = Math.min(dprCap, Math.max(1, deviceRatio));
            curves = tracer.curvesAt(zoom);
            drawn = 0;
        },
        /** Shows the line up to arc length s; returns how many tiles it redrew. */
        drawTo(target) {
            const s = Math.min(path.length, Math.max(0, target));
            if (s === drawn) return 0;
            const keys = new Set();
            tilesFor(Math.min(s, drawn), Math.max(s, drawn), keys);
            nibTiles(drawn, keys);
            nibTiles(s, keys);
            drawn = s;
            for (const key of keys) paint(ensureTile(key), s);
            return keys.size;
        },
        get drawn() { return drawn; },
        get tiles() { return tiles; }
    };
}
