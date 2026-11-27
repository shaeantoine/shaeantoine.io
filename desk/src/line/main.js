/**
 * ONE LINE — the phone site's boot and scroll loop. See the README at the
 * repository root for what it is, and src/site.js for who gets it.
 *
 * The page is ordinary: Shae's name, then a column of story cards in normal
 * flow, scrolled natively. Behind it, one fixed canvas draws the line, which
 * starts at the tip of the name's last letter (measured here). How much of it
 * is drawn, from where and at what zoom is choreography.js's job, as a pure
 * function of scrollY.
 * The canvas draws the name too, from the page's own (which stays, clear, for
 * screen readers and to measure): the browser scrolls the page a frame or two
 * ahead of anything drawn from scrollY, so a name left to the page would pull
 * away from its line mid-scroll, while the two drawn in one frame can't.
 * This file builds the page, measures it, and on every scroll draws that
 * frame. It also keeps the address bar on the story being read (the desk's
 * own routes, so links work across both sites), and builds the final screen:
 * the portrait, the stories along a thread under it (tap one to light up its
 * stretch of the line, then "go back" to it), and the contact links.
 *
 *   window.__line   { ready, frame(), layout(), stories(), scrollFor(id), select(i), go(id) } for debugging.
 */

import './style.css';
import portrait from './portrait.json';
import { reducedMotion } from '../core/flags.js';
import { rng } from '../core/rng.js';
import { decodePath, withLeadIn } from './path.js';
import { createChoreography } from './choreography.js';
import { createLineRenderer } from './render.js';
import { STORIES, ENDING, storyIndex } from './stories.js';
import { renderStory } from './cards.js';
import { createSketch } from './sketches.js';
import { el, svg } from './dom.js';
import { resolveHash, hashFor } from './routes.js';
import { LINE_COPY } from './copy.js';

const FONT_WAIT_MS = 2500;
const VEIL_FADE_MS = 700; // src/style.css .loading-veil
/** A picked story's stretch lights up once the portrait is this far revealed. */
const HIGHLIGHT_FROM = 0.85;

const reduced = reducedMotion;
const root = document.documentElement;
root.classList.toggle('line-reduced', reduced);
document.body.classList.add('line-site');
document.title = LINE_COPY.title;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// index.html is the desk's page: keep the veil and the fallback, drop the room's chrome.
for (const id of ['site-header', 'desk-canvas', 'desk-object-label', 'focus-vignette', 'desk-overlay', 'desk-hint', 'desk-live']) {
    document.getElementById(id)?.remove();
}
const veil = document.getElementById('loading-veil');
const veilBar = document.getElementById('loading-veil-bar');

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

const canvas = el('canvas', { class: 'line-canvas', 'aria-hidden': 'true' });

const rendered = STORIES.map((story) => renderStory(story));
const cardElements = rendered.map((r) => r.element);
/** The name on the first screen, and the empty marker just after its last letter. */
const { name: nameElement, nameEnd } = rendered[0];

/**
 * The tail of Shae Hand's "a" runs right along the baseline and ends at the
 * letter's advance (measured on the font itself: the tip is 0.002 em short of
 * the advance, 0.023 em above the baseline, heading +x, about 0.03 em thick —
 * the line's own weight at this size). The marker sits on the baseline at the
 * advance; the line starts a little way back inside the tail, so the two
 * strokes overlap instead of meeting end to end (which leaves a visible step).
 */
const TAIL = Object.freeze({ back: 0.03, up: 0.022 });

