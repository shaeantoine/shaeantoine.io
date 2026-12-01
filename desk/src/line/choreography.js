/**
 * THE CHOREOGRAPHY: scrollY → what the line's canvas shows.
 *
 * Everything on the phone site that moves is a pure function of the scroll
 * position — how much of the line is drawn, where the camera is, how far the
 * pull-back has got — so scrolling back rewinds it exactly, and all of it can
 * be checked in node. Built once per layout (main.js measures the page and
 * calls createChoreography again whenever it reflows).
 *
 * THE OPENING. The page opens on Shae's name, and the line comes out of its
 * last letter (path.js withLeadIn) and runs off the bottom of the screen. While
 * the name is on screen the line is pinned to it: the camera holds the line's
 * first point exactly on the "a" (layout.opening, measured by main.js), so the
 * two scroll away together, until the whole name has gone off the top
 * (layout.opening.until). The pen is below the screen, drawing one px of line
 * per px scrolled — so the line just seems to go on. Only then (SHOT.opening)
 * does the camera ease over to following the pen. While it's pinned, the
 * drawing is fixed to the page (it moves exactly as the page scrolls), so
 * main.js draws it once, up to opening.sHold, as part of the page, and lets
 * the browser scroll it: nothing on the first screen is redrawn per frame.
 *
 * CALM ON PURPOSE. The pen draws in proportion to the scroll everywhere (about
 * 1–1.5 px of line per px scrolled, see SHOT.journey), the camera follows a
 * heavily smoothed copy of the line (SHOT.follow) so it drifts rather than
 * chases, and nothing rotates.
 *
 * THE REVEAL. After the last story the camera pulls back (log-linear zoom) to
 * fit the whole portrait above the closing block, and the rest of the line
 * draws as it goes — mostly once it's zoomed out, so on screen the pen keeps
 * an even speed (ds ∝ 1/zoom: the same curve as the pan, van Wijk & Nuij's
 * zoom-pan, simplified).
 *
 * STRETCHES. Each story owns the stretch of line drawn while it was the story
 * on screen (between the midpoints of its neighbours' reading positions); the
 * final screen lights a story's stretch up in red before you go back to it.
 *
 * Coordinates: world units as in path.js (the portrait 1 wide, y down). A frame
 * maps world p to screen as  (p − camera) · zoom + anchor.
 */

import { pointAt, smoothTrack, trackAt } from './path.js';

export const SHOT = Object.freeze({
    span: 0.32, // portrait widths across the screen while reading
    penX: 0.5, // where the camera holds the line once it's following the pen, as fractions of the viewport
    penY: 0.5,
    below: 40, // px below the screen's bottom edge the pen sits on the first screen
    opening: Object.freeze({ hold: 0.35, ease: 0.85 }), // screens: pinned to the name (at least this long, and until it's gone), then easing over to the pen
    journey: 0.42, // the share of the portrait's line drawn by the last story; the pull-back draws the rest
    margin: 20, // px around the portrait at the end
    follow: Object.freeze({ sigma: 0.45, step: 0.004 }), // the camera's track (world units of arc)
    lineWidth: Object.freeze({ read: 1.5, reveal: 0.9 }) // CSS px
});

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (t) => {
    const x = clamp01(t);
    return x * x * (3 - 2 * x);
};

/** The camera's track for a path, computed once per path. */
const trackFor = (() => {
    const cache = new WeakMap();
    return (path) => {
        let track = cache.get(path);
        if (!track) {
            track = smoothTrack(path, SHOT.follow);
            cache.set(path, track);
        }
        return track;
    };
})();

/**
 * @param {object} input
 * @param {ReturnType<import('./path.js').decodePath> & { leadIn?: number }} input.path
 *        the line (with its lead-in, if it has one: path.leadIn is where the portrait starts)
 * @param {{ cards: Array<{ top: number, height: number }>, reveal: { start: number, end: number },
 *           endBlock: { height: number }, inset?: { top: number }, opening?: { x: number, y: number, until?: number } }} input.layout
 *        document positions in CSS px; cards[0] is the opening screen; inset.top keeps the portrait
 *        clear of anything fixed at the top; opening is where the line starts (the end of the name's "a"),
 *        and opening.until the scroll position by which the whole name has gone off the top
 * @param {{ width: number, height: number, large?: number }} input.viewport
 *        height: the small viewport (iOS's toolbars showing), which the layout is measured against;
 *        large: the screen with the toolbars hidden (the canvas's 100lvh), which the pen must stay below
 */
