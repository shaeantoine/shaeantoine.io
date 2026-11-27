/**
 * THE ONE LINE: its file format, and the arc-length maths the phone site runs on.
 *
 * The phone site (src/line/) draws a single continuous line — a one-line
 * portrait of Shae, generated once, offline, from a photo (the file is
 * portrait.json) — and everything on screen is a function of
 * how far along that line the pen has got. This file is that "how far":
 * where the pen is at an arc length, and a smoothed copy of the line for the
 * camera to follow (the raw line zigzags every few pixels; a camera glued to it
 * would shake).
 *
 * COORDINATES. World units, image axes: x right, y DOWN, the portrait's
 * frame 1 wide and `aspect` (height / width) tall. Headings are atan2(dy, dx)
 * in those axes, so a line running down the portrait has heading +π/2.
 *
 * THE FORMAT (src/line/portrait.json), version 1:
 *   { version: 1, source, aspect, scale, count, d: [x0, y0, dx1, dy1, …] }
 * Integers on a grid of 1/scale of the frame's width, each point stored as the
 * step from the one before — a tour of near neighbours is mostly small
 * numbers, which is what keeps the file (and its gzip) small. The generator and
 * the site both go through encodePath/decodePath, so they cannot disagree.
 *
 * No DOM, no three.js: this runs in the browser, in node (the generator) and
 * in vitest.
 */

export const FORMAT_VERSION = 1;
/** Grid steps across the frame's width. 1/4096 of a 360 px portrait is 0.09 px. */
export const QUANT = 4096;

/**
 * @param {Array<[number, number]>} points world units (width 1)
 * @param {{ aspect: number, source?: string|null }} meta
 */
export function encodePath(points, { aspect, source = null } = {}) {
    if (!Array.isArray(points) || points.length < 2) throw new TypeError('encodePath needs at least two points.');
    if (!(aspect > 0)) throw new TypeError('encodePath needs the frame\'s aspect (height / width).');
    const d = new Array(points.length * 2);
    let px = 0;
    let py = 0;
    points.forEach(([x, y], i) => {
        const qx = Math.round(x * QUANT);
        const qy = Math.round(y * QUANT);
        d[i * 2] = qx - px;
        d[i * 2 + 1] = qy - py;
        px = qx;
        py = qy;
    });
    return { version: FORMAT_VERSION, source, aspect: Math.round(aspect * 1e6) / 1e6, scale: QUANT, count: points.length, d };
}

/**
 * @returns {{ aspect: number, count: number, xy: Float64Array, cum: Float64Array, length: number }}
 *          xy: x0, y0, x1, y1, … ; cum[i]: arc length from the start to point i
 */
export function decodePath(data) {
    if (!data || data.version !== FORMAT_VERSION) throw new TypeError(`Unknown line format (version ${data?.version}).`);
    const { count, scale, d, aspect } = data;
    if (!(count >= 2) || !Array.isArray(d) || d.length !== count * 2 || !(scale > 0)) {
        throw new TypeError('The line file is malformed.');
    }
    const xy = new Float64Array(count * 2);
    const cum = new Float64Array(count);
    let qx = 0;
    let qy = 0;
    for (let i = 0; i < count; i += 1) {
        qx += d[i * 2];
        qy += d[i * 2 + 1];
        xy[i * 2] = qx / scale;
        xy[i * 2 + 1] = qy / scale;
        if (i > 0) cum[i] = cum[i - 1] + Math.hypot(xy[i * 2] - xy[i * 2 - 2], xy[i * 2 + 1] - xy[i * 2 - 1]);
    }
    return { aspect, count, xy, cum, length: cum[count - 1] };
}

/** The segment the arc length `s` falls in: the largest i (≤ count − 2) with cum[i] ≤ s. */
export function indexAt(path, s) {
    const { cum, count } = path;
    if (!(s > 0)) return 0;
    if (s >= cum[count - 1]) return count - 2;
    let lo = 0;
    let hi = count - 1;
    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= s) lo = mid; else hi = mid;
    }
    return lo;
}

/** Where the pen is after `s` world units of line (clamped to the line). */
export function pointAt(path, s, out = {}) {
    const { xy, cum, count } = path;
    const clamped = Math.min(Math.max(s, 0), cum[count - 1]);
    const i = indexAt(path, clamped);
    const span = cum[i + 1] - cum[i];
    const t = span > 0 ? Math.min(1, Math.max(0, (clamped - cum[i]) / span)) : 0;
    out.x = xy[i * 2] + (xy[i * 2 + 2] - xy[i * 2]) * t;
    out.y = xy[i * 2 + 1] + (xy[i * 2 + 3] - xy[i * 2 + 1]) * t;
    out.index = i;
    out.t = t;
    return out;
}

/**
 * The line resampled every `step` of arc length and blurred along itself
 * (Gaussian, `sigma` world units of arc length). What the camera follows: the
 * pen's drift without its scribble. Past its ends the line is continued by
 * point reflection through the end (x(−s) = 2·x(0) − x(s)), which keeps a
 * straight run straight right up to the end — renormalising a truncated kernel
 * instead would drag the track inward, ahead of the pen.
 *
 * @returns {{ step: number, count: number, x: Float64Array, y: Float64Array }}
 */