// The final screen: the stories along a thread under the portrait, the way back, the contacts.
const trailButtons = STORIES.slice(1).map((story, i) => el('button', {
    class: 'line-trail-stop',
    type: 'button',
    'aria-pressed': 'false',
    'data-index': String(i + 1)
}, story.label));
const trailLine = svg('svg', { class: 'line-trail-line', 'aria-hidden': 'true' });
const trailList = el('ol', { class: 'line-trail-stops' }, ...trailButtons.map((button) => el('li', {}, button)));
const trailScroll = el('div', { class: 'line-trail-scroll' }, trailLine, trailList);
const goLink = el('a', { class: 'line-go', href: './', hidden: true }, ENDING.trail.go, ' ', el('span', { 'aria-hidden': 'true' }, '→'));
const ending = el('section', { class: 'line-end', id: 'story-reveal', 'aria-labelledby': 'line-end-title', tabindex: '-1' },
    el('h2', { class: 'line-sr-only', id: 'line-end-title' }, ENDING.trail.heading),
    el('nav', { class: 'line-trail', 'aria-label': ENDING.trail.label }, trailScroll),
    el('p', { class: 'line-go-row' }, goLink),
    el('p', { class: 'line-contacts' }, ...ENDING.contacts.flatMap(([label, , href], i) => [
        i ? el('span', { class: 'line-contacts-dot', 'aria-hidden': 'true' }, ' · ') : null,
        el('a', { href, ...(href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {}) }, label)
    ])));

const main = el('main', { class: 'line-main', id: 'line-main' },
    ...cardElements,
    el('div', { class: 'line-reveal', 'aria-hidden': 'true' }),
    ending);

document.body.prepend(canvas, main);

// ---------------------------------------------------------------------------
// The line
// ---------------------------------------------------------------------------

let path = null;
let renderer = null;
try {
    path = withLeadIn(decodePath(portrait));
    renderer = createLineRenderer(canvas, path);
} catch (error) {
    // The stories are the page; without the line they still read.
    console.error('[line] The line could not be set up; showing the stories without it.', error);
    canvas.remove();
}

let chor = null;
let measured = null;
let sketches = [];
let canvasSize = { w: 0, h: 0 };

function measure() {
    const width = root.clientWidth;
    // The small viewport (toolbars showing): stable while iOS's toolbars come and go.
    const height = root.clientHeight;
    const scrollY = window.scrollY;
    const cards = cardElements.map((node) => {
        const rect = node.getBoundingClientRect();
        return { top: rect.top + scrollY, height: rect.height };
    });
    const last = cards[cards.length - 1];
    // The bottom of the page measured against the LARGE viewport (the canvas is 100lvh): always
    // reachable, and unmoved as iOS's toolbars come and go (window.innerHeight isn't).
    const large = canvas.isConnected && canvas.clientHeight > 0 ? canvas.clientHeight : window.innerHeight;
    const name = measureName(scrollY);
    return {
        viewport: { width, height },
        layout: {
            cards,
            reveal: { start: last.top + last.height - 0.3 * height, end: Math.max(0, root.scrollHeight - large) },
            endBlock: { height: ending.getBoundingClientRect().height },
            inset: { top: 0 },
            opening: name?.opening
        },
        name: name?.label ?? null
    };
}

/**
 * The name, measured in page px (undefined before layout):
 *   opening  where the line starts, a little way back inside the tail of the "a" (TAIL), and
 *            `until`, the scroll position by which the whole name has gone off the top: the bottom
 *            of its box (its ink reaches only 0.01 em below the baseline; the box, 0.29 em)
 *   label    the name as the canvas draws it: right-aligned to the end of the "a", on its baseline
 */
function measureName(scrollY) {
    const end = nameEnd?.getBoundingClientRect();
    if (!end || (!end.left && !end.top)) return undefined;
    const style = window.getComputedStyle?.(nameElement);
    const size = parseFloat(style?.fontSize) || 48;
    const box = nameElement.getBoundingClientRect();
    const baseline = end.top + scrollY;
    return {
        opening: {
            x: end.left - TAIL.back * size,
            y: baseline - TAIL.up * size,
            until: box.height > 0 ? box.bottom + scrollY : baseline + 0.3 * size
        },
        label: {
            text: nameElement.textContent,
            font: `${style?.fontStyle || 'normal'} ${style?.fontWeight || '400'} ${size}px ${style?.fontFamily || '"Shae Hand", cursive'}`,
            x: end.left,
            y: baseline,
            size
        }
    };
}