export function createChoreography({ path, layout, viewport }) {
    const { width: w, height: h } = viewport;
    const bottom = Math.max(h, viewport.large ?? h);
    const n = layout.cards.length;
    if (n < 1) throw new TypeError('createChoreography needs at least one card.');
    const L = path.length;
    const leadIn = Math.min(path.leadIn ?? 0, L);
    const track = trackFor(path);
    const insetTop = Math.max(0, layout.inset?.top ?? 0);
    const zoomRead = w / SHOT.span;
    const origin = { x: path.xy[0], y: path.xy[1] }; // the line's first point: pinned to the name
    const opening = layout.opening ?? { x: SHOT.penX * w, y: 0.4 * h };
    // Let go only once the name has gone: easing any sooner slides the line off the "a" while it's still in view.
    const holdEnd = Math.max(SHOT.opening.hold * h, opening.until ?? 0);
    const easeEnd = holdEnd + SHOT.opening.ease * h;

    // Where each story is read: centred under the inset, or a tall card's top just below it.
    const readingPosition = (index) => {
        if (index <= 0) return 0;
        const { top, height } = layout.cards[index];
        const below = h - insetTop;
        if (height > below - 2 * SHOT.margin) return Math.max(0, top - insetTop - SHOT.margin);
        return Math.max(0, top + height / 2 - (insetTop + below / 2));
    };
    const reading = Array.from({ length: n }, (_, i) => readingPosition(i));
    const last = layout.cards[n - 1];
    const revealStart = Math.max(layout.reveal.start, reading[n - 1] + 1, last.top + last.height - 0.3 * h, easeEnd + 1);
    const revealEnd = Math.max(revealStart + 1, layout.reveal.end);

    // How much line is drawn at the top: enough that, pinned to the name, it runs past the bottom edge
    // of the screen even with iOS's toolbars hidden.
    const sStart = (() => {
        const p = {};
        for (let s = 0; s < L; s += 0.004) {
            pointAt(path, s, p);
            if (opening.y + (p.y - origin.y) * zoomRead >= bottom + SHOT.below) return s;
        }
        return Math.min(L, 0.5);
    })();
    // While pinned, one px of line per px scrolled: the pen keeps its place below the screen.
    const sHold = Math.min(L, sStart + holdEnd / zoomRead);
    const sJourney = Math.max(sHold, leadIn + SHOT.journey * (L - leadIn));

    // The two shots the reveal moves between.
    const endHeight = Math.max(0, layout.endBlock?.height ?? 0);
    const room = { w: w - 2 * SHOT.margin, h: Math.max(80, h - endHeight - insetTop - 2 * SHOT.margin) };
    const zoomFit = Math.min(room.w, room.h / path.aspect);
    const fitAnchor = { x: w / 2, y: insetTop + SHOT.margin + room.h / 2 };
    const centre = { x: 0.5, y: path.aspect / 2 };
    const zoomRatio = zoomRead / zoomFit;
    /** 0 → 1 as r goes 0 → 1, slow while zoomed in: even screen speed through a log zoom. */
    const evenly = (r) => (Math.abs(zoomRatio - 1) < 1e-6 ? r : (zoomRatio ** r - 1) / (zoomRatio - 1));

    function arcAt(y) {
        if (y <= holdEnd) return sStart + (sHold - sStart) * clamp01(y / Math.max(1, holdEnd));
        if (y <= revealStart) return sHold + (sJourney - sHold) * clamp01((y - holdEnd) / (revealStart - holdEnd));
        const r = smoothstep((y - revealStart) / (revealEnd - revealStart));
        return sJourney + (L - sJourney) * evenly(r);
    }

    // Each story's stretch of line: from halfway after the story before to halfway before the next.
    const boundaries = [0];
    for (let i = 1; i < n; i += 1) boundaries.push(arcAt((reading[i - 1] + reading[i]) / 2));
    boundaries.push(sJourney);
    const stretches = Array.from({ length: n }, (_, i) => Object.freeze([boundaries[i], boundaries[i + 1]]));

    const stops = reading.map((y, index) => {
        const s = arcAt(y);
        const p = pointAt(path, s);
        return Object.freeze({ index, s, x: p.x, y: p.y });
    });

    function storyAt(y) {
        if (y >= revealStart + 0.5 * (revealEnd - revealStart)) return n; // the reveal
        for (let i = 0; i < n - 1; i += 1) if (y < (reading[i] + reading[i + 1]) / 2) return i;
        return n - 1;
    }

    /** The scroll position that shows story `index` (n = the reveal). */
    function scrollFor(index) {
        return index >= n ? revealEnd : reading[Math.max(0, index)];
    }

    function frame(y) {
        const s = arcAt(y);
        const r = y <= revealStart ? 0 : smoothstep((y - revealStart) / (revealEnd - revealStart));
        const pen = pointAt(path, s);
        const follow = trackAt(track, Math.min(s, sJourney));
        // Where `follow` sits on screen: pinned to the name at first (the line's first point on the
        // "a", scrolling up with the page), then easing over to the middle of the screen.
        const eased = smoothstep((y - holdEnd) / (easeEnd - holdEnd));
        const pinned = {
            x: opening.x + (follow.x - origin.x) * zoomRead,
            y: opening.y - y + (follow.y - origin.y) * zoomRead
        };
        const centred = { x: SHOT.penX * w, y: SHOT.penY * h };
        const anchor = { x: pinned.x + (centred.x - pinned.x) * eased, y: pinned.y + (centred.y - pinned.y) * eased };
        const pan = evenly(r);
        const zoom = Math.exp(Math.log(zoomRead) + (Math.log(zoomFit) - Math.log(zoomRead)) * r);
        return {
            y,
            s,
            pen: { x: pen.x, y: pen.y },
            camera: {
                x: follow.x + (centre.x - follow.x) * pan,
                y: follow.y + (centre.y - follow.y) * pan,
                zoom,
                angle: 0,
                ax: anchor.x + (fitAnchor.x - anchor.x) * pan,
                ay: anchor.y + (fitAnchor.y - anchor.y) * pan
            },
            reveal: r,
            lineWidth: SHOT.lineWidth.read + (SHOT.lineWidth.reveal - SHOT.lineWidth.read) * r,
            story: storyAt(y)
        };
    }

    return {
        frame,
        storyAt,
        scrollFor,
        stops,
        stretches,
        length: L,
        zoom: zoomRead,
        journeyEnd: sJourney,
        revealStart,
        revealEnd,
        opening: Object.freeze({ holdEnd, easeEnd, sHold })
    };
}

/** World point → screen, for a frame's camera. */
export function toScreen(camera, x, y, out = {}) {
    const c = Math.cos(camera.angle);
    const s = Math.sin(camera.angle);
    const dx = (x - camera.x) * camera.zoom;
    const dy = (y - camera.y) * camera.zoom;
    out.x = c * dx - s * dy + camera.ax;
    out.y = s * dx + c * dy + camera.ay;
    return out;
}
