/**
 * SMALL DRAWINGS IN THE LINE'S INK, inside the cards.
 *
 *   eeg  the bench's scope, sketched: a trace that steps up when the eyes look
 *        left and down when they look right, with the classifier's readout. A
 *        finger across it drives it live — left or right of centre is where the
 *        eyes are looking ("your finger is standing in for your eyes"); without
 *        one it plays a short look-left, look-right as the card scrolls by.
 *
 * Each draws at a progress t in [0, 1] that main.js derives from where its card
 * is on screen, so like the line it draws forward as you scroll and rewinds as
 * you scroll back. All lettering is Shae Hand, in the same ink as everything
 * else (one face, one colour). What matters is also in the card's DOM (the
 * paragraph, a screen-reader description); the canvases are aria-hidden pictures.
 */

import { rng } from '../core/rng.js';
import { INK } from './render.js';

const HAND = '"Shae Hand", "Bradley Hand", cursive';
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);

/** Each drawing's height in CSS px — cards.js gives the canvases these up front, so sizing the bitmap never moves the page. */
export const SKETCH_HEIGHT = Object.freeze({ eeg: 170 });

/** Sizes a canvas to its laid-out width at `height` CSS px; returns the context, scaled to CSS px. */
function fit(canvas, height, dprCap = 2) {
    const width = Math.max(120, Math.round(canvas.clientWidth || canvas.parentElement?.clientWidth || 300));
    const dpr = Math.min(dprCap, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const g = canvas.getContext('2d');
    g?.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { g, w: width, h: height, dpr };
}

/** A rounded rectangle traced by hand: four slightly bowed sides, corners a little loose. */
function inkFrame(g, x, y, w, h, random) {
    const j = () => (random() * 2 - 1) * 0.9;
    const r = 10;
    g.beginPath();
    g.moveTo(x + r + j(), y + j());
    g.quadraticCurveTo(x + w / 2, y - 1 + j(), x + w - r + j(), y + j());
    g.quadraticCurveTo(x + w + j(), y + j(), x + w + j(), y + r + j());
    g.quadraticCurveTo(x + w + 1 + j(), y + h / 2, x + w + j(), y + h - r + j());
    g.quadraticCurveTo(x + w + j(), y + h + j(), x + w - r + j(), y + h + j());
    g.quadraticCurveTo(x + w / 2, y + h + 1 + j(), x + r + j(), y + h + j());
    g.quadraticCurveTo(x + j(), y + h + j(), x + j(), y + h - r + j());
    g.quadraticCurveTo(x - 1 + j(), y + h / 2, x + j(), y + r + j());
    g.quadraticCurveTo(x + j(), y + j(), x + r + 1, y + j());
    g.stroke();
}

/* ------------------------------------------------------------------- eeg */

/** The canned look: centre, left, centre, right, centre — as t runs. */
const EOG_SEQUENCE = Object.freeze([[0, 0], [0.16, 1], [0.38, 0], [0.56, -1], [0.78, 0]]);
const EOG_SAMPLES = 200;

function eeg(block) {
    const noise = (() => {
        const random = rng('eog');
        return Array.from({ length: EOG_SAMPLES * 2 }, () => (random() - 0.5) * 0.09);
    })();
    const frameSeed = 'eog:frame';
    const targetAt = (u) => {
        let state = 0;
        for (const [from, value] of EOG_SEQUENCE) if (u >= from) state = value;
        return state;
    };
    const readout = (v) => (v > 0.5 ? block.readout.left : v < -0.5 ? block.readout.right : block.readout.none);
    let live = null; // { values, target, tick } while a finger drives it
    return {
        height: SKETCH_HEIGHT.eeg,
        live: () => live,
        setLive(target) {
            if (target === null) { live = null; return; }
            if (!live) live = { values: new Array(EOG_SAMPLES).fill(0), target, tick: 0 };
            live.target = target;
        },
        step() {
            if (!live) return false;
            const last = live.values[live.values.length - 1];
            live.values.push(last + (live.target - last) * 0.22 + noise[live.tick++ % noise.length] * 0.5);
            live.values.shift();
            return true;
        },
        draw(g, w, h, t) {
            const pad = 16;
            const mid = h / 2 + 6;
            const amp = h * 0.25;
            g.strokeStyle = INK;
            g.lineWidth = 1.4;
            g.lineJoin = 'round';
            g.lineCap = 'round';
            inkFrame(g, 2, 2, w - 4, h - 4, rng(frameSeed)); // the scope's screen, by hand (same wobble every frame)
            let values;
            let shown;
            if (live) {
                values = live.values;
                shown = values.length;
            } else {
                values = [];
                let v = 0;
                for (let k = 0; k < EOG_SAMPLES; k += 1) {
                    v += (targetAt(k / EOG_SAMPLES) - v) * 0.22;
                    values.push(v + noise[k]);
                }
                shown = Math.floor(clamp01(t) * EOG_SAMPLES);
            }
            g.globalAlpha = 0.18;
            g.setLineDash([3, 5]);
            g.beginPath();
            g.moveTo(pad, mid);
            g.lineTo(w - pad, mid);
            g.stroke();
            g.setLineDash([]);
            g.globalAlpha = 1;
            g.lineWidth = 1.7;
            g.beginPath();
            for (let k = 0; k < shown; k += 1) {
                const x = pad + (k / (EOG_SAMPLES - 1)) * (w - 2 * pad);
                const y = mid - amp * values[k];
                if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
            }
            g.stroke();
            const current = shown > 0 ? values[shown - 1] : 0;
            g.font = `24px ${HAND}`;
            g.textAlign = 'right';
            g.textBaseline = 'top';
            g.fillStyle = INK;
            g.fillText(readout(current), w - pad, 10);
        }
    };
}

const SKETCHES = { eeg };

/**
 * A sketch on `canvas` for a story block ({ name, … }). main.js calls draw(t)
 * as its card moves through the screen, and resize() when the width changes.
 */
export function createSketch(canvas, block) {
    const make = SKETCHES[block.name];
    if (!make) throw new Error(`[line] No sketch called "${block.name}".`);
    const sketch = make(block);
    let size = fit(canvas, sketch.height);
    let lastT = -1;
    let requested = 0; // the last progress main.js asked for (what to show again when a finger lifts)
    let frame = 0;

    const paint = (t) => {
        if (!size.g) return;
        size.g.clearRect(0, 0, size.w, size.h);
        sketch.draw(size.g, size.w, size.h, t);
    };

    // A finger on the trace stands in for the eyes: left of centre is left.
    if (block.name === 'eeg') {
        const targetFor = (event) => {
            const rect = canvas.getBoundingClientRect();
            const u = (event.clientX - rect.left) / Math.max(1, rect.width);
            return u < 0.38 ? 1 : u > 0.62 ? -1 : 0;
        };
        const run = () => {
            if (!sketch.live()) { frame = 0; return; }
            sketch.step();
            paint(1);
            frame = requestAnimationFrame(run);
        };
        canvas.addEventListener('pointerdown', (event) => {
            sketch.setLive(targetFor(event));
            if (!frame) frame = requestAnimationFrame(run);
        });
        canvas.addEventListener('pointermove', (event) => { if (sketch.live()) sketch.setLive(targetFor(event)); });
        const stop = () => {
            if (!sketch.live()) return;
            sketch.setLive(null);
            lastT = -1;
            paint(requested); // back to the scrolled trace now, not at the next scroll
        };
        canvas.addEventListener('pointerup', stop);
        canvas.addEventListener('pointercancel', stop);
        canvas.addEventListener('pointerleave', stop);
    }

    return {
        resize() {
            size = fit(canvas, sketch.height);
            lastT = -1;
        },
        draw(t) {
            requested = clamp01(t);
            if (sketch.live?.()) return;
            const rounded = Math.round(clamp01(t) * 400) / 400;
            if (rounded === lastT) return;
            lastT = rounded;
            paint(rounded);
        }
    };
}