const sameMeasure = (a, b) => Boolean(a && b) && JSON.stringify(a) === JSON.stringify(b);

function rebuild() {
    const next = measure();
    if (sameMeasure(next, measured) && chor) return false;
    const widthChanged = !measured || measured.viewport.width !== next.viewport.width;
    // A turned phone reflows every card: remember the story being read, to come back to it.
    const reading = chor && measured && widthChanged ? chor.storyAt(window.scrollY) : null;
    measured = next;
    if (path) chor = createChoreography({ path, layout: next.layout, viewport: next.viewport });
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (renderer && (w !== canvasSize.w || h !== canvasSize.h)) {
        renderer.resize(w, h);
        canvasSize = { w, h };
    }
    if (widthChanged) for (const sketch of sketches) sketch.controller.resize();
    drawTrailLine();
    if (reading !== null && chor) {
        navigatingTo = null;
        window.scrollTo({ top: chor.scrollFor(reading), behavior: 'auto' });
    }
    return true;
}

// ---------------------------------------------------------------------------
// The trail: the stories along a thread, under the portrait
// ---------------------------------------------------------------------------

/** 0 = nothing picked; otherwise an index into STORIES (the opening screen, 0, isn't on the trail). */
let selected = 0;

/** The thread itself: one wavering ink line through a dot above each name, ending in an arrowhead. */
function drawTrailLine() {
    const width = Math.max(trailList.scrollWidth, trailScroll.clientWidth);
    const centres = trailButtons.map((button) => button.offsetLeft + button.offsetWidth / 2);
    if (!centres.length || !(width > 0)) return;
    const y = 10;
    const random = rng('line:trail');
    const start = centres[0] - 28;
    const end = centres[centres.length - 1] + 34;
    let d = `M${start.toFixed(1)} ${y}`;
    let x = start;
    for (const c of [...centres, end]) {
        d += ` Q${((x + c) / 2).toFixed(1)} ${(y + (random() * 2 - 1) * 2.4).toFixed(1)} ${c.toFixed(1)} ${y}`;
        x = c;
    }
    d += ` M${(end - 7).toFixed(1)} ${y - 5} L${end.toFixed(1)} ${y} L${(end - 7).toFixed(1)} ${y + 5}`;
    trailLine.setAttribute('width', String(Math.ceil(width)));
    trailLine.setAttribute('height', '20');
    trailLine.setAttribute('viewBox', `0 0 ${Math.ceil(width)} 20`);
    trailLine.replaceChildren(
        svg('path', { d, class: 'thread' }),
        ...centres.map((c, i) => svg('circle', { cx: c.toFixed(1), cy: y, r: 3.6, class: i + 1 === selected ? 'is-selected' : '' }))
    );
}

/** Picks a story on the trail (0 to clear): its stretch of the portrait lights up, and "go back" appears. */
function select(index) {
    selected = index > 0 && index < STORIES.length ? index : 0;
    trailButtons.forEach((button, i) => {
        const on = i + 1 === selected;
        button.setAttribute('aria-pressed', String(on));
        button.classList.toggle('is-selected', on);
    });
    trailLine.querySelectorAll('circle').forEach((dot, i) => dot.classList.toggle('is-selected', i + 1 === selected));
    const story = STORIES[selected];
    goLink.hidden = !selected;
    if (selected) {
        goLink.href = hashFor(story.id) || './';
        goLink.dataset.go = story.id;
        goLink.setAttribute('aria-label', ENDING.trail.goTo(story.label));
        trailButtons[selected - 1].scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: reduced ? 'auto' : 'smooth' });
    }
    schedule();
}

trailList.addEventListener('click', (event) => {
    const button = event.target.closest?.('.line-trail-stop');
    if (!button) return;
    const index = Number(button.dataset.index);
    select(index === selected ? 0 : index);
});

// ---------------------------------------------------------------------------
// Each frame
// ---------------------------------------------------------------------------

