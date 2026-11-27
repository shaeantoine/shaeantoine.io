/**
 * A story → its DOM: the cards that scroll over the line.
 *
 * Real text, real images — the stories are the page, readable without the
 * canvas behind them (and by a screen reader, which never sees the canvas at
 * all). A card is what you can see (a photo, a sideways row of them, or the
 * thing to play with), one paragraph of plain sentences, and a quiet role ·
 * date line — one face (Shae Hand), one colour. Sizes come with every image so
 * the page never reflows as photos load (see media.js).
 *
 * The first screen is Shae's name. The line comes out of its last letter: the
 * empty marker after the final "a" sits on the baseline at the end of the
 * letter, and main.js measures it to put the line's first point exactly there.
 */

import { rng } from '../core/rng.js';
import { MEDIA, mediaUrl } from './media.js';
import { SKETCH_HEIGHT } from './sketches.js';
import { createPhone } from './phone.js';
import { el, svg } from './dom.js';

function image(name, alt) {
    const [width, height] = MEDIA[name] ?? [];
    return el('img', { src: mediaUrl(name), alt: alt ?? '', width, height, loading: 'lazy', decoding: 'async' });
}

const tilt = (random, max) => `${((random() * 2 - 1) * max).toFixed(2)}deg`;
const orientation = (name) => {
    const [w, h] = MEDIA[name] ?? [1, 1];
    if (w > h) return 'is-landscape';
    return h / w > 1.5 ? 'is-portrait is-tall' : 'is-portrait'; // a phone photo: narrower, or it fills the screen
};

/**
 * @returns {{ element: HTMLElement, sketches: Array<{ canvas: HTMLCanvasElement, block: object }>, nameEnd?: HTMLElement, name?: HTMLElement }}
 */
export function renderStory(story) {
    if (story.kind === 'hello') return renderHello(story);
    const random = rng(`line:${story.id}`);
    const sketches = [];
    const element = el('article', {
        class: `line-card line-card--${story.id}`,
        id: `story-${story.id}`,
        dataset: { story: story.id },
        'aria-labelledby': `story-${story.id}-title`,
        tabindex: '-1' // so the trail's "go back" can move focus here (main.js follow)
    },
    el('h2', { class: 'line-sr-only', id: `story-${story.id}-title` }, story.title),
    ...story.blocks.map((block) => renderBlock(block, { random, sketches, story })));
    return { element, sketches };
}

/** The first screen: Shae's name, the line coming out of its last letter (main.js draws the line). */
function renderHello(story) {
    const full = story.title;
    const nameEnd = el('span', { class: 'line-name-end', 'aria-hidden': 'true' });
    const name = el('h1', { class: 'line-name' }, full.slice(0, -1), el('span', { class: 'line-name-last' }, full.slice(-1)), nameEnd);
    const element = el('section', { class: 'line-hello', id: `story-${story.id}`, dataset: { story: story.id }, tabindex: '-1' },
        name,
        ...story.blocks.map((block) => el('p', { class: 'line-sr-only' }, block.text)));
    return { element, sketches: [], name, nameEnd };
}

function renderBlock(block, { random, sketches, story }) {
    switch (block.type) {
        case 'photo':
            return el('figure', { class: `line-photo ${orientation(block.media)}`, style: { '--tilt': tilt(random, 1.4) } },
                image(block.media, block.alt));
        case 'gallery':
            return el('div', { class: 'line-gallery', role: 'group', 'aria-label': block.label, tabindex: '0' },
                ...block.panels.map((panel) => el('figure', {
                    class: `line-panel ${panel.media ? orientation(panel.media) : 'is-portrait'}`,
                    style: { '--tilt': tilt(random, 1.2) }
                }, panel.media
                    ? image(panel.media, panel.alt)
                    : el('div', { class: 'line-typeset', role: 'img', 'aria-label': panel.alt },
                        el('span', { class: 'line-typeset-title', 'aria-hidden': 'true' }, panel.typeset.title),
                        ...panel.typeset.lines.map((line) => el('span', { 'aria-hidden': 'true' }, line)),
                        el('span', { class: 'line-typeset-year', 'aria-hidden': 'true' }, panel.typeset.year)))));
        case 'prose':
            return el('p', { class: 'line-prose' }, block.text);
        case 'meta':
            return el('p', { class: 'line-meta' }, block.text);
        case 'locked':
            return el('div', { class: 'line-locked', role: 'img', 'aria-label': block.label }, lock());
        case 'scope': {
            // A CSS height up front: the layout mustn't move when sketches.js sizes the bitmap.
            const canvas = el('canvas', { class: 'line-sketch-canvas is-eeg', 'aria-hidden': 'true', style: { height: `${SKETCH_HEIGHT.eeg}px` } });
            sketches.push({ canvas, block: { ...block, name: 'eeg' } });
            return el('figure', { class: 'line-sketch is-eeg' }, canvas);
        }
        case 'phone':
            return createPhone(block).element;
        default:
            console.warn(`[line] ${story.id}: no way to draw a "${block.type}" block.`);
            return null;
    }
}

/** A padlock, drawn: the window Shae can't open. */
function lock() {
    return svg('svg', { viewBox: '0 0 24 28', width: 26, height: 30, 'aria-hidden': 'true', class: 'line-lock' },
        svg('path', { d: 'M6.5 12 V8.5 a5.5 5.5 0 0 1 11 0 V12', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
        svg('rect', { x: 3, y: 12, width: 18, height: 14, rx: 2.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8 }));
}