export function smoothTrack(path, { sigma, step }) {
    if (!(sigma > 0) || !(step > 0)) throw new TypeError('smoothTrack needs a positive sigma and step.');
    const count = Math.max(2, Math.ceil(path.length / step) + 1);
    const rawX = new Float64Array(count);
    const rawY = new Float64Array(count);
    const p = {};
    for (let k = 0; k < count; k += 1) {
        pointAt(path, Math.min(k * step, path.length), p);
        rawX[k] = p.x;
        rawY[k] = p.y;
    }
    const last = count - 1;
    const sample = (raw, j) => {
        if (j < 0) return 2 * raw[0] - raw[Math.min(last, -j)];
        if (j > last) return 2 * raw[last] - raw[Math.max(0, 2 * last - j)];
        return raw[j];
    };
    const radius = Math.max(1, Math.ceil((3 * sigma) / step));
    const weights = new Float64Array(radius + 1);
    let total = 0;
    for (let j = 0; j <= radius; j += 1) {
        weights[j] = Math.exp(-0.5 * ((j * step) / sigma) ** 2);
        total += j === 0 ? weights[j] : 2 * weights[j];
    }
    const x = new Float64Array(count);
    const y = new Float64Array(count);
    for (let k = 0; k < count; k += 1) {
        let sx = weights[0] * rawX[k];
        let sy = weights[0] * rawY[k];
        for (let j = 1; j <= radius; j += 1) {
            const w = weights[j];
            sx += w * (sample(rawX, k - j) + sample(rawX, k + j));
            sy += w * (sample(rawY, k - j) + sample(rawY, k + j));
        }
        x[k] = sx / total;
        y[k] = sy / total;
    }
    return { step, count, x, y };
}

/** The smoothed track at arc length `s` (linear between samples, clamped). */
export function trackAt(track, s, out = {}) {
    const f = Math.min(Math.max(s / track.step, 0), track.count - 1);
    const k = Math.min(Math.floor(f), track.count - 2);
    const t = f - k;
    out.x = track.x[k] + (track.x[k + 1] - track.x[k]) * t;
    out.y = track.y[k] + (track.y[k + 1] - track.y[k]) * t;
    return out;
}

/**
 * Which way the track is heading at `s`: the direction across a chord `span`
 * long centred on s (slid inside the line at its ends). Radians, image axes.
 */
export function trackHeading(track, s, span) {
    const total = (track.count - 1) * track.step;
    const half = Math.min(span / 2, total / 2);
    const centre = Math.min(Math.max(s, half), total - half);
    const a = trackAt(track, centre - half);
    const b = trackAt(track, centre + half);
    return Math.atan2(b.y - a.y, b.x - a.x);
}

/**
 * The line with a lead-in before it: where the phone site's line starts, at
 * the end of Shae's name. The last "a" of McKenna finishes in a tail that runs
 * right along the baseline (measured in Shae Hand: the tip sits at the letter's
 * advance, ~0.02 em above the baseline, heading +x), so the lead-in leaves along
 * `exit`, turns down, and falls `rise` portrait-widths to where the tour begins
 * (the top of the head), arriving from above. On the first screen it's the line
 * running from the name off the bottom of the screen; at the end, pulled back,
 * it's the thread the portrait hangs from.
 *
 * A cubic whose control points never rise above the start, so it only ever
 * descends.
 *
 * @param {{ rise?: number, shift?: number, exit?: [number, number], reach?: number, samples?: number }} [shape]
 *        rise: how far above the tour's start the line begins; shift: how far right of it;
 *        exit: the direction it sets off in; reach: how far it carries on that way before turning
 * @returns {ReturnType<typeof decodePath> & { leadIn: number }} leadIn: the arc length where the tour begins
 */
export function withLeadIn(path, { rise = 1.15, shift = 0.12, exit = [1, 0], reach = 0.06, samples = 72 } = {}) {
    const x3 = path.xy[0];
    const y3 = path.xy[1];
    const x0 = x3 + shift;
    const y0 = y3 - rise;
    const norm = Math.hypot(exit[0], exit[1]) || 1;
    const c1 = [x0 + (exit[0] / norm) * reach, y0 + Math.max(0, exit[1] / norm) * reach];
    const c2 = [x3, y3 - rise * 0.45];
    const count = samples + path.count;
    const xy = new Float64Array(count * 2);
    for (let i = 0; i < samples; i += 1) {
        const t = i / samples;
        const u = 1 - t;
        xy[i * 2] = u * u * u * x0 + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * x3;
        xy[i * 2 + 1] = u * u * u * y0 + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * y3;
    }
    xy.set(path.xy, samples * 2);
    const cum = new Float64Array(count);
    for (let i = 1; i < count; i += 1) {
        cum[i] = cum[i - 1] + Math.hypot(xy[i * 2] - xy[i * 2 - 2], xy[i * 2 + 1] - xy[i * 2 - 1]);
    }
    return { aspect: path.aspect, count, xy, cum, length: cum[count - 1], leadIn: cum[samples] };
}