let scheduled = false;
let shownStory = -1;
/** A scroll we started (go): until it lands, the address is already right and mustn't be rewritten. */
let navigatingTo = null;
let addressTimer = 0;
/** Whether the canvas has taken over drawing the name (and the page's copy has gone clear). */
let nameOnCanvas = false;

function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(draw);
}

function draw() {
    scheduled = false;
    if (!chor) return;
    const y = window.scrollY;
    if (navigatingTo && (Math.abs(y - navigatingTo.y) < 2 || performance.now() > navigatingTo.until)) navigatingTo = null;
    const frame = chor.frame(y);
    const highlight = selected && frame.reveal >= HIGHLIGHT_FROM ? chor.stretches[selected] : null;
    const drew = renderer?.draw(frame, { highlight, name: nameAt(y) });
    if (drew && measured?.name && !nameOnCanvas) {
        nameOnCanvas = true;
        root.classList.add('line-name-drawn'); // style.css: the page's copy goes clear
    }
    drawSketches();
    syncAddress(frame.story);
}

/** The name on screen at scroll position y (screen px, for the renderer), or null when it's out of sight. */
function nameAt(y) {
    const label = measured?.name;
    if (!label) return null;
    const baseline = label.y - y;
    if (baseline < -label.size || baseline > canvasSize.h + label.size) return null;
    return { text: label.text, font: label.font, x: label.x, y: baseline };
}

function drawSketches() {
    const height = root.clientHeight;
    for (const { canvas: sketchCanvas, controller } of sketches) {
        const rect = sketchCanvas.getBoundingClientRect();
        if (rect.bottom < -80 || rect.top > height + 80) continue;
        // From its top entering the lower part of the screen to its top reaching the upper third.
        controller.draw((height * 0.9 - rect.top) / (height * 0.55));
    }
}

const urlFor = (hash) => hash || `${window.location.pathname}${window.location.search}`;

/**
 * Keeps the address bar on the story being read — the desk's route for it, so the link
 * works on both sites. Written once the scroll rests, not at every story a flick passes:
 * Safari refuses (throws) past ~100 history calls in 30 s. Never during a scroll we
 * started ourselves: that one already set the address it's heading to.
 */
function syncAddress(index) {
    if (navigatingTo || index === shownStory) return;
    shownStory = index;
    clearTimeout(addressTimer);
    addressTimer = setTimeout(() => {
        if (navigatingTo) return;
        const id = shownStory >= STORIES.length ? 'reveal' : STORIES[shownStory].id;
        const hash = hashFor(id);
        if ((window.location.hash || '') === hash) return;
        try {
            history.replaceState(history.state, '', urlFor(hash));
        } catch {
            // Rate-limited: the address catches up at the next story.
        }
    }, 250);
}

// ---------------------------------------------------------------------------
// Going places: "go back", Back, the pinch
// ---------------------------------------------------------------------------

function indexOf(id) {
    return id === 'reveal' ? STORIES.length : storyIndex(id);
}

/** Scroll to a story (or the reveal). The line follows: forward draws, back rewinds. */
function go(id, { smooth = !reduced } = {}) {
    const index = indexOf(id);
    if (index < 0 || !chor) return;
    const top = chor.scrollFor(index);
    clearTimeout(addressTimer);
    shownStory = index;
    navigatingTo = { y: top, until: performance.now() + (smooth ? 1500 : 100) };
    window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
}

/** Moves focus (and a screen reader) to where a link went, without scrolling a second time. */
function focusStory(id) {
    const index = indexOf(id);
    const target = index >= STORIES.length ? ending : cardElements[index];
    try {
        target?.focus({ preventScroll: true });
    } catch {
        // Very old engines without focus options: the scroll still happened.
    }
}

/** A link's own way there: scroll, then push the destination's route (so Back returns), then focus it. */
function follow(id) {
    if (indexOf(id) < 0) return;
    go(id);
    try {
        history.pushState(null, '', urlFor(hashFor(id)));
    } catch {
        // Rate-limited: the scroll already happened, which is what matters.
    }
    focusStory(id);
}

document.addEventListener('click', (event) => {
    const link = event.target.closest?.('[data-go]');
    if (!link) return;
    event.preventDefault();
    follow(link.dataset.go);
});

// Back, Forward, or an edited address. popstate covers fragment changes too; also listening
// to hashchange would handle Back twice (and the second could undo the first).
window.addEventListener('popstate', () => {
    const id = resolveHash(window.location.hash);
    if (!id) return;
    go(id);
    focusStory(id);
});

// Two fingers closing, at the page's own scale, jump to the end (the pull-back). Passive
// listeners only, so the browser's zoom (people need it) is never taken away.
let pinch = null;
const spread = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
window.addEventListener('touchstart', (event) => {
    navigatingTo = null; // the visitor's own scroll now: let the address follow it again
    pinch = event.touches.length === 2 ? { start: spread(event.touches), fired: false } : null;
}, { passive: true });
window.addEventListener('touchmove', (event) => {
    if (!pinch || pinch.fired || event.touches.length !== 2) return;
    if ((window.visualViewport?.scale ?? 1) > 1.01) {
        pinch = null; // zooming in to read: the browser's, not ours
        return;
    }
    if (spread(event.touches) < pinch.start * 0.65) {
        pinch.fired = true;
        if (chor && window.scrollY < chor.revealStart) follow('reveal');
    }
}, { passive: true });
window.addEventListener('touchend', (event) => {
    if (event.touches.length < 2) pinch = null;
}, { passive: true });

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function wait(ms) {
    return new Promise((resolve) => { setTimeout(resolve, ms); });
}

async function fontsLoaded() {
    if (!document.fonts) return;
    await Promise.race([
        document.fonts.load('400 22px "Shae Hand"').catch(() => null).then(() => document.fonts.ready),
        wait(FONT_WAIT_MS)
    ]);
}

function hideVeil() {
    if (!veil) return;
    if (veilBar) veilBar.style.transform = 'scaleX(1)';
    veil.classList.add('fading');
    setTimeout(() => { veil.hidden = true; }, reduced ? 0 : VEIL_FADE_MS);
}

async function start() {
    await fontsLoaded();
    rebuild();

    sketches = rendered.flatMap((r) => r.sketches).map(({ canvas: sketchCanvas, block }) => {
        try {
            return { canvas: sketchCanvas, controller: createSketch(sketchCanvas, block) };
        } catch (error) {
            console.error(`[line] The ${block.name} drawing failed; its card shows without it.`, error);
            return null;
        }
    }).filter(Boolean);

    // Measure again now the drawings exist (their canvases have CSS heights, so this should be a
    // no-op — but a deep link must jump with the layout as it is, not as it was).
    rebuild();

    // Open where the address says (a desk link, a reload, a shared story).
    const id = resolveHash(window.location.hash);
    if (id && id !== 'hello') go(id, { smooth: false });

    window.addEventListener('scroll', schedule, { passive: true });
    let queued = false;
    const onResize = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            if (rebuild()) schedule();
        });
    };
    window.addEventListener('resize', onResize);
    if (typeof ResizeObserver === 'function') new ResizeObserver(onResize).observe(main);
    // A face that arrives after FONT_WAIT_MS reflows the name: measure it again, and redraw it in that face.
    document.fonts?.addEventListener?.('loadingdone', () => {
        rebuild();
        schedule();
    });

    draw();
    hideVeil();
    return { ok: Boolean(chor), stories: STORIES.length };
}

const ready = start().catch((error) => {
    console.error('[line] The opening failed; showing the stories as they are.', error);
    hideVeil();
    return { ok: false, error: String(error) };
});

window.__line = {
    ready,
    frame: () => chor?.frame(window.scrollY) ?? null,
    layout: () => measured,
    stories: () => STORIES.map((story) => story.id),
    /** Where a story (or 'reveal') sits: the scroll position go() would take you to. */
    scrollFor: (id) => (chor ? chor.scrollFor(indexOf(id)) : null),
    select: (index) => select(index),
    go: (id, options) => ready.then(() => go(id, options))
};
